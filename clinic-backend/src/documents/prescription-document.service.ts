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
  PrescriptionRenderMode,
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

  private decryptNullable(
    value: string | null | undefined,
    context: string,
  ): string | null {
    if (value === null) {
      return null;
    }

    if (typeof value !== 'string' || value.length === 0) {
      throw new Error('Invalid encrypted document field');
    }

    return this.encryption.decrypt(value, context);
  }

  private validateDocumentData(
    source: PrescriptionDocumentData,
    recordId: number,
  ): void {
    if (
      source.medicalRecordId !== recordId ||
      !Number.isSafeInteger(source.appointmentId) ||
      source.appointmentId <= 0 ||
      typeof source.finalizedAt !== 'string' ||
      !Number.isFinite(Date.parse(source.finalizedAt)) ||
      typeof source.scheduledAt !== 'string' ||
      !Number.isFinite(Date.parse(source.scheduledAt)) ||
      !source.patient ||
      !source.doctor ||
      !Array.isArray(source.prescriptions) ||
      source.prescriptions.length === 0
    ) {
      throw new Error('Invalid document data response');
    }

    if (
      typeof source.patient.gender !== 'string' ||
      source.patient.gender.trim().length === 0 ||
      typeof source.doctor.specialty !== 'string' ||
      source.doctor.specialty.trim().length === 0
    ) {
      throw new Error('Invalid document profile details');
    }

    if (
      !Object.prototype.hasOwnProperty.call(source, 'knownAllergies') ||
      !Object.prototype.hasOwnProperty.call(source, 'prescriptionNotes')
    ) {
      throw new Error('Extended clinical fields missing');
    }

    const seen = new Set<number>();

    for (const item of source.prescriptions) {
      if (
        !item ||
        !Number.isSafeInteger(item.prescriptionId) ||
        item.prescriptionId <= 0 ||
        seen.has(item.prescriptionId) ||
        !Object.prototype.hasOwnProperty.call(item, 'quantity')
      ) {
        throw new Error('Invalid prescription document item');
      }

      seen.add(item.prescriptionId);
    }
  }

  async generatePreview(
    actorId: number,
    recordId: number,
  ): Promise<GeneratedPrescriptionPdf> {
    return this.generateDocument(actorId, recordId, 'preview');
  }

  async prepareAcademicSigning(
    actorId: number,
    recordId: number,
  ): Promise<GeneratedPrescriptionPdf> {
    return this.generateDocument(actorId, recordId, 'academic-signing');
  }

  private async generateDocument(
    actorId: number,
    recordId: number,
    mode: PrescriptionRenderMode,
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

      this.validateDocumentData(source, recordId);

      const data: PrescriptionDocumentData = {
        ...source,

        knownAllergies: this.decryptNullable(
          source.knownAllergies,
          'medical_record.known_allergies',
        ),

        prescriptionNotes: this.decryptNullable(
          source.prescriptionNotes,
          'medical_record.prescription_notes',
        ),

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

          instructions: this.decryptNullable(
            item.instructions,
            'prescription.instructions',
          ),

          quantity: this.decryptNullable(
            item.quantity,
            'prescription.quantity',
          ),
        })),
      };

      const buffer = await this.renderer.render(data, mode);

      if (
        buffer.length === 0 ||
        buffer.subarray(0, 5).toString('ascii') !== '%PDF-'
      ) {
        throw new Error('Invalid generated PDF');
      }

      const contentHash = createHash('sha256').update(buffer).digest('hex');

      return {
        buffer,
        filename:
          mode === 'academic-signing'
            ? `cliniq-prescription-signing-ready-${recordId}.pdf`
            : `cliniq-prescription-preview-${recordId}.pdf`,
        contentHash,
      };
    } catch (error: unknown) {
      this.handleError(error);
    }
  }
}
