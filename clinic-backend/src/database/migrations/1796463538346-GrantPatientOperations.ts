import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantPatientOperations1796463538346 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.require_receptionist(
        p_actor_id integer
      )
      RETURNS void
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        PERFORM u.user_id
        FROM iam.users AS u
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE u.user_id = p_actor_id
          AND u.is_active = true
          AND r.name = 'receptionist'
        FOR SHARE OF u;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Receptionist access required'
            USING ERRCODE = '42501';
        END IF;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.register_patient(
        p_actor_id integer,
        p_number text,
        p_first_name text,
        p_last_name text,
        p_dob date,
        p_gender text,
        p_phone text,
        p_address text
      )
      RETURNS integer
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_patient_id integer;
      BEGIN
        PERFORM clinic_api.require_receptionist(p_actor_id);

        IF p_dob IS NULL
          OR NOT isfinite(p_dob)
          OR p_dob > (now() AT TIME ZONE 'Asia/Manila')::date
          OR p_dob < DATE '1900-01-01'
        THEN
          RAISE EXCEPTION 'Invalid date of birth'
            USING ERRCODE = '23514';
        END IF;

        IF p_gender IS NULL
          OR length(btrim(p_gender)) NOT BETWEEN 1 AND 30
        THEN
          RAISE EXCEPTION 'Invalid gender value'
            USING ERRCODE = '23514';
        END IF;

        IF (
          p_phone IS NOT NULL AND
          p_phone !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:([0-9a-f]{2})+$'
        ) OR (
          p_address IS NOT NULL AND
          p_address !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:([0-9a-f]{2})+$'
        ) THEN
          RAISE EXCEPTION 'Invalid encrypted contact payload'
            USING ERRCODE = '23514';
        END IF;

        INSERT INTO clinic.patients (
          patient_number,
          first_name,
          last_name,
          date_of_birth,
          gender,
          phone,
          address
        )
        VALUES (
          p_number,
          btrim(p_first_name),
          btrim(p_last_name),
          p_dob,
          btrim(p_gender),
          p_phone,
          p_address
        )
        RETURNING patient_id INTO v_patient_id;

        RETURN v_patient_id;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.list_patients(
        p_actor_id integer,
        p_limit integer,
        p_offset integer
      )
      RETURNS TABLE (
        patient_id integer,
        patient_number text,
        first_name text,
        last_name text,
        date_of_birth text,
        gender text
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        PERFORM clinic_api.require_receptionist(p_actor_id);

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
            p.patient_id,
            p.patient_number::text,
            p.first_name::text,
            p.last_name::text,
            to_char(p.date_of_birth, 'YYYY-MM-DD'),
            p.gender::text
          FROM clinic.patients AS p
          WHERE p.deleted_at IS NULL
          ORDER BY p.patient_id DESC
          LIMIT p_limit
          OFFSET p_offset;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.get_patient(
        p_actor_id integer,
        p_patient_id integer
      )
      RETURNS TABLE (
        patient_id integer,
        patient_number text,
        first_name text,
        last_name text,
        date_of_birth text,
        gender text,
        phone text,
        address text
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        PERFORM clinic_api.require_receptionist(p_actor_id);

        RETURN QUERY
          SELECT
            p.patient_id,
            p.patient_number::text,
            p.first_name::text,
            p.last_name::text,
            to_char(p.date_of_birth, 'YYYY-MM-DD'),
            p.gender::text,
            p.phone,
            p.address
          FROM clinic.patients AS p
          WHERE p.patient_id = p_patient_id
            AND p.deleted_at IS NULL;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.update_patient(
        p_actor_id integer,
        p_patient_id integer,
        p_first_name text,
        p_last_name text,
        p_dob date,
        p_gender text,
        p_phone text,
        p_address text,
        p_set_phone boolean,
        p_set_address boolean
      )
      RETURNS boolean
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        PERFORM clinic_api.require_receptionist(p_actor_id);

        IF p_dob IS NOT NULL AND (
          NOT isfinite(p_dob)
          OR p_dob > (now() AT TIME ZONE 'Asia/Manila')::date
          OR p_dob < DATE '1900-01-01'
        ) THEN
          RAISE EXCEPTION 'Invalid date of birth'
            USING ERRCODE = '23514';
        END IF;

        IF p_gender IS NOT NULL
          AND length(btrim(p_gender)) NOT BETWEEN 1 AND 30
        THEN
          RAISE EXCEPTION 'Invalid gender value'
            USING ERRCODE = '23514';
        END IF;

        IF (
          p_set_phone AND p_phone IS NOT NULL AND
          p_phone !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:([0-9a-f]{2})+$'
        ) OR (
          p_set_address AND p_address IS NOT NULL AND
          p_address !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:([0-9a-f]{2})+$'
        ) THEN
          RAISE EXCEPTION 'Invalid encrypted contact payload'
            USING ERRCODE = '23514';
        END IF;

        UPDATE clinic.patients AS p
        SET
          first_name = COALESCE(btrim(p_first_name), p.first_name),
          last_name = COALESCE(btrim(p_last_name), p.last_name),
          date_of_birth = COALESCE(p_dob, p.date_of_birth),
          gender = COALESCE(btrim(p_gender), p.gender),
          phone = CASE WHEN p_set_phone THEN p_phone ELSE p.phone END,
          address = CASE WHEN p_set_address THEN p_address ELSE p.address END,
          updated_at = now()
        WHERE p.patient_id = p_patient_id
          AND p.deleted_at IS NULL;

        RETURN FOUND;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.require_receptionist(integer),
        clinic_api.register_patient(integer,text,text,text,date,text,text,text),
        clinic_api.list_patients(integer,integer,integer),
        clinic_api.get_patient(integer,integer),
        clinic_api.update_patient(integer,integer,text,text,date,text,text,text,boolean,boolean)
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.register_patient(integer,text,text,text,date,text,text,text),
        clinic_api.list_patients(integer,integer,integer),
        clinic_api.get_patient(integer,integer),
        clinic_api.update_patient(integer,integer,text,text,date,text,text,text,boolean,boolean)
      TO clinic_ops_runtime
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP FUNCTION
        clinic_api.update_patient(integer,integer,text,text,date,text,text,text,boolean,boolean),
        clinic_api.get_patient(integer,integer),
        clinic_api.list_patients(integer,integer,integer),
        clinic_api.register_patient(integer,text,text,text,date,text,text,text)
    `);

    await queryRunner.query(`
      DROP FUNCTION clinic_api.require_receptionist(integer)
    `);
  }
}
