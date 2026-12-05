import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { QueryFailedError } from 'typeorm';

import { OpsDatabaseService } from '../database/services/ops-database.service';

export type LifecycleAction =
  'check-in' | 'cancel' | 'start' | 'no-show' | 'complete';

export interface LifecycleResult {
  appointmentId: number;
  statusId: number;
  status: string;
}

export interface RescheduleResult {
  appointmentId: number;
  scheduledAt: Date;
  status: 'scheduled';
}

@Injectable()
export class AppointmentLifecycleService {
  constructor(private readonly database: OpsDatabaseService) {}

  private handleDatabaseError(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driver = error.driverError as {
        code?: string;
      };

      switch (driver.code) {
        case '42501':
          throw new ForbiddenException('Insufficient appointment privileges');

        case 'P0002':
          throw new NotFoundException('Appointment not found');

        case '55000':
          throw new ConflictException(
            'Appointment action conflicts with its current state',
          );

        case '23505':
          throw new ConflictException(
            'Doctor or patient already has a booking at this time',
          );

        case '23514':
        case '23503':
        case '22023':
        case '22007':
        case '22008':
          throw new BadRequestException(
            'Invalid appointment information or schedule',
          );
      }
    }

    throw error;
  }

  async reschedule(
    actorId: number,
    appointmentId: number,
    scheduledAt: string,
  ): Promise<RescheduleResult> {
    try {
      const rows = await this.database
        .getConnection()
        .query<{ scheduled_at: Date }[]>(
          `
          SELECT clinic_api.reschedule_appointment(
            $1,$2,$3
          ) AS scheduled_at
          `,
          [actorId, appointmentId, scheduledAt],
        );

      return {
        appointmentId,
        scheduledAt: rows[0].scheduled_at,
        status: 'scheduled',
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }

  async transition(
    actorId: number,
    appointmentId: number,
    action: LifecycleAction,
  ): Promise<LifecycleResult> {
    try {
      const rows = await this.database
        .getConnection()
        .query<{ status_id: number }[]>(
          `
          SELECT clinic_api.transition_appointment(
            $1,$2,$3
          ) AS status_id
          `,
          [actorId, appointmentId, action],
        );

      const statusId = rows[0].status_id;

      const statuses: Record<number, string> = {
        1: 'scheduled',
        2: 'checked_in',
        3: 'in_progress',
        4: 'completed',
        5: 'cancelled',
        6: 'no_show',
      };

      return {
        appointmentId,
        statusId,
        status: statuses[statusId],
      };
    } catch (error: unknown) {
      this.handleDatabaseError(error);
    }
  }
}
