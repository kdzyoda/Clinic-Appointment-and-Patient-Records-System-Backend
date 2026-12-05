import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';

import { createHash } from 'node:crypto';

import { QueryFailedError } from 'typeorm';

import { DocumentDatabaseService } from '../database/services/document-database.service';

import { FieldEncryptionService } from '../security/field-encryption.service';

import { PrescriptionPdfRenderer } from './renderers/prescription-pdf.renderer';

import type {
  PrescriptionDocumentData,
  GeneratedPrescriptionPdf,
} from './interfaces/prescription-document.interface';

@Injectable()
export class PrescriptionDocumentService {
  constructor(
    private readonly database: DocumentDatabaseService,
    private readonly encryption: FieldEncryptionService,
    private readonly renderer: PrescriptionPdfRenderer,
  ) {}

  private handleError(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driver = error.driverError as {
        code?: string;
      };

      switch (driver.code) {
        case '42501':
          throw new ForbiddenException('Insufficient document privileges');

        case 'P0002':
          throw new NotFoundException('Clinical resource not found');

        case '55000':
          throw new ConflictException(
            'Completed consultation with active prescriptions required',
          );
      }
    }

    throw new InternalServerErrorException(
      'Prescription document generation failed',
    );
  }

  async generatePreview(
    actorId: number,
    recordId: number,
  ): Promise<GeneratedPrescriptionPdf> {
    try {
      const rows = await this.database
        .getConnection()
        .query<{ payload: PrescriptionDocumentData }[]>(
          `
          SELECT
            clinic_api.get_prescription_document_data(
              $1,
              $2
            ) AS payload
          `,
          [actorId, recordId],
        );

      if (rows.length !== 1 || !rows[0].payload) {
        throw new Error('Unexpected document data response');
      }

      const source = rows[0].payload;

      const data: PrescriptionDocumentData = {
        ...source,

        prescriptions: source.prescriptions.map((item) => ({
          ...item,

          medicationName: this.encryption.decrypt(
            item.medicationName,
            'prescription.medication_name',
          ),

          dosage: this.encryption.decrypt(item.dosage, 'prescription.dosage'),

          frequency: this.encryption.decrypt(
            item.frequency,
            'prescription.frequency',
          ),

          duration: this.encryption.decrypt(
            item.duration,
            'prescription.duration',
          ),

          instructions:
            item.instructions === null
              ? null
              : this.encryption.decrypt(
                  item.instructions,
                  'prescription.instructions',
                ),
        })),
      };

      const buffer = await this.renderer.render(data);

      if (
        buffer.length === 0 ||
        buffer.subarray(0, 5).toString('ascii') !== '%PDF-'
      ) {
        throw new Error('Invalid generated PDF');
      }

      const contentHash = createHash('sha256').update(buffer).digest('hex');

      return {
        buffer,
        filename: `cliniq-prescription-preview-${recordId}.pdf`,
        contentHash,
      };
    } catch (error: unknown) {
      this.handleError(error);
    }
  }
}
