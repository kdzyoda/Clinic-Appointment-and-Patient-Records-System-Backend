import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantDocumentPersistenceAccess1796572250076 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.create_prescription_document_draft(
        p_actor_id integer,
        p_record_id integer,
        p_certificate_id integer,
        p_content_hash text
      )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_document_id uuid;
        v_version integer;
        v_document_number text;
        v_storage_key text;
        v_created_at timestamptz;
      BEGIN
        IF current_setting('transaction_isolation')
          <> 'read committed'
        THEN
          RAISE EXCEPTION 'Unsupported transaction isolation'
            USING ERRCODE = '25000';
        END IF;

        IF p_content_hash IS NULL
          OR p_content_hash !~ '^[0-9a-f]{64}$'
        THEN
          RAISE EXCEPTION 'Invalid document content hash'
            USING ERRCODE = '22023';
        END IF;

        PERFORM clinic_api.get_signing_certificate(
          p_actor_id,
          p_record_id,
          p_certificate_id
        );

        -- Serialize document version allocation
        -- for the same medical record.

        PERFORM 1
        FROM clinical.medical_records AS m
        WHERE m.medical_record_id = p_record_id
        FOR UPDATE OF m;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Medical record not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF EXISTS (
          SELECT 1
          FROM documents.prescription_documents AS pd
          WHERE pd.medical_record_id = p_record_id
            AND pd.document_status = 'draft'
        ) THEN
          RAISE EXCEPTION 'Unfinished document draft exists'
            USING ERRCODE = '55000';
        END IF;

        SELECT COALESCE(MAX(pd.version), 0) + 1
        INTO v_version
        FROM documents.prescription_documents AS pd
        WHERE pd.medical_record_id = p_record_id;

        v_document_id := gen_random_uuid();

        v_document_number :=
          'CLQ-RX-' ||
          upper(replace(v_document_id::text, '-', ''));

        v_storage_key :=
          'prescriptions/' ||
          v_document_id::text ||
          '.pdf';

        v_created_at := clock_timestamp();

        INSERT INTO documents.prescription_documents (
          document_id,
          medical_record_id,
          document_number,
          version,
          storage_key,
          content_hash,
          document_status,
          created_at
        )
        VALUES (
          v_document_id,
          p_record_id,
          v_document_number,
          v_version,
          v_storage_key,
          p_content_hash,
          'draft',
          v_created_at
        );

        RETURN jsonb_build_object(
          'documentId', v_document_id,
          'medicalRecordId', p_record_id,
          'documentNumber', v_document_number,
          'version', v_version,
          'storageKey', v_storage_key,
          'documentStatus', 'draft',
          'createdAt', v_created_at
        );
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.complete_prescription_document_signing(
        p_actor_id integer,
        p_document_id uuid,
        p_certificate_id integer,
        p_content_hash text
      )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
        v_record_id integer;
        v_document documents.prescription_documents%ROWTYPE;
        v_signed_at timestamptz;
        v_certificate jsonb;
      BEGIN
        IF current_setting('transaction_isolation')
          <> 'read committed'
        THEN
          RAISE EXCEPTION 'Unsupported transaction isolation'
            USING ERRCODE = '25000';
        END IF;

        IF p_document_id IS NULL
          OR p_content_hash IS NULL
          OR p_content_hash !~ '^[0-9a-f]{64}$'
        THEN
          RAISE EXCEPTION 'Invalid signing completion input'
            USING ERRCODE = '22023';
        END IF;

        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        SELECT pd.medical_record_id
        INTO v_record_id
        FROM documents.prescription_documents AS pd
        JOIN clinical.medical_records AS m
          ON m.medical_record_id = pd.medical_record_id
        WHERE pd.document_id = p_document_id
          AND m.author_doctor_id = v_doctor_id
          AND m.deleted_at IS NULL;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Document not found'
            USING ERRCODE = 'P0002';
        END IF;

        v_certificate :=
          clinic_api.get_signing_certificate(
            p_actor_id,
            v_record_id,
            p_certificate_id
          );

        PERFORM 1
        FROM clinical.medical_records AS m
        WHERE m.medical_record_id = v_record_id
        FOR UPDATE OF m;

        SELECT pd.*
        INTO v_document
        FROM documents.prescription_documents AS pd
        WHERE pd.document_id = p_document_id
        FOR UPDATE OF pd;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Document not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_document.document_status <> 'draft' THEN
          RAISE EXCEPTION 'Document is not an unsigned draft'
            USING ERRCODE = '55000';
        END IF;

        IF v_document.content_hash = p_content_hash THEN
          RAISE EXCEPTION 'Signed content hash must differ from draft'
            USING ERRCODE = '22023';
        END IF;

        -- Record the database-observed completion time.
        -- This is not a trusted external timestamp.

        v_signed_at := clock_timestamp();

        UPDATE documents.prescription_documents
        SET
          certificate_id = p_certificate_id,
          content_hash = p_content_hash,
          document_status = 'signed',
          signed_at = v_signed_at
        WHERE document_id = p_document_id;

        RETURN jsonb_build_object(
          'documentId', v_document.document_id,
          'medicalRecordId', v_record_id,
          'documentNumber', v_document.document_number,
          'version', v_document.version,
          'storageKey', v_document.storage_key,
          'contentHash', p_content_hash,
          'certificateId', p_certificate_id,
          'certificateFingerprint',
            v_certificate ->> 'fingerprintSha256',
          'documentStatus', 'signed',
          'signedAt', v_signed_at,
          'createdAt', v_document.created_at
        );
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.get_signed_prescription_document(
        p_actor_id integer,
        p_document_id uuid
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
          'documentId', pd.document_id,
          'medicalRecordId', pd.medical_record_id,
          'documentNumber', pd.document_number,
          'version', pd.version,
          'storageKey', pd.storage_key,
          'contentHash', pd.content_hash,
          'certificateId', pd.certificate_id,
          'certificateFingerprint', c.fingerprint_sha256,
          'certificateRevokedAt', c.revoked_at,
          'documentStatus', pd.document_status,
          'signedAt', pd.signed_at,
          'createdAt', pd.created_at
        )
        INTO v_payload
        FROM documents.prescription_documents AS pd
        JOIN clinical.medical_records AS m
          ON m.medical_record_id = pd.medical_record_id
        JOIN clinic.appointments AS a
          ON a.appointment_id = m.appointment_id
        JOIN documents.doctor_certificates AS c
          ON c.certificate_id = pd.certificate_id
        WHERE pd.document_id = p_document_id
          AND pd.document_status = 'signed'
          AND m.author_doctor_id = v_doctor_id
          AND a.doctor_id = v_doctor_id
          AND c.doctor_id = v_doctor_id
          AND m.deleted_at IS NULL
          AND m.finalized_at IS NOT NULL
          AND a.status_id = 4;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Signed document not found'
            USING ERRCODE = 'P0002';
        END IF;

        RETURN v_payload;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.create_prescription_document_draft(
          integer, integer, integer, text
        )
      FROM PUBLIC;

      REVOKE ALL ON FUNCTION
        clinic_api.complete_prescription_document_signing(
          integer, uuid, integer, text
        )
      FROM PUBLIC;

      REVOKE ALL ON FUNCTION
        clinic_api.get_signed_prescription_document(
          integer, uuid
        )
      FROM PUBLIC;

      GRANT EXECUTE ON FUNCTION
        clinic_api.create_prescription_document_draft(
          integer, integer, integer, text
        )
      TO clinic_document_runtime;

      GRANT EXECUTE ON FUNCTION
        clinic_api.complete_prescription_document_signing(
          integer, uuid, integer, text
        )
      TO clinic_document_runtime;

      GRANT EXECUTE ON FUNCTION
        clinic_api.get_signed_prescription_document(
          integer, uuid
        )
      TO clinic_document_runtime;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP FUNCTION
        clinic_api.get_signed_prescription_document(
          integer, uuid
        );

      DROP FUNCTION
        clinic_api.complete_prescription_document_signing(
          integer, uuid, integer, text
        );

      DROP FUNCTION
        clinic_api.create_prescription_document_draft(
          integer, integer, integer, text
        );
    `);
  }
}
