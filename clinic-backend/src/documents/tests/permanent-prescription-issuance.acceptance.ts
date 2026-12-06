import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { createHash } from 'node:crypto';

import { readFileSync, existsSync, readdirSync } from 'node:fs';

import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';

import { AppModule } from '../../app.module';

import { DocumentDatabaseService } from '../../database/services/document-database.service';

import { DocumentIssuanceService } from '../services/document-issuance.service';

import { DocumentStorageService } from '../services/document-storage.service';

import { SigningAuthorizationService } from '../services/signing-authorization.service';

import { verifyAcademicPdf } from '../helpers/academic-pdf-verification.helper';

import type { RetrievedSignedPrescriptionMetadata } from '../interfaces/document-persistence.interface';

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

  const signingDirectory = join(root, 'private-signing', 'doctor-35');

  const bundlePath = join(signingDirectory, 'doctor-35.p12');

  const storageDirectory = join(root, 'private-documents', 'prescriptions');

  const originalPath = join(
    signingDirectory,
    'professional-signed-tests',
    'cliniq-prescription-38-academic-signed.pdf',
  );

  const originalExpectedHash =
    'ae37c595a5c95d5180a473e997d57d8e41aa9b5c0241ecb3333e1f7022705018';

  const certificateFingerprint =
    '3152059442301a8768b9dea84b53b5d4a39819aa262b34158c2f556f93744238';

  let passed = 0;

  function pass(name: string): void {
    passed++;
    console.log(`[PASS ${passed}] ${name}`);
  }

  assert.equal(
    readdirSync(storageDirectory).length,
    0,
    'Permanent storage must be empty.',
  );

  pass('Permanent storage baseline verified');

  assert.equal(sha256(readFileSync(originalPath)), originalExpectedHash);

  pass('Original signed evidence verified');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  let bundle: Buffer | undefined;

  try {
    const issuance = app.get(DocumentIssuanceService);

    const storage = app.get(DocumentStorageService);

    const database = app.get(DocumentDatabaseService);

    const authorization = app.get(SigningAuthorizationService);

    const certificate = await authorization.authorize(59, 38, 1);

    assert.equal(certificate.doctorId, 35);

    assert.equal(certificate.certificateId, 1);

    assert.equal(certificate.fingerprintSha256, certificateFingerprint);

    pass('Professional signing authorization verified');

    bundle = readFileSync(bundlePath);

    assert.ok(bundle.length > 0 && bundle.length <= 1024 * 1024);

    pass('Protected signing bundle loaded');

    // IMPORTANT:
    // This operation creates permanent database
    // metadata and a permanent signed PDF.

    const issued = await issuance.issueAcademicPrescription(
      59,
      38,
      1,
      bundle,
      passphrase,
    );

    console.log('ISSUED DOCUMENT ID:', issued.documentId);

    console.log('ISSUED STORAGE KEY:', issued.storageKey);

    assert.equal(issued.documentStatus, 'signed');

    assert.equal(issued.medicalRecordId, 38);

    assert.equal(issued.certificateId, 1);

    pass('Permanent signed prescription issued');

    assert.equal(issued.version, 1);

    assert.match(
      issued.documentId,
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );

    assert.equal(
      issued.documentNumber,
      `CLQ-RX-${issued.documentId.replace(/-/g, '').toUpperCase()}`,
    );

    pass('Unique document identity and version verified');

    assert.equal(issued.certificateFingerprint, certificateFingerprint);

    assert.ok(Number.isFinite(Date.parse(issued.createdAt)));

    assert.ok(Number.isFinite(Date.parse(issued.signedAt)));

    assert.ok(Date.parse(issued.signedAt) >= Date.parse(issued.createdAt));

    pass('Certificate and issuance timestamps verified');

    const rows = await database
      .getConnection()
      .query<{ payload: RetrievedSignedPrescriptionMetadata }[]>(
        `
        SELECT
          clinic_api.get_signed_prescription_document(
            $1::integer,
            $2::uuid
          ) AS payload
        `,
        [59, issued.documentId],
      );

    assert.equal(rows.length, 1);

    const retrieved = rows[0].payload;

    assert.deepStrictEqual(retrieved, {
      ...issued,
      certificateRevokedAt: null,
    });

    pass('Committed metadata independently retrieved');

    assert.equal(
      retrieved.storageKey,
      `prescriptions/${issued.documentId}.pdf`,
    );

    const storedPdf = await storage.read(
      retrieved.storageKey,
      retrieved.contentHash,
    );

    const filePath = join(storageDirectory, `${issued.documentId}.pdf`);

    assert.ok(existsSync(filePath));

    assert.equal(sha256(storedPdf), retrieved.contentHash);

    assert.ok(storedPdf.equals(readFileSync(filePath)));

    pass('Permanent PDF and database hash match');

    const pdf = await PDFDocument.load(storedPdf);

    assert.equal(pdf.getPageCount(), 1);

    assert.equal(pdf.getTitle(), 'CliniQ Academic Prescription');

    pass('Permanent professional PDF layout preserved');

    const verified = verifyAcademicPdf(
      storedPdf,
      certificate,
      signingDirectory,
    );

    assert.equal(verified.signerFingerprint, certificateFingerprint);

    assert.equal(verified.tamperRejected, true);

    pass('Stored PDF cryptographic signature independently verified');

    assert.equal(sha256(readFileSync(originalPath)), originalExpectedHash);

    assert.deepStrictEqual(readdirSync(storageDirectory), [
      `${issued.documentId}.pdf`,
    ]);

    pass('Exactly one permanent file and original evidence preserved');

    console.log('========================================');

    console.log(`PERMANENT PRESCRIPTION ISSUANCE: ${passed}/12 PASS`);

    console.log(JSON.stringify(retrieved, null, 2));

    console.log('PDF bytes:', storedPdf.length);

    console.log('PDF pages:', pdf.getPageCount());

    console.log('ByteRange:', verified.byteRange);

    console.log('CMS bytes:', verified.cmsBytes);

    console.log('Stored PDF:', filePath);

    console.log('Database modifications: ONE PERMANENT SIGNED DOCUMENT');

    console.log('Trust mode: Academic self-signed');

    console.log('PNPKI-issued: NO');

    console.log('========================================');
  } finally {
    bundle?.fill(0);
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Permanent issuance failed.',
  );

  console.error(
    'Do not retry until database and storage state are reconciled.',
  );

  process.exitCode = 1;
});
