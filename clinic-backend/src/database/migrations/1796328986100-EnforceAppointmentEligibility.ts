import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforceAppointmentEligibility1796328986100 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic.validate_appointment_eligibility()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        local_start timestamp without time zone;
        local_end timestamp without time zone;
        appointment_day smallint;
        patient_deleted_at timestamptz;
        doctor_active boolean;
        doctor_account_active boolean;
        creator_active boolean;
        creator_role text;
      BEGIN
        -- Reject null and non-finite appointment timestamps.
        IF NEW.scheduled_at IS NULL
           OR NOT pg_catalog.isfinite(NEW.scheduled_at) THEN
          RAISE EXCEPTION
            'Appointment requires a finite scheduled timestamp'
            USING ERRCODE = '23514';
        END IF;

        -- New appointments must begin in the scheduled state.
        IF TG_OP = 'INSERT' THEN
          IF NEW.status_id IS DISTINCT FROM 1 THEN
            RAISE EXCEPTION
              'New appointments must have scheduled status'
              USING ERRCODE = '23514';
          END IF;
        ELSE
          -- The original appointment creator is immutable.
          IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
            RAISE EXCEPTION
              'Appointment creator cannot be modified'
              USING ERRCODE = '23514';
          END IF;

          -- Recheck eligibility when booking details change.
          IF NEW.patient_id IS NOT DISTINCT FROM OLD.patient_id
             AND NEW.doctor_id IS NOT DISTINCT FROM OLD.doctor_id
             AND NEW.scheduled_at IS NOT DISTINCT FROM OLD.scheduled_at THEN
            RETURN NEW;
          END IF;

          -- Only scheduled appointments may be rescheduled.
          IF OLD.status_id IS DISTINCT FROM 1
             OR NEW.status_id IS DISTINCT FROM 1 THEN
            RAISE EXCEPTION
              'Only scheduled appointments may be rescheduled'
              USING ERRCODE = '23514';
          END IF;
        END IF;

        -- Verify that the patient is not soft-deleted.
        SELECT p.deleted_at
        INTO patient_deleted_at
        FROM clinic.patients AS p
        WHERE p.patient_id = NEW.patient_id
        FOR SHARE OF p;

        IF NOT FOUND OR patient_deleted_at IS NOT NULL THEN
          RAISE EXCEPTION
            'Patient is not eligible for appointment booking'
            USING ERRCODE = '23514';
        END IF;

        -- Verify both doctor profile and staff account.
        SELECT d.is_active, u.is_active
        INTO doctor_active, doctor_account_active
        FROM clinic.doctors AS d
        INNER JOIN iam.users AS u
          ON u.user_id = d.user_id
        WHERE d.doctor_id = NEW.doctor_id
        FOR SHARE OF d, u;

        IF doctor_active IS DISTINCT FROM true
           OR doctor_account_active IS DISTINCT FROM true THEN
          RAISE EXCEPTION
            'Doctor is not eligible for appointment booking'
            USING ERRCODE = '23514';
        END IF;

        -- Validate the creator of a new appointment.
        IF TG_OP = 'INSERT' THEN
          SELECT u.is_active, r.name
          INTO creator_active, creator_role
          FROM iam.users AS u
          INNER JOIN iam.roles AS r
            ON r.role_id = u.role_id
          WHERE u.user_id = NEW.created_by
          FOR SHARE OF u, r;

          IF creator_active IS DISTINCT FROM true
             OR creator_role IS DISTINCT FROM 'receptionist' THEN
            RAISE EXCEPTION
              'Appointment creator is not eligible'
              USING ERRCODE = '23514';
          END IF;
        END IF;

        -- Interpret appointment times in the clinic timezone.
        local_start :=
          NEW.scheduled_at AT TIME ZONE 'Asia/Manila';

        local_end :=
          local_start + INTERVAL '30 minutes';

        appointment_day :=
          EXTRACT(ISODOW FROM local_start)::smallint;

        -- Reject appointments crossing into another calendar day.
        IF local_end::date <> local_start::date THEN
          RAISE EXCEPTION
            'Appointment cannot cross the clinic calendar day'
            USING ERRCODE = '23514';
        END IF;

        -- Require the full appointment to fit an active schedule.
        PERFORM 1
        FROM clinic.doctor_schedules AS s
        WHERE s.doctor_id = NEW.doctor_id
          AND s.day_of_week = appointment_day
          AND s.is_available = true
          AND s.start_time <= local_start::time
          AND s.end_time >= local_end::time
        FOR SHARE OF s;

        IF NOT FOUND THEN
          RAISE EXCEPTION
            'Appointment is outside doctor availability'
            USING ERRCODE = '23514';
        END IF;

        RETURN NEW;
      END;
      $function$
    `);

    // Remove default public execution privileges.
    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic.validate_appointment_eligibility()
      FROM PUBLIC
    `);

    // Enforce eligibility for new and modified bookings.
    await queryRunner.query(`
      CREATE TRIGGER trg_appointments_validate_eligibility
      BEFORE INSERT OR UPDATE ON clinic.appointments
      FOR EACH ROW
      EXECUTE FUNCTION clinic.validate_appointment_eligibility()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER trg_appointments_validate_eligibility
      ON clinic.appointments
    `);

    await queryRunner.query(`
      DROP FUNCTION
        clinic.validate_appointment_eligibility()
      RESTRICT
    `);
  }
}
