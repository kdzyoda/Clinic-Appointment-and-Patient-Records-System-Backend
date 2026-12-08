import { loadEnvironment } from '../../config/env.validation';
import {
  resolveDocumentStorageRoot,
  resolveCmsVerificationDirectory,
} from '../../config/document.config';

import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
  HttpException,
  Logger,
} from '@nestjs/common';

import { createHash } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { QueryFailedError } from 'typeorm';

import { DocumentDatabaseService } from '../../database/services/document-database.service';
import { PrescriptionDocumentService } from '../prescription-document.service';
import { SigningAuthorizationService } from './signing-authorization.service';
import { PdfSigningService } from './pdf-signing.service';
import { DocumentStorageService } from './document-storage.service';
import { verifyAcademicPdf } from '../helpers/academic-pdf-verification.helper';

import type {
  PrescriptionDocumentDraft,
  SignedPrescriptionMetadata,
} from '../interfaces/document-persistence.interface';

@Injectable()
export class DocumentIssuanceService {
  private readonly logger = new Logger(DocumentIssuanceService.name);

  constructor(
    private readonly database: DocumentDatabaseService,
    private readonly documents: PrescriptionDocumentService,
    private readonly authorization: SigningAuthorizationService,
    private readonly signing: PdfSigningService,
    private readonly storage: DocumentStorageService,
  ) {}

  private validateId(value: number): void {
    if (!Number.isSafeInteger(value) || value <= 0 || value > 2147483647) {
      throw new BadRequestException('Invalid issuance identifier.');
    }
  }

  private sha256(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  private handleError(error: unknown): never {
    if (error instanceof HttpException) {
      throw error;
    }

    if (error instanceof QueryFailedError) {
      const driver = error.driverError as {
        code?: string;
      };

      switch (driver.code) {
        case '42501':
          throw new ForbiddenException('Document issuance is not authorized.');

        case 'P0002':
          throw new NotFoundException('Document resource not found.');

        case '22023':
          throw new BadRequestException('Invalid document issuance input.');

        case '55000':
        case '23505':
        case '23514':
        case '40001':
        case '40P01':
          throw new ConflictException(
            'Document issuance could not be completed.',
          );
      }
    }

    throw new InternalServerErrorException('Document issuance failed.');
  }

  private validateDraft(
    draft: PrescriptionDocumentDraft,
    recordId: number,
  ): void {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

    if (
      !draft ||
      !uuidPattern.test(draft.documentId) ||
      draft.medicalRecordId !== recordId ||
      draft.documentStatus !== 'draft' ||
      !Number.isSafeInteger(draft.version) ||
      draft.version <= 0 ||
      draft.storageKey !== `prescriptions/${draft.documentId}.pdf` ||
      draft.documentNumber !==
        `CLQ-RX-${draft.documentId.replace(/-/g, '').toUpperCase()}` ||
      !Number.isFinite(Date.parse(draft.createdAt))
    ) {
      throw new Error('Invalid document draft metadata.');
    }
  }

  private async cleanupRolledBackFile(
    draft: PrescriptionDocumentDraft,
    contentHash: string,
  ): Promise<void> {
    const env = loadEnvironment('runtime');

    // Confirm that the file still matches the
    // artifact created by this transaction.

    await this.storage.read(draft.storageKey, contentHash);

    const filePath = join(
      resolveDocumentStorageRoot(env),
      'prescriptions',
      `${draft.documentId}.pdf`,
    );

    await unlink(filePath);
  }

  async issueAcademicPrescription(
    actorId: number,
    recordId: number,
    certificateId: number,
    signingBundle: Buffer,
    passphrase: string,
  ): Promise<SignedPrescriptionMetadata> {
    this.validateId(actorId);
    this.validateId(recordId);
    this.validateId(certificateId);

    if (
      !Buffer.isBuffer(signingBundle) ||
      signingBundle.length === 0 ||
      signingBundle.length > 1024 * 1024 ||
      typeof passphrase !== 'string' ||
      passphrase.length === 0
    ) {
      throw new BadRequestException('Invalid academic signing credentials.');
    }

    const env = loadEnvironment('runtime');

    // Obtain authorization and render before
    // opening the issuance transaction.

    const certificate = await this.authorization.authorize(
      actorId,
      recordId,
      certificateId,
    );

    const prepared = await this.documents.prepareAcademicSigning(
      actorId,
      recordId,
    );

    if (this.sha256(prepared.buffer) !== prepared.contentHash) {
      throw new InternalServerErrorException(
        'Prepared document integrity failed.',
      );
    }

    const privateSigningDirectory = resolveCmsVerificationDirectory(
      env,
      certificate.doctorId,
    );

    const runner = this.database.getConnection().createQueryRunner();

    let draft: PrescriptionDocumentDraft | undefined;

    let storedHash: string | undefined;

    let commitAttempted = false;
    let committed = false;

    try {
      await runner.connect();

      await runner.startTransaction('READ COMMITTED');

      // Keep the local issuance transaction bounded.

      await runner.query("SET LOCAL lock_timeout = '5s'");

      await runner.query("SET LOCAL statement_timeout = '15s'");

      // Draft creation rechecks doctor and
      // certificate eligibility inside the
      // transaction and acquires database locks.

      const draftRows = (await runner.query(
        `
        SELECT
          clinic_api.create_prescription_document_draft(
            $1::integer,
            $2::integer,
            $3::integer,
            $4::text
          ) AS payload
        `,
        [actorId, recordId, certificateId, prepared.contentHash],
      )) as { payload: PrescriptionDocumentDraft }[];

      if (draftRows.length !== 1) {
        throw new Error('Unexpected document draft response.');
      }

      draft = draftRows[0].payload;

      this.validateDraft(draft, recordId);

      const signed = await this.signing.signAcademicPdf(
        prepared.buffer,
        certificate,
        signingBundle,
        passphrase,
        'professional',
      );

      if (
        signed.certificateId !== certificateId ||
        signed.certificateFingerprint !== certificate.fingerprintSha256 ||
        signed.trustMode !== 'academic-self-signed' ||
        this.sha256(signed.buffer) !== signed.contentHash ||
        signed.contentHash === prepared.contentHash
      ) {
        throw new Error('Signed document integrity failed.');
      }

      const verified = verifyAcademicPdf(
        signed.buffer,
        certificate,
        privateSigningDirectory,
      );

      if (
        verified.signerFingerprint !== certificate.fingerprintSha256 ||
        !verified.tamperRejected
      ) {
        throw new Error('Independent signature verification failed.');
      }

      let completedRows: {
        payload: SignedPrescriptionMetadata & {
          byteLength?: number;
        };
      }[];

      if (env.NODE_ENV === 'production') {
        // Persist the original signed PDF bytes and finalize
        // the document using the same database transaction.

        completedRows = (await runner.query(
          `
            SELECT
              clinic_api.complete_prescription_document_with_content(
                $1::integer,
                $2::uuid,
                $3::integer,
                $4::text,
                $5::bytea
              ) AS payload
          `,
          [
            actorId,
            draft.documentId,
            certificateId,
            signed.contentHash,
            signed.buffer,
          ],
        )) as {
          payload: SignedPrescriptionMetadata & {
            byteLength?: number;
          };
        }[];

        storedHash = signed.contentHash;

        if (
          completedRows.length !== 1 ||
          completedRows[0].payload?.byteLength !== signed.buffer.length
        ) {
          throw new Error('Database document persistence verification failed.');
        }
      } else {
        // Retain existing local filesystem compatibility.

        const stored = await this.storage.store(
          draft.storageKey,
          signed.buffer,
          signed.contentHash,
        );

        storedHash = stored.contentHash;

        if (
          stored.storageKey !== draft.storageKey ||
          stored.contentHash !== signed.contentHash ||
          stored.byteLength !== signed.buffer.length
        ) {
          throw new Error('Stored artifact verification failed.');
        }

        completedRows = (await runner.query(
          `
            SELECT
              clinic_api.complete_prescription_document_signing(
                $1::integer,
                $2::uuid,
                $3::integer,
                $4::text
              ) AS payload
          `,
          [
            actorId,
            draft.documentId,
            certificateId,
            storedHash,
          ],
        )) as { payload: SignedPrescriptionMetadata }[];
      }

      if (completedRows.length !== 1) {
        throw new Error('Unexpected signing completion response.');
      }

      const result = completedRows[0].payload;

      if (
        !result ||
        result.documentId !== draft.documentId ||
        result.medicalRecordId !== recordId ||
        result.documentNumber !== draft.documentNumber ||
        result.version !== draft.version ||
        result.storageKey !== draft.storageKey ||
        result.documentStatus !== 'signed' ||
        result.certificateId !== certificateId ||
        result.certificateFingerprint !== verified.signerFingerprint ||
        result.contentHash !== storedHash ||
        result.createdAt !== draft.createdAt ||
        !Number.isFinite(Date.parse(result.signedAt)) ||
        Date.parse(result.signedAt) < Date.parse(result.createdAt)
      ) {
        throw new Error('Invalid completed document metadata.');
      }

      // Once COMMIT is attempted, a connection
      // failure may leave its outcome uncertain.

      commitAttempted = true;

      await runner.commitTransaction();

      committed = true;

      return result;
    } catch (error: unknown) {
      let rollbackConfirmed = false;

      if (!committed && runner.isTransactionActive) {
        try {
          await runner.rollbackTransaction();

          rollbackConfirmed = true;
        } catch {
          this.logger.error(
            'Document transaction rollback could not be confirmed.',
          );
        }
      }

      if (
        env.NODE_ENV !== 'production' &&
        !commitAttempted &&
        rollbackConfirmed &&
        draft &&
        storedHash
      ) {
        try {
          await this.cleanupRolledBackFile(draft, storedHash);
        } catch {
          this.logger.error(
            `Storage reconciliation required for document ${draft.documentId}.`,
          );

          throw new InternalServerErrorException(
            'Document rollback requires storage reconciliation.',
          );
        }
      } else if (
        !committed &&
        draft &&
        (
          commitAttempted ||
          (!rollbackConfirmed && storedHash !== undefined)
        )
      ) {
        this.logger.error(
          `Document commit outcome requires reconciliation: ${draft.documentId}.`,
        );

        throw new InternalServerErrorException(
          'Document issuance outcome requires reconciliation.',
        );
      }

      return this.handleError(error);
    } finally {
      try {
        await runner.release();
      } catch {
        this.logger.error('Document query runner release failed.');
      }
    }
  }
}
