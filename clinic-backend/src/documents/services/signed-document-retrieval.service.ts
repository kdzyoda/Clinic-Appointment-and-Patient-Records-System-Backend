import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  InternalServerErrorException,
  HttpException,
} from '@nestjs/common';

import { QueryFailedError } from 'typeorm';
import { createHash } from 'node:crypto';
import { loadEnvironment } from '../../config/env.validation';

import { DocumentDatabaseService } from '../../database/services/document-database.service';

import { DocumentStorageService } from './document-storage.service';

import type { RetrievedSignedPrescriptionMetadata } from '../interfaces/document-persistence.interface';

export interface RetrievedPrescriptionPdf {
  buffer: Buffer;
  filename: string;
  contentHash: string;
  certificateRevoked: boolean;
}

@Injectable()
export class SignedDocumentRetrievalService {
  private readonly uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

  private readonly hashPattern = /^[0-9a-f]{64}$/;

  constructor(
    private readonly database: DocumentDatabaseService,
    private readonly storage: DocumentStorageService,
  ) {}

  async retrieve(
    actorId: number,
    documentId: string,
  ): Promise<RetrievedPrescriptionPdf> {
    if (
      !Number.isSafeInteger(actorId) ||
      actorId <= 0 ||
      actorId > 2147483647
    ) {
      throw new BadRequestException('Invalid document requester.');
    }

    if (typeof documentId !== 'string' || !this.uuidPattern.test(documentId)) {
      throw new BadRequestException('Invalid document identifier.');
    }

    try {
      const rows = await this.database
        .getConnection()
        .query<{ payload: RetrievedSignedPrescriptionMetadata }[]>(
          `
          SELECT
            clinic_api.get_signed_prescription_document(
              $1::integer,
              $2::uuid
            ) AS payload
          `,
          [actorId, documentId],
        );

      if (rows.length !== 1) {
        throw new InternalServerErrorException(
          'Invalid document retrieval response.',
        );
      }

      const metadata = rows[0].payload;

      if (
        !metadata ||
        metadata.documentId !== documentId ||
        metadata.documentStatus !== 'signed' ||
        metadata.storageKey !== `prescriptions/${documentId}.pdf` ||
        metadata.documentNumber !==
          `CLQ-RX-${documentId.replace(/-/g, '').toUpperCase()}` ||
        typeof metadata.contentHash !== 'string' ||
        !this.hashPattern.test(metadata.contentHash) ||
        typeof metadata.certificateFingerprint !== 'string' ||
        !this.hashPattern.test(metadata.certificateFingerprint) ||
        !Number.isSafeInteger(metadata.version) ||
        metadata.version <= 0 ||
        !Number.isSafeInteger(metadata.certificateId) ||
        metadata.certificateId <= 0 ||
        !Number.isSafeInteger(metadata.medicalRecordId) ||
        metadata.medicalRecordId <= 0 ||
        !Number.isFinite(Date.parse(metadata.createdAt)) ||
        !Number.isFinite(Date.parse(metadata.signedAt)) ||
        Date.parse(metadata.signedAt) < Date.parse(metadata.createdAt) ||
        (metadata.certificateRevokedAt !== null &&
          (typeof metadata.certificateRevokedAt !== 'string' ||
            !Number.isFinite(Date.parse(metadata.certificateRevokedAt))))
      ) {
        throw new InternalServerErrorException(
          'Invalid signed document metadata.',
        );
      }

      let buffer: Buffer;

      try {
        const env = loadEnvironment('runtime');

        if (env.NODE_ENV === 'production') {
          const contentRows = await this.database
            .getConnection()
            .query<{ pdf_bytes: Buffer }[]>(
              `
                SELECT
                  clinic_api.get_signed_prescription_content(
                    $1::integer,
                    $2::uuid
                  ) AS pdf_bytes
              `,
              [actorId, documentId],
            );

          if (contentRows.length !== 1) {
            throw new Error('Invalid binary retrieval response.');
          }

          buffer = contentRows[0].pdf_bytes;

          if (
            !Buffer.isBuffer(buffer) ||
            buffer.length < 100 ||
            buffer.length > 10 * 1024 * 1024 ||
            buffer.subarray(0, 5).toString('ascii') !== '%PDF-' ||
            createHash('sha256').update(buffer).digest('hex') !==
              metadata.contentHash
          ) {
            throw new Error('Database document integrity verification failed.');
          }
        } else {
          buffer = await this.storage.read(
            metadata.storageKey,
            metadata.contentHash,
          );
        }
      } catch {
        throw new InternalServerErrorException(
          'Stored prescription is unavailable or failed integrity verification.',
        );
      }

      return {
        buffer,
        filename: `${metadata.documentNumber}.pdf`,
        contentHash: metadata.contentHash,
        certificateRevoked: metadata.certificateRevokedAt !== null,
      };
    } catch (error: unknown) {
      if (error instanceof HttpException) {
        throw error;
      }

      if (error instanceof QueryFailedError) {
        const driver = error.driverError as {
          code?: string;
        };

        if (driver.code === '42501') {
          throw new ForbiddenException('Document retrieval is not authorized.');
        }

        if (driver.code === 'P0002') {
          throw new NotFoundException('Signed prescription not found.');
        }
      }

      throw new InternalServerErrorException(
        'Signed prescription retrieval failed.',
      );
    }
  }
}
