import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantAppointmentOperations1796464086053 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.book_appointment(
        p_actor_id integer,
        p_patient_id integer,
        p_doctor_id integer,
        p_scheduled_at timestamptz,
        p_reason text
      )
      RETURNS integer
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_appointment_id integer;
      BEGIN
        PERFORM clinic_api.require_receptionist(
          p_actor_id
        );

        IF p_scheduled_at IS NULL
          OR NOT isfinite(p_scheduled_at)
          OR p_scheduled_at <= clock_timestamp()
        THEN
          RAISE EXCEPTION 'Appointment must be scheduled in the future'
            USING ERRCODE = '23514';
        END IF;

        IF p_reason IS NOT NULL AND
          p_reason !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:([0-9a-f]{2})+$'
        THEN
          RAISE EXCEPTION 'Invalid encrypted appointment reason'
            USING ERRCODE = '23514';
        END IF;

        INSERT INTO clinic.appointments (
          patient_id,
          doctor_id,
          status_id,
          created_by,
          scheduled_at,
          reason
        )
        VALUES (
          p_patient_id,
          p_doctor_id,
          1,
          p_actor_id,
          p_scheduled_at,
          p_reason
        )
        RETURNING appointment_id
          INTO v_appointment_id;

        RETURN v_appointment_id;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.list_appointments(
        p_actor_id integer,
        p_limit integer,
        p_offset integer
      )
      RETURNS TABLE (
        appointment_id integer,
        patient_id integer,
        patient_number text,
        patient_first_name text,
        patient_last_name text,
        doctor_id integer,
        doctor_first_name text,
        doctor_last_name text,
        scheduled_at timestamptz,
        status_id smallint,
        status_code text,
        status_name text
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_role text;
        v_doctor_id integer;
      BEGIN
        SELECT r.name::text
        INTO v_role
        FROM iam.users AS u
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE u.user_id = p_actor_id
          AND u.is_active = true
        FOR SHARE OF u;

        IF v_role IS NULL OR
          v_role NOT IN ('doctor', 'receptionist')
        THEN
          RAISE EXCEPTION 'Appointment access denied'
            USING ERRCODE = '42501';
        END IF;

        IF v_role = 'doctor' THEN
          SELECT d.doctor_id
          INTO v_doctor_id
          FROM clinic.doctors AS d
          WHERE d.user_id = p_actor_id
            AND d.is_active = true
          FOR SHARE OF d;

          IF v_doctor_id IS NULL THEN
            RAISE EXCEPTION 'Active doctor profile required'
              USING ERRCODE = '42501';
          END IF;
        END IF;

        IF p_limit IS NULL
          OR p_offset IS NULL
          OR p_limit NOT BETWEEN 1 AND 100
          OR p_offset NOT BETWEEN 0 AND 100000
        THEN
          RAISE EXCEPTION 'Invalid pagination'
            USING ERRCODE = '22023';
        END IF;

        RETURN QUERY
          SELECT
            a.appointment_id,
            a.patient_id,
            p.patient_number::text,
            p.first_name::text,
            p.last_name::text,
            a.doctor_id,
            du.first_name::text,
            du.last_name::text,
            a.scheduled_at,
            a.status_id,
            ast.code::text,
            ast.name::text
          FROM clinic.appointments AS a
          JOIN clinic.patients AS p
            ON p.patient_id = a.patient_id
          JOIN clinic.doctors AS d
            ON d.doctor_id = a.doctor_id
          JOIN iam.users AS du
            ON du.user_id = d.user_id
          JOIN clinic.appointment_statuses AS ast
            ON ast.status_id = a.status_id
          WHERE (
            v_role = 'receptionist'
            OR a.doctor_id = v_doctor_id
          )
          ORDER BY
            a.scheduled_at DESC,
            a.appointment_id DESC
          LIMIT p_limit
          OFFSET p_offset;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.book_appointment(
          integer,integer,integer,timestamptz,text
        ),
        clinic_api.list_appointments(
          integer,integer,integer
        )
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.book_appointment(
          integer,integer,integer,timestamptz,text
        ),
        clinic_api.list_appointments(
          integer,integer,integer
        )
      TO clinic_ops_runtime
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP FUNCTION
        clinic_api.list_appointments(
          integer,integer,integer
        ),
        clinic_api.book_appointment(
          integer,integer,integer,timestamptz,text
        )
    `);
  }
}
