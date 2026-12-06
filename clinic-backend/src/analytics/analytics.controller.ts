import {
  Controller,
  Get,
  Header,
  Query,
  Req,
  UseGuards,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.types';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { AnalyticsService } from './analytics.service';

import {
  AnalyticsDateRangeDto,
  EmptyAnalyticsQueryDto,
} from './dto/analytics-query.dto';

@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  private actorId(request: AuthenticatedRequest): number {
    if (!request.user) {
      throw new UnauthorizedException();
    }

    return request.user.userId;
  }

  private rejectUnexpectedQuery(query: EmptyAnalyticsQueryDto): void {
    if (Object.keys(query).length !== 0) {
      throw new BadRequestException('Unexpected analytics query parameters');
    }
  }

  @Get('overview')
  @Header('Cache-Control', 'private, no-store')
  overview(
    @Req() request: AuthenticatedRequest,
    @Query() query: EmptyAnalyticsQueryDto,
  ) {
    this.rejectUnexpectedQuery(query);

    return this.analytics.getReport(this.actorId(request), 'overview');
  }

  @Get('appointments/daily')
  @Header('Cache-Control', 'private, no-store')
  daily(
    @Req() request: AuthenticatedRequest,
    @Query() query: AnalyticsDateRangeDto,
  ) {
    return this.analytics.getReport(
      this.actorId(request),
      'daily',
      query.from,
      query.to,
    );
  }

  @Get('appointments/monthly')
  @Header('Cache-Control', 'private, no-store')
  monthly(
    @Req() request: AuthenticatedRequest,
    @Query() query: AnalyticsDateRangeDto,
  ) {
    return this.analytics.getReport(
      this.actorId(request),
      'monthly',
      query.from,
      query.to,
    );
  }

  @Get('appointments/status-summary')
  @Header('Cache-Control', 'private, no-store')
  statusSummary(
    @Req() request: AuthenticatedRequest,
    @Query() query: EmptyAnalyticsQueryDto,
  ) {
    this.rejectUnexpectedQuery(query);

    return this.analytics.getReport(this.actorId(request), 'status-summary');
  }

  @Get('doctors/workload')
  @Header('Cache-Control', 'private, no-store')
  doctorWorkload(
    @Req() request: AuthenticatedRequest,
    @Query() query: EmptyAnalyticsQueryDto,
  ) {
    this.rejectUnexpectedQuery(query);

    return this.analytics.getReport(this.actorId(request), 'doctor-workload');
  }

  @Get('specialties/demand')
  @Header('Cache-Control', 'private, no-store')
  specialtyDemand(
    @Req() request: AuthenticatedRequest,
    @Query() query: EmptyAnalyticsQueryDto,
  ) {
    this.rejectUnexpectedQuery(query);

    return this.analytics.getReport(this.actorId(request), 'specialty-demand');
  }

  @Get('patients/registration-trends')
  @Header('Cache-Control', 'private, no-store')
  patientRegistration(
    @Req() request: AuthenticatedRequest,
    @Query() query: AnalyticsDateRangeDto,
  ) {
    return this.analytics.getReport(
      this.actorId(request),
      'patient-registration',
      query.from,
      query.to,
    );
  }
}
