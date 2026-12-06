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
  CreateMedicalRecordDto,
  UpdateMedicalRecordDto,
} from './dto/medical-record.dto';

import { ClinicalDetailsHelper } from './helpers/clinical-details.helper';

export interface MedicalRecord {
  medical_record_id: number;
  appointment_id: number;
  author_doctor_id: number;
  diagnosis: string | null;
  treatment: string | null;
  notes: string | null;
  known_allergies?: string | null;
  prescription_notes?: string | null;
  finalized_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface MedicalRecordCreationResult {
  medicalRecordId: number;
  appointmentId: number;
  status: 'draft';
}

export interface MedicalRecordUpdateResult {
  medicalRecordId: number;
  status: 'draft';
  updated: boolean;
}

export interface MedicalRecordFinalizationResult {
  medicalRecordId: number;
  finalizedAt: Date;
  status: 'finalized';
}

@Injectable()
export class MedicalRecordService {
  private readonly details: ClinicalDetailsHelper;

  constructor(
    private readonly database: ClinicalDatabaseService,
    private readonly encryption: FieldEncryptionService,
  ) {
    this.details = new ClinicalDetailsHelper(encryption);
  }

  private encryptField(
    value: string | null | undefined,
    field: string,
  ): string | null {
    if (value === undefined || value === null) {
      return null;
    }

    return this.encryption.encrypt(value, `medical_record.${field}`);
  }

  private decryptField(value: string | null, field: string): string | null {
    if (value === null) {
      return null;
    }

    return this.encryption.decrypt(value, `medical_record.${field}`);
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

        case '23505':
          throw new ConflictException('Medical record already exists');

        case '55000':
          throw new ConflictException(
            'Medical record operation conflicts with its current state',
          );

        case '40001':
        case '40P01':
          throw new ConflictException(
            'Concurrent clinical operation. Please retry.',
          );

        case '23514':
        case '23503':
        case '22023':
          throw new BadRequestException('Invalid clinical record operation');
      }
    }

    throw error;
  }

  async create(
    actorId: number,
    appointmentId: number,
    dto: CreateMedicalRecordDto,
  ): Promise<MedicalRecordCreationResult> {
    try {
      return await this.database
        .getConnection()
        .transaction('READ COMMITTED', async (manager) => {
          const rows = await manager.query<{ medical_record_id: number }[]>(
            `
                SELECT clinic_api.create_medical_record(
                  $1,$2,$3,$4,$5
                ) AS medical_record_id
              `,
            [
              actorId,
              appointmentId,
              this.encryptField(dto.diagnosis, 'diagnosis'),
              this.encryptField(dto.treatment, 'treatment'),
              this.encryptField(dto.notes, 'notes'),
            ],
          );

          const recordId = rows[0].medical_record_id;

          await this.details.updateRecordDetails(
            manager,
            actorId,
            recordId,
            dto,
          );

          return {
            medicalRecordId: recordId,
            appointmentId,
            status: 'draft',
          };
        });
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async get(actorId: number, appointmentId: number): Promise<MedicalRecord> {
    try {
      return await this.database
        .getConnection()
        .transaction('REPEATABLE READ', async (manager) => {
          const rows = await manager.query<MedicalRecord[]>(
            `
                SELECT *
                FROM clinic_api.get_medical_record(
                  $1,$2
                )
              `,
            [actorId, appointmentId],
          );

          if (rows.length !== 1) {
            throw new NotFoundException('Medical record not found');
          }

          const record = rows[0];

          const details = await this.details.getRecordDetails(
            manager,
            actorId,
            record.medical_record_id,
          );

          return {
            ...record,

            diagnosis: this.decryptField(record.diagnosis, 'diagnosis'),

            treatment: this.decryptField(record.treatment, 'treatment'),

            notes: this.decryptField(record.notes, 'notes'),

            known_allergies: details.knownAllergies,

            prescription_notes: details.prescriptionNotes,
          };
        });
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async update(
    actorId: number,
    recordId: number,
    dto: UpdateMedicalRecordDto,
  ): Promise<MedicalRecordUpdateResult> {
    const setDiagnosis = dto.diagnosis !== undefined;

    const setTreatment = dto.treatment !== undefined;

    const setNotes = dto.notes !== undefined;

    const setAllergies = dto.knownAllergies !== undefined;

    const setPrescriptionNotes = dto.prescriptionNotes !== undefined;

    const hasOriginalFields = setDiagnosis || setTreatment || setNotes;

    const hasAdditionalFields = setAllergies || setPrescriptionNotes;

    if (!hasOriginalFields && !hasAdditionalFields) {
      throw new BadRequestException('No clinical fields supplied');
    }

    try {
      return await this.database
        .getConnection()
        .transaction('READ COMMITTED', async (manager) => {
          if (hasOriginalFields) {
            const rows = await manager.query<{ updated: boolean }[]>(
              `
                  SELECT clinic_api.update_medical_record(
                    $1,$2,$3,$4,$5,$6,$7,$8
                  ) AS updated
                `,
              [
                actorId,
                recordId,
                this.encryptField(dto.diagnosis, 'diagnosis'),
                this.encryptField(dto.treatment, 'treatment'),
                this.encryptField(dto.notes, 'notes'),
                setDiagnosis,
                setTreatment,
                setNotes,
              ],
            );

            if (rows[0]?.updated !== true) {
              throw new NotFoundException('Medical record not found');
            }
          }

          await this.details.updateRecordDetails(
            manager,
            actorId,
            recordId,
            dto,
          );

          return {
            medicalRecordId: recordId,
            status: 'draft',
            updated: true,
          };
        });
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async finalize(
    actorId: number,
    recordId: number,
  ): Promise<MedicalRecordFinalizationResult> {
    try {
      const rows = await this.database
        .getConnection()
        .query<{ finalized_at: Date }[]>(
          `
            SELECT clinic_api.finalize_medical_record(
              $1,$2
            ) AS finalized_at
          `,
          [actorId, recordId],
        );

      return {
        medicalRecordId: recordId,
        finalizedAt: rows[0].finalized_at,
        status: 'finalized',
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }
}
