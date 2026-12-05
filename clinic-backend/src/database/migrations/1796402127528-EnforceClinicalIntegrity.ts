import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforceClinicalIntegrity1796402127528 implements MigrationInterface {
  name = 'EnforceClinicalIntegrity1796402127528';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // =====================================================
    // 1. MEDICAL RECORD INTEGRITY PROTECTION
    // =====================================================

    await queryRunner.query(`
      CREATE FUNCTION clinical.protect_medical_record()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        appointment_status smallint;
        assigned_doctor integer;
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION
            'Hard deletion of medical records is prohibited'
            USING ERRCODE = '23514';
        END IF;

        IF current_setting('transaction_isolation')
           <> 'read committed' THEN
          RAISE EXCEPTION
            'Clinical writes require read committed isolation'
            USING ERRCODE = '23514';
        END IF;

        IF TG_OP = 'INSERT' THEN
          IF NEW.finalized_at IS NOT NULL
             OR NEW.deleted_at IS NOT NULL THEN
            RAISE EXCEPTION
              'New medical records must begin as drafts'
              USING ERRCODE = '23514';
          END IF;
        ELSE
          IF NEW.medical_record_id IS DISTINCT FROM
             OLD.medical_record_id
             OR NEW.appointment_id IS DISTINCT FROM
                OLD.appointment_id
             OR NEW.author_doctor_id IS DISTINCT FROM
                OLD.author_doctor_id
             OR NEW.created_at IS DISTINCT FROM
                OLD.created_at THEN
            RAISE EXCEPTION
              'Medical record identity cannot be modified'
              USING ERRCODE = '23514';
          END IF;

          IF OLD.finalized_at IS NOT NULL THEN
            RAISE EXCEPTION
              'Finalized medical records are immutable'
              USING ERRCODE = '23514';
          END IF;

          IF OLD.deleted_at IS NOT NULL THEN
            RAISE EXCEPTION
              'Deleted medical records are immutable'
              USING ERRCODE = '23514';
          END IF;
        END IF;

        -- Coordinate clinical writes with appointment updates.
        SELECT a.status_id, a.doctor_id
        INTO appointment_status, assigned_doctor
        FROM clinic.appointments AS a
        WHERE a.appointment_id = NEW.appointment_id
        FOR UPDATE OF a;

        IF NOT FOUND THEN
          RAISE EXCEPTION
            'Medical record appointment does not exist'
            USING ERRCODE = '23514';
        END IF;

        IF assigned_doctor IS DISTINCT FROM
           NEW.author_doctor_id THEN
          RAISE EXCEPTION
            'Medical record author must match assigned doctor'
            USING ERRCODE = '23514';
        END IF;

        IF appointment_status IS DISTINCT FROM 3 THEN
          RAISE EXCEPTION
            'Medical record requires an in-progress appointment'
            USING ERRCODE = '23514';
        END IF;

        IF NEW.finalized_at IS NOT NULL THEN
          IF NEW.deleted_at IS NOT NULL THEN
            RAISE EXCEPTION
              'Deleted medical records cannot be finalized'
              USING ERRCODE = '23514';
          END IF;

          IF NEW.diagnosis IS NULL
             OR length(btrim(NEW.diagnosis)) = 0 THEN
            RAISE EXCEPTION
              'Finalization requires a diagnosis payload'
              USING ERRCODE = '23514';
          END IF;

          -- Use a database-generated finalization timestamp.
          NEW.finalized_at := clock_timestamp();
        END IF;

        IF NEW.deleted_at IS NOT NULL THEN
          IF EXISTS (
            SELECT 1
            FROM clinical.prescriptions AS p
            WHERE p.medical_record_id = NEW.medical_record_id
              AND p.deleted_at IS NULL
          ) THEN
            RAISE EXCEPTION
              'Active prescriptions prevent medical record deletion'
              USING ERRCODE = '23514';
          END IF;

          NEW.deleted_at := clock_timestamp();
        END IF;

        RETURN NEW;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinical.protect_medical_record()
      FROM PUBLIC
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_medical_records_protect_integrity
      BEFORE INSERT OR UPDATE OR DELETE
      ON clinical.medical_records
      FOR EACH ROW
      EXECUTE FUNCTION clinical.protect_medical_record()
    `);

    // =====================================================
    // 2. PRESCRIPTION INTEGRITY PROTECTION
    // =====================================================

    await queryRunner.query(`
      CREATE FUNCTION clinical.protect_prescription()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        parent_finalized_at timestamptz;
        parent_deleted_at timestamptz;
        parent_appointment_id integer;
        appointment_status smallint;
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION
            'Hard deletion of prescriptions is prohibited'
            USING ERRCODE = '23514';
        END IF;

        IF current_setting('transaction_isolation')
           <> 'read committed' THEN
          RAISE EXCEPTION
            'Clinical writes require read committed isolation'
            USING ERRCODE = '23514';
        END IF;

        IF TG_OP = 'INSERT' THEN
          IF NEW.deleted_at IS NOT NULL THEN
            RAISE EXCEPTION
              'New prescriptions cannot be soft-deleted'
              USING ERRCODE = '23514';
          END IF;
        ELSE
          IF NEW.prescription_id IS DISTINCT FROM
             OLD.prescription_id
             OR NEW.medical_record_id IS DISTINCT FROM
                OLD.medical_record_id
             OR NEW.created_at IS DISTINCT FROM
                OLD.created_at THEN
            RAISE EXCEPTION
              'Prescription identity cannot be modified'
              USING ERRCODE = '23514';
          END IF;

          IF OLD.deleted_at IS NOT NULL THEN
            RAISE EXCEPTION
              'Deleted prescriptions are immutable'
              USING ERRCODE = '23514';
          END IF;
        END IF;

        -- Serialize prescription writes with parent finalization.
        SELECT
          m.finalized_at,
          m.deleted_at,
          m.appointment_id
        INTO
          parent_finalized_at,
          parent_deleted_at,
          parent_appointment_id
        FROM clinical.medical_records AS m
        WHERE m.medical_record_id = NEW.medical_record_id
        FOR UPDATE OF m;

        IF NOT FOUND THEN
          RAISE EXCEPTION
            'Prescription medical record does not exist'
            USING ERRCODE = '23514';
        END IF;

        IF parent_finalized_at IS NOT NULL THEN
          RAISE EXCEPTION
            'Prescriptions under finalized records are immutable'
            USING ERRCODE = '23514';
        END IF;

        IF parent_deleted_at IS NOT NULL THEN
          RAISE EXCEPTION
            'Prescriptions under deleted records are prohibited'
            USING ERRCODE = '23514';
        END IF;

        SELECT a.status_id
        INTO appointment_status
        FROM clinic.appointments AS a
        WHERE a.appointment_id = parent_appointment_id
        FOR SHARE OF a;

        IF appointment_status IS DISTINCT FROM 3 THEN
          RAISE EXCEPTION
            'Prescription requires an in-progress appointment'
            USING ERRCODE = '23514';
        END IF;

        IF NEW.medication_name IS NULL
           OR length(btrim(NEW.medication_name)) = 0
           OR NEW.dosage IS NULL
           OR length(btrim(NEW.dosage)) = 0
           OR NEW.frequency IS NULL
           OR length(btrim(NEW.frequency)) = 0
           OR NEW.duration IS NULL
           OR length(btrim(NEW.duration)) = 0 THEN
          RAISE EXCEPTION
            'Required prescription payloads cannot be empty'
            USING ERRCODE = '23514';
        END IF;

        IF NEW.deleted_at IS NOT NULL THEN
          NEW.deleted_at := clock_timestamp();
        END IF;

        RETURN NEW;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinical.protect_prescription()
      FROM PUBLIC
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_prescriptions_protect_integrity
      BEFORE INSERT OR UPDATE OR DELETE
      ON clinical.prescriptions
      FOR EACH ROW
      EXECUTE FUNCTION clinical.protect_prescription()
    `);

    // =====================================================
    // 3. DOCTOR ACCOUNT IDENTITY PROTECTION
    // =====================================================

    await queryRunner.query(`
      CREATE FUNCTION clinic.protect_doctor_account_identity()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        IF NEW.user_id IS DISTINCT FROM OLD.user_id
           OR NEW.doctor_id IS DISTINCT FROM OLD.doctor_id THEN
          RAISE EXCEPTION
            'Doctor account identity cannot be modified'
            USING ERRCODE = '23514';
        END IF;

        RETURN NEW;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic.protect_doctor_account_identity()
      FROM PUBLIC
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_doctors_protect_account_identity
      BEFORE UPDATE ON clinic.doctors
      FOR EACH ROW
      EXECUTE FUNCTION clinic.protect_doctor_account_identity()
    `);

    // =====================================================
    // 4. APPOINTMENT CLINICAL IDENTITY PROTECTION
    // =====================================================

    await queryRunner.query(`
      CREATE FUNCTION clinic.protect_appointment_clinical_identity()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        IF NEW.appointment_id IS DISTINCT FROM
           OLD.appointment_id
           OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
           OR NEW.doctor_id IS DISTINCT FROM OLD.doctor_id
           OR NEW.scheduled_at IS DISTINCT FROM
              OLD.scheduled_at THEN

          IF current_setting('transaction_isolation')
             <> 'read committed' THEN
            RAISE EXCEPTION
              'Appointment identity changes require read committed isolation'
              USING ERRCODE = '23514';
          END IF;

          IF EXISTS (
            SELECT 1
            FROM clinical.medical_records AS m
            WHERE m.appointment_id = OLD.appointment_id
          ) THEN
            RAISE EXCEPTION
              'Appointment identity is locked by a medical record'
              USING ERRCODE = '23514';
          END IF;
        END IF;

        RETURN NEW;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic.protect_appointment_clinical_identity()
      FROM PUBLIC
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_appointments_protect_clinical_identity
      BEFORE UPDATE ON clinic.appointments
      FOR EACH ROW
      EXECUTE FUNCTION
        clinic.protect_appointment_clinical_identity()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // =====================================================
    // ROLLBACK IN REVERSE DEPENDENCY ORDER
    // =====================================================

    // 1. Remove appointment clinical identity protection.

    await queryRunner.query(`
      DROP TRIGGER
        trg_appointments_protect_clinical_identity
      ON clinic.appointments
    `);

    await queryRunner.query(`
      DROP FUNCTION
        clinic.protect_appointment_clinical_identity()
      RESTRICT
    `);

    // 2. Remove doctor account identity protection.

    await queryRunner.query(`
      DROP TRIGGER
        trg_doctors_protect_account_identity
      ON clinic.doctors
    `);

    await queryRunner.query(`
      DROP FUNCTION
        clinic.protect_doctor_account_identity()
      RESTRICT
    `);

    // 3. Remove prescription integrity protection.

    await queryRunner.query(`
      DROP TRIGGER
        trg_prescriptions_protect_integrity
      ON clinical.prescriptions
    `);

    await queryRunner.query(`
      DROP FUNCTION
        clinical.protect_prescription()
      RESTRICT
    `);

    // 4. Remove medical record integrity protection.

    await queryRunner.query(`
      DROP TRIGGER
        trg_medical_records_protect_integrity
      ON clinical.medical_records
    `);

    await queryRunner.query(`
      DROP FUNCTION
        clinical.protect_medical_record()
      RESTRICT
    `);
  }
}
