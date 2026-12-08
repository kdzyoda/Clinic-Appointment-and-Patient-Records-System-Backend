import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPrescriptionBinaryPersistence1796578000000
  implements MigrationInterface
{
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE documents.prescription_document_contents (
        document_id uuid PRIMARY KEY,

        pdf_bytes bytea NOT NULL,

        content_hash varchar(64) NOT NULL,

        created_at timestamptz NOT NULL
          DEFAULT clock_timestamp(),

        CONSTRAINT fk_document_contents_document
          FOREIGN KEY (document_id)
          REFERENCES documents.prescription_documents(document_id)
          ON DELETE RESTRICT,

        CONSTRAINT ck_document_contents_size
          CHECK (
            octet_length(pdf_bytes)
              BETWEEN 100 AND 10485760
          ),

        CONSTRAINT ck_document_contents_pdf
          CHECK (
            substring(pdf_bytes FROM 1 FOR 5)
              = decode('255044462d', 'hex')
          ),

        CONSTRAINT ck_document_contents_hash
          CHECK (
            content_hash ~ '^[0-9a-f]{64}$'
            AND content_hash =
              encode(sha256(pdf_bytes), 'hex')
          )
      );

      REVOKE ALL ON TABLE
        documents.prescription_document_contents
      FROM PUBLIC;
    `);

    await queryRunner.query(`
      CREATE FUNCTION documents.protect_prescription_content()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        RAISE EXCEPTION
          'Prescription document content is immutable'
          USING ERRCODE = '55000';
      END;
      $function$;

      CREATE TRIGGER trg_prescription_content_immutable
      BEFORE UPDATE OR DELETE OR TRUNCATE
      ON documents.prescription_document_contents
      FOR EACH STATEMENT
      EXECUTE FUNCTION
        documents.protect_prescription_content();

      REVOKE ALL ON FUNCTION
        documents.protect_prescription_content()
      FROM PUBLIC;
    `);

    await queryRunner.query(`
      CREATE FUNCTION
        clinic_api.complete_prescription_document_with_content(
          p_actor_id integer,
          p_document_id uuid,
          p_certificate_id integer,
          p_content_hash text,
          p_pdf_bytes bytea
        )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_payload jsonb;
        v_size integer;
      BEGIN
        IF p_document_id IS NULL
          OR p_pdf_bytes IS NULL
          OR p_content_hash IS NULL
          OR p_content_hash !~ '^[0-9a-f]{64}$'
        THEN
          RAISE EXCEPTION 'Invalid document content input'
            USING ERRCODE = '22023';
        END IF;

        v_size := octet_length(p_pdf_bytes);

        IF v_size < 100 OR v_size > 10485760 THEN
          RAISE EXCEPTION 'Invalid document content size'
            USING ERRCODE = '22023';
        END IF;

        IF substring(p_pdf_bytes FROM 1 FOR 5)
          <> decode('255044462d', 'hex')
        THEN
          RAISE EXCEPTION 'Invalid PDF content'
            USING ERRCODE = '22023';
        END IF;

        IF encode(sha256(p_pdf_bytes), 'hex')
          <> p_content_hash
        THEN
          RAISE EXCEPTION 'Document content hash mismatch'
            USING ERRCODE = '23514';
        END IF;

        -- Reuse all existing doctor, certificate,
        -- ownership and document lifecycle checks.

        v_payload :=
          clinic_api.complete_prescription_document_signing(
            p_actor_id,
            p_document_id,
            p_certificate_id,
            p_content_hash
          );

        INSERT INTO
          documents.prescription_document_contents (
            document_id,
            pdf_bytes,
            content_hash
          )
        VALUES (
          p_document_id,
          p_pdf_bytes,
          p_content_hash
        );

        RETURN v_payload ||
          jsonb_build_object('byteLength', v_size);
      END;
      $function$;
    `);

    await queryRunner.query(`
      CREATE FUNCTION
        clinic_api.get_signed_prescription_content(
          p_actor_id integer,
          p_document_id uuid
        )
      RETURNS bytea
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_metadata jsonb;
        v_bytes bytea;
        v_hash text;
      BEGIN
        -- Preserve existing signed document
        -- authorization and lifecycle checks.

        v_metadata :=
          clinic_api.get_signed_prescription_document(
            p_actor_id,
            p_document_id
          );

        SELECT c.pdf_bytes, c.content_hash
        INTO v_bytes, v_hash
        FROM documents.prescription_document_contents c
        WHERE c.document_id = p_document_id;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Stored document content not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_hash IS DISTINCT FROM
          (v_metadata ->> 'contentHash')
          OR encode(sha256(v_bytes), 'hex')
            IS DISTINCT FROM v_hash
        THEN
          RAISE EXCEPTION 'Stored document integrity failed'
            USING ERRCODE = '23514';
        END IF;

        RETURN v_bytes;
      END;
      $function$;
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.complete_prescription_document_with_content(
          integer, uuid, integer, text, bytea
        )
      FROM PUBLIC;

      REVOKE ALL ON FUNCTION
        clinic_api.get_signed_prescription_content(
          integer, uuid
        )
      FROM PUBLIC;

      GRANT EXECUTE ON FUNCTION
        clinic_api.complete_prescription_document_with_content(
          integer, uuid, integer, text, bytea
        )
      TO clinic_document_runtime;

      GRANT EXECUTE ON FUNCTION
        clinic_api.get_signed_prescription_content(
          integer, uuid
        )
      TO clinic_document_runtime;
    `);
    const identity: { database_name: string }[] =
      await queryRunner.query(`
        SELECT current_database() AS database_name
      `);

    const databaseName = identity[0].database_name;

    if (databaseName === 'clinic_db_demo') {
      await queryRunner.query(`
        REVOKE EXECUTE ON FUNCTION
          clinic_api.complete_prescription_document_signing(
            integer, uuid, integer, text
          )
        FROM clinic_document_runtime;

        COMMENT ON FUNCTION
          clinic_api.complete_prescription_document_signing(
            integer, uuid, integer, text
          )
        IS 'Cloud binary persistence required; internal completion only';
      `);
    } else if (databaseName !== 'clinic_db_dev') {
      throw new Error(
        'Unexpected database for document persistence migration.',
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      LOCK TABLE documents.prescription_document_contents
      IN ACCESS EXCLUSIVE MODE
    `);

    const rows: { total: number }[] =
      await queryRunner.query(`
        SELECT COUNT(*)::int AS total
        FROM documents.prescription_document_contents
      `);

    if (rows[0].total !== 0) {
      throw new Error(
        'Cannot revert migration while prescription content exists.',
      );
    }

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.complete_prescription_document_signing(
          integer, uuid, integer, text
        )
      TO clinic_document_runtime;

      COMMENT ON FUNCTION
        clinic_api.complete_prescription_document_signing(
          integer, uuid, integer, text
        )
      IS NULL;
    `);

    await queryRunner.query(`
      DROP FUNCTION
        clinic_api.get_signed_prescription_content(
          integer, uuid
        );

      DROP FUNCTION
        clinic_api.complete_prescription_document_with_content(
          integer, uuid, integer, text, bytea
        );

      DROP TRIGGER trg_prescription_content_immutable
      ON documents.prescription_document_contents;

      DROP FUNCTION
        documents.protect_prescription_content();

      DROP TABLE
        documents.prescription_document_contents;
    `);
  }
}