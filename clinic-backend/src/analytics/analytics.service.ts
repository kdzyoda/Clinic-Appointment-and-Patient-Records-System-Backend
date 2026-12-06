import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';

import { AnalyticsDatabaseService } from '../database/services/analytics-database.service';

import { AnalyticsReportMap, AnalyticsReportType } from './analytics.types';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly database: AnalyticsDatabaseService) {}

  async getReport<T extends AnalyticsReportType>(
    actorId: number,
    report: T,
    from: string | null = null,
    to: string | null = null,
  ): Promise<AnalyticsReportMap[T]> {
    if (
      !Number.isSafeInteger(actorId) ||
      actorId <= 0 ||
      actorId > 2147483647
    ) {
      throw new ForbiddenException('Administrator authorization required');
    }

    try {
      const rows = await this.database
        .getConnection()
        .query<{ payload: unknown }[]>(
          `
          SELECT clinic_api.get_analytics_report(
            $1::integer,
            $2::text,
            $3::date,
            $4::date
          ) AS payload
          `,
          [actorId, report, from, to],
        );

      const payload = rows[0]?.payload;

      if (
        rows.length !== 1 ||
        payload === null ||
        typeof payload !== 'object'
      ) {
        throw new Error('Invalid analytics database response');
      }

      if (report === 'overview') {
        if (Array.isArray(payload)) {
          throw new Error('Invalid analytics overview response');
        }

        const overview = payload as Record<string, unknown>;

        const requiredFields = [
          'totalAppointments',
          'registeredPatients',
          'activeDoctors',
          'completedAppointments',
        ];

        for (const field of requiredFields) {
          const value = overview[field];

          if (
            typeof value !== 'number' ||
            !Number.isSafeInteger(value) ||
            value < 0
          ) {
            throw new Error('Invalid analytics overview counter');
          }
        }
      } else if (!Array.isArray(payload)) {
        throw new Error('Invalid analytics report collection');
      }

      return payload as AnalyticsReportMap[T];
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
      throw new BadRequestException('Invalid analytics reporting parameters');
    }

    this.logger.error('Analytics report retrieval failed');

    throw new InternalServerErrorException(
      'Unable to retrieve analytics report',
    );
  }
}
