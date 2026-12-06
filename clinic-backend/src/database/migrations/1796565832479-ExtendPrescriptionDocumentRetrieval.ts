import { MigrationInterface, QueryRunner } from 'typeorm';

export class ExtendPrescriptionDocumentRetrieval1796565832479 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION clinic_api.get_prescription_document_data(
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
        v_status_id smallint;
        v_finalized_at timestamptz;
        v_payload jsonb;
      BEGIN
        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        SELECT
          a.status_id,
          m.finalized_at,

          jsonb_build_object(
            'medicalRecordId', m.medical_record_id,
            'appointmentId', a.appointment_id,
            'finalizedAt', m.finalized_at,
            'scheduledAt', a.scheduled_at,
            'knownAllergies', m.known_allergies,
            'prescriptionNotes', m.prescription_notes,

            'patient', jsonb_build_object(
              'patientId', p.patient_id,
              'patientNumber', p.patient_number,
              'firstName', p.first_name,
              'lastName', p.last_name,
              'dateOfBirth', p.date_of_birth,
              'gender', p.gender
            ),

            'doctor', jsonb_build_object(
              'doctorId', d.doctor_id,
              'firstName', u.first_name,
              'lastName', u.last_name,
              'licenseNumber', d.license_number,
              'specialty', s.name
            ),

            'prescriptions', COALESCE(
              (
                SELECT jsonb_agg(
                  jsonb_build_object(
                    'prescriptionId', rx.prescription_id,
                    'medicationName', rx.medication_name,
                    'dosage', rx.dosage,
                    'frequency', rx.frequency,
                    'duration', rx.duration,
                    'instructions', rx.instructions,
                    'quantity', rx.quantity
                  )
                  ORDER BY rx.prescription_id
                )
                FROM clinical.prescriptions AS rx
                WHERE rx.medical_record_id = m.medical_record_id
                  AND rx.deleted_at IS NULL
              ),
              '[]'::jsonb
            )
          )

        INTO
          v_status_id,
          v_finalized_at,
          v_payload

        FROM clinical.medical_records AS m

        JOIN clinic.appointments AS a
          ON a.appointment_id = m.appointment_id

        JOIN clinic.patients AS p
          ON p.patient_id = a.patient_id

        JOIN clinic.doctors AS d
          ON d.doctor_id = m.author_doctor_id

        JOIN clinic.specialties AS s
          ON s.specialty_id = d.specialty_id

        JOIN iam.users AS u
          ON u.user_id = d.user_id

        WHERE m.medical_record_id = p_record_id
          AND m.author_doctor_id = v_doctor_id
          AND a.doctor_id = v_doctor_id
          AND m.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Medical record not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_finalized_at IS NULL
          OR v_status_id <> 4
        THEN
          RAISE EXCEPTION 'Completed consultation required'
            USING ERRCODE = '55000';
        END IF;

        IF jsonb_array_length(
          v_payload -> 'prescriptions'
        ) = 0 THEN
          RAISE EXCEPTION 'No active prescriptions'
            USING ERRCODE = '55000';
        END IF;

        RETURN v_payload;
      END;
      $function$
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION clinic_api.get_prescription_document_data(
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
        v_status_id smallint;
        v_finalized_at timestamptz;
        v_payload jsonb;
      BEGIN
        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        SELECT
          a.status_id,
          m.finalized_at,

          jsonb_build_object(
            'medicalRecordId', m.medical_record_id,
            'appointmentId', a.appointment_id,
            'finalizedAt', m.finalized_at,

            'patient', jsonb_build_object(
              'patientId', p.patient_id,
              'patientNumber', p.patient_number,
              'firstName', p.first_name,
              'lastName', p.last_name,
              'dateOfBirth', p.date_of_birth
            ),

            'doctor', jsonb_build_object(
              'doctorId', d.doctor_id,
              'firstName', u.first_name,
              'lastName', u.last_name,
              'licenseNumber', d.license_number
            ),

            'prescriptions', COALESCE(
              (
                SELECT jsonb_agg(
                  jsonb_build_object(
                    'prescriptionId', rx.prescription_id,
                    'medicationName', rx.medication_name,
                    'dosage', rx.dosage,
                    'frequency', rx.frequency,
                    'duration', rx.duration,
                    'instructions', rx.instructions
                  )
                  ORDER BY rx.prescription_id
                )
                FROM clinical.prescriptions AS rx
                WHERE rx.medical_record_id = m.medical_record_id
                  AND rx.deleted_at IS NULL
              ),
              '[]'::jsonb
            )
          )

        INTO
          v_status_id,
          v_finalized_at,
          v_payload

        FROM clinical.medical_records AS m

        JOIN clinic.appointments AS a
          ON a.appointment_id = m.appointment_id

        JOIN clinic.patients AS p
          ON p.patient_id = a.patient_id

        JOIN clinic.doctors AS d
          ON d.doctor_id = m.author_doctor_id

        JOIN iam.users AS u
          ON u.user_id = d.user_id

        WHERE m.medical_record_id = p_record_id
          AND m.author_doctor_id = v_doctor_id
          AND a.doctor_id = v_doctor_id
          AND m.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Medical record not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_finalized_at IS NULL
          OR v_status_id <> 4
        THEN
          RAISE EXCEPTION 'Completed consultation required'
            USING ERRCODE = '55000';
        END IF;

        IF jsonb_array_length(
          v_payload -> 'prescriptions'
        ) = 0 THEN
          RAISE EXCEPTION 'No active prescriptions'
            USING ERRCODE = '55000';
        END IF;

        RETURN v_payload;
      END;
      $function$
    `);
  }
}
