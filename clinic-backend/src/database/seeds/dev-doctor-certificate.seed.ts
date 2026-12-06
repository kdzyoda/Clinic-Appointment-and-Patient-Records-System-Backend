import { readFileSync } from 'node:fs';
import { X509Certificate } from 'node:crypto';
import { join } from 'node:path';
import migrationDataSource from '../data-sources/migration.data-source';

interface DoctorRow {
  doctor_id: number;
  user_id: number;
}

interface CertificateRow {
  certificate_id: number;
  doctor_id: number;
  fingerprint_sha256: string;
}

async function main(): Promise<void> {
  try {
    const localAppData = process.env.LOCALAPPDATA;

    if (!localAppData) {
      throw new Error('LOCALAPPDATA is unavailable.');
    }

    const doctorId = 35;
    const expectedUserId = 59;

    const expectedFingerprint =
      '3152059442301a8768b9dea84b53b5d4a39819aa262b34158c2f556f93744238';

    const expectedSubject =
      'C=PH\nO=CliniQ Academic Testing\nOU=Development Only\nCN=CliniQ Synthetic Doctor 35';

    const certificatePath = join(
      localAppData,
      'ClinicBackend',
      'private-signing',
      'doctor-35',
      'doctor-35.cert.pem',
    );

    const pem = readFileSync(certificatePath, 'utf8').trim();

    if (
      !/^-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----$/.test(
        pem,
      )
    ) {
      throw new Error('Expected exactly one public PEM certificate.');
    }

    const certificate = new X509Certificate(pem);

    const fingerprint = certificate.fingerprint256
      .replace(/:/g, '')
      .toLowerCase();

    const validFrom = new Date(certificate.validFrom);
    const validUntil = new Date(certificate.validTo);
    const now = new Date();

    if (
      fingerprint !== expectedFingerprint ||
      certificate.subject !== expectedSubject ||
      certificate.issuer !== expectedSubject ||
      certificate.ca ||
      certificate.publicKey.asymmetricKeyType !== 'rsa' ||
      certificate.publicKey.asymmetricKeyDetails?.modulusLength !== 3072 ||
      !certificate.verify(certificate.publicKey) ||
      !Number.isFinite(validFrom.getTime()) ||
      !Number.isFinite(validUntil.getTime()) ||
      validFrom > now ||
      validUntil <= now
    ) {
      throw new Error('Academic certificate validation failed.');
    }

    console.log('[PASS] Public X.509 certificate validated');
    console.log('[PASS] Expected academic certificate fingerprint matched');

    await migrationDataSource.initialize();

    const identity: { username: string; database_name: string }[] =
      await migrationDataSource.query(`
        SELECT
          current_user AS username,
          current_database() AS database_name
      `);

    if (
      identity[0]?.username !== 'clinic_migrator' ||
      identity[0]?.database_name !== 'clinic_db_dev'
    ) {
      throw new Error('Unexpected database connection identity.');
    }

    console.log('[PASS] Local migration database identity verified');

    const result = await migrationDataSource.transaction(async (manager) => {
      const doctors: DoctorRow[] = await manager.query(
        `
            SELECT d.doctor_id, d.user_id
            FROM clinic.doctors AS d
            JOIN iam.users AS u ON u.user_id = d.user_id
            JOIN iam.roles AS r ON r.role_id = u.role_id
            WHERE d.doctor_id = $1
              AND d.user_id = $2
              AND d.is_active
              AND u.is_active
              AND r.name = 'doctor'
            FOR SHARE OF d, u
          `,
        [doctorId, expectedUserId],
      );

      if (doctors.length !== 1) {
        throw new Error('Expected synthetic doctor not found.');
      }

      console.log('[PASS] Active synthetic doctor identity verified');

      const existing: CertificateRow[] = await manager.query(
        `
            SELECT certificate_id, doctor_id, fingerprint_sha256
            FROM documents.doctor_certificates
            WHERE fingerprint_sha256 = $1
          `,
        [fingerprint],
      );

      if (existing.length > 0) {
        throw new Error('Certificate already provisioned.');
      }

      const inserted: CertificateRow[] = await manager.query(
        `
            INSERT INTO documents.doctor_certificates (
              doctor_id,
              serial_number,
              issuer,
              subject_dn,
              fingerprint_sha256,
              public_certificate,
              valid_from,
              valid_until
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING certificate_id, doctor_id, fingerprint_sha256
          `,
        [
          doctorId,
          certificate.serialNumber,
          certificate.issuer,
          certificate.subject,
          fingerprint,
          pem,
          validFrom,
          validUntil,
        ],
      );

      if (inserted.length !== 1) {
        throw new Error('Unexpected certificate provisioning result.');
      }

      return inserted[0];
    });

    console.log('[PASS] Public certificate transaction committed');
    console.log('========================================');
    console.log('ACADEMIC CERTIFICATE PROVISIONED');
    console.log('Certificate ID:', result.certificate_id);
    console.log('Doctor ID:', result.doctor_id);
    console.log('Fingerprint:', result.fingerprint_sha256);
    console.log('Certificate type: Self-signed academic test');
    console.log('========================================');
  } catch (error: unknown) {
    console.error('[FAIL] Certificate provisioning failed.');

    if (error instanceof Error) {
      console.error('Error type:', error.name);

      if (error.name === 'Error') {
        console.error(error.message);
      }
    }

    process.exitCode = 1;
  } finally {
    if (migrationDataSource.isInitialized) {
      await migrationDataSource.destroy();
    }
  }
}

void main();
