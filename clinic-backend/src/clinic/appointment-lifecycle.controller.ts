import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import type { AuthenticatedRequest } from '../auth/auth.types';

import { AppointmentLifecycleService } from './appointment-lifecycle.service';

import type { LifecycleAction } from './appointment-lifecycle.service';

import { RescheduleAppointmentDto } from './dto/appointment-lifecycle.dto';

@Controller('clinic/appointments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AppointmentLifecycleController {
  constructor(private readonly lifecycle: AppointmentLifecycleService) {}

  private actorId(request: AuthenticatedRequest): number {
    if (!request.user) {
      throw new UnauthorizedException();
    }

    return request.user.userId;
  }

  private validateId(appointmentId: number): void {
    if (
      !Number.isSafeInteger(appointmentId) ||
      appointmentId <= 0 ||
      appointmentId > 2147483647
    ) {
      throw new BadRequestException('Invalid appointment ID');
    }
  }

  private isLifecycleAction(action: string): action is LifecycleAction {
    return ['check-in', 'cancel', 'start', 'no-show', 'complete'].includes(
      action,
    );
  }

  @Patch(':appointmentId/reschedule')
  @Roles('receptionist')
  @Header('Cache-Control', 'no-store')
  reschedule(
    @Req() request: AuthenticatedRequest,
    @Param('appointmentId', ParseIntPipe)
    appointmentId: number,
    @Body() dto: RescheduleAppointmentDto,
  ) {
    this.validateId(appointmentId);

    return this.lifecycle.reschedule(
      this.actorId(request),
      appointmentId,
      dto.scheduledAt,
    );
  }

  @Patch(':appointmentId/:action')
  @Roles('receptionist', 'doctor')
  @Header('Cache-Control', 'no-store')
  transition(
    @Req() request: AuthenticatedRequest,
    @Param('appointmentId', ParseIntPipe)
    appointmentId: number,
    @Param('action') action: string,
    @Body() body: unknown,
  ) {
    this.validateId(appointmentId);

    if (!this.isLifecycleAction(action)) {
      throw new BadRequestException('Invalid appointment action');
    }

    if (
      body !== undefined &&
      (body === null ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).length !== 0)
    ) {
      throw new BadRequestException(
        'This action does not accept request fields',
      );
    }

    const actorId = this.actorId(request);

    const receptionistAction = action === 'check-in' || action === 'cancel';

    const requiredRole = receptionistAction ? 'receptionist' : 'doctor';

    if (request.user?.role !== requiredRole) {
      throw new ForbiddenException('Insufficient role privileges');
    }

    return this.lifecycle.transition(actorId, appointmentId, action);
  }
}
