import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Header,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import type { AuthenticatedRequest } from '../auth/auth.types';

import { AppointmentService } from './appointment.service';
import { CreateAppointmentDto } from './dto/appointment.dto';

@Controller('clinic/appointments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AppointmentController {
  constructor(private readonly appointments: AppointmentService) {}

  private actorId(request: AuthenticatedRequest): number {
    if (!request.user) {
      throw new UnauthorizedException();
    }

    return request.user.userId;
  }

  @Post()
  @Roles('receptionist')
  @Header('Cache-Control', 'no-store')
  book(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateAppointmentDto,
  ) {
    return this.appointments.book(this.actorId(request), dto);
  }

  @Get()
  @Roles('doctor', 'receptionist')
  @Header('Cache-Control', 'no-store')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe)
    limit: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe)
    offset: number,
  ) {
    if (limit < 1 || limit > 100 || offset < 0 || offset > 100000) {
      throw new BadRequestException('Invalid pagination');
    }

    return this.appointments.list(this.actorId(request), limit, offset);
  }
}
