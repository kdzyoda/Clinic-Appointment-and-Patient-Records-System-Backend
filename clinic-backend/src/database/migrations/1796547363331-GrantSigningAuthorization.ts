import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantSigningAuthorization1796547363331 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.get_signing_certificate(
        p_actor_id integer,
        p_record_id integer,
        p_certificate_id integer
      )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_doctor_id integer;
        v_certificate jsonb;
        v_document_data jsonb;
      BEGIN
        IF p_actor_id IS NULL
          OR p_actor_id <= 0
          OR p_record_id IS NULL
          OR p_record_id <= 0
          OR p_certificate_id IS NULL
          OR p_certificate_id <= 0
        THEN
          RAISE EXCEPTION
            'Invalid signing authorization identifiers'
            USING ERRCODE = '22023';
        END IF;

        v_doctor_id :=
          clinic_api.require_doctor(p_actor_id);

        v_document_data :=
          clinic_api.get_prescription_document_data(
            p_actor_id,
            p_record_id
          );

        IF v_document_data IS NULL THEN
          RAISE EXCEPTION
            'Eligible prescription document not found'
            USING ERRCODE = 'P0002';
        END IF;

        SELECT jsonb_build_object(
          'certificateId', c.certificate_id,
          'doctorId', c.doctor_id,
          'serialNumber', c.serial_number,
          'issuer', c.issuer,
          'subjectDn', c.subject_dn,
          'fingerprintSha256', c.fingerprint_sha256,
          'publicCertificate', c.public_certificate,
          'validFrom', c.valid_from,
          'validUntil', c.valid_until,
          'revokedAt', c.revoked_at
        )
        INTO v_certificate
        FROM documents.doctor_certificates AS c
        WHERE c.certificate_id = p_certificate_id
          AND c.doctor_id = v_doctor_id
        FOR SHARE OF c;

        IF NOT FOUND THEN
          RAISE EXCEPTION
            'Signing certificate not found'
            USING ERRCODE = 'P0002';
        END IF;

        IF v_certificate->>'revokedAt' IS NOT NULL
          OR clock_timestamp() <
            (v_certificate->>'validFrom')::timestamptz
          OR clock_timestamp() >=
            (v_certificate->>'validUntil')::timestamptz
        THEN
          RAISE EXCEPTION
            'Signing certificate is not currently eligible'
            USING ERRCODE = '42501';
        END IF;

        RETURN v_certificate;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.get_signing_certificate(
          integer,
          integer,
          integer
        )
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.get_signing_certificate(
          integer,
          integer,
          integer
        )
      TO clinic_document_runtime
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      REVOKE EXECUTE ON FUNCTION
        clinic_api.get_signing_certificate(
          integer,
          integer,
          integer
        )
      FROM clinic_document_runtime
    `);

    await queryRunner.query(`
      DROP FUNCTION
        clinic_api.get_signing_certificate(
          integer,
          integer,
          integer
        )
    `);
  }
}
