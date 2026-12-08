import { loadEnvironment } from '../../config/env.validation';
import {
  resolveDocumentStorageRoot,
  verifyPrivateStorageRoot,
} from '../../config/document.config';

import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';

import { createHash } from 'node:crypto';

import { lstat, realpath, open, unlink } from 'node:fs/promises';

import { join, resolve, dirname, basename, isAbsolute } from 'node:path';

import type { StoredPrescriptionDocument } from '../interfaces/document-persistence.interface';

@Injectable()
export class DocumentStorageService {
  private readonly maxDocumentBytes = 10 * 1024 * 1024;

  private readonly storageKeyPattern =
    /^prescriptions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/;

  private readonly hashPattern = /^[0-9a-f]{64}$/;

  private readonly root: string;

  constructor() {
    const env = loadEnvironment('runtime');

    this.root = resolveDocumentStorageRoot(env);

    if (env.NODE_ENV === 'production') {
      verifyPrivateStorageRoot(this.root);
    }
  }

  private sha256(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  private validateHash(contentHash: string): void {
    if (
      typeof contentHash !== 'string' ||
      !this.hashPattern.test(contentHash)
    ) {
      throw new BadRequestException('Invalid document content hash.');
    }
  }

  private validatePdf(buffer: Buffer): void {
    if (
      !Buffer.isBuffer(buffer) ||
      buffer.length < 100 ||
      buffer.length > this.maxDocumentBytes ||
      buffer.subarray(0, 5).toString('ascii') !== '%PDF-'
    ) {
      throw new BadRequestException('Invalid document content.');
    }
  }

  private errorCode(error: unknown): string | undefined {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string'
    ) {
      return error.code;
    }

    return undefined;
  }

  private async resolveStoragePath(storageKey: string): Promise<string> {
    if (
      typeof storageKey !== 'string' ||
      !this.storageKeyPattern.test(storageKey) ||
      isAbsolute(storageKey)
    ) {
      throw new BadRequestException('Invalid document storage key.');
    }

    const directory = join(this.root, 'prescriptions');

    try {
      const rootStats = await lstat(this.root);

      const directoryStats = await lstat(directory);

      if (
        !rootStats.isDirectory() ||
        rootStats.isSymbolicLink() ||
        !directoryStats.isDirectory() ||
        directoryStats.isSymbolicLink()
      ) {
        throw new Error('Invalid protected storage directory.');
      }

      const actualRoot = await realpath(this.root);

      const actualDirectory = await realpath(directory);

      if (actualDirectory !== join(actualRoot, 'prescriptions')) {
        throw new Error('Protected storage directory mismatch.');
      }

      const filename = basename(storageKey);

      const destination = resolve(actualDirectory, filename);

      if (dirname(destination) !== actualDirectory) {
        throw new Error('Invalid document destination.');
      }

      return destination;
    } catch {
      throw new InternalServerErrorException(
        'Protected document storage unavailable.',
      );
    }
  }

  async store(
    storageKey: string,
    buffer: Buffer,
    expectedHash: string,
  ): Promise<StoredPrescriptionDocument> {
    this.validateHash(expectedHash);
    this.validatePdf(buffer);

    const contentHash = this.sha256(buffer);

    if (contentHash !== expectedHash) {
      throw new BadRequestException('Document content integrity mismatch.');
    }

    const destination = await this.resolveStoragePath(storageKey);

    let created = false;

    try {
      const file = await open(destination, 'wx', 0o600);

      created = true;

      try {
        await file.writeFile(buffer);
        await file.sync();
      } finally {
        await file.close();
      }

      const persisted = await this.read(storageKey, expectedHash);

      return {
        storageKey,
        contentHash,
        byteLength: persisted.length,
      };
    } catch (error: unknown) {
      if (!created && this.errorCode(error) === 'EEXIST') {
        throw new ConflictException('Document already exists.');
      }

      if (created) {
        try {
          await unlink(destination);
        } catch {
          throw new InternalServerErrorException(
            'Document write failed; storage reconciliation required.',
          );
        }
      }

      throw new InternalServerErrorException(
        'Unable to store prescription document.',
      );
    }
  }

  async read(storageKey: string, expectedHash: string): Promise<Buffer> {
    this.validateHash(expectedHash);

    const destination = await this.resolveStoragePath(storageKey);

    try {
      const before = await lstat(destination);

      if (
        !before.isFile() ||
        before.isSymbolicLink() ||
        before.nlink !== 1 ||
        before.size < 100 ||
        before.size > this.maxDocumentBytes
      ) {
        throw new Error('Invalid stored document.');
      }

      const file = await open(destination, 'r');

      let buffer: Buffer;

      try {
        const current = await file.stat();

        if (
          !current.isFile() ||
          current.nlink !== 1 ||
          current.size !== before.size ||
          current.dev !== before.dev ||
          current.ino !== before.ino
        ) {
          throw new Error('Stored document identity mismatch.');
        }

        buffer = Buffer.alloc(current.size);

        const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);

        if (bytesRead !== buffer.length) {
          throw new Error('Incomplete document read.');
        }

        const after = await file.stat();

        if (after.size !== current.size) {
          throw new Error('Stored document size changed.');
        }
      } finally {
        await file.close();
      }

      this.validatePdf(buffer);

      if (this.sha256(buffer) !== expectedHash) {
        throw new Error('Stored document integrity mismatch.');
      }

      return buffer;
    } catch (error: unknown) {
      if (this.errorCode(error) === 'ENOENT') {
        throw new NotFoundException('Stored prescription document not found.');
      }

      throw new InternalServerErrorException(
        'Stored prescription integrity verification failed.',
      );
    }
  }
}
