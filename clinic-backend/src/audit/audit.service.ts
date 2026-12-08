import {
  Injectable,
  Logger,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';

import { AuditReaderDatabaseService } from '../database/services/audit-reader-database.service';
import { AnalyticsDatabaseService } from '../database/services/analytics-database.service';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly reader: AuditReaderDatabaseService,
    private readonly analytics: AnalyticsDatabaseService,
  ) {}

  private validateActor(actorId: number): void {
    if (
      !Number.isSafeInteger(actorId) ||
      actorId <= 0 ||
      actorId > 2147483647
    ) {
      throw new ForbiddenException('Administrator authorization required');
    }
  }

  async listEvents(
    actorId: number,
    limit: number,
    offset: number,
  ): Promise<unknown[]> {
    this.validateActor(actorId);

    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 100000
    ) {
      throw new BadRequestException('Invalid audit pagination');
    }

    try {
      const rows = await this.reader
        .getConnection()
        .query<{ payload: unknown }[]>(
          `
          SELECT clinic_api.list_audit_events(
            $1::integer,
            $2::integer,
            $3::integer
          ) AS payload
          `,
          [actorId, limit, offset],
        );

      const payload = rows[0]?.payload;

      if (
        rows.length !== 1 ||
        !Array.isArray(payload) ||
        payload.length > limit
      ) {
        throw new Error('Invalid audit collection response');
      }

      return payload as unknown[];
    } catch (error: unknown) {
      return this.handleError(error);
    }
  }

  async getAppointmentHistory(
    actorId: number,
    appointmentId: number,
  ): Promise<Record<string, unknown>> {
    this.validateActor(actorId);

    if (
      !Number.isSafeInteger(appointmentId) ||
      appointmentId <= 0 ||
      appointmentId > 2147483647
    ) {
      throw new BadRequestException('Invalid appointment identifier');
    }

    try {
      const rows = await this.reader
        .getConnection()
        .query<{ payload: unknown }[]>(
          `
          SELECT
            clinic_api.get_appointment_status_history(
              $1::integer,
              $2::integer
            ) AS payload
          `,
          [actorId, appointmentId],
        );

      const payload = rows[0]?.payload;

      if (
        rows.length !== 1 ||
        typeof payload !== 'object' ||
        payload === null ||
        Array.isArray(payload)
      ) {
        throw new Error('Invalid appointment history response');
      }

      const history = payload as Record<string, unknown>;

      if (
        history.appointmentId !== appointmentId ||
        typeof history.currentStatus !== 'string' ||
        typeof history.hasRecordedHistory !== 'boolean' ||
        !Array.isArray(history.history) ||
        history.hasRecordedHistory !== history.history.length > 0
      ) {
        throw new Error('Invalid appointment history structure');
      }

      return history;
    } catch (error: unknown) {
      return this.handleError(error);
    }
  }

  async getSecurityEvents(
    actorId: number,
    from: string,
    to: string,
  ): Promise<unknown[]> {
    this.validateActor(actorId);

    try {
      const rows = await this.analytics
        .getConnection()
        .query<{ payload: unknown }[]>(
          `
          SELECT
            clinic_api.get_security_events_summary(
              $1::integer,
              $2::date,
              $3::date
            ) AS payload
          `,
          [actorId, from, to],
        );

      const payload = rows[0]?.payload;

      if (
        rows.length !== 1 ||
        !Array.isArray(payload) ||
        payload.length < 1 ||
        payload.length > 366
      ) {
        throw new Error('Invalid security analytics response');
      }

      return payload as unknown[];
    } catch (error: unknown) {
      return this.handleError(error);
    }
  }

  private handleError(error: unknown): never {
    let code: string | undefined;

    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string'
    ) {
      code = error.code;
    }

    if (code === '42501') {
      throw new ForbiddenException('Administrator authorization required');
    }

    if (
      code === '22023' ||
      code === '22007' ||
      code === '22008' ||
      code === '22P02'
    ) {
      throw new BadRequestException('Invalid reporting parameters');
    }

    if (code === 'P0002') {
      throw new NotFoundException('Appointment not found');
    }

    this.logger.error('Restricted audit report retrieval failed');

    throw new InternalServerErrorException('Unable to retrieve audit report');
  }
}
