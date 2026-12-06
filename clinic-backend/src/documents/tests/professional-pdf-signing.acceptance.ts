import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';

import { AppModule } from '../../app.module';
import { PrescriptionDocumentService } from '../prescription-document.service';
import { SigningAuthorizationService } from '../services/signing-authorization.service';
import { PdfSigningService } from '../services/pdf-signing.service';
import { verifyAcademicPdf } from '../helpers/academic-pdf-verification.helper';

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

async function main(): Promise<void> {
  const localAppData = process.env.LOCALAPPDATA;

  if (!localAppData) {
    throw new Error('LOCALAPPDATA unavailable.');
  }

  const passphrase = readFileSync(0, 'utf8').replace(/\r?\n$/, '');

  if (!passphrase) {
    throw new Error('Signing passphrase required.');
  }

  const root = join(localAppData, 'ClinicBackend');

  const privateDir = join(root, 'private-signing', 'doctor-35');

  const bundlePath = join(privateDir, 'doctor-35.p12');

  const originalPreviewPath = join(
    root,
    'generated-prescriptions',
    'live-professional',
    'cliniq-prescription-38-live-20261206-225847.pdf',
  );

  const originalExpectedHash =
    '99aaef062d4aa2c51d0fde51686b35b72736ae263e928221e1d7202ab8467888';

  const outputDir = join(privateDir, 'professional-signed-tests');

  const outputPath = join(
    outputDir,
    'cliniq-prescription-38-academic-signed.pdf',
  );

  if (existsSync(outputPath)) {
    throw new Error('Signed output already exists. Do not overwrite.');
  }

  mkdirSync(outputDir, {
    recursive: true,
  });

  let passed = 0;

  function pass(name: string): void {
    passed++;

    console.log(`[PASS ${passed}] ${name}`);
  }

  assert.equal(sha256(readFileSync(originalPreviewPath)), originalExpectedHash);

  pass('Original professional preview integrity');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  let signingBundle: Buffer | undefined;

  try {
    const authorization = app.get(SigningAuthorizationService);

    const documents = app.get(PrescriptionDocumentService);

    const signing = app.get(PdfSigningService);

    const certificate = await authorization.authorize(59, 38, 1);

    assert.equal(certificate.certificateId, 1);
    assert.equal(certificate.doctorId, 35);

    pass('Professional signing authorization');

    const prepared = await documents.prepareAcademicSigning(59, 38);

    assert.equal(prepared.filename, 'cliniq-prescription-signing-ready-38.pdf');

    assert.equal(sha256(prepared.buffer), prepared.contentHash);

    const preparedPdf = await PDFDocument.load(prepared.buffer);

    assert.equal(preparedPdf.getTitle(), 'CliniQ Academic Prescription');

    assert.equal(preparedPdf.getPageCount(), 1);

    pass('Database-driven signing preparation');

    signingBundle = readFileSync(bundlePath);

    assert.ok(signingBundle.length > 0 && signingBundle.length <= 1024 * 1024);

    pass('Protected PKCS12 signing bundle loaded');

    const result = await signing.signAcademicPdf(
      prepared.buffer,
      certificate,
      signingBundle,
      passphrase,
      'professional',
    );

    assert.ok(result.buffer.length > 100);

    assert.equal(result.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

    pass('Professional cryptographic signing completed');

    assert.equal(sha256(result.buffer), result.contentHash);

    assert.notEqual(result.contentHash, prepared.contentHash);

    pass('Signed document SHA-256 integrity');

    const signedPdf = await PDFDocument.load(result.buffer);

    assert.equal(signedPdf.getPageCount(), preparedPdf.getPageCount());

    assert.equal(signedPdf.getTitle(), 'CliniQ Academic Prescription');

    pass('Professional single-page layout preserved');

    const verified = verifyAcademicPdf(result.buffer, certificate, privateDir);

    pass('Independent CMS verification succeeded');

    assert.equal(verified.signerFingerprint, certificate.fingerprintSha256);

    assert.equal(result.certificateFingerprint, verified.signerFingerprint);

    pass('Actual embedded signer matches registered certificate');

    assert.equal(verified.tamperRejected, true);

    pass('Modified signed content rejected');

    const reauthorized = await authorization.authorize(59, 38, 1);

    assert.equal(reauthorized.fingerprintSha256, verified.signerFingerprint);

    pass('Signing authorization rechecked before saving');

    assert.equal(
      sha256(readFileSync(originalPreviewPath)),
      originalExpectedHash,
    );

    pass('Original unsigned artifact preserved');

    writeFileSync(outputPath, result.buffer, { flag: 'wx' });

    assert.equal(sha256(readFileSync(outputPath)), result.contentHash);

    pass('Verified signed artifact saved outside Git');

    console.log('========================================');

    console.log(`PROFESSIONAL CRYPTOGRAPHIC SIGNING: ${passed}/13 PASS`);

    console.log('Record ID: 38');
    console.log('Doctor ID: 35');
    console.log('Certificate ID: 1');
    console.log('Pages:', signedPdf.getPageCount());

    console.log('ByteRange:', verified.byteRange);

    console.log('CMS signature bytes:', verified.cmsBytes);

    console.log('Signer fingerprint:', verified.signerFingerprint);

    console.log('Signed PDF SHA256:', result.contentHash);

    console.log('Signed PDF bytes:', result.buffer.length);

    console.log('Saved PDF:', outputPath);
    console.log('Trust mode: Academic self-signed');
    console.log('PNPKI-issued: NO');
    console.log('Database modifications: NONE');

    console.log('========================================');
  } finally {
    signingBundle?.fill(0);

    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error('[FAIL] Professional cryptographic signing failed.');

  console.error(
    error instanceof Error ? error.message : 'Unknown signing error.',
  );

  process.exitCode = 1;
});
