import { HttpException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { AppModule } from '../../app.module';
import { PrescriptionDocumentService } from '../prescription-document.service';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  let passed = 0;

  function pass(name: string): void {
    passed++;
    console.log(`[PASS] ${name}`);
  }

  async function expectStatus(
    operation: () => Promise<unknown>,
    expectedStatus: number,
    name: string,
  ): Promise<void> {
    await assert.rejects(
      operation,
      (error: unknown) =>
        error instanceof HttpException && error.getStatus() === expectedStatus,
      name,
    );

    pass(name);
  }

  try {
    const documents = app.get(PrescriptionDocumentService);

    const historical = await documents.generatePreview(59, 36);

    assert.ok(historical.buffer.length > 100);
    assert.equal(historical.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

    pass('Historical PDF generated successfully');

    assert.equal(historical.filename, 'cliniq-prescription-preview-36.pdf');

    pass('Historical document filename preserved');

    assert.equal(
      historical.contentHash,
      createHash('sha256').update(historical.buffer).digest('hex'),
    );

    pass('Generated PDF SHA-256 verified');

    await expectStatus(
      () => documents.generatePreview(59, 38),
      409,
      'Draft professional document rejected',
    );

    await expectStatus(
      () => documents.generatePreview(58, 36),
      403,
      'Administrator document generation rejected',
    );

    await expectStatus(
      () => documents.generatePreview(60, 36),
      403,
      'Receptionist document generation rejected',
    );

    await expectStatus(
      () => documents.generatePreview(59, 2147483647),
      404,
      'Nonexistent medical record rejected',
    );

    const repeated = await documents.generatePreview(59, 36);

    assert.equal(repeated.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

    assert.equal(
      repeated.contentHash,
      createHash('sha256').update(repeated.buffer).digest('hex'),
    );

    pass('Document service remains operational after rejections');

    console.log('========================================');
    console.log(`DOCUMENT SERVICE ACCEPTANCE: ${passed}/8 PASS`);
    console.log('========================================');
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
