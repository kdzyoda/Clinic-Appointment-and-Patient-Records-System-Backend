import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { randomBytes } from 'node:crypto';
import { QueryFailedError } from 'typeorm';

import { OpsDatabaseService } from '../database/services/ops-database.service';
import { FieldEncryptionService } from '../security/field-encryption.service';

import { CreatePatientDto, UpdatePatientDto } from './dto/patient.dto';

export interface PatientRecord {
  patient_id: number;
  patient_number: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
}

export interface PatientDetailRecord extends PatientRecord {
  phone: string | null;
  address: string | null;
}

@Injectable()
export class PatientService {
  constructor(
    private readonly database: OpsDatabaseService,
    private readonly encryption: FieldEncryptionService,
  ) {}

  private handleDatabaseError(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driver = error.driverError as {
        code?: string;
      };

      if (driver.code === '42501') {
        throw new ForbiddenException('Insufficient patient access privileges');
      }

      if (
        ['23514', '22023', '22007', '22008', '22001'].includes(
          driver.code ?? '',
        )
      ) {
        throw new BadRequestException('Invalid patient information');
      }

      if (driver.code === '23505') {
        throw new ConflictException('Patient identifier conflict');
      }
    }

    throw error;
  }

  async register(actorId: number, dto: CreatePatientDto) {
    const number = `P-${randomBytes(12).toString('hex').toUpperCase()}`;

    const phone = dto.phone
      ? this.encryption.encrypt(dto.phone, 'patient.phone')
      : null;

    const address = dto.address
      ? this.encryption.encrypt(dto.address, 'patient.address')
      : null;

    try {
      const rows = await this.database
        .getConnection()
        .query<{ patient_id: number }[]>(
          `
          SELECT clinic_api.register_patient(
            $1,$2,$3,$4,$5,$6,$7,$8
          ) AS patient_id
          `,
          [
            actorId,
            number,
            dto.firstName,
            dto.lastName,
            dto.dateOfBirth,
            dto.gender,
            phone,
            address,
          ],
        );

      return this.getPatient(actorId, rows[0].patient_id);
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async list(actorId: number, limit: number, offset: number) {
    try {
      const patients = await this.database
        .getConnection()
        .query<PatientRecord[]>(
          `
          SELECT *
          FROM clinic_api.list_patients($1,$2,$3)
          `,
          [actorId, limit, offset],
        );

      return {
        data: patients,
        limit,
        offset,
        count: patients.length,
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async getPatient(
    actorId: number,
    patientId: number,
  ): Promise<PatientDetailRecord> {
    try {
      const rows = await this.database
        .getConnection()
        .query<PatientDetailRecord[]>(
          `
          SELECT *
          FROM clinic_api.get_patient($1,$2)
          `,
          [actorId, patientId],
        );

      const patient = rows[0];

      if (!patient) {
        throw new NotFoundException('Patient not found');
      }

      return {
        ...patient,
        phone: patient.phone
          ? this.encryption.decrypt(patient.phone, 'patient.phone')
          : null,
        address: patient.address
          ? this.encryption.decrypt(patient.address, 'patient.address')
          : null,
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async update(actorId: number, patientId: number, dto: UpdatePatientDto) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('At least one patient field is required');
    }

    const phone = dto.phone
      ? this.encryption.encrypt(dto.phone, 'patient.phone')
      : null;

    const address = dto.address
      ? this.encryption.encrypt(dto.address, 'patient.address')
      : null;

    try {
      const rows = await this.database
        .getConnection()
        .query<{ updated: boolean }[]>(
          `
          SELECT clinic_api.update_patient(
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10
          ) AS updated
          `,
          [
            actorId,
            patientId,
            dto.firstName ?? null,
            dto.lastName ?? null,
            dto.dateOfBirth ?? null,
            dto.gender ?? null,
            phone,
            address,
            dto.phone !== undefined,
            dto.address !== undefined,
          ],
        );

      if (!rows[0].updated) {
        throw new NotFoundException('Patient not found');
      }

      return this.getPatient(actorId, patientId);
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }
}
