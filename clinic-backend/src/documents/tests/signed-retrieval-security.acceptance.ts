import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  HttpException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';

import { NestFactory } from '@nestjs/core';

import { AppModule } from '../../app.module';
import { DocumentStorageService } from '../services/document-storage.service';
import { SignedDocumentRetrievalService } from '../services/signed-document-retrieval.service';

async function main(): Promise<void> {
  const documentId = '84eefb90-89fc-42e3-a4eb-80df873aeef6';

  const expectedHash =
    '3231adb64df03190d39a54ebce1dad6d2fa4278a0e3848c6a767a333ee90e9bb';

  const localAppData = process.env.LOCALAPPDATA;

  if (!localAppData) {
    throw new Error('LOCALAPPDATA unavailable.');
  }

  const permanentFile = join(
    localAppData,
    'ClinicBackend',
    'private-documents',
    'prescriptions',
    `${documentId}.pdf`,
  );

  function hash(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  let passed = 0;

  function pass(name: string): void {
    passed++;
    console.log(`[PASS ${passed}] ${name}`);
  }

  const original = await readFile(permanentFile);

  assert.equal(hash(original), expectedHash);

  pass('Permanent signed evidence baseline verified');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const retrieval = app.get(SignedDocumentRetrievalService);

    const storage = app.get(DocumentStorageService);

    const legitimate = await retrieval.retrieve(59, documentId);

    assert.ok(legitimate.buffer.equals(original));

    pass('Authorized retrieval baseline verified');

    for (const actorId of [58, 60]) {
      await assert.rejects(
        () => retrieval.retrieve(actorId, documentId),
        (error: unknown) =>
          error instanceof HttpException && error.getStatus() === 403,
      );

      pass(`Direct service authorization rejects actor ${actorId}`);
    }

    const originalRead = storage.read.bind(storage);

    try {
      storage.read = () =>
        Promise.reject(
          new NotFoundException('Synthetic missing-file simulation'),
        );

      await assert.rejects(
        () => retrieval.retrieve(59, documentId),
        (error: unknown) =>
          error instanceof HttpException && error.getStatus() === 500,
      );

      pass('Simulated missing storage file fails closed');

      storage.read = () =>
        Promise.reject(
          new InternalServerErrorException(
            'Synthetic file-integrity simulation',
          ),
        );

      await assert.rejects(
        () => retrieval.retrieve(59, documentId),
        (error: unknown) =>
          error instanceof HttpException && error.getStatus() === 500,
      );

      pass('Simulated storage integrity failure fails closed');

      let storageInvoked = false;

      storage.read = () => {
        storageInvoked = true;

        return Promise.reject(new Error('Unauthorized storage invocation'));
      };

      for (const actorId of [58, 60]) {
        await assert.rejects(
          () => retrieval.retrieve(actorId, documentId),
          (error: unknown) =>
            error instanceof HttpException && error.getStatus() === 403,
        );
      }

      assert.equal(storageInvoked, false);

      pass('Unauthorized actors cannot reach filesystem storage');
    } finally {
      storage.read = originalRead;
    }

    const recovered = await retrieval.retrieve(59, documentId);

    assert.ok(recovered.buffer.equals(original));

    pass('Authorized retrieval restored after simulations');

    const finalFile = await readFile(permanentFile);

    assert.equal(hash(finalFile), expectedHash);

    assert.ok(finalFile.equals(original));

    pass('Permanent signed document remains unchanged');

    assert.equal(passed, 9);

    console.log('========================================');
    console.log(`SIGNED RETRIEVAL SECURITY REGRESSION: ${passed}/9 PASS`);
    console.log('Permanent PDF modifications: NONE');
    console.log('New document issuance: NONE');
    console.log('Storage failures: SIMULATED');
    console.log('========================================');
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error
      ? error.message
      : 'Retrieval security regression failed.',
  );

  process.exitCode = 1;
});
