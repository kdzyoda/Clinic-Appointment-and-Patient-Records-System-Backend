\set ON_ERROR_STOP on
\pset pager off

BEGIN ISOLATION LEVEL READ COMMITTED;

SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '10s';

DO $test$
DECLARE
    doctor_role integer;
    receptionist_role integer;
    doctor_user integer;
    receptionist_user integer;
    specialty integer;
    doctor integer;
    patient integer;

    appointment_ids integer[] := ARRAY[]::integer[];
    appointment_id_value integer;
    medical_record_id_value integer;

    source_status integer;
    target_status integer;
    should_allow boolean;
    was_allowed boolean;

    actual_state text;
    actual_message text;
    expected_message text;

    passed integer := 0;
BEGIN
    -- =================================================
    -- SAFETY PRECONDITIONS
    -- =================================================

    IF current_database() <> 'clinic_db_dev'
       OR current_user <> 'clinic_migrator' THEN
        RAISE EXCEPTION
            'Tests require clinic_db_dev and clinic_migrator';
    END IF;

    IF EXISTS (SELECT 1 FROM iam.roles)
       OR EXISTS (SELECT 1 FROM iam.users)
       OR EXISTS (SELECT 1 FROM iam.permissions)
       OR EXISTS (SELECT 1 FROM iam.role_permissions)
       OR EXISTS (SELECT 1 FROM iam.refresh_sessions)
       OR EXISTS (SELECT 1 FROM iam.mfa_credentials)
       OR EXISTS (SELECT 1 FROM clinic.specialties)
       OR EXISTS (SELECT 1 FROM clinic.doctors)
       OR EXISTS (SELECT 1 FROM clinic.patients)
       OR EXISTS (SELECT 1 FROM clinic.doctor_schedules)
       OR EXISTS (SELECT 1 FROM clinic.appointments)
       OR EXISTS (SELECT 1 FROM clinical.medical_records)
       OR EXISTS (SELECT 1 FROM clinical.prescriptions) THEN
        RAISE EXCEPTION
            'Tests require an empty development database';
    END IF;

    IF (SELECT COUNT(*) FROM clinic.appointment_statuses) <> 6 THEN
        RAISE EXCEPTION
            'Expected six appointment statuses';
    END IF;

    RAISE NOTICE '[PASS] Database safety preconditions';

    -- =================================================
    -- SYNTHETIC FIXTURES
    -- =================================================

    INSERT INTO iam.roles (name)
    VALUES ('doctor')
    RETURNING role_id INTO doctor_role;

    INSERT INTO iam.roles (name)
    VALUES ('receptionist')
    RETURNING role_id INTO receptionist_role;

    INSERT INTO iam.users (
        role_id,
        first_name,
        last_name,
        email,
        password_hash
    )
    VALUES (
        doctor_role,
        'Synthetic',
        'StatusDoctor',
        'status-doctor@example.invalid',
        'TEST_ONLY_NOT_A_REAL_HASH'
    )
    RETURNING user_id INTO doctor_user;

    INSERT INTO iam.users (
        role_id,
        first_name,
        last_name,
        email,
        password_hash
    )
    VALUES (
        receptionist_role,
        'Synthetic',
        'StatusReceptionist',
        'status-receptionist@example.invalid',
        'TEST_ONLY_NOT_A_REAL_HASH'
    )
    RETURNING user_id INTO receptionist_user;

    INSERT INTO clinic.specialties (name)
    VALUES ('Synthetic Status Specialty')
    RETURNING specialty_id INTO specialty;

    INSERT INTO clinic.doctors (
        user_id,
        specialty_id,
        license_number
    )
    VALUES (
        doctor_user,
        specialty,
        'STATUS-TEST-D1'
    )
    RETURNING doctor_id INTO doctor;

    INSERT INTO clinic.patients (
        patient_number,
        first_name,
        last_name,
        date_of_birth,
        gender
    )
    VALUES (
        'STATUS-TEST-P1',
        'Synthetic',
        'Patient',
        '2000-01-01',
        'female'
    )
    RETURNING patient_id INTO patient;

    INSERT INTO clinic.doctor_schedules (
        doctor_id,
        day_of_week,
        start_time,
        end_time
    )
    VALUES (
        doctor,
        1,
        '09:00',
        '13:00'
    );

    -- Create one appointment for each status.

    FOR source_status IN 1..6 LOOP
        INSERT INTO clinic.appointments (
            patient_id,
            doctor_id,
            created_by,
            scheduled_at
        )
        VALUES (
            patient,
            doctor,
            receptionist_user,
            '2030-01-07 09:00:00+08'::timestamptz
                + ((source_status - 1)
                   * INTERVAL '30 minutes')
        )
        RETURNING appointment_id
        INTO appointment_id_value;

        appointment_ids := array_append(
            appointment_ids,
            appointment_id_value
        );

        -- Prepare valid lifecycle states.

        IF source_status IN (2, 3, 4) THEN
            UPDATE clinic.appointments
            SET status_id = 2
            WHERE appointment_id = appointment_id_value;
        END IF;

        IF source_status IN (3, 4) THEN
            UPDATE clinic.appointments
            SET status_id = 3
            WHERE appointment_id = appointment_id_value;
        END IF;

        IF source_status = 4 THEN
            INSERT INTO clinical.medical_records (
                appointment_id,
                author_doctor_id,
                diagnosis
            )
            VALUES (
                appointment_id_value,
                doctor,
                'TEST_ONLY_DIAGNOSIS'
            )
            RETURNING medical_record_id
            INTO medical_record_id_value;

            UPDATE clinical.medical_records
            SET finalized_at = now()
            WHERE medical_record_id = medical_record_id_value;

            UPDATE clinic.appointments
            SET status_id = 4
            WHERE appointment_id = appointment_id_value;
        END IF;

        IF source_status IN (5, 6) THEN
            UPDATE clinic.appointments
            SET status_id = source_status
            WHERE appointment_id = appointment_id_value;
        END IF;
    END LOOP;

    RAISE NOTICE '[PASS] Six lifecycle fixtures created';

    -- =================================================
    -- TEST ALL 36 STATUS COMBINATIONS
    -- =================================================

    FOR source_status IN 1..6 LOOP
        FOR target_status IN 1..6 LOOP

            appointment_id_value :=
                appointment_ids[source_status];

            should_allow :=
                source_status = target_status
                OR (
                    source_status = 1
                    AND target_status IN (2, 5, 6)
                )
                OR (
                    source_status = 2
                    AND target_status IN (3, 5)
                );

            expected_message := NULL;

            IF NOT should_allow THEN
                IF source_status IN (4, 5, 6) THEN
                    expected_message :=
                        'Terminal appointment status cannot be changed';

                ELSIF source_status = 3
                      AND target_status = 4 THEN
                    expected_message :=
                        'Appointment completion requires a finalized medical record';

                ELSE
                    expected_message :=
                        'Invalid appointment status transition';
                END IF;
            END IF;

            was_allowed := false;
            actual_state := NULL;
            actual_message := NULL;

            -- Roll back each individual test operation
            -- while retaining the original fixture state.

            BEGIN
                UPDATE clinic.appointments
                SET status_id = target_status
                WHERE appointment_id = appointment_id_value;

                RAISE EXCEPTION
                    'Rollback successful test operation'
                    USING ERRCODE = 'ZX001';

            EXCEPTION
                WHEN SQLSTATE 'ZX001' THEN
                    was_allowed := true;

                WHEN OTHERS THEN
                    GET STACKED DIAGNOSTICS
                        actual_state = RETURNED_SQLSTATE,
                        actual_message = MESSAGE_TEXT;
            END;

            IF was_allowed IS DISTINCT FROM should_allow THEN
                RAISE EXCEPTION
                    '[FAIL] Transition % -> %: unexpected result',
                    source_status,
                    target_status;
            END IF;

            IF NOT should_allow THEN
                IF actual_state IS DISTINCT FROM '23514'
                   OR actual_message IS DISTINCT FROM
                      expected_message THEN
                    RAISE EXCEPTION
                        '[FAIL] Transition % -> %: unexpected rejection (%): %',
                        source_status,
                        target_status,
                        actual_state,
                        actual_message;
                END IF;
            END IF;

            IF NOT EXISTS (
                SELECT 1
                FROM clinic.appointments
                WHERE appointment_id = appointment_id_value
                  AND status_id = source_status
            ) THEN
                RAISE EXCEPTION
                    '[FAIL] Original fixture status changed';
            END IF;

            passed := passed + 1;

            RAISE NOTICE
                '[PASS %] Transition % -> %: %',
                passed,
                source_status,
                target_status,
                CASE
                    WHEN was_allowed THEN 'ALLOWED'
                    ELSE 'REJECTED'
                END;
        END LOOP;
    END LOOP;

    -- =================================================
    -- TEST 37: COMPLETION WITH DRAFT MEDICAL RECORD
    -- =================================================

    appointment_id_value := appointment_ids[3];

    INSERT INTO clinical.medical_records (
        appointment_id,
        author_doctor_id,
        diagnosis
    )
    VALUES (
        appointment_id_value,
        doctor,
        'TEST_ONLY_DRAFT_DIAGNOSIS'
    )
    RETURNING medical_record_id
    INTO medical_record_id_value;

    BEGIN
        UPDATE clinic.appointments
        SET status_id = 4
        WHERE appointment_id = appointment_id_value;

        RAISE EXCEPTION
            '[FAIL] Completion with draft record accepted';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                actual_message = MESSAGE_TEXT;

            IF actual_message IS DISTINCT FROM
               'Appointment completion requires a finalized medical record' THEN
                RAISE EXCEPTION
                    '[FAIL] Unexpected draft rejection: %',
                    actual_message;
            END IF;
    END;

    passed := passed + 1;

    RAISE NOTICE
        '[PASS 37] Completion with draft record rejected';

    -- =================================================
    -- TEST 38: COMPLETION WITH FINALIZED MEDICAL RECORD
    -- =================================================

    UPDATE clinical.medical_records
    SET finalized_at = now()
    WHERE medical_record_id = medical_record_id_value;

    UPDATE clinic.appointments
    SET status_id = 4
    WHERE appointment_id = appointment_id_value;

    IF NOT EXISTS (
        SELECT 1
        FROM clinic.appointments AS a
        JOIN clinical.medical_records AS m
          ON m.appointment_id = a.appointment_id
        WHERE a.appointment_id = appointment_id_value
          AND a.status_id = 4
          AND m.finalized_at IS NOT NULL
          AND m.deleted_at IS NULL
          AND m.author_doctor_id = a.doctor_id
    ) THEN
        RAISE EXCEPTION
            '[FAIL] Finalized appointment completion failed';
    END IF;

    passed := passed + 1;

    RAISE NOTICE
        '[PASS 38] Completion with finalized record accepted';

    -- =================================================
    -- TEST 39: NULL APPOINTMENT STATUS
    -- =================================================

    BEGIN
        UPDATE clinic.appointments
        SET status_id = NULL
        WHERE appointment_id = appointment_ids[1];

        RAISE EXCEPTION
            '[FAIL] Null status accepted';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                actual_message = MESSAGE_TEXT;

            IF actual_message IS DISTINCT FROM
               'Appointment status cannot be null' THEN
                RAISE EXCEPTION
                    '[FAIL] Unexpected null-status rejection';
            END IF;
    END;

    passed := passed + 1;

    RAISE NOTICE '[PASS 39] Null appointment status rejected';

    -- =================================================
    -- TEST 40: UNKNOWN APPOINTMENT STATUS
    -- =================================================

    BEGIN
        UPDATE clinic.appointments
        SET status_id = 99
        WHERE appointment_id = appointment_ids[1];

        RAISE EXCEPTION
            '[FAIL] Unknown status accepted';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                actual_message = MESSAGE_TEXT;

            IF actual_message IS DISTINCT FROM
               'Invalid appointment status transition' THEN
                RAISE EXCEPTION
                    '[FAIL] Unexpected unknown-status rejection';
            END IF;
    END;

    passed := passed + 1;

    RAISE NOTICE '[PASS 40] Unknown appointment status rejected';

    -- =================================================
    -- FINAL ASSERTIONS
    -- =================================================

    IF passed <> 40 THEN
        RAISE EXCEPTION
            '[FAIL] Expected 40 tests, received %',
            passed;
    END IF;

    RAISE NOTICE '========================================';
    RAISE NOTICE
        'APPOINTMENT STATUS TESTS PASSED: %/40',
        passed;
    RAISE NOTICE '========================================';

END;
$test$;

ROLLBACK;

-- =====================================================
-- POST-ROLLBACK DATABASE CLEANLINESS
-- =====================================================

DO $cleanup$
BEGIN
    IF EXISTS (SELECT 1 FROM iam.roles)
       OR EXISTS (SELECT 1 FROM iam.users)
       OR EXISTS (SELECT 1 FROM iam.permissions)
       OR EXISTS (SELECT 1 FROM iam.role_permissions)
       OR EXISTS (SELECT 1 FROM iam.refresh_sessions)
       OR EXISTS (SELECT 1 FROM iam.mfa_credentials)
       OR EXISTS (SELECT 1 FROM clinic.specialties)
       OR EXISTS (SELECT 1 FROM clinic.doctors)
       OR EXISTS (SELECT 1 FROM clinic.patients)
       OR EXISTS (SELECT 1 FROM clinic.doctor_schedules)
       OR EXISTS (SELECT 1 FROM clinic.appointments)
       OR EXISTS (SELECT 1 FROM clinical.medical_records)
       OR EXISTS (SELECT 1 FROM clinical.prescriptions) THEN
        RAISE EXCEPTION
            '[FAIL] Synthetic fixtures remain after rollback';
    END IF;

    IF (SELECT COUNT(*) FROM clinic.appointment_statuses) <> 6 THEN
        RAISE EXCEPTION
            '[FAIL] Appointment status catalog compromised';
    END IF;

    RAISE NOTICE
        '[PASS] Post-rollback database cleanliness verified';
END;
$cleanup$;