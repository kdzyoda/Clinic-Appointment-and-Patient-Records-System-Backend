import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforceCertificateLifecycle1796539621991 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE documents.doctor_certificates
      DROP CONSTRAINT ck_doctor_certificates_revocation
    `);

    await queryRunner.query(`
      ALTER TABLE documents.doctor_certificates
      ADD CONSTRAINT ck_doctor_certificates_revocation
      CHECK (
        revoked_at IS NULL
        OR (
          isfinite(revoked_at)
          AND revoked_at >= created_at
        )
      )
    `);

    await queryRunner.query(`
      ALTER TABLE documents.doctor_certificates
      ADD CONSTRAINT ck_doctor_certificates_public_pem
      CHECK (
        public_certificate LIKE
          '-----BEGIN CERTIFICATE-----%-----END CERTIFICATE-----%'
        AND public_certificate NOT LIKE '%PRIVATE KEY%'
      )
    `);

    await queryRunner.query(`
      CREATE FUNCTION documents.protect_doctor_certificate()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY INVOKER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION
            'Certificate hard deletion is prohibited'
            USING ERRCODE = '23514';
        END IF;

        IF TG_OP = 'INSERT' THEN
          IF NEW.revoked_at IS NOT NULL THEN
            RAISE EXCEPTION
              'New certificate cannot begin in a revoked state'
              USING ERRCODE = '23514';
          END IF;

          PERFORM 1
          FROM clinic.doctors AS d
          JOIN iam.users AS u
            ON u.user_id = d.user_id
          JOIN iam.roles AS r
            ON r.role_id = u.role_id
          WHERE d.doctor_id = NEW.doctor_id
            AND d.is_active
            AND u.is_active
            AND r.name = 'doctor'
          FOR SHARE OF d, u;

          IF NOT FOUND THEN
            RAISE EXCEPTION
              'Active doctor required for certificate provisioning'
              USING ERRCODE = '23514';
          END IF;

          NEW.created_at := clock_timestamp();

          RETURN NEW;
        END IF;

        IF NEW.certificate_id
            IS DISTINCT FROM OLD.certificate_id
          OR NEW.doctor_id
            IS DISTINCT FROM OLD.doctor_id
          OR NEW.serial_number
            IS DISTINCT FROM OLD.serial_number
          OR NEW.issuer
            IS DISTINCT FROM OLD.issuer
          OR NEW.subject_dn
            IS DISTINCT FROM OLD.subject_dn
          OR NEW.fingerprint_sha256
            IS DISTINCT FROM OLD.fingerprint_sha256
          OR NEW.public_certificate
            IS DISTINCT FROM OLD.public_certificate
          OR NEW.valid_from
            IS DISTINCT FROM OLD.valid_from
          OR NEW.valid_until
            IS DISTINCT FROM OLD.valid_until
          OR NEW.created_at
            IS DISTINCT FROM OLD.created_at
        THEN
          RAISE EXCEPTION
            'Certificate identity and metadata are immutable'
            USING ERRCODE = '23514';
        END IF;

        IF OLD.revoked_at IS NOT NULL THEN
          RAISE EXCEPTION
            'Revoked certificate is immutable'
            USING ERRCODE = '23514';
        END IF;

        IF NEW.revoked_at IS NULL THEN
          RAISE EXCEPTION
            'Only certificate revocation is permitted'
            USING ERRCODE = '23514';
        END IF;

        NEW.revoked_at := clock_timestamp();

        RETURN NEW;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        documents.protect_doctor_certificate()
      FROM PUBLIC
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_doctor_certificates_protection
      BEFORE INSERT OR UPDATE OR DELETE
      ON documents.doctor_certificates
      FOR EACH ROW
      EXECUTE FUNCTION documents.protect_doctor_certificate()
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER trg_doctor_certificates_protection
      ON documents.doctor_certificates
    `);

    await queryRunner.query(`
      DROP FUNCTION
        documents.protect_doctor_certificate()
    `);

    await queryRunner.query(`
      ALTER TABLE documents.doctor_certificates
      DROP CONSTRAINT ck_doctor_certificates_public_pem
    `);

    await queryRunner.query(`
      ALTER TABLE documents.doctor_certificates
      DROP CONSTRAINT ck_doctor_certificates_revocation
    `);

    await queryRunner.query(`
      ALTER TABLE documents.doctor_certificates
      ADD CONSTRAINT ck_doctor_certificates_revocation
      CHECK (
        revoked_at IS NULL
        OR (
          isfinite(revoked_at)
          AND revoked_at >= valid_from
        )
      )
    `);
  }
}
