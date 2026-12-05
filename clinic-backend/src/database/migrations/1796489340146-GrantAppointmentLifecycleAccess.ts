import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantAppointmentLifecycleAccess1796489340146 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.reschedule_appointment(
        p_actor_id integer,
        p_appointment_id integer,
        p_scheduled_at timestamptz
      )
      RETURNS timestamptz
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_status smallint;
        v_scheduled_at timestamptz;
      BEGIN
        PERFORM clinic_api.require_receptionist(
          p_actor_id
        );

        SELECT a.status_id
        INTO v_status
        FROM clinic.appointments AS a
        WHERE a.appointment_id = p_appointment_id
        FOR UPDATE OF a;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Appointment not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_status <> 1 THEN
          RAISE EXCEPTION 'Only scheduled appointments can be rescheduled'
            USING ERRCODE = '55000';
        END IF;

        IF p_scheduled_at IS NULL
          OR NOT isfinite(p_scheduled_at)
          OR p_scheduled_at <= clock_timestamp()
        THEN
          RAISE EXCEPTION 'Invalid appointment schedule'
            USING ERRCODE = '23514';
        END IF;

        UPDATE clinic.appointments AS a
        SET
          scheduled_at = p_scheduled_at,
          updated_at = now()
        WHERE a.appointment_id = p_appointment_id
        RETURNING a.scheduled_at
        INTO v_scheduled_at;

        RETURN v_scheduled_at;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.transition_appointment(
        p_actor_id integer,
        p_appointment_id integer,
        p_action text
      )
      RETURNS smallint
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_role text;
        v_status smallint;
        v_target_status smallint;
        v_doctor_id integer;
        v_scheduled_at timestamptz;
      BEGIN
        IF p_action IS NULL OR p_action NOT IN (
          'check-in',
          'cancel',
          'start',
          'no-show',
          'complete'
        ) THEN
          RAISE EXCEPTION 'Invalid appointment action'
            USING ERRCODE = '22023';
        END IF;

        SELECT r.name::text
        INTO v_role
        FROM iam.users AS u
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE u.user_id = p_actor_id
          AND u.is_active = true
        FOR SHARE OF u;

        IF v_role IS NULL THEN
          RAISE EXCEPTION 'Inactive or invalid account'
            USING ERRCODE = '42501';
        END IF;

        IF p_action IN ('check-in', 'cancel')
          AND v_role <> 'receptionist'
        THEN
          RAISE EXCEPTION 'Receptionist access required'
            USING ERRCODE = '42501';
        END IF;

        IF p_action IN ('start', 'no-show', 'complete')
          AND v_role <> 'doctor'
        THEN
          RAISE EXCEPTION 'Doctor access required'
            USING ERRCODE = '42501';
        END IF;

        SELECT
          a.status_id,
          a.doctor_id,
          a.scheduled_at
        INTO
          v_status,
          v_doctor_id,
          v_scheduled_at
        FROM clinic.appointments AS a
        WHERE a.appointment_id = p_appointment_id
        FOR UPDATE OF a;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Appointment not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_role = 'doctor' THEN
          PERFORM d.doctor_id
          FROM clinic.doctors AS d
          WHERE d.doctor_id = v_doctor_id
            AND d.user_id = p_actor_id
            AND d.is_active = true
          FOR SHARE OF d;

          IF NOT FOUND THEN
            RAISE EXCEPTION 'Appointment not found'
              USING ERRCODE = 'P0002';
          END IF;
        END IF;

        CASE p_action
          WHEN 'check-in' THEN
            IF v_status <> 1 THEN
              RAISE EXCEPTION 'Invalid check-in status'
                USING ERRCODE = '55000';
            END IF;

            v_target_status := 2;

          WHEN 'cancel' THEN
            IF v_status NOT IN (1, 2) THEN
              RAISE EXCEPTION 'Appointment cannot be cancelled'
                USING ERRCODE = '55000';
            END IF;

            v_target_status := 5;

          WHEN 'start' THEN
            IF v_status <> 2 THEN
              RAISE EXCEPTION 'Patient must check in first'
                USING ERRCODE = '55000';
            END IF;

            v_target_status := 3;

          WHEN 'no-show' THEN
            IF v_status <> 1 THEN
              RAISE EXCEPTION 'Invalid no-show status'
                USING ERRCODE = '55000';
            END IF;

            IF clock_timestamp() <
              v_scheduled_at + INTERVAL '30 minutes'
            THEN
              RAISE EXCEPTION 'Appointment slot has not elapsed'
                USING ERRCODE = '55000';
            END IF;

            v_target_status := 6;

          WHEN 'complete' THEN
            IF v_status <> 3 THEN
              RAISE EXCEPTION 'Consultation is not in progress'
                USING ERRCODE = '55000';
            END IF;

            IF NOT EXISTS (
              SELECT 1
              FROM clinical.medical_records AS m
              WHERE m.appointment_id = p_appointment_id
                AND m.author_doctor_id = v_doctor_id
                AND m.finalized_at IS NOT NULL
                AND m.deleted_at IS NULL
            ) THEN
              RAISE EXCEPTION 'Finalized medical record required'
                USING ERRCODE = '55000';
            END IF;

            v_target_status := 4;
        END CASE;

        UPDATE clinic.appointments AS a
        SET
          status_id = v_target_status,
          updated_at = now()
        WHERE a.appointment_id = p_appointment_id;

        RETURN v_target_status;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.reschedule_appointment(
          integer,integer,timestamptz
        ),
        clinic_api.transition_appointment(
          integer,integer,text
        )
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.reschedule_appointment(
          integer,integer,timestamptz
        ),
        clinic_api.transition_appointment(
          integer,integer,text
        )
      TO clinic_ops_runtime
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP FUNCTION
        clinic_api.transition_appointment(
          integer,integer,text
        ),
        clinic_api.reschedule_appointment(
          integer,integer,timestamptz
        )
    `);
  }
}
