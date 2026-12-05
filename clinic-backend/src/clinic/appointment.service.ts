import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import { QueryFailedError } from 'typeorm';

import { OpsDatabaseService } from '../database/services/ops-database.service';
import { FieldEncryptionService } from '../security/field-encryption.service';

import { CreateAppointmentDto } from './dto/appointment.dto';

export interface AppointmentRecord {
  appointment_id: number;
  patient_id: number;
  patient_number: string;
  patient_first_name: string;
  patient_last_name: string;
  doctor_id: number;
  doctor_first_name: string;
  doctor_last_name: string;
  scheduled_at: Date;
  status_id: number;
  status_code: string;
  status_name: string;
}

export interface AppointmentBookingResult {
  appointmentId: number;
  status: 'scheduled';
}

@Injectable()
export class AppointmentService {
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
        throw new ForbiddenException('Insufficient appointment privileges');
      }

      if (driver.code === '23505') {
        throw new ConflictException(
          'Doctor or patient already has a booking at this time',
        );
      }

      if (
        ['23514', '23503', '22023', '22007', '22008'].includes(
          driver.code ?? '',
        )
      ) {
        throw new BadRequestException(
          'Invalid appointment or unavailable schedule',
        );
      }
    }

    throw error;
  }

  async book(
    actorId: number,
    dto: CreateAppointmentDto,
  ): Promise<AppointmentBookingResult> {
    const reason = dto.reason
      ? this.encryption.encrypt(dto.reason, 'appointment.reason')
      : null;

    try {
      const rows = await this.database
        .getConnection()
        .query<{ appointment_id: number }[]>(
          `
          SELECT clinic_api.book_appointment(
            $1,$2,$3,$4,$5
          ) AS appointment_id
          `,
          [actorId, dto.patientId, dto.doctorId, dto.scheduledAt, reason],
        );

      return {
        appointmentId: rows[0].appointment_id,
        status: 'scheduled',
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async list(actorId: number, limit: number, offset: number) {
    try {
      const appointments = await this.database
        .getConnection()
        .query<AppointmentRecord[]>(
          `
          SELECT *
          FROM clinic_api.list_appointments(
            $1,$2,$3
          )
          `,
          [actorId, limit, offset],
        );

      return {
        data: appointments,
        limit,
        offset,
        count: appointments.length,
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }
}
