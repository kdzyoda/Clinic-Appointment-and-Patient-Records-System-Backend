import { ForbiddenException } from '@nestjs/common';
import migrationDataSource from '../../database/data-sources/migration.data-source';

import { CertificateValidationService } from '../services/certificate-validation.service';

import { SigningCertificateData } from '../interfaces/signing-certificate.interface';

async function main(): Promise<void> {
  let passed = 0;

  try {
    await migrationDataSource.initialize();

    const identity: {
      username: string;
      database_name: string;
    }[] = await migrationDataSource.query(`
      SELECT
        current_user AS username,
        current_database() AS database_name
    `);

    if (
      identity[0]?.username !== 'clinic_migrator' ||
      identity[0]?.database_name !== 'clinic_db_dev'
    ) {
      throw new Error('Unexpected test database identity.');
    }

    const rows: SigningCertificateData[] = await migrationDataSource.query(
      `
          SELECT
            certificate_id AS "certificateId",
            doctor_id AS "doctorId",
            serial_number AS "serialNumber",
            issuer,
            subject_dn AS "subjectDn",
            fingerprint_sha256 AS "fingerprintSha256",
            public_certificate AS "publicCertificate",
            valid_from AS "validFrom",
            valid_until AS "validUntil",
            revoked_at AS "revokedAt"
          FROM documents.doctor_certificates
          WHERE certificate_id = $1
            AND doctor_id = $2
        `,
      [1, 35],
    );

    if (rows.length !== 1) {
      throw new Error('Expected academic certificate not found.');
    }

    const fixture = rows[0];
    const service = new CertificateValidationService();

    const validated = service.validate(fixture, 35);

    if (
      validated.certificateId !== 1 ||
      validated.doctorId !== 35 ||
      validated.trustMode !== 'academic-self-signed' ||
      validated.fingerprintSha256 !== fixture.fingerprintSha256
    ) {
      throw new Error('Unexpected validated certificate.');
    }

    passed++;
    console.log('[PASS 01] Registered academic certificate accepted');

    const expectRejected = (
      label: string,
      data: SigningCertificateData,
      doctorId = 35,
    ): void => {
      try {
        service.validate(data, doctorId);
      } catch (error: unknown) {
        if (error instanceof ForbiddenException && error.getStatus() === 403) {
          passed++;

          console.log(`[PASS ${String(passed).padStart(2, '0')}] ${label}`);

          return;
        }

        throw error;
      }

      throw new Error(`Unexpected acceptance: ${label}`);
    };

    expectRejected('Wrong requesting doctor rejected', fixture, 999);

    expectRejected('Modified certificate owner rejected', {
      ...fixture,
      doctorId: 999,
    });

    expectRejected('Invalid certificate ID rejected', {
      ...fixture,
      certificateId: 0,
    });

    expectRejected('Revoked certificate rejected', {
      ...fixture,
      revokedAt: new Date(),
    });

    expectRejected('Fingerprint mismatch rejected', {
      ...fixture,
      fingerprintSha256: 'a'.repeat(64),
    });

    expectRejected('Malformed fingerprint rejected', {
      ...fixture,
      fingerprintSha256: 'invalid',
    });

    expectRejected('Serial number mismatch rejected', {
      ...fixture,
      serialNumber: 'INVALID',
    });

    expectRejected('Issuer mismatch rejected', {
      ...fixture,
      issuer: 'CN=Untrusted Issuer',
    });

    expectRejected('Subject mismatch rejected', {
      ...fixture,
      subjectDn: 'CN=Untrusted Doctor',
    });

    expectRejected('Malformed public certificate rejected', {
      ...fixture,
      publicCertificate: 'INVALID PEM',
    });

    expectRejected('Multiple certificate blocks rejected', {
      ...fixture,
      publicCertificate:
        fixture.publicCertificate + '\n' + fixture.publicCertificate,
    });

    expectRejected('Validity start metadata mismatch rejected', {
      ...fixture,
      validFrom: new Date(fixture.validFrom.getTime() + 1000),
    });

    expectRejected('Validity end metadata mismatch rejected', {
      ...fixture,
      validUntil: new Date(fixture.validUntil.getTime() + 1000),
    });

    expectRejected('Invalid validity date rejected', {
      ...fixture,
      validUntil: new Date(Number.NaN),
    });

    const originalPem = fixture.publicCertificate;

    const changedPem = originalPem.replace(
      /(\r?\n)([A-Za-z0-9+/])/,
      (_match: string, separator: string, value: string) =>
        separator + (value === 'A' ? 'B' : 'A'),
    );

    expectRejected('Altered certificate content rejected', {
      ...fixture,
      publicCertificate: changedPem,
    });

    console.log('========================================');
    console.log(`CERTIFICATE VALIDATION TESTS: ${passed}/16 PASS`);
    console.log('========================================');

    if (passed !== 16) {
      throw new Error('Incomplete acceptance test execution.');
    }
  } catch (error: unknown) {
    console.error('[FAIL] Certificate validation acceptance failed.');

    if (error instanceof Error) {
      console.error(error.message);
    }

    process.exitCode = 1;
  } finally {
    if (migrationDataSource.isInitialized) {
      await migrationDataSource.destroy();
    }
  }
}

void main();
