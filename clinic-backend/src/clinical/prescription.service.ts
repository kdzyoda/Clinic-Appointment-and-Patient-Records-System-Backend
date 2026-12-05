import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { QueryFailedError } from 'typeorm';

import { ClinicalDatabaseService } from '../database/services/clinical-database.service';
import { FieldEncryptionService } from '../security/field-encryption.service';

import {
  CreatePrescriptionDto,
  UpdatePrescriptionDto,
} from './dto/prescription.dto';

export interface PrescriptionRecord {
  prescription_id: number;
  medical_record_id: number;
  medication_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface PrescriptionCreationResult {
  prescriptionId: number;
  medicalRecordId: number;
}

export interface PrescriptionListResult {
  data: PrescriptionRecord[];
  count: number;
}

export interface PrescriptionUpdateResult {
  prescriptionId: number;
  updated: boolean;
}

export interface PrescriptionDeletionResult {
  prescriptionId: number;
  deleted: boolean;
}

@Injectable()
export class PrescriptionService {
  constructor(
    private readonly database: ClinicalDatabaseService,
    private readonly encryption: FieldEncryptionService,
  ) {}

  private encryptField(
    value: string | null | undefined,
    field: string,
  ): string | null {
    if (value === undefined || value === null) {
      return null;
    }

    return this.encryption.encrypt(value, `prescription.${field}`);
  }

  private decryptField(value: string, field: string): string {
    return this.encryption.decrypt(value, `prescription.${field}`);
  }

  private handleDatabaseError(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driver = error.driverError as {
        code?: string;
      };

      switch (driver.code) {
        case '42501':
          throw new ForbiddenException('Insufficient clinical privileges');

        case 'P0002':
          throw new NotFoundException('Clinical resource not found');

        case '55000':
        case '23505':
          throw new ConflictException(
            'Prescription operation conflicts with its current state',
          );

        case '23514':
        case '23503':
        case '22023':
          throw new BadRequestException('Invalid prescription operation');
      }
    }

    throw error;
  }

  async create(
    actorId: number,
    recordId: number,
    dto: CreatePrescriptionDto,
  ): Promise<PrescriptionCreationResult> {
    try {
      const rows = await this.database
        .getConnection()
        .query<{ prescription_id: number }[]>(
          `
          SELECT clinic_api.create_prescription(
            $1,$2,$3,$4,$5,$6,$7
          ) AS prescription_id
          `,
          [
            actorId,
            recordId,
            this.encryptField(dto.medicationName, 'medication_name'),
            this.encryptField(dto.dosage, 'dosage'),
            this.encryptField(dto.frequency, 'frequency'),
            this.encryptField(dto.duration, 'duration'),
            this.encryptField(dto.instructions, 'instructions'),
          ],
        );

      return {
        prescriptionId: rows[0].prescription_id,
        medicalRecordId: recordId,
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async list(
    actorId: number,
    recordId: number,
  ): Promise<PrescriptionListResult> {
    try {
      const rows = await this.database
        .getConnection()
        .query<PrescriptionRecord[]>(
          `
          SELECT *
          FROM clinic_api.list_prescriptions($1,$2)
          `,
          [actorId, recordId],
        );

      const data = rows.map((record) => ({
        ...record,
        medication_name: this.decryptField(
          record.medication_name,
          'medication_name',
        ),
        dosage: this.decryptField(record.dosage, 'dosage'),
        frequency: this.decryptField(record.frequency, 'frequency'),
        duration: this.decryptField(record.duration, 'duration'),
        instructions:
          record.instructions === null
            ? null
            : this.decryptField(record.instructions, 'instructions'),
      }));

      return {
        data,
        count: data.length,
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async update(
    actorId: number,
    prescriptionId: number,
    dto: UpdatePrescriptionDto,
  ): Promise<PrescriptionUpdateResult> {
    if (
      dto.medicationName === undefined &&
      dto.dosage === undefined &&
      dto.frequency === undefined &&
      dto.duration === undefined &&
      dto.instructions === undefined
    ) {
      throw new BadRequestException('No prescription changes supplied');
    }

    try {
      const rows = await this.database
        .getConnection()
        .query<{ updated: boolean }[]>(
          `
          SELECT clinic_api.update_prescription(
            $1,$2,$3,$4,$5,$6,$7,$8
          ) AS updated
          `,
          [
            actorId,
            prescriptionId,
            this.encryptField(dto.medicationName, 'medication_name'),
            this.encryptField(dto.dosage, 'dosage'),
            this.encryptField(dto.frequency, 'frequency'),
            this.encryptField(dto.duration, 'duration'),
            this.encryptField(dto.instructions, 'instructions'),
            dto.instructions !== undefined,
          ],
        );

      return {
        prescriptionId,
        updated: rows[0].updated,
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async remove(
    actorId: number,
    prescriptionId: number,
  ): Promise<PrescriptionDeletionResult> {
    try {
      const rows = await this.database
        .getConnection()
        .query<{ deleted: boolean }[]>(
          `
          SELECT clinic_api.delete_prescription(
            $1,$2
          ) AS deleted
          `,
          [actorId, prescriptionId],
        );

      return {
        prescriptionId,
        deleted: rows[0].deleted,
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }
}
