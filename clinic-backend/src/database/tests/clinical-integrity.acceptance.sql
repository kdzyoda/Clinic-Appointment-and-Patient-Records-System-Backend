\set ON_ERROR_STOP on
\pset pager off

BEGIN ISOLATION LEVEL READ COMMITTED;

SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '10s';

-- =====================================================
-- REUSABLE NEGATIVE TEST ASSERTION
-- =====================================================

CREATE FUNCTION pg_temp.expect_clinical_rejection(
    test_label text,
    statement_sql text,
    expected_state text,
    expected_message text DEFAULT NULL,
    expected_constraint text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
    actual_state text;
    actual_message text;
    actual_constraint text;
BEGIN
    BEGIN
        EXECUTE statement_sql;
    EXCEPTION
        WHEN OTHERS THEN
            GET STACKED DIAGNOSTICS
                actual_state = RETURNED_SQLSTATE,
                actual_message = MESSAGE_TEXT,
                actual_constraint = CONSTRAINT_NAME;

            IF actual_state IS DISTINCT FROM expected_state THEN
                RAISE EXCEPTION
                    '[FAIL] %: expected SQLSTATE %, received %',
                    test_label,
                    expected_state,
                    actual_state;
            END IF;

            IF expected_message IS NOT NULL
               AND actual_message IS DISTINCT FROM expected_message THEN
                RAISE EXCEPTION
                    '[FAIL] %: unexpected rejection message: %',
                    test_label,
                    actual_message;
            END IF;

            IF expected_constraint IS NOT NULL
               AND actual_constraint IS DISTINCT FROM expected_constraint THEN
                RAISE EXCEPTION
                    '[FAIL] %: expected constraint %, received %',
                    test_label,
                    expected_constraint,
                    actual_constraint;
            END IF;

            RAISE NOTICE '[PASS] %', test_label;
            RETURN;
    END;

    RAISE EXCEPTION
        '[FAIL] %: invalid operation was accepted',
        test_label;
END;
$function$;

-- =====================================================
-- CLINICAL INTEGRITY ACCEPTANCE TEST SUITE
-- =====================================================

DO $test$
DECLARE
    passed integer := 0;

    doctor_role integer;
    receptionist_role integer;

    doctor_user_one integer;
    doctor_user_two integer;
    doctor_user_three integer;
    receptionist_user integer;

    specialty integer;
    doctor_one integer;
    doctor_two integer;

    patient_one integer;
    patient_two integer;

    appointment_one integer;
    appointment_two integer;
    appointment_three integer;
    appointment_four integer;
    appointment_five integer;

    record_one integer;
    record_two integer;
    record_three integer;

    prescription_one integer;
    prescription_two integer;

    finalized_timestamp timestamptz;
    deleted_timestamp timestamptz;

    affected_rows integer;

BEGIN
    -- =================================================
    -- SAFETY PRECONDITIONS
    -- =================================================

    IF current_database() <> 'clinic_db_dev'
       OR current_user <> 'clinic_migrator' THEN
        RAISE EXCEPTION
            'Clinical acceptance tests require clinic_db_dev and clinic_migrator';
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
            'Clinical acceptance tests require an empty development database';
    END IF;

    IF (SELECT COUNT(*) FROM clinic.appointment_statuses) <> 6 THEN
        RAISE EXCEPTION
            'Expected six appointment status records';
    END IF;

    RAISE NOTICE '[PASS] Database safety preconditions verified';

    -- =================================================
    -- SYNTHETIC TEST FIXTURES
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
        'DoctorOne',
        'clinical-doctor-one@example.invalid',
        'TEST_ONLY_NOT_A_REAL_HASH'
    )
    RETURNING user_id INTO doctor_user_one;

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
        'DoctorTwo',
        'clinical-doctor-two@example.invalid',
        'TEST_ONLY_NOT_A_REAL_HASH'
    )
    RETURNING user_id INTO doctor_user_two;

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
        'DoctorThree',
        'clinical-doctor-three@example.invalid',
        'TEST_ONLY_NOT_A_REAL_HASH'
    )
    RETURNING user_id INTO doctor_user_three;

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
        'Receptionist',
        'clinical-receptionist@example.invalid',
        'TEST_ONLY_NOT_A_REAL_HASH'
    )
    RETURNING user_id INTO receptionist_user;

    INSERT INTO clinic.specialties (name)
    VALUES ('Synthetic Clinical Specialty')
    RETURNING specialty_id INTO specialty;

    INSERT INTO clinic.doctors (
        user_id,
        specialty_id,
        license_number
    )
    VALUES (
        doctor_user_one,
        specialty,
        'CLINICAL-TEST-D1'
    )
    RETURNING doctor_id INTO doctor_one;

    INSERT INTO clinic.doctors (
        user_id,
        specialty_id,
        license_number
    )
    VALUES (
        doctor_user_two,
        specialty,
        'CLINICAL-TEST-D2'
    )
    RETURNING doctor_id INTO doctor_two;

    INSERT INTO clinic.patients (
        patient_number,
        first_name,
        last_name,
        date_of_birth,
        gender
    )
    VALUES (
        'CLINICAL-TEST-P1',
        'Synthetic',
        'PatientOne',
        '2000-01-01',
        'female'
    )
    RETURNING patient_id INTO patient_one;

    INSERT INTO clinic.patients (
        patient_number,
        first_name,
        last_name,
        date_of_birth,
        gender
    )
    VALUES (
        'CLINICAL-TEST-P2',
        'Synthetic',
        'PatientTwo',
        '2000-01-01',
        'male'
    )
    RETURNING patient_id INTO patient_two;

    INSERT INTO clinic.doctor_schedules (
        doctor_id,
        day_of_week,
        start_time,
        end_time
    )
    VALUES
        (doctor_one, 1, '09:00', '12:00'),
        (doctor_two, 1, '09:00', '12:00');

    INSERT INTO clinic.appointments (
        patient_id,
        doctor_id,
        created_by,
        scheduled_at
    )
    VALUES (
        patient_one,
        doctor_one,
        receptionist_user,
        '2030-01-07 09:00:00+08'
    )
    RETURNING appointment_id INTO appointment_one;

    INSERT INTO clinic.appointments (
        patient_id,
        doctor_id,
        created_by,
        scheduled_at
    )
    VALUES (
        patient_one,
        doctor_one,
        receptionist_user,
        '2030-01-07 09:30:00+08'
    )
    RETURNING appointment_id INTO appointment_two;

    INSERT INTO clinic.appointments (
        patient_id,
        doctor_id,
        created_by,
        scheduled_at
    )
    VALUES (
        patient_two,
        doctor_one,
        receptionist_user,
        '2030-01-07 10:00:00+08'
    )
    RETURNING appointment_id INTO appointment_three;

    INSERT INTO clinic.appointments (
        patient_id,
        doctor_id,
        created_by,
        scheduled_at
    )
    VALUES (
        patient_two,
        doctor_two,
        receptionist_user,
        '2030-01-07 10:30:00+08'
    )
    RETURNING appointment_id INTO appointment_four;

    INSERT INTO clinic.appointments (
        patient_id,
        doctor_id,
        created_by,
        scheduled_at
    )
    VALUES (
        patient_one,
        doctor_one,
        receptionist_user,
        '2030-01-07 11:00:00+08'
    )
    RETURNING appointment_id INTO appointment_five;

    -- Prepare consultation states.
    -- Full status-transition authorization is a later milestone.

    UPDATE clinic.appointments
    SET status_id = 2
    WHERE appointment_id IN (
        appointment_one,
        appointment_two,
        appointment_five
    );

    UPDATE clinic.appointments
    SET status_id = 3
    WHERE appointment_id IN (
        appointment_one,
        appointment_two,
        appointment_five
    );

    UPDATE clinic.appointments
    SET status_id = 5
    WHERE appointment_id = appointment_four;

    RAISE NOTICE '[PASS] Synthetic clinical fixtures created';

    -- =================================================
    -- CL-01: VALID DRAFT MEDICAL RECORD
    -- =================================================

    INSERT INTO clinical.medical_records (
        appointment_id,
        author_doctor_id
    )
    VALUES (
        appointment_one,
        doctor_one
    )
    RETURNING medical_record_id INTO record_one;

    IF record_one IS NULL THEN
        RAISE EXCEPTION '[FAIL] CL-01: record was not created';
    END IF;

    passed := passed + 1;

    RAISE NOTICE '[PASS] CL-01: Valid draft medical record accepted';

    -- =================================================
    -- CL-02: NONEXISTENT APPOINTMENT
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-02: Nonexistent appointment rejected',
        format(
            'INSERT INTO clinical.medical_records
             (appointment_id, author_doctor_id)
             VALUES (-1, %s)',
            doctor_one
        ),
        '23514',
        'Medical record appointment does not exist'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-03: INCORRECT DOCTOR
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-03: Incorrect medical record author rejected',
        format(
            'INSERT INTO clinical.medical_records
             (appointment_id, author_doctor_id)
             VALUES (%s, %s)',
            appointment_two,
            doctor_two
        ),
        '23514',
        'Medical record author must match assigned doctor'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-04: SCHEDULED APPOINTMENT
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-04: Scheduled appointment medical record rejected',
        format(
            'INSERT INTO clinical.medical_records
             (appointment_id, author_doctor_id)
             VALUES (%s, %s)',
            appointment_three,
            doctor_one
        ),
        '23514',
        'Medical record requires an in-progress appointment'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-05: CANCELLED APPOINTMENT
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-05: Cancelled appointment medical record rejected',
        format(
            'INSERT INTO clinical.medical_records
             (appointment_id, author_doctor_id)
             VALUES (%s, %s)',
            appointment_four,
            doctor_two
        ),
        '23514',
        'Medical record requires an in-progress appointment'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-06: DUPLICATE MEDICAL RECORD
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-06: Duplicate medical record rejected',
        format(
            'INSERT INTO clinical.medical_records
             (appointment_id, author_doctor_id)
             VALUES (%s, %s)',
            appointment_one,
            doctor_one
        ),
        '23505',
        NULL,
        'uq_medical_records_appointment'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-07: INITIALLY FINALIZED RECORD
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-07: Initially finalized medical record rejected',
        format(
            'INSERT INTO clinical.medical_records
             (appointment_id, author_doctor_id, finalized_at)
             VALUES (%s, %s, now())',
            appointment_two,
            doctor_one
        ),
        '23514',
        'New medical records must begin as drafts'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-08: INITIALLY DELETED RECORD
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-08: Initially deleted medical record rejected',
        format(
            'INSERT INTO clinical.medical_records
             (appointment_id, author_doctor_id, deleted_at)
             VALUES (%s, %s, now())',
            appointment_two,
            doctor_one
        ),
        '23514',
        'New medical records must begin as drafts'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-09: VALID DRAFT MODIFICATION
    -- =================================================

    UPDATE clinical.medical_records
    SET
        diagnosis = 'TEST_ONLY_DIAGNOSIS_PAYLOAD',
        treatment = 'TEST_ONLY_TREATMENT_PAYLOAD',
        notes = 'TEST_ONLY_NOTES_PAYLOAD'
    WHERE medical_record_id = record_one;

    GET DIAGNOSTICS affected_rows = ROW_COUNT;

    IF affected_rows <> 1 THEN
        RAISE EXCEPTION '[FAIL] CL-09: unexpected updated row count';
    END IF;

    passed := passed + 1;

    RAISE NOTICE '[PASS] CL-09: Valid draft modification accepted';

    -- =================================================
    -- CL-10: AUTHOR MODIFICATION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-10: Medical record author modification rejected',
        format(
            'UPDATE clinical.medical_records
             SET author_doctor_id = %s
             WHERE medical_record_id = %s',
            doctor_two,
            record_one
        ),
        '23514',
        'Medical record identity cannot be modified'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-11: APPOINTMENT MODIFICATION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-11: Medical record appointment modification rejected',
        format(
            'UPDATE clinical.medical_records
             SET appointment_id = %s
             WHERE medical_record_id = %s',
            appointment_two,
            record_one
        ),
        '23514',
        'Medical record identity cannot be modified'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-12: MEDICAL RECORD HARD DELETION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-12: Medical record hard deletion rejected',
        format(
            'DELETE FROM clinical.medical_records
             WHERE medical_record_id = %s',
            record_one
        ),
        '23514',
        'Hard deletion of medical records is prohibited'
    );

    passed := passed + 1;

    -- Additional draft records for independent scenarios.

    INSERT INTO clinical.medical_records (
        appointment_id,
        author_doctor_id
    )
    VALUES (
        appointment_two,
        doctor_one
    )
    RETURNING medical_record_id INTO record_two;

    INSERT INTO clinical.medical_records (
        appointment_id,
        author_doctor_id
    )
    VALUES (
        appointment_five,
        doctor_one
    )
    RETURNING medical_record_id INTO record_three;

    -- =================================================
    -- CL-13: VALID PRESCRIPTION
    -- =================================================

    INSERT INTO clinical.prescriptions (
        medical_record_id,
        medication_name,
        dosage,
        frequency,
        duration,
        instructions
    )
    VALUES (
        record_one,
        'TEST_ONLY_MEDICATION',
        'TEST_ONLY_DOSAGE',
        'TEST_ONLY_FREQUENCY',
        'TEST_ONLY_DURATION',
        'TEST_ONLY_INSTRUCTIONS'
    )
    RETURNING prescription_id INTO prescription_one;

    IF prescription_one IS NULL THEN
        RAISE EXCEPTION '[FAIL] CL-13: prescription was not created';
    END IF;

    passed := passed + 1;

    RAISE NOTICE '[PASS] CL-13: Valid prescription accepted';

    -- =================================================
    -- CL-14: NONEXISTENT PARENT RECORD
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-14: Prescription without existing parent rejected',
        $sql$
            INSERT INTO clinical.prescriptions (
                medical_record_id,
                medication_name,
                dosage,
                frequency,
                duration
            )
            VALUES (
                -1,
                'TEST_MEDICATION',
                'TEST_DOSAGE',
                'TEST_FREQUENCY',
                'TEST_DURATION'
            )
        $sql$,
        '23514',
        'Prescription medical record does not exist'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-15: EMPTY REQUIRED MEDICATION PAYLOAD
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-15: Empty required medication payload rejected',
        format(
            $sql$
                INSERT INTO clinical.prescriptions (
                    medical_record_id,
                    medication_name,
                    dosage,
                    frequency,
                    duration
                )
                VALUES (
                    %s,
                    '   ',
                    'TEST_DOSAGE',
                    'TEST_FREQUENCY',
                    'TEST_DURATION'
                )
            $sql$,
            record_one
        ),
        '23514',
        'Required prescription payloads cannot be empty'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-16: PRESCRIPTION PARENT REASSIGNMENT
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-16: Prescription parent reassignment rejected',
        format(
            'UPDATE clinical.prescriptions
             SET medical_record_id = %s
             WHERE prescription_id = %s',
            record_two,
            prescription_one
        ),
        '23514',
        'Prescription identity cannot be modified'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-17: VALID PRESCRIPTION MODIFICATION
    -- =================================================

    UPDATE clinical.prescriptions
    SET dosage = 'TEST_ONLY_UPDATED_DOSAGE'
    WHERE prescription_id = prescription_one;

    GET DIAGNOSTICS affected_rows = ROW_COUNT;

    IF affected_rows <> 1 THEN
        RAISE EXCEPTION '[FAIL] CL-17: unexpected updated row count';
    END IF;

    passed := passed + 1;

    RAISE NOTICE '[PASS] CL-17: Valid prescription modification accepted';

    -- =================================================
    -- CL-18: PRESCRIPTION HARD DELETION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-18: Prescription hard deletion rejected',
        format(
            'DELETE FROM clinical.prescriptions
             WHERE prescription_id = %s',
            prescription_one
        ),
        '23514',
        'Hard deletion of prescriptions is prohibited'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-19: FINALIZATION WITHOUT DIAGNOSIS
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-19: Finalization without diagnosis rejected',
        format(
            'UPDATE clinical.medical_records
             SET finalized_at = now()
             WHERE medical_record_id = %s',
            record_two
        ),
        '23514',
        'Finalization requires a diagnosis payload'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-20: VALID MEDICAL RECORD FINALIZATION
    -- =================================================

    UPDATE clinical.medical_records
    SET finalized_at = '2000-01-01 00:00:00+00'
    WHERE medical_record_id = record_one
    RETURNING finalized_at INTO finalized_timestamp;

    IF finalized_timestamp IS NULL
       OR finalized_timestamp = '2000-01-01 00:00:00+00'::timestamptz
       OR finalized_timestamp < transaction_timestamp()
       OR finalized_timestamp > clock_timestamp() THEN
        RAISE EXCEPTION
            '[FAIL] CL-20: database finalization timestamp is invalid';
    END IF;

    passed := passed + 1;

    RAISE NOTICE
        '[PASS] CL-20: Valid finalization with database-generated timestamp';

    -- =================================================
    -- CL-21: FINALIZED RECORD MODIFICATION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-21: Finalized medical record modification rejected',
        format(
            'UPDATE clinical.medical_records
             SET diagnosis = %L
             WHERE medical_record_id = %s',
            'TEST_ONLY_UNAUTHORIZED_CHANGE',
            record_one
        ),
        '23514',
        'Finalized medical records are immutable'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-22: FINALIZATION REVERSAL
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-22: Finalization reversal rejected',
        format(
            'UPDATE clinical.medical_records
             SET finalized_at = NULL
             WHERE medical_record_id = %s',
            record_one
        ),
        '23514',
        'Finalized medical records are immutable'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-23: FINALIZED RECORD SOFT DELETION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-23: Finalized medical record soft deletion rejected',
        format(
            'UPDATE clinical.medical_records
             SET deleted_at = now()
             WHERE medical_record_id = %s',
            record_one
        ),
        '23514',
        'Finalized medical records are immutable'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-24: PRESCRIPTION INSERTION AFTER FINALIZATION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-24: Prescription insertion after finalization rejected',
        format(
            $sql$
                INSERT INTO clinical.prescriptions (
                    medical_record_id,
                    medication_name,
                    dosage,
                    frequency,
                    duration
                )
                VALUES (
                    %s,
                    'TEST_MEDICATION',
                    'TEST_DOSAGE',
                    'TEST_FREQUENCY',
                    'TEST_DURATION'
                )
            $sql$,
            record_one
        ),
        '23514',
        'Prescriptions under finalized records are immutable'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-25: PRESCRIPTION MODIFICATION AFTER FINALIZATION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-25: Prescription modification after finalization rejected',
        format(
            'UPDATE clinical.prescriptions
             SET dosage = %L
             WHERE prescription_id = %s',
            'TEST_ONLY_UNAUTHORIZED_DOSAGE',
            prescription_one
        ),
        '23514',
        'Prescriptions under finalized records are immutable'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-26: PRESCRIPTION SOFT DELETION AFTER FINALIZATION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-26: Prescription soft deletion after finalization rejected',
        format(
            'UPDATE clinical.prescriptions
             SET deleted_at = now()
             WHERE prescription_id = %s',
            prescription_one
        ),
        '23514',
        'Prescriptions under finalized records are immutable'
    );

    passed := passed + 1;

    -- Prepare independent draft deletion fixtures.

    INSERT INTO clinical.prescriptions (
        medical_record_id,
        medication_name,
        dosage,
        frequency,
        duration
    )
    VALUES (
        record_two,
        'TEST_ONLY_DRAFT_MEDICATION',
        'TEST_ONLY_DRAFT_DOSAGE',
        'TEST_ONLY_DRAFT_FREQUENCY',
        'TEST_ONLY_DRAFT_DURATION'
    )
    RETURNING prescription_id INTO prescription_two;

    -- =================================================
    -- CL-27: DRAFT DELETION WITH ACTIVE PRESCRIPTIONS
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-27: Draft deletion with active prescriptions rejected',
        format(
            'UPDATE clinical.medical_records
             SET deleted_at = now()
             WHERE medical_record_id = %s',
            record_two
        ),
        '23514',
        'Active prescriptions prevent medical record deletion'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-28: VALID DRAFT PRESCRIPTION SOFT DELETION
    -- =================================================

    UPDATE clinical.prescriptions
    SET deleted_at = '2000-01-01 00:00:00+00'
    WHERE prescription_id = prescription_two
    RETURNING deleted_at INTO deleted_timestamp;

    IF deleted_timestamp IS NULL
       OR deleted_timestamp < transaction_timestamp()
       OR deleted_timestamp > clock_timestamp() THEN
        RAISE EXCEPTION
            '[FAIL] CL-28: invalid prescription deletion timestamp';
    END IF;

    passed := passed + 1;

    RAISE NOTICE '[PASS] CL-28: Draft prescription soft deletion accepted';

    -- =================================================
    -- CL-29: VALID DRAFT MEDICAL RECORD SOFT DELETION
    -- =================================================

    UPDATE clinical.medical_records
    SET deleted_at = '2000-01-01 00:00:00+00'
    WHERE medical_record_id = record_two
    RETURNING deleted_at INTO deleted_timestamp;

    IF deleted_timestamp IS NULL
       OR deleted_timestamp < transaction_timestamp()
       OR deleted_timestamp > clock_timestamp() THEN
        RAISE EXCEPTION
            '[FAIL] CL-29: invalid medical record deletion timestamp';
    END IF;

    passed := passed + 1;

    RAISE NOTICE '[PASS] CL-29: Draft medical record soft deletion accepted';

    -- =================================================
    -- CL-30: DELETED MEDICAL RECORD RESTORATION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-30: Deleted medical record restoration rejected',
        format(
            'UPDATE clinical.medical_records
             SET deleted_at = NULL
             WHERE medical_record_id = %s',
            record_two
        ),
        '23514',
        'Deleted medical records are immutable'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-31: DELETED PRESCRIPTION RESTORATION
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-31: Deleted prescription restoration rejected',
        format(
            'UPDATE clinical.prescriptions
             SET deleted_at = NULL
             WHERE prescription_id = %s',
            prescription_two
        ),
        '23514',
        'Deleted prescriptions are immutable'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-32: PRESCRIPTION UNDER DELETED MEDICAL RECORD
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-32: Prescription under deleted medical record rejected',
        format(
            $sql$
                INSERT INTO clinical.prescriptions (
                    medical_record_id,
                    medication_name,
                    dosage,
                    frequency,
                    duration
                )
                VALUES (
                    %s,
                    'TEST_MEDICATION',
                    'TEST_DOSAGE',
                    'TEST_FREQUENCY',
                    'TEST_DURATION'
                )
            $sql$,
            record_two
        ),
        '23514',
        'Prescriptions under deleted records are prohibited'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-33: DOCTOR ACCOUNT REASSIGNMENT
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-33: Doctor account reassignment rejected',
        format(
            'UPDATE clinic.doctors
             SET user_id = %s
             WHERE doctor_id = %s',
            doctor_user_three,
            doctor_one
        ),
        '23514',
        'Doctor account identity cannot be modified'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-34: APPOINTMENT PATIENT REASSIGNMENT
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-34: Appointment patient reassignment rejected',
        format(
            'UPDATE clinic.appointments
             SET patient_id = %s
             WHERE appointment_id = %s',
            patient_two,
            appointment_five
        ),
        '23514',
        'Appointment identity is locked by a medical record'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-35: APPOINTMENT DOCTOR REASSIGNMENT
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-35: Appointment doctor reassignment rejected',
        format(
            'UPDATE clinic.appointments
             SET doctor_id = %s
             WHERE appointment_id = %s',
            doctor_two,
            appointment_five
        ),
        '23514',
        'Appointment identity is locked by a medical record'
    );

    passed := passed + 1;

    -- =================================================
    -- CL-36: APPOINTMENT RESCHEDULING
    -- =================================================

    PERFORM pg_temp.expect_clinical_rejection(
        'CL-36: Appointment rescheduling after record creation rejected',
        format(
            'UPDATE clinic.appointments
             SET scheduled_at = %L
             WHERE appointment_id = %s',
            '2030-01-07 11:30:00+08',
            appointment_five
        ),
        '23514',
        'Appointment identity is locked by a medical record'
    );

    passed := passed + 1;

    -- =================================================
    -- FINAL STATE ASSERTIONS
    -- =================================================

    IF (SELECT COUNT(*) FROM clinical.medical_records) <> 3 THEN
        RAISE EXCEPTION
            '[FAIL] Unexpected medical record fixture count';
    END IF;

    IF (SELECT COUNT(*) FROM clinical.prescriptions) <> 2 THEN
        RAISE EXCEPTION
            '[FAIL] Unexpected prescription fixture count';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM clinical.medical_records
        WHERE medical_record_id = record_one
          AND appointment_id = appointment_one
          AND author_doctor_id = doctor_one
          AND finalized_at = finalized_timestamp
          AND deleted_at IS NULL
          AND diagnosis = 'TEST_ONLY_DIAGNOSIS_PAYLOAD'
    ) THEN
        RAISE EXCEPTION
            '[FAIL] Finalized medical record integrity was compromised';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM clinical.prescriptions
        WHERE prescription_id = prescription_one
          AND medical_record_id = record_one
          AND dosage = 'TEST_ONLY_UPDATED_DOSAGE'
          AND deleted_at IS NULL
    ) THEN
        RAISE EXCEPTION
            '[FAIL] Finalized prescription integrity was compromised';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM clinical.medical_records
        WHERE medical_record_id = record_two
          AND deleted_at IS NOT NULL
          AND finalized_at IS NULL
    ) THEN
        RAISE EXCEPTION
            '[FAIL] Deleted medical record state was compromised';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM clinical.prescriptions
        WHERE prescription_id = prescription_two
          AND deleted_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION
            '[FAIL] Deleted prescription state was compromised';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM clinical.medical_records
        WHERE medical_record_id = record_three
          AND appointment_id = appointment_five
          AND author_doctor_id = doctor_one
          AND finalized_at IS NULL
          AND deleted_at IS NULL
    ) THEN
        RAISE EXCEPTION
            '[FAIL] Independent draft record integrity was compromised';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM clinic.doctors
        WHERE doctor_id = doctor_one
          AND user_id = doctor_user_one
    ) THEN
        RAISE EXCEPTION
            '[FAIL] Doctor account identity was compromised';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM clinic.appointments
        WHERE appointment_id = appointment_five
          AND patient_id = patient_one
          AND doctor_id = doctor_one
          AND scheduled_at = '2030-01-07 11:00:00+08'
    ) THEN
        RAISE EXCEPTION
            '[FAIL] Appointment clinical identity was compromised';
    END IF;

    IF passed <> 36 THEN
        RAISE EXCEPTION
            '[FAIL] Expected 36 clinical tests, received %',
            passed;
    END IF;

    RAISE NOTICE '[PASS] Final clinical fixture integrity verified';
    RAISE NOTICE '----------------------------------------';
    RAISE NOTICE 'CLINICAL INTEGRITY TESTS PASSED: %/36', passed;
    RAISE NOTICE '----------------------------------------';

END;
$test$;

-- =====================================================
-- ROLLBACK ALL SYNTHETIC DATA AND TEMPORARY TEST FUNCTION
-- =====================================================

ROLLBACK;

-- =====================================================
-- POST-ROLLBACK DATABASE CLEANLINESS VERIFICATION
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
            '[FAIL] Synthetic records remain after rollback';
    END IF;

    IF (SELECT COUNT(*) FROM clinic.appointment_statuses) <> 6 THEN
        RAISE EXCEPTION
            '[FAIL] Appointment status catalog was compromised';
    END IF;

    RAISE NOTICE '[PASS] Post-rollback database cleanliness verified';
END;
$cleanup$;

SELECT
    (SELECT COUNT(*) FROM iam.roles) AS roles,
    (SELECT COUNT(*) FROM iam.users) AS users,
    (SELECT COUNT(*) FROM clinic.specialties) AS specialties,
    (SELECT COUNT(*) FROM clinic.doctors) AS doctors,
    (SELECT COUNT(*) FROM clinic.patients) AS patients,
    (SELECT COUNT(*) FROM clinic.doctor_schedules) AS schedules,
    (SELECT COUNT(*) FROM clinic.appointments) AS appointments,
    (SELECT COUNT(*) FROM clinical.medical_records) AS medical_records,
    (SELECT COUNT(*) FROM clinical.prescriptions) AS prescriptions,
    (SELECT COUNT(*) FROM clinic.appointment_statuses) AS statuses;
