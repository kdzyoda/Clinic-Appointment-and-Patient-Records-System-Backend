import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantMedicalRecordOperations1796491598918 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.require_doctor(
        p_actor_id integer
      )
      RETURNS integer
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
      BEGIN
        SELECT d.doctor_id
        INTO v_doctor_id
        FROM clinic.doctors AS d
        JOIN iam.users AS u
          ON u.user_id = d.user_id
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE u.user_id = p_actor_id
          AND r.name = 'doctor'
          AND u.is_active = true
          AND d.is_active = true
        FOR SHARE OF u,d;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Active doctor required'
            USING ERRCODE = '42501';
        END IF;

        RETURN v_doctor_id;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.validate_clinical_cipher(
        p_value text
      )
      RETURNS void
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        IF p_value IS NOT NULL AND
          p_value !~ '^v1:[0-9a-f]{24}:[0-9a-f]{32}:([0-9a-f]{2})+$'
        THEN
          RAISE EXCEPTION 'Invalid encrypted clinical value'
            USING ERRCODE = '23514';
        END IF;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.create_medical_record(
        p_actor_id integer,
        p_appointment_id integer,
        p_diagnosis text,
        p_treatment text,
        p_notes text
      )
      RETURNS integer
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
        v_status smallint;
        v_record_id integer;
      BEGIN
        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        SELECT a.status_id
        INTO v_status
        FROM clinic.appointments AS a
        WHERE a.appointment_id = p_appointment_id
          AND a.doctor_id = v_doctor_id
        FOR UPDATE OF a;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Appointment not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_status <> 3 THEN
          RAISE EXCEPTION 'Consultation must be in progress'
            USING ERRCODE = '55000';
        END IF;

        PERFORM clinic_api.validate_clinical_cipher(
          p_diagnosis
        );

        PERFORM clinic_api.validate_clinical_cipher(
          p_treatment
        );

        PERFORM clinic_api.validate_clinical_cipher(
          p_notes
        );

        INSERT INTO clinical.medical_records (
          appointment_id,
          author_doctor_id,
          diagnosis,
          treatment,
          notes
        )
        VALUES (
          p_appointment_id,
          v_doctor_id,
          p_diagnosis,
          p_treatment,
          p_notes
        )
        RETURNING medical_record_id
          INTO v_record_id;

        RETURN v_record_id;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.get_medical_record(
        p_actor_id integer,
        p_appointment_id integer
      )
      RETURNS TABLE (
        medical_record_id integer,
        appointment_id integer,
        author_doctor_id integer,
        diagnosis text,
        treatment text,
        notes text,
        finalized_at timestamptz,
        created_at timestamptz,
        updated_at timestamptz
      )
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
      BEGIN
        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        RETURN QUERY
          SELECT
            m.medical_record_id,
            m.appointment_id,
            m.author_doctor_id,
            m.diagnosis,
            m.treatment,
            m.notes,
            m.finalized_at,
            m.created_at,
            m.updated_at
          FROM clinical.medical_records AS m
          JOIN clinic.appointments AS a
            ON a.appointment_id = m.appointment_id
          WHERE m.appointment_id = p_appointment_id
            AND m.author_doctor_id = v_doctor_id
            AND a.doctor_id = v_doctor_id
            AND m.deleted_at IS NULL;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.update_medical_record(
        p_actor_id integer,
        p_record_id integer,
        p_diagnosis text,
        p_treatment text,
        p_notes text,
        p_set_diagnosis boolean,
        p_set_treatment boolean,
        p_set_notes boolean
      )
      RETURNS boolean
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
        v_finalized_at timestamptz;
      BEGIN
        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        SELECT m.finalized_at
        INTO v_finalized_at
        FROM clinical.medical_records AS m
        WHERE m.medical_record_id = p_record_id
          AND m.author_doctor_id = v_doctor_id
          AND m.deleted_at IS NULL
        FOR UPDATE OF m;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Medical record not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_finalized_at IS NOT NULL THEN
          RAISE EXCEPTION 'Finalized record cannot be changed'
            USING ERRCODE = '55000';
        END IF;

        IF p_set_diagnosis IS NULL
          OR p_set_treatment IS NULL
          OR p_set_notes IS NULL
          OR NOT (
            p_set_diagnosis
            OR p_set_treatment
            OR p_set_notes
          )
        THEN
          RAISE EXCEPTION 'No clinical fields supplied'
            USING ERRCODE = '22023';
        END IF;

        PERFORM clinic_api.validate_clinical_cipher(
          p_diagnosis
        );

        PERFORM clinic_api.validate_clinical_cipher(
          p_treatment
        );

        PERFORM clinic_api.validate_clinical_cipher(
          p_notes
        );

        UPDATE clinical.medical_records AS m
        SET
          diagnosis = CASE
            WHEN p_set_diagnosis THEN p_diagnosis
            ELSE m.diagnosis
          END,
          treatment = CASE
            WHEN p_set_treatment THEN p_treatment
            ELSE m.treatment
          END,
          notes = CASE
            WHEN p_set_notes THEN p_notes
            ELSE m.notes
          END,
          updated_at = now()
        WHERE m.medical_record_id = p_record_id;

        RETURN FOUND;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.finalize_medical_record(
        p_actor_id integer,
        p_record_id integer
      )
      RETURNS timestamptz
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
        v_diagnosis text;
        v_finalized_at timestamptz;
      BEGIN
        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        SELECT
          m.diagnosis,
          m.finalized_at
        INTO
          v_diagnosis,
          v_finalized_at
        FROM clinical.medical_records AS m
        WHERE m.medical_record_id = p_record_id
          AND m.author_doctor_id = v_doctor_id
          AND m.deleted_at IS NULL
        FOR UPDATE OF m;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Medical record not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_finalized_at IS NOT NULL THEN
          RAISE EXCEPTION 'Medical record already finalized'
            USING ERRCODE = '55000';
        END IF;

        IF v_diagnosis IS NULL
          OR btrim(v_diagnosis) = ''
        THEN
          RAISE EXCEPTION 'Diagnosis required'
            USING ERRCODE = '55000';
        END IF;

        PERFORM clinic_api.validate_clinical_cipher(
          v_diagnosis
        );

        UPDATE clinical.medical_records AS m
        SET
          finalized_at = clock_timestamp(),
          updated_at = now()
        WHERE m.medical_record_id = p_record_id
        RETURNING m.finalized_at
        INTO v_finalized_at;

        RETURN v_finalized_at;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.require_doctor(integer),
        clinic_api.validate_clinical_cipher(text),
        clinic_api.create_medical_record(
          integer,integer,text,text,text
        ),
        clinic_api.get_medical_record(integer,integer),
        clinic_api.update_medical_record(
          integer,integer,text,text,text,
          boolean,boolean,boolean
        ),
        clinic_api.finalize_medical_record(integer,integer)
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT USAGE ON SCHEMA clinic_api
      TO clinic_clinical_runtime
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.create_medical_record(
          integer,integer,text,text,text
        ),
        clinic_api.get_medical_record(integer,integer),
        clinic_api.update_medical_record(
          integer,integer,text,text,text,
          boolean,boolean,boolean
        ),
        clinic_api.finalize_medical_record(integer,integer)
      TO clinic_clinical_runtime
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP FUNCTION
        clinic_api.finalize_medical_record(integer,integer),
        clinic_api.update_medical_record(
          integer,integer,text,text,text,
          boolean,boolean,boolean
        ),
        clinic_api.get_medical_record(integer,integer),
        clinic_api.create_medical_record(
          integer,integer,text,text,text
        ),
        clinic_api.validate_clinical_cipher(text),
        clinic_api.require_doctor(integer)
    `);

    await queryRunner.query(`
      REVOKE USAGE ON SCHEMA clinic_api
      FROM clinic_clinical_runtime
    `);
  }
}
