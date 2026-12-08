import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuditSchema1796575000000 implements MigrationInterface {
  name = 'CreateAuditSchema1796575000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE audit.audit_logs (
        audit_log_id bigint
          GENERATED ALWAYS AS IDENTITY
          PRIMARY KEY,

        actor_user_id integer NULL,

        event_type varchar(80) NOT NULL,

        outcome varchar(20) NOT NULL,

        resource_type varchar(40) NULL,

        resource_id varchar(64) NULL,

        occurred_at timestamptz NOT NULL
          DEFAULT clock_timestamp(),

        CONSTRAINT fk_audit_logs_actor
          FOREIGN KEY (actor_user_id)
          REFERENCES iam.users(user_id)
          ON DELETE RESTRICT,

        CONSTRAINT ck_audit_logs_event_type
          CHECK (
            event_type IN (
              'auth.login.succeeded',
              'auth.login.failed',
              'security.authorization.denied',
              'patient.registered',
              'patient.updated',
              'appointment.booked',
              'appointment.rescheduled',
              'appointment.status.changed',
              'medical_record.created',
              'medical_record.updated',
              'medical_record.finalized',
              'prescription.created',
              'prescription.updated',
              'prescription.deleted',
              'document.preview.generated',
              'document.signed',
              'document.downloaded',
              'analytics.accessed',
              'audit.accessed'
            )
          ),

        CONSTRAINT ck_audit_logs_outcome
          CHECK (
            outcome IN (
              'success',
              'failure',
              'denied'
            )
          ),

        CONSTRAINT ck_audit_logs_resource_type
          CHECK (
            resource_type IS NULL
            OR resource_type IN (
              'user',
              'patient',
              'appointment',
              'medical_record',
              'prescription',
              'document',
              'analytics',
              'audit'
            )
          ),

        CONSTRAINT ck_audit_logs_resource_identity
          CHECK (
            resource_id IS NULL
            OR (
              resource_type IS NOT NULL
              AND (
                resource_id ~ '^[1-9][0-9]{0,18}$'
                OR resource_id ~
                  '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              )
            )
          ),

        CONSTRAINT ck_audit_logs_timestamp
          CHECK (isfinite(occurred_at))
      )
    `);

    await queryRunner.query(`
      CREATE TABLE audit.appointment_status_history (
        history_id bigint
          GENERATED ALWAYS AS IDENTITY
          PRIMARY KEY,

        appointment_id integer NOT NULL,

        previous_status_id smallint NULL,

        new_status_id smallint NOT NULL,

        actor_user_id integer NOT NULL,

        changed_at timestamptz NOT NULL
          DEFAULT clock_timestamp(),

        CONSTRAINT fk_status_history_appointment
          FOREIGN KEY (appointment_id)
          REFERENCES clinic.appointments(appointment_id)
          ON DELETE RESTRICT,

        CONSTRAINT fk_status_history_previous_status
          FOREIGN KEY (previous_status_id)
          REFERENCES clinic.appointment_statuses(status_id)
          ON DELETE RESTRICT,

        CONSTRAINT fk_status_history_new_status
          FOREIGN KEY (new_status_id)
          REFERENCES clinic.appointment_statuses(status_id)
          ON DELETE RESTRICT,

        CONSTRAINT fk_status_history_actor
          FOREIGN KEY (actor_user_id)
          REFERENCES iam.users(user_id)
          ON DELETE RESTRICT,

        CONSTRAINT ck_status_history_transition
          CHECK (
            (
              previous_status_id IS NULL
              AND new_status_id = 1
            )
            OR (
              previous_status_id IS NOT NULL
              AND (
                (
                  previous_status_id = 1
                  AND new_status_id IN (2, 5, 6)
                )
                OR (
                  previous_status_id = 2
                  AND new_status_id IN (3, 5)
                )
                OR (
                  previous_status_id = 3
                  AND new_status_id = 4
                )
              )
            )
          ),

        CONSTRAINT ck_status_history_timestamp
          CHECK (isfinite(changed_at))
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_audit_logs_occurred_at
      ON audit.audit_logs (
        occurred_at DESC,
        audit_log_id DESC
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_audit_logs_actor
      ON audit.audit_logs (
        actor_user_id,
        occurred_at DESC
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_audit_logs_event
      ON audit.audit_logs (
        event_type,
        occurred_at DESC
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_status_history_appointment
      ON audit.appointment_status_history (
        appointment_id,
        history_id
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_status_history_initial
      ON audit.appointment_status_history (
        appointment_id
      )
      WHERE previous_status_id IS NULL
    `);

    await queryRunner.query(`
      CREATE FUNCTION audit.reject_record_mutation()
      RETURNS trigger
      LANGUAGE plpgsql
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        RAISE EXCEPTION 'Audit records are append-only'
          USING ERRCODE = '23514';

        RETURN NULL;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_audit_logs_append_only
      BEFORE UPDATE OR DELETE
      ON audit.audit_logs
      FOR EACH ROW
      EXECUTE FUNCTION audit.reject_record_mutation()
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_audit_logs_no_truncate
      BEFORE TRUNCATE
      ON audit.audit_logs
      FOR EACH STATEMENT
      EXECUTE FUNCTION audit.reject_record_mutation()
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_status_history_append_only
      BEFORE UPDATE OR DELETE
      ON audit.appointment_status_history
      FOR EACH ROW
      EXECUTE FUNCTION audit.reject_record_mutation()
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_status_history_no_truncate
      BEFORE TRUNCATE
      ON audit.appointment_status_history
      FOR EACH STATEMENT
      EXECUTE FUNCTION audit.reject_record_mutation()
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        audit.reject_record_mutation()
      FROM PUBLIC
    `);

    await queryRunner.query(`
      REVOKE ALL ON
        audit.audit_logs,
        audit.appointment_status_history
      FROM PUBLIC
    `);

    await queryRunner.query(`
      REVOKE ALL ON ALL SEQUENCES
      IN SCHEMA audit
      FROM PUBLIC
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $block$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM audit.audit_logs
        ) OR EXISTS (
          SELECT 1
          FROM audit.appointment_status_history
        ) THEN
          RAISE EXCEPTION
            'Refusing to drop audit tables containing historical evidence';
        END IF;
      END;
      $block$
    `);

    await queryRunner.query(`
      DROP TABLE audit.appointment_status_history
    `);

    await queryRunner.query(`
      DROP TABLE audit.audit_logs
    `);

    await queryRunner.query(`
      DROP FUNCTION audit.reject_record_mutation()
    `);
  }
}
