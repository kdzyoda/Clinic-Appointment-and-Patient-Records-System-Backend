import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforceAppointmentStatusTransitions1796456993398 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic.validate_appointment_status_transition()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        -- Ignore updates that do not change appointment status.
        IF NEW.status_id IS NOT DISTINCT FROM OLD.status_id THEN
          RETURN NEW;
        END IF;

        -- Coordinate status transitions with clinical transactions.
        IF current_setting('transaction_isolation')
           <> 'read committed' THEN
          RAISE EXCEPTION
            'Appointment status transitions require read committed isolation'
            USING ERRCODE = '23514';
        END IF;

        -- Reject null appointment statuses.
        IF NEW.status_id IS NULL THEN
          RAISE EXCEPTION
            'Appointment status cannot be null'
            USING ERRCODE = '23514';
        END IF;

        -- Completed, cancelled and no-show are terminal states.
        IF OLD.status_id IN (4, 5, 6) THEN
          RAISE EXCEPTION
            'Terminal appointment status cannot be changed'
            USING ERRCODE = '23514';
        END IF;

        -- Scheduled -> Checked in, Cancelled, No show.
        IF OLD.status_id = 1
           AND NEW.status_id IN (2, 5, 6) THEN
          RETURN NEW;
        END IF;

        -- Checked in -> In progress, Cancelled.
        IF OLD.status_id = 2
           AND NEW.status_id IN (3, 5) THEN
          RETURN NEW;
        END IF;

        -- In progress -> Completed.
        IF OLD.status_id = 3
           AND NEW.status_id = 4 THEN

          IF NOT EXISTS (
            SELECT 1
            FROM clinical.medical_records AS m
            WHERE m.appointment_id = OLD.appointment_id
              AND m.author_doctor_id = OLD.doctor_id
              AND m.finalized_at IS NOT NULL
              AND m.deleted_at IS NULL
          ) THEN
            RAISE EXCEPTION
              'Appointment completion requires a finalized medical record'
              USING ERRCODE = '23514';
          END IF;

          RETURN NEW;
        END IF;

        -- Reject every transition not explicitly permitted.
        RAISE EXCEPTION
          'Invalid appointment status transition'
          USING ERRCODE = '23514';
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic.validate_appointment_status_transition()
      FROM PUBLIC
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_appointments_validate_status_transition
      BEFORE UPDATE ON clinic.appointments
      FOR EACH ROW
      EXECUTE FUNCTION
        clinic.validate_appointment_status_transition()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER
        trg_appointments_validate_status_transition
      ON clinic.appointments
    `);

    await queryRunner.query(`
      DROP FUNCTION
        clinic.validate_appointment_status_transition()
      RESTRICT
    `);
  }
}
