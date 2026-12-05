import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantPrescriptionOperations1796492951926 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.require_prescription_record(
        p_actor_id integer,
        p_record_id integer
      )
      RETURNS void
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
          RAISE EXCEPTION 'Finalized record is immutable'
            USING ERRCODE = '55000';
        END IF;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.create_prescription(
        p_actor_id integer,
        p_record_id integer,
        p_medication_name text,
        p_dosage text,
        p_frequency text,
        p_duration text,
        p_instructions text
      )
      RETURNS integer
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_prescription_id integer;
      BEGIN
        PERFORM clinic_api.require_prescription_record(
          p_actor_id, p_record_id
        );

        IF p_medication_name IS NULL
          OR p_dosage IS NULL
          OR p_frequency IS NULL
          OR p_duration IS NULL
        THEN
          RAISE EXCEPTION 'Required prescription fields missing'
            USING ERRCODE = '22023';
        END IF;

        PERFORM clinic_api.validate_clinical_cipher(p_medication_name);
        PERFORM clinic_api.validate_clinical_cipher(p_dosage);
        PERFORM clinic_api.validate_clinical_cipher(p_frequency);
        PERFORM clinic_api.validate_clinical_cipher(p_duration);
        PERFORM clinic_api.validate_clinical_cipher(p_instructions);

        INSERT INTO clinical.prescriptions (
          medical_record_id,
          medication_name,
          dosage,
          frequency,
          duration,
          instructions
        )
        VALUES (
          p_record_id,
          p_medication_name,
          p_dosage,
          p_frequency,
          p_duration,
          p_instructions
        )
        RETURNING prescription_id
          INTO v_prescription_id;

        RETURN v_prescription_id;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.list_prescriptions(
        p_actor_id integer,
        p_record_id integer
      )
      RETURNS TABLE (
        prescription_id integer,
        medical_record_id integer,
        medication_name text,
        dosage text,
        frequency text,
        duration text,
        instructions text,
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

        IF NOT EXISTS (
          SELECT 1
          FROM clinical.medical_records AS m
          WHERE m.medical_record_id = p_record_id
            AND m.author_doctor_id = v_doctor_id
            AND m.deleted_at IS NULL
        ) THEN
          RAISE EXCEPTION 'Medical record not found'
            USING ERRCODE = 'P0002';
        END IF;

        RETURN QUERY
          SELECT
            p.prescription_id,
            p.medical_record_id,
            p.medication_name,
            p.dosage,
            p.frequency,
            p.duration,
            p.instructions,
            p.created_at,
            p.updated_at
          FROM clinical.prescriptions AS p
          JOIN clinical.medical_records AS m
            ON m.medical_record_id = p.medical_record_id
          WHERE p.medical_record_id = p_record_id
            AND m.author_doctor_id = v_doctor_id
            AND m.deleted_at IS NULL
            AND p.deleted_at IS NULL
          ORDER BY p.prescription_id;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.update_prescription(
        p_actor_id integer,
        p_prescription_id integer,
        p_medication_name text,
        p_dosage text,
        p_frequency text,
        p_duration text,
        p_instructions text,
        p_set_instructions boolean
      )
      RETURNS boolean
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_record_id integer;
        v_doctor_id integer;
      BEGIN
        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        SELECT p.medical_record_id
        INTO v_record_id
        FROM clinical.prescriptions AS p
        JOIN clinical.medical_records AS m
          ON m.medical_record_id = p.medical_record_id
        WHERE p.prescription_id = p_prescription_id
          AND m.author_doctor_id = v_doctor_id
          AND m.deleted_at IS NULL
          AND p.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Prescription not found'
            USING ERRCODE = 'P0002';
        END IF;

        PERFORM clinic_api.require_prescription_record(
          p_actor_id, v_record_id
        );

        IF p_set_instructions IS NULL OR (
          p_medication_name IS NULL
          AND p_dosage IS NULL
          AND p_frequency IS NULL
          AND p_duration IS NULL
          AND NOT p_set_instructions
        ) THEN
          RAISE EXCEPTION 'No prescription changes supplied'
            USING ERRCODE = '22023';
        END IF;

        PERFORM clinic_api.validate_clinical_cipher(p_medication_name);
        PERFORM clinic_api.validate_clinical_cipher(p_dosage);
        PERFORM clinic_api.validate_clinical_cipher(p_frequency);
        PERFORM clinic_api.validate_clinical_cipher(p_duration);
        PERFORM clinic_api.validate_clinical_cipher(p_instructions);

        UPDATE clinical.prescriptions AS p
        SET
          medication_name =
            COALESCE(p_medication_name, p.medication_name),
          dosage =
            COALESCE(p_dosage, p.dosage),
          frequency =
            COALESCE(p_frequency, p.frequency),
          duration =
            COALESCE(p_duration, p.duration),
          instructions = CASE
            WHEN p_set_instructions THEN p_instructions
            ELSE p.instructions
          END,
          updated_at = now()
        WHERE p.prescription_id = p_prescription_id
          AND p.medical_record_id = v_record_id
          AND p.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Prescription not found'
            USING ERRCODE = 'P0002';
        END IF;

        RETURN true;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.delete_prescription(
        p_actor_id integer,
        p_prescription_id integer
      )
      RETURNS boolean
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_record_id integer;
        v_doctor_id integer;
      BEGIN
        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        SELECT p.medical_record_id
        INTO v_record_id
        FROM clinical.prescriptions AS p
        JOIN clinical.medical_records AS m
          ON m.medical_record_id = p.medical_record_id
        WHERE p.prescription_id = p_prescription_id
          AND m.author_doctor_id = v_doctor_id
          AND m.deleted_at IS NULL
          AND p.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Prescription not found'
            USING ERRCODE = 'P0002';
        END IF;

        PERFORM clinic_api.require_prescription_record(
          p_actor_id, v_record_id
        );

        UPDATE clinical.prescriptions AS p
        SET
          deleted_at = clock_timestamp(),
          updated_at = now()
        WHERE p.prescription_id = p_prescription_id
          AND p.medical_record_id = v_record_id
          AND p.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Prescription not found'
            USING ERRCODE = 'P0002';
        END IF;

        RETURN true;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.require_prescription_record(integer,integer),
        clinic_api.create_prescription(
          integer,integer,text,text,text,text,text
        ),
        clinic_api.list_prescriptions(integer,integer),
        clinic_api.update_prescription(
          integer,integer,text,text,text,text,text,boolean
        ),
        clinic_api.delete_prescription(integer,integer)
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.create_prescription(
          integer,integer,text,text,text,text,text
        ),
        clinic_api.list_prescriptions(integer,integer),
        clinic_api.update_prescription(
          integer,integer,text,text,text,text,text,boolean
        ),
        clinic_api.delete_prescription(integer,integer)
      TO clinic_clinical_runtime
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP FUNCTION
        clinic_api.delete_prescription(integer,integer),
        clinic_api.update_prescription(
          integer,integer,text,text,text,text,text,boolean
        ),
        clinic_api.list_prescriptions(integer,integer),
        clinic_api.create_prescription(
          integer,integer,text,text,text,text,text
        ),
        clinic_api.require_prescription_record(integer,integer)
    `);
  }
}
