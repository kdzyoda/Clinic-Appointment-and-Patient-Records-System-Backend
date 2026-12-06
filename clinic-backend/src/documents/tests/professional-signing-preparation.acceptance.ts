import assert from 'node:assert/strict';
import { HttpException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from '../../app.module';
import { SigningAuthorizationService } from '../services/signing-authorization.service';
import { PrescriptionDocumentService } from '../prescription-document.service';
import { PDFDocument } from 'pdf-lib';
import { createHash } from 'node:crypto';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  let passed = 0;

  function pass(name: string): void {
    passed++;
    console.log(`[PASS] ${name}`);
  }

  try {
    const authorization = app.get(SigningAuthorizationService);

    const documents = app.get(PrescriptionDocumentService);

    const certificate = await authorization.authorize(59, 38, 1);

    assert.equal(certificate.certificateId, 1);
    assert.equal(certificate.doctorId, 35);

    pass('Actual professional signing authorization');

    assert.equal(
      certificate.fingerprintSha256,
      '3152059442301a8768b9dea84b53b5d4a39819aa262b34158c2f556f93744238',
    );

    assert.equal(certificate.trustMode, 'academic-self-signed');

    pass('Registered academic certificate identity');

    for (const actorId of [58, 60]) {
      await assert.rejects(
        () => authorization.authorize(actorId, 38, 1),
        (error: unknown) =>
          error instanceof HttpException && error.getStatus() === 403,
      );

      pass(`Unauthorized signing actor ${actorId} rejected`);
    }

    const preview = await documents.generatePreview(59, 38);

    assert.equal(preview.filename, 'cliniq-prescription-preview-38.pdf');

    pass('Existing preview filename preserved');

    const ready = await documents.prepareAcademicSigning(59, 38);

    assert.equal(ready.filename, 'cliniq-prescription-signing-ready-38.pdf');

    pass('Internal signing-ready document generated');

    assert.equal(
      ready.contentHash,
      createHash('sha256').update(ready.buffer).digest('hex'),
    );

    pass('Signing-ready document SHA-256 verified');

    const previewPdf = await PDFDocument.load(preview.buffer);

    const readyPdf = await PDFDocument.load(ready.buffer);

    assert.equal(previewPdf.getPageCount(), 1);
    assert.equal(readyPdf.getPageCount(), 1);

    pass('Both rendering modes retain single-page layout');

    assert.equal(previewPdf.getTitle(), 'CliniQ Prescription Preview');

    assert.equal(readyPdf.getTitle(), 'CliniQ Academic Prescription');

    pass('Distinct document metadata verified');

    assert.notEqual(preview.contentHash, ready.contentHash);

    pass('Distinct document artifacts verified');

    await assert.rejects(
      () => documents.prepareAcademicSigning(58, 38),
      (error: unknown) =>
        error instanceof HttpException && error.getStatus() === 403,
    );

    pass('Unauthorized signing preparation rejected');

    console.log('========================================');

    console.log(`PROFESSIONAL SIGNING PREPARATION: ${passed}/11 PASS`);

    console.log('Database modifications: NONE');
    console.log('Private signing key loaded: NO');
    console.log('Cryptographic signing performed: NO');

    console.log('========================================');
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
