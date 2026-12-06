import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantClinicalPrescriptionDetails1796558729904 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.update_prescription_record_details(
        p_actor_id integer,
        p_record_id integer,
        p_known_allergies text,
        p_prescription_notes text,
        p_set_allergies boolean,
        p_set_prescription_notes boolean
      )
      RETURNS boolean
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        PERFORM clinic_api.require_prescription_record(
          p_actor_id,
          p_record_id
        );

        IF p_set_allergies IS NULL
          OR p_set_prescription_notes IS NULL
          OR NOT (
            p_set_allergies OR p_set_prescription_notes
          )
        THEN
          RAISE EXCEPTION 'No prescription details supplied'
            USING ERRCODE = '22023';
        END IF;

        PERFORM clinic_api.validate_clinical_cipher(
          p_known_allergies
        );

        PERFORM clinic_api.validate_clinical_cipher(
          p_prescription_notes
        );

        UPDATE clinical.medical_records AS m
        SET
          known_allergies = CASE
            WHEN p_set_allergies
              THEN p_known_allergies
            ELSE m.known_allergies
          END,

          prescription_notes = CASE
            WHEN p_set_prescription_notes
              THEN p_prescription_notes
            ELSE m.prescription_notes
          END,

          updated_at = now()

        WHERE m.medical_record_id = p_record_id
          AND m.finalized_at IS NULL
          AND m.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Medical record not available'
            USING ERRCODE = 'P0002';
        END IF;

        RETURN true;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.update_prescription_quantity(
        p_actor_id integer,
        p_prescription_id integer,
        p_quantity text
      )
      RETURNS boolean
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
        v_record_id integer;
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
          p_actor_id,
          v_record_id
        );

        PERFORM clinic_api.validate_clinical_cipher(
          p_quantity
        );

        UPDATE clinical.prescriptions AS p
        SET
          quantity = p_quantity,
          updated_at = now()
        WHERE p.prescription_id = p_prescription_id
          AND p.medical_record_id = v_record_id
          AND p.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Prescription not available'
            USING ERRCODE = 'P0002';
        END IF;

        RETURN true;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.get_prescription_record_details(
        p_actor_id integer,
        p_record_id integer
      )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
        v_payload jsonb;
      BEGIN
        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        SELECT jsonb_build_object(
          'medicalRecordId',
            m.medical_record_id,

          'knownAllergies',
            m.known_allergies,

          'prescriptionNotes',
            m.prescription_notes,

          'prescriptions',
            COALESCE(
              (
                SELECT jsonb_agg(
                  jsonb_build_object(
                    'prescriptionId',
                      p.prescription_id,
                    'quantity',
                      p.quantity
                  )
                  ORDER BY p.prescription_id
                )
                FROM clinical.prescriptions AS p
                WHERE p.medical_record_id =
                  m.medical_record_id
                  AND p.deleted_at IS NULL
              ),
              '[]'::jsonb
            )
        )
        INTO v_payload
        FROM clinical.medical_records AS m
        JOIN clinic.appointments AS a
          ON a.appointment_id = m.appointment_id
        WHERE m.medical_record_id = p_record_id
          AND m.author_doctor_id = v_doctor_id
          AND a.doctor_id = v_doctor_id
          AND m.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Medical record not found'
            USING ERRCODE = 'P0002';
        END IF;

        RETURN v_payload;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.update_prescription_record_details(
          integer, integer, text, text, boolean, boolean
        ),
        clinic_api.update_prescription_quantity(
          integer, integer, text
        ),
        clinic_api.get_prescription_record_details(
          integer, integer
        )
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.update_prescription_record_details(
          integer, integer, text, text, boolean, boolean
        ),
        clinic_api.update_prescription_quantity(
          integer, integer, text
        ),
        clinic_api.get_prescription_record_details(
          integer, integer
        )
      TO clinic_clinical_runtime
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP FUNCTION
        clinic_api.get_prescription_record_details(
          integer, integer
        ),
        clinic_api.update_prescription_quantity(
          integer, integer, text
        ),
        clinic_api.update_prescription_record_details(
          integer, integer, text, text, boolean, boolean
        )
    `);
  }
}
