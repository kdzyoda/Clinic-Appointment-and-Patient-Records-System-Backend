import assert from 'node:assert/strict';
import { HttpException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

import { AppModule } from '../../app.module';
import { DocumentIssuanceService } from '../services/document-issuance.service';

async function main(): Promise<void> {
  const localAppData = process.env.LOCALAPPDATA;

  if (!localAppData) {
    throw new Error('LOCALAPPDATA unavailable.');
  }

  const root = join(localAppData, 'ClinicBackend');

  const storageDirectory = join(root, 'private-documents', 'prescriptions');

  const originalPath = join(
    root,
    'private-signing',
    'doctor-35',
    'professional-signed-tests',
    'cliniq-prescription-38-academic-signed.pdf',
  );

  const expectedOriginalHash =
    'ae37c595a5c95d5180a473e997d57d8e41aa9b5c0241ecb3333e1f7022705018';

  const before = (await readdir(storageDirectory)).sort();

  assert.equal(before.length, 0, 'Permanent storage must be empty.');

  let passed = 0;

  function pass(name: string): void {
    passed++;
    console.log(`[PASS ${passed}] ${name}`);
  }

  pass('Permanent storage baseline verified');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const issuance = app.get(DocumentIssuanceService);

    pass('Issuance dependency injection successful');

    const invalidBundle = Buffer.from(
      'Synthetic invalid PKCS12 test bundle',
      'utf8',
    );

    const testPassphrase = 'Synthetic-test-passphrase-only';

    for (const actorId of [58, 60]) {
      await assert.rejects(
        () =>
          issuance.issueAcademicPrescription(
            actorId,
            38,
            1,
            invalidBundle,
            testPassphrase,
          ),
        (error: unknown) =>
          error instanceof HttpException && error.getStatus() === 403,
      );

      pass(`Unauthorized actor ${actorId} rejected`);
    }

    await assert.rejects(
      () =>
        issuance.issueAcademicPrescription(
          59,
          38,
          1,
          Buffer.alloc(0),
          testPassphrase,
        ),
      (error: unknown) =>
        error instanceof HttpException && error.getStatus() === 400,
    );

    pass('Empty signing bundle rejected');

    await assert.rejects(
      () =>
        issuance.issueAcademicPrescription(
          59,
          38,
          1,
          invalidBundle,
          testPassphrase,
        ),
      (error: unknown) =>
        error instanceof HttpException && error.getStatus() === 500,
    );

    pass('Invalid cryptographic signing bundle rejected');

    const after = (await readdir(storageDirectory)).sort();

    assert.deepStrictEqual(after, before);

    pass('No signed files created after failure');

    const originalHash = createHash('sha256')
      .update(await readFile(originalPath))
      .digest('hex');

    assert.equal(originalHash, expectedOriginalHash);

    pass('Original cryptographic evidence preserved');

    console.log('========================================');

    console.log(`ISSUANCE FAILURE ACCEPTANCE: ${passed}/8 PASS`);

    console.log('Independent database verification required.');

    console.log('========================================');
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error
      ? error.message
      : 'Issuance failure acceptance failed.',
  );

  process.exitCode = 1;
});
