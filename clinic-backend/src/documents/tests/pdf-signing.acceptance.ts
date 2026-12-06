import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

import { DocumentDatabaseService } from '../../database/services/document-database.service';

import { CertificateValidationService } from '../services/certificate-validation.service';
import { SigningAuthorizationService } from '../services/signing-authorization.service';
import { PdfSigningService } from '../services/pdf-signing.service';

async function main(): Promise<void> {
  const database = new DocumentDatabaseService();

  let signingBundle: Buffer | undefined;
  let passed = 0;

  try {
    const localAppData = process.env.LOCALAPPDATA;

    if (!localAppData) {
      throw new Error('LOCALAPPDATA unavailable.');
    }

    const passphrase = readFileSync(0, 'utf8').replace(/\r?\n$/, '');

    if (!passphrase) {
      throw new Error('Signing passphrase is required.');
    }

    const root = join(localAppData, 'ClinicBackend');

    const previewPath = join(
      root,
      'generated-prescriptions',
      'cliniq-prescription-preview-36.pdf',
    );

    const bundlePath = join(
      root,
      'private-signing',
      'doctor-35',
      'doctor-35.p12',
    );

    const outputDir = join(
      root,
      'private-signing',
      'doctor-35',
      'signed-tests',
    );

    mkdirSync(outputDir, { recursive: true });

    const outputPath = join(
      outputDir,
      'cliniq-prescription-36-academic-signed.pdf',
    );

    if (existsSync(outputPath)) {
      throw new Error('Signed test output already exists. Do not overwrite.');
    }

    const unsignedPdf = readFileSync(previewPath);

    const originalHash = createHash('sha256').update(unsignedPdf).digest('hex');

    if (
      originalHash !==
      'd7a96af4b9347209aa1c59839228f7aad9d56fed6c3c26584ab456b4c53d0244'
    ) {
      throw new Error('Original prescription preview mismatch.');
    }

    passed++;
    console.log('[PASS 01] Original PDF integrity verified');

    signingBundle = readFileSync(bundlePath);

    passed++;
    console.log('[PASS 02] Protected PKCS#12 bundle loaded');

    await database.onModuleInit();

    const authorization = new SigningAuthorizationService(
      database,
      new CertificateValidationService(),
    );

    const certificate = await authorization.authorize(59, 36, 1);

    passed++;
    console.log('[PASS 03] Doctor signing eligibility verified');

    const signingService = new PdfSigningService();

    const result = await signingService.signAcademicPdf(
      unsignedPdf,
      certificate,
      signingBundle,
      passphrase,
    );

    passed++;
    console.log('[PASS 04] Cryptographic signing operation completed');

    if (
      !result.buffer.includes(Buffer.from('/ByteRange')) ||
      !result.buffer.includes(Buffer.from('/Contents'))
    ) {
      throw new Error('Expected PDF signature markers missing.');
    }

    passed++;
    console.log('[PASS 05] PDF signature structure markers present');

    const calculatedHash = createHash('sha256')
      .update(result.buffer)
      .digest('hex');

    if (
      calculatedHash !== result.contentHash ||
      calculatedHash === originalHash
    ) {
      throw new Error('Signed PDF hash validation failed.');
    }

    passed++;
    console.log('[PASS 06] Signed PDF SHA-256 verified');

    writeFileSync(outputPath, result.buffer, {
      flag: 'wx',
    });

    passed++;
    console.log('[PASS 07] Signed PDF saved outside Git');

    const savedHash = createHash('sha256')
      .update(readFileSync(outputPath))
      .digest('hex');

    if (savedHash !== result.contentHash) {
      throw new Error('Saved signed PDF integrity mismatch.');
    }

    passed++;
    console.log('[PASS 08] Saved signed PDF integrity verified');

    const originalAfter = createHash('sha256')
      .update(readFileSync(previewPath))
      .digest('hex');

    if (originalAfter !== originalHash) {
      throw new Error('Original preview unexpectedly changed.');
    }

    passed++;
    console.log('[PASS 09] Original unsigned PDF preserved');

    console.log('========================================');
    console.log(`PDF SIGNING TESTS: ${passed}/9 PASS`);
    console.log('Certificate ID:', result.certificateId);
    console.log('Doctor ID:', certificate.doctorId);
    console.log('Signed PDF size:', result.buffer.length);
    console.log('SHA256:', result.contentHash);
    console.log('Saved PDF:', outputPath);
    console.log('Trust mode:', result.trustMode);
    console.log('Independent CMS verification: PENDING');
    console.log('========================================');

    if (passed !== 9) {
      throw new Error('Incomplete signing tests.');
    }
  } catch (error: unknown) {
    console.error('[FAIL] Academic PDF signing acceptance failed.');

    if (error instanceof Error) {
      console.error(error.message);
    }

    process.exitCode = 1;
  } finally {
    signingBundle?.fill(0);

    await database.onModuleDestroy();
  }
}

void main();
