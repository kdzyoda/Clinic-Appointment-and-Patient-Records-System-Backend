import assert from 'node:assert/strict';

import { HttpException } from '@nestjs/common';

import { createHash, randomUUID } from 'node:crypto';

import { readFile, writeFile, unlink } from 'node:fs/promises';

import { join } from 'node:path';

import { DocumentStorageService } from '../services/document-storage.service';

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

async function main(): Promise<void> {
  const localAppData = process.env.LOCALAPPDATA;

  if (!localAppData) {
    throw new Error('LOCALAPPDATA unavailable.');
  }

  const root = join(localAppData, 'ClinicBackend');

  const originalPath = join(
    root,
    'private-signing',
    'doctor-35',
    'professional-signed-tests',
    'cliniq-prescription-38-academic-signed.pdf',
  );

  const expectedHash =
    'ae37c595a5c95d5180a473e997d57d8e41aa9b5c0241ecb3333e1f7022705018';

  const original = await readFile(originalPath);

  const storage = new DocumentStorageService();

  const documentId = randomUUID();

  const storageKey = `prescriptions/${documentId}.pdf`;

  const testPath = join(
    root,
    'private-documents',
    'prescriptions',
    `${documentId}.pdf`,
  );

  let created = false;
  let passed = 0;

  function pass(name: string): void {
    passed++;
    console.log(`[PASS ${passed}] ${name}`);
  }

  async function expectStatus(
    operation: () => Promise<unknown>,
    status: number,
    name: string,
  ): Promise<void> {
    await assert.rejects(
      operation,
      (error: unknown) =>
        error instanceof HttpException && error.getStatus() === status,
    );

    pass(name);
  }

  try {
    assert.equal(sha256(original), expectedHash);

    assert.equal(original.length, 34905);

    pass('Original signed artifact verified');

    const stored = await storage.store(storageKey, original, expectedHash);

    created = true;

    assert.equal(stored.storageKey, storageKey);

    assert.equal(stored.contentHash, expectedHash);

    assert.equal(stored.byteLength, original.length);

    pass('Protected document storage successful');

    const retrieved = await storage.read(storageKey, expectedHash);

    assert.ok(retrieved.equals(original));

    pass('Retrieved PDF matches original bytes');

    await expectStatus(
      () => storage.store(storageKey, original, expectedHash),
      409,
      'Duplicate file creation rejected',
    );

    assert.equal(sha256(await readFile(testPath)), expectedHash);

    pass('Existing document preserved after duplicate rejection');

    const invalidKeys = [
      '../outside.pdf',
      'prescriptions/../../outside.pdf',
      'C:/outside.pdf',
      '/outside.pdf',
      'prescriptions\\outside.pdf',
      'prescriptions/not-a-uuid.pdf',
      'prescriptions/abc.pdf.exe',
      'private-signing/doctor-35.p12',
    ];

    for (const key of invalidKeys) {
      await assert.rejects(
        () => storage.read(key, expectedHash),
        (error: unknown) =>
          error instanceof HttpException && error.getStatus() === 400,
      );
    }

    pass('All eight invalid storage keys rejected');

    await expectStatus(
      () => storage.read(storageKey, 'invalid-hash'),
      400,
      'Invalid SHA256 format rejected',
    );

    await expectStatus(
      () =>
        storage.store(
          `prescriptions/${randomUUID()}.pdf`,
          original,
          '0'.repeat(64),
        ),
      400,
      'Incorrect document hash rejected',
    );

    const invalidPdf = Buffer.alloc(200, 0x41);

    await expectStatus(
      () =>
        storage.store(
          `prescriptions/${randomUUID()}.pdf`,
          invalidPdf,
          sha256(invalidPdf),
        ),
      400,
      'Invalid PDF content rejected',
    );

    const oversized = Buffer.alloc(10 * 1024 * 1024 + 1);

    oversized.write('%PDF-', 0, 'ascii');

    await expectStatus(
      () =>
        storage.store(
          `prescriptions/${randomUUID()}.pdf`,
          oversized,
          sha256(oversized),
        ),
      400,
      'Oversized document rejected',
    );

    await expectStatus(
      () => storage.read(`prescriptions/${randomUUID()}.pdf`, expectedHash),
      404,
      'Missing document handled correctly',
    );

    // Modify only the temporary acceptance copy.

    const tampered = Buffer.from(original);

    tampered[Math.floor(tampered.length / 2)] ^= 1;

    await writeFile(testPath, tampered);

    await expectStatus(
      () => storage.read(storageKey, expectedHash),
      500,
      'Modified stored document rejected',
    );

    assert.equal(sha256(await readFile(originalPath)), expectedHash);

    pass('Original signed evidence remains unchanged');

    await unlink(testPath);

    created = false;

    await expectStatus(
      () => storage.read(storageKey, expectedHash),
      404,
      'Temporary acceptance artifact removed',
    );

    console.log('========================================');

    console.log(`DOCUMENT STORAGE ACCEPTANCE: ${passed}/14 PASS`);

    console.log('Database modifications: NONE');
    console.log('Original signed artifact: PRESERVED');

    console.log('========================================');
  } finally {
    if (created) {
      await unlink(testPath);
    }
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error
      ? error.message
      : 'Document storage acceptance failed.',
  );

  process.exitCode = 1;
});
