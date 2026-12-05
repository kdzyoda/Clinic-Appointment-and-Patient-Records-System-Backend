import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDocumentSchema1796496188511 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE documents.doctor_certificates (
        certificate_id integer
          GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

        doctor_id integer NOT NULL,

        serial_number varchar(255) NOT NULL,
        issuer text NOT NULL,
        subject_dn text NOT NULL,
        fingerprint_sha256 varchar(64) NOT NULL,
        public_certificate text NOT NULL,

        valid_from timestamptz NOT NULL,
        valid_until timestamptz NOT NULL,
        revoked_at timestamptz,

        created_at timestamptz NOT NULL
          DEFAULT now(),

        CONSTRAINT fk_doctor_certificates_doctor
          FOREIGN KEY (doctor_id)
          REFERENCES clinic.doctors(doctor_id)
          ON DELETE RESTRICT,

        CONSTRAINT uq_doctor_certificates_fingerprint
          UNIQUE (fingerprint_sha256),

        CONSTRAINT ck_doctor_certificates_fingerprint
          CHECK (
            fingerprint_sha256 ~ '^[0-9a-f]{64}$'
          ),

        CONSTRAINT ck_doctor_certificates_validity
          CHECK (
            isfinite(valid_from)
            AND isfinite(valid_until)
            AND valid_until > valid_from
          ),

        CONSTRAINT ck_doctor_certificates_revocation
          CHECK (
            revoked_at IS NULL
            OR (
              isfinite(revoked_at)
              AND revoked_at >= valid_from
            )
          ),

        CONSTRAINT ck_doctor_certificates_metadata
          CHECK (
            btrim(serial_number) <> ''
            AND btrim(issuer) <> ''
            AND btrim(subject_dn) <> ''
            AND btrim(public_certificate) <> ''
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_doctor_certificates_doctor
        ON documents.doctor_certificates(doctor_id)
    `);

    await queryRunner.query(`
      CREATE TABLE documents.prescription_documents (
        document_id uuid PRIMARY KEY
          DEFAULT gen_random_uuid(),

        medical_record_id integer NOT NULL,
        certificate_id integer,

        document_number varchar(100) NOT NULL,
        version integer NOT NULL DEFAULT 1,
        storage_key text NOT NULL,
        content_hash varchar(64) NOT NULL,

        document_status varchar(20) NOT NULL
          DEFAULT 'draft',

        signed_at timestamptz,
        voided_at timestamptz,

        created_at timestamptz NOT NULL
          DEFAULT now(),

        CONSTRAINT fk_prescription_documents_record
          FOREIGN KEY (medical_record_id)
          REFERENCES clinical.medical_records(medical_record_id)
          ON DELETE RESTRICT,

        CONSTRAINT fk_prescription_documents_certificate
          FOREIGN KEY (certificate_id)
          REFERENCES documents.doctor_certificates(certificate_id)
          ON DELETE RESTRICT,

        CONSTRAINT uq_prescription_documents_number
          UNIQUE (document_number),

        CONSTRAINT uq_prescription_documents_version
          UNIQUE (medical_record_id, version),

        CONSTRAINT uq_prescription_documents_storage
          UNIQUE (storage_key),

        CONSTRAINT ck_prescription_documents_version
          CHECK (version > 0),

        CONSTRAINT ck_prescription_documents_hash
          CHECK (content_hash ~ '^[0-9a-f]{64}$'),

        CONSTRAINT ck_prescription_documents_metadata
          CHECK (
            btrim(document_number) <> ''
            AND btrim(storage_key) <> ''
          ),

        CONSTRAINT ck_prescription_documents_state
          CHECK (
            (
              document_status = 'draft'
              AND certificate_id IS NULL
              AND signed_at IS NULL
              AND voided_at IS NULL
            )
            OR
            (
              document_status = 'signed'
              AND certificate_id IS NOT NULL
              AND signed_at IS NOT NULL
              AND voided_at IS NULL
            )
            OR
            (
              document_status = 'voided'
              AND voided_at IS NOT NULL
              AND (
                (
                  certificate_id IS NULL
                  AND signed_at IS NULL
                )
                OR
                (
                  certificate_id IS NOT NULL
                  AND signed_at IS NOT NULL
                )
              )
            )
          ),

        CONSTRAINT ck_prescription_documents_timestamps
          CHECK (
            (
              signed_at IS NULL
              OR (
                isfinite(signed_at)
                AND signed_at >= created_at
              )
            )
            AND (
              voided_at IS NULL
              OR (
                isfinite(voided_at)
                AND voided_at >= created_at
                AND (
                  signed_at IS NULL
                  OR voided_at >= signed_at
                )
              )
            )
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_prescription_documents_certificate
        ON documents.prescription_documents(certificate_id)
        WHERE certificate_id IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE FUNCTION documents.protect_prescription_document()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION 'Document hard deletion is prohibited'
            USING ERRCODE = '23514';
        END IF;

        IF TG_OP = 'INSERT' THEN
          IF NEW.document_status <> 'draft' THEN
            RAISE EXCEPTION 'New documents must be unsigned drafts'
              USING ERRCODE = '23514';
          END IF;
        END IF;

        IF TG_OP = 'UPDATE' THEN
          IF NEW.document_id IS DISTINCT FROM OLD.document_id
            OR NEW.medical_record_id IS DISTINCT FROM OLD.medical_record_id
            OR NEW.document_number IS DISTINCT FROM OLD.document_number
            OR NEW.version IS DISTINCT FROM OLD.version
            OR NEW.created_at IS DISTINCT FROM OLD.created_at
          THEN
            RAISE EXCEPTION 'Document identity is immutable'
              USING ERRCODE = '23514';
          END IF;

          IF OLD.document_status = 'voided' THEN
            RAISE EXCEPTION 'Voided document is immutable'
              USING ERRCODE = '23514';
          END IF;

          IF OLD.document_status = 'signed' THEN
            IF NEW.document_status <> 'voided'
              OR NEW.certificate_id IS DISTINCT FROM OLD.certificate_id
              OR NEW.signed_at IS DISTINCT FROM OLD.signed_at
              OR NEW.storage_key IS DISTINCT FROM OLD.storage_key
              OR NEW.content_hash IS DISTINCT FROM OLD.content_hash
            THEN
              RAISE EXCEPTION 'Signed document content is immutable'
                USING ERRCODE = '23514';
            END IF;
          END IF;
        END IF;

        SELECT m.author_doctor_id
        INTO v_doctor_id
        FROM clinical.medical_records AS m
        JOIN clinic.appointments AS a
          ON a.appointment_id = m.appointment_id
        WHERE m.medical_record_id = NEW.medical_record_id
          AND m.deleted_at IS NULL
          AND m.finalized_at IS NOT NULL
          AND a.doctor_id = m.author_doctor_id
          AND a.status_id = 4;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Completed consultation required'
            USING ERRCODE = '23514';
        END IF;

        IF NEW.document_status = 'signed' THEN
          PERFORM 1
          FROM documents.doctor_certificates AS c
          WHERE c.certificate_id = NEW.certificate_id
            AND c.doctor_id = v_doctor_id
            AND c.revoked_at IS NULL
            AND NEW.signed_at >= c.valid_from
            AND NEW.signed_at < c.valid_until
          FOR SHARE OF c;

          IF NOT FOUND THEN
            RAISE EXCEPTION 'Invalid doctor certificate'
              USING ERRCODE = '23514';
          END IF;
        END IF;

        RETURN NEW;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        documents.protect_prescription_document()
      FROM PUBLIC
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_prescription_documents_protection
      BEFORE INSERT OR UPDATE OR DELETE
      ON documents.prescription_documents
      FOR EACH ROW
      EXECUTE FUNCTION documents.protect_prescription_document()
    `);

    await queryRunner.query(`
      REVOKE ALL ON TABLE
        documents.doctor_certificates,
        documents.prescription_documents
      FROM PUBLIC
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE documents.prescription_documents
    `);

    await queryRunner.query(`
      DROP FUNCTION
        documents.protect_prescription_document()
    `);

    await queryRunner.query(`
      DROP TABLE documents.doctor_certificates
    `);
  }
}
