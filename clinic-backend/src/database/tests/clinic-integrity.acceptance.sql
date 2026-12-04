\set ON_ERROR_STOP on
\pset pager off

BEGIN;

DO $test$
DECLARE
    admin_role integer;
    doctor_role integer;
    receptionist_role integer;

    admin_user integer;
    doctor_user integer;
    doctor_user_two integer;
    receptionist_user integer;

    specialty integer;
    doctor_one integer;
    doctor_two integer;
    patient_one integer;
    patient_two integer;
    appointment_one integer;

    test_slot timestamptz :=
        '2030-01-07 09:00:00+08';

    passed integer := 0;
    actual_constraint text;
    actual_message text;
BEGIN
    -- Safety checks.
    IF current_database() <> 'clinic_db_dev'
       OR current_user <> 'clinic_migrator' THEN
        RAISE EXCEPTION 'Unexpected database or account';
    END IF;

    IF EXISTS (SELECT 1 FROM iam.users)
       OR EXISTS (SELECT 1 FROM iam.roles)
       OR EXISTS (SELECT 1 FROM clinic.patients)
       OR EXISTS (SELECT 1 FROM clinic.doctors)
       OR EXISTS (SELECT 1 FROM clinic.specialties)
       OR EXISTS (SELECT 1 FROM clinic.doctor_schedules)
       OR EXISTS (SELECT 1 FROM clinic.appointments) THEN
        RAISE EXCEPTION
            'Acceptance tests require empty development tables';
    END IF;

    -- Synthetic test fixtures.
    INSERT INTO iam.roles (name)
    VALUES ('admin')
    RETURNING role_id INTO admin_role;

    INSERT INTO iam.roles (name)
    VALUES ('doctor')
    RETURNING role_id INTO doctor_role;

    INSERT INTO iam.roles (name)
    VALUES ('receptionist')
    RETURNING role_id INTO receptionist_role;

    INSERT INTO iam.users
        (role_id, first_name, last_name, email, password_hash)
    VALUES
        (admin_role, 'Test', 'Admin',
         'admin@example.invalid', 'TEST_ONLY_NOT_A_REAL_HASH')
    RETURNING user_id INTO admin_user;

    INSERT INTO iam.users
        (role_id, first_name, last_name, email, password_hash)
    VALUES
        (doctor_role, 'Test', 'Doctor One',
         'doctor1@example.invalid', 'TEST_ONLY_NOT_A_REAL_HASH')
    RETURNING user_id INTO doctor_user;

    INSERT INTO iam.users
        (role_id, first_name, last_name, email, password_hash)
    VALUES
        (doctor_role, 'Test', 'Doctor Two',
         'doctor2@example.invalid', 'TEST_ONLY_NOT_A_REAL_HASH')
    RETURNING user_id INTO doctor_user_two;

    INSERT INTO iam.users
        (role_id, first_name, last_name, email, password_hash)
    VALUES
        (receptionist_role, 'Test', 'Receptionist',
         'receptionist@example.invalid', 'TEST_ONLY_NOT_A_REAL_HASH')
    RETURNING user_id INTO receptionist_user;

    INSERT INTO clinic.specialties (name)
    VALUES ('Synthetic General Medicine')
    RETURNING specialty_id INTO specialty;

    INSERT INTO clinic.doctors
        (user_id, specialty_id, license_number)
    VALUES
        (doctor_user, specialty, 'TEST-LICENSE-001')
    RETURNING doctor_id INTO doctor_one;

    INSERT INTO clinic.doctors
        (user_id, specialty_id, license_number)
    VALUES
        (doctor_user_two, specialty, 'TEST-LICENSE-002')
    RETURNING doctor_id INTO doctor_two;

    passed := passed + 1;
    RAISE NOTICE '[PASS 01] Valid doctor accounts accepted';

    INSERT INTO clinic.patients
        (patient_number, first_name, last_name,
         date_of_birth, gender)
    VALUES
        ('TEST-P001', 'Synthetic', 'Patient One',
         '2000-01-01', 'female')
    RETURNING patient_id INTO patient_one;

    INSERT INTO clinic.patients
        (patient_number, first_name, last_name,
         date_of_birth, gender)
    VALUES
        ('TEST-P002', 'Synthetic', 'Patient Two',
         '2000-01-01', 'male')
    RETURNING patient_id INTO patient_two;

    -- Monday availability.
    INSERT INTO clinic.doctor_schedules
        (doctor_id, day_of_week, start_time, end_time)
    VALUES
        (doctor_one, 1, '09:00', '12:00'),
        (doctor_two, 1, '09:00', '12:00');

    INSERT INTO clinic.doctor_schedules
        (doctor_id, day_of_week, start_time, end_time)
    VALUES
        (doctor_one, 1, '12:00', '13:00');

    passed := passed + 1;
    RAISE NOTICE '[PASS 02] Adjacent doctor schedules accepted';

    -- TEST 03: Overlapping schedules.
    BEGIN
        INSERT INTO clinic.doctor_schedules
            (doctor_id, day_of_week, start_time, end_time)
        VALUES
            (doctor_one, 1, '10:00', '11:00');

        RAISE EXCEPTION '[FAIL 03] Overlap accepted';
    EXCEPTION WHEN exclusion_violation THEN
        GET STACKED DIAGNOSTICS
            actual_constraint = CONSTRAINT_NAME;

        IF actual_constraint IS DISTINCT FROM
           'ex_doctor_schedules_no_overlap' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 03] Overlapping schedule rejected';
    END;

    -- TEST 04: Non-doctor staff association.
    BEGIN
        INSERT INTO clinic.doctors
            (user_id, specialty_id, license_number)
        VALUES
            (admin_user, specialty, 'TEST-INVALID');

        RAISE EXCEPTION '[FAIL 04] Admin doctor profile accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Doctor profile requires a doctor-role account' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 04] Non-doctor association rejected';
    END;

    -- TEST 05: Direct role escalation.
    BEGIN
        UPDATE iam.users
        SET role_id = admin_role
        WHERE user_id = receptionist_user;

        RAISE EXCEPTION '[FAIL 05] Role escalation accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Direct user role reassignment is prohibited' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 05] Direct role escalation rejected';
    END;

    -- TEST 06: Fixed role identity modification.
    BEGIN
        UPDATE iam.roles
        SET name = 'admin'
        WHERE role_id = doctor_role;

        RAISE EXCEPTION '[FAIL 06] Role modification accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'System role identity cannot be modified' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 06] System role modification rejected';
    END;

    -- TEST 07: Valid appointment.
    INSERT INTO clinic.appointments
        (patient_id, doctor_id, created_by, scheduled_at)
    VALUES
        (patient_one, doctor_one,
         receptionist_user, test_slot)
    RETURNING appointment_id INTO appointment_one;

    passed := passed + 1;
    RAISE NOTICE '[PASS 07] Valid appointment accepted';

    -- TEST 08: Doctor double-booking.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_one,
             receptionist_user, test_slot);

        RAISE EXCEPTION '[FAIL 08] Doctor double-booking accepted';
    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS
            actual_constraint = CONSTRAINT_NAME;

        IF actual_constraint IS DISTINCT FROM
           'uq_appointments_doctor_slot' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 08] Doctor double-booking rejected';
    END;

    -- TEST 09: Patient double-booking.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_one, doctor_two,
             receptionist_user, test_slot);

        RAISE EXCEPTION '[FAIL 09] Patient double-booking accepted';
    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS
            actual_constraint = CONSTRAINT_NAME;

        IF actual_constraint IS DISTINCT FROM
           'uq_appointments_patient_slot' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 09] Patient double-booking rejected';
    END;

    -- TEST 10: Invalid initial appointment status.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by,
             scheduled_at, status_id)
        VALUES
            (patient_two, doctor_two, receptionist_user,
             test_slot, 4);

        RAISE EXCEPTION '[FAIL 10] Invalid initial status accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'New appointments must have scheduled status' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 10] Invalid initial status rejected';
    END;

    -- TEST 11: Appointment outside working hours.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two, receptionist_user,
             test_slot + INTERVAL '5 hours');

        RAISE EXCEPTION '[FAIL 11] Outside-hours booking accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Appointment is outside doctor availability' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 11] Outside-hours booking rejected';
    END;

    -- TEST 12: Misaligned appointment time.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two, receptionist_user,
             test_slot + INTERVAL '15 minutes');

        RAISE EXCEPTION '[FAIL 12] Misaligned slot accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_constraint = CONSTRAINT_NAME;

        IF actual_constraint IS DISTINCT FROM
           'ck_appointments_slot_alignment' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 12] Misaligned slot rejected';
    END;

    -- TEST 13: Infinite timestamp.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two,
             receptionist_user, 'infinity');

        RAISE EXCEPTION '[FAIL 13] Infinite timestamp accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Appointment requires a finite scheduled timestamp' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 13] Infinite timestamp rejected';
    END;

    -- TEST 14: Inactive doctor profile.
    BEGIN
        UPDATE clinic.doctors
        SET is_active = false
        WHERE doctor_id = doctor_two;

        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two,
             receptionist_user, test_slot);

        RAISE EXCEPTION '[FAIL 14] Inactive doctor accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Doctor is not eligible for appointment booking' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 14] Inactive doctor rejected';
    END;

    -- TEST 15: Inactive doctor staff account.
    BEGIN
        UPDATE iam.users
        SET is_active = false
        WHERE user_id = doctor_user_two;

        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two,
             receptionist_user, test_slot);

        RAISE EXCEPTION '[FAIL 15] Inactive staff account accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Doctor is not eligible for appointment booking' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 15] Inactive staff account rejected';
    END;

    -- TEST 16: Soft-deleted patient.
    BEGIN
        UPDATE clinic.patients
        SET deleted_at = CURRENT_TIMESTAMP
        WHERE patient_id = patient_two;

        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two,
             receptionist_user, test_slot);

        RAISE EXCEPTION '[FAIL 16] Deleted patient accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Patient is not eligible for appointment booking' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 16] Soft-deleted patient rejected';
    END;

    -- TEST 17: Invalid creator role.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two, admin_user, test_slot);

        RAISE EXCEPTION '[FAIL 17] Invalid creator accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Appointment creator is not eligible' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 17] Invalid creator role rejected';
    END;

    -- TEST 18: Inactive receptionist account.
    BEGIN
        UPDATE iam.users
        SET is_active = false
        WHERE user_id = receptionist_user;

        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two,
             receptionist_user, test_slot);

        RAISE EXCEPTION '[FAIL 18] Inactive creator accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Appointment creator is not eligible' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 18] Inactive creator rejected';
    END;

    -- TEST 19: Creator immutability.
    BEGIN
        UPDATE clinic.appointments
        SET created_by = admin_user
        WHERE appointment_id = appointment_one;

        RAISE EXCEPTION '[FAIL 19] Creator modification accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Appointment creator cannot be modified' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 19] Creator modification rejected';
    END;

    -- TEST 20: Valid rescheduling.
    UPDATE clinic.appointments
    SET scheduled_at = test_slot + INTERVAL '30 minutes'
    WHERE appointment_id = appointment_one;

    IF NOT FOUND THEN
    RAISE EXCEPTION '[FAIL 20] Appointment not updated';
    END IF;

    passed := passed + 1;
    RAISE NOTICE '[PASS 20] Valid rescheduling accepted';

    -- TEST 21: Last valid appointment within working hours.
    INSERT INTO clinic.appointments
        (patient_id, doctor_id, created_by, scheduled_at)
    VALUES
        (patient_two, doctor_two, receptionist_user,
         test_slot + INTERVAL '2 hours 30 minutes');

    passed := passed + 1;
    RAISE NOTICE '[PASS 21] Last valid working-hours slot accepted';

    -- TEST 22: Appointment exceeding available duration.
    BEGIN
        UPDATE clinic.doctor_schedules
        SET end_time = '11:45'
        WHERE doctor_id = doctor_two
          AND day_of_week = 1;

        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_one, doctor_two, receptionist_user,
             test_slot + INTERVAL '2 hours 30 minutes');

        RAISE EXCEPTION '[FAIL 22] Incomplete availability accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Appointment is outside doctor availability' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 22] Incomplete availability rejected';
    END;

    -- TEST 23: Unavailable doctor schedule.
    BEGIN
        UPDATE clinic.doctor_schedules
        SET is_available = false
        WHERE doctor_id = doctor_two;

        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two,
             receptionist_user, test_slot);

        RAISE EXCEPTION '[FAIL 23] Unavailable schedule accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Appointment is outside doctor availability' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 23] Unavailable schedule rejected';
    END;

    -- TEST 24: Negative infinite timestamp.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two,
             receptionist_user, '-infinity');

        RAISE EXCEPTION '[FAIL 24] Negative infinity accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Appointment requires a finite scheduled timestamp' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 24] Negative infinity rejected';
    END;

    -- TEST 25: Null appointment timestamp.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two,
             receptionist_user, NULL);

        RAISE EXCEPTION '[FAIL 25] Null timestamp accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Appointment requires a finite scheduled timestamp' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 25] Null timestamp rejected';
    END;

    -- TEST 26: Nonzero appointment seconds.
    BEGIN
        INSERT INTO clinic.appointments
            (patient_id, doctor_id, created_by, scheduled_at)
        VALUES
            (patient_two, doctor_two, receptionist_user,
             test_slot + INTERVAL '1 second');

        RAISE EXCEPTION '[FAIL 26] Nonzero seconds accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_constraint = CONSTRAINT_NAME;

        IF actual_constraint IS DISTINCT FROM
           'ck_appointments_slot_alignment' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 26] Nonzero seconds rejected';
    END;

    -- TEST 27: Rescheduling a cancelled appointment.
    BEGIN
        UPDATE clinic.appointments
        SET status_id = 5
        WHERE appointment_id = appointment_one;

        UPDATE clinic.appointments
        SET scheduled_at = test_slot + INTERVAL '1 hour'
        WHERE appointment_id = appointment_one;

        RAISE EXCEPTION '[FAIL 27] Cancelled rescheduling accepted';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS
            actual_message = MESSAGE_TEXT;

        IF actual_message IS DISTINCT FROM
           'Only scheduled appointments may be rescheduled' THEN
            RAISE;
        END IF;

        passed := passed + 1;
        RAISE NOTICE '[PASS 27] Cancelled rescheduling rejected';
    END;

    -- TEST 28: Reuse of a cancelled appointment slot.
    UPDATE clinic.appointments
    SET status_id = 5
    WHERE appointment_id = appointment_one;

    INSERT INTO clinic.appointments
        (patient_id, doctor_id, created_by, scheduled_at)
    VALUES
        (patient_one, doctor_one, receptionist_user,
         test_slot + INTERVAL '30 minutes');

    passed := passed + 1;
    RAISE NOTICE '[PASS 28] Cancelled slot successfully reused';
    RAISE NOTICE '----------------------------------------';
    RAISE NOTICE 'CLINIC INTEGRITY TESTS PASSED: %/28', passed;
    RAISE NOTICE '----------------------------------------';

    IF passed <> 28 THEN
        RAISE EXCEPTION 'Acceptance test count mismatch';
    END IF;
END;
$test$;

ROLLBACK;

-- Confirm that synthetic records were removed.
SELECT
    (SELECT COUNT(*) FROM iam.roles) AS roles,
    (SELECT COUNT(*) FROM iam.users) AS users,
    (SELECT COUNT(*) FROM clinic.specialties) AS specialties,
    (SELECT COUNT(*) FROM clinic.doctors) AS doctors,
    (SELECT COUNT(*) FROM clinic.patients) AS patients,
    (SELECT COUNT(*) FROM clinic.doctor_schedules) AS schedules,
    (SELECT COUNT(*) FROM clinic.appointments) AS appointments,
    (SELECT COUNT(*) FROM clinic.appointment_statuses) AS statuses;
