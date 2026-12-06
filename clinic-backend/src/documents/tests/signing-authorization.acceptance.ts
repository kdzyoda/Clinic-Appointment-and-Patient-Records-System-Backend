import { HttpException } from '@nestjs/common';

import { DocumentDatabaseService } from '../../database/services/document-database.service';

import { CertificateValidationService } from '../services/certificate-validation.service';

import { SigningAuthorizationService } from '../services/signing-authorization.service';

async function main(): Promise<void> {
  const database = new DocumentDatabaseService();

  let passed = 0;

  try {
    await database.onModuleInit();

    const validation = new CertificateValidationService();

    const service = new SigningAuthorizationService(database, validation);

    const identity: {
      username: string;
      database_name: string;
    }[] = await database.getConnection().query(`
      SELECT
        current_user AS username,
        current_database() AS database_name
    `);

    if (
      identity[0]?.username !== 'clinic_document_runtime' ||
      identity[0]?.database_name !== 'clinic_db_dev'
    ) {
      throw new Error('Unexpected runtime database identity.');
    }

    passed++;
    console.log('[PASS 01] DOCUMENT runtime identity verified');

    const result = await service.authorize(59, 36, 1);

    if (
      result.certificateId !== 1 ||
      result.doctorId !== 35 ||
      result.trustMode !== 'academic-self-signed' ||
      result.fingerprintSha256 !==
        '3152059442301a8768b9dea84b53b5d4a39819aa262b34158c2f556f93744238'
    ) {
      throw new Error('Unexpected signing authorization result.');
    }

    passed++;
    console.log('[PASS 02] Authorized doctor certificate accepted');

    const expectRejected = async (
      label: string,
      actorId: number,
      recordId: number,
      certificateId: number,
      expectedStatus: number,
    ): Promise<void> => {
      try {
        await service.authorize(actorId, recordId, certificateId);
      } catch (error: unknown) {
        if (
          error instanceof HttpException &&
          error.getStatus() === expectedStatus
        ) {
          passed++;

          console.log(
            `[PASS ${String(passed).padStart(2, '0')}] ${label} -> HTTP ${expectedStatus}`,
          );

          return;
        }

        throw error;
      }

      throw new Error(`Unexpected acceptance: ${label}`);
    };

    await expectRejected('Administrator rejected', 58, 36, 1, 403);

    await expectRejected('Receptionist rejected', 60, 36, 1, 403);

    await expectRejected('Nonexistent actor rejected', 2147483647, 36, 1, 403);

    await expectRejected(
      'Nonexistent medical record rejected',
      59,
      2147483647,
      1,
      404,
    );

    await expectRejected(
      'Nonexistent certificate rejected',
      59,
      36,
      2147483647,
      404,
    );

    await expectRejected('Invalid actor ID rejected', 0, 36, 1, 400);

    await expectRejected('Invalid medical record ID rejected', 59, 0, 1, 400);

    await expectRejected('Invalid certificate ID rejected', 59, 36, 0, 400);

    await expectRejected(
      'Fractional certificate ID rejected',
      59,
      36,
      1.5,
      400,
    );

    await expectRejected(
      'Out-of-range certificate ID rejected',
      59,
      36,
      2147483648,
      400,
    );

    const repeated = await service.authorize(59, 36, 1);

    if (
      repeated.certificateId !== result.certificateId ||
      repeated.fingerprintSha256 !== result.fingerprintSha256
    ) {
      throw new Error('Certificate state unexpectedly changed.');
    }

    passed++;
    console.log('[PASS 13] Authorized certificate remains available');

    if (passed !== 13) {
      throw new Error('Incomplete acceptance test execution.');
    }

    console.log('========================================');
    console.log(`SIGNING AUTHORIZATION TESTS: ${passed}/13 PASS`);
    console.log('========================================');
  } catch (error: unknown) {
    console.error('[FAIL] Signing authorization acceptance failed.');

    if (error instanceof Error) {
      console.error(error.message);
    }

    process.exitCode = 1;
  } finally {
    await database.onModuleDestroy();
  }
}

void main();
