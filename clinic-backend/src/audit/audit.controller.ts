import {
  Controller,
  Get,
  Header,
  Query,
  Param,
  Req,
  UseGuards,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.types';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { AuditService } from './audit.service';
import { AuditPaginationDto } from './dto/audit-query.dto';

import {
  AnalyticsDateRangeDto,
  EmptyAnalyticsQueryDto,
} from '../analytics/dto/analytics-query.dto';

function actorId(request: AuthenticatedRequest): number {
  if (!request.user) {
    throw new UnauthorizedException();
  }

  return request.user.userId;
}

@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get('events')
  @Header('Cache-Control', 'private, no-store')
  listEvents(
    @Req() request: AuthenticatedRequest,
    @Query() query: AuditPaginationDto,
  ): Promise<unknown[]> {
    return this.audit.listEvents(
      actorId(request),
      Number(query.limit ?? '50'),
      Number(query.offset ?? '0'),
    );
  }

  @Get('appointments/:appointmentId/history')
  @Header('Cache-Control', 'private, no-store')
  appointmentHistory(
    @Req() request: AuthenticatedRequest,
    @Param('appointmentId') appointmentId: string,
    @Query() query: EmptyAnalyticsQueryDto,
  ): Promise<Record<string, unknown>> {
    if (Object.keys(query).length !== 0) {
      throw new BadRequestException('Unexpected history query parameters');
    }

    if (!/^[1-9][0-9]{0,9}$/.test(appointmentId)) {
      throw new BadRequestException('Invalid appointment identifier');
    }

    return this.audit.getAppointmentHistory(
      actorId(request),
      Number(appointmentId),
    );
  }
}

@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class SecurityEventsController {
  constructor(private readonly audit: AuditService) {}

  @Get('security-events')
  @Header('Cache-Control', 'private, no-store')
  securityEvents(
    @Req() request: AuthenticatedRequest,
    @Query() query: AnalyticsDateRangeDto,
  ): Promise<unknown[]> {
    return this.audit.getSecurityEvents(actorId(request), query.from, query.to);
  }
}
