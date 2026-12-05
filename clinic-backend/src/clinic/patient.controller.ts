import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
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

import { PatientService } from './patient.service';

import { CreatePatientDto, UpdatePatientDto } from './dto/patient.dto';

@Controller('clinic/patients')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('receptionist')
export class PatientController {
  constructor(private readonly patients: PatientService) {}

  private actorId(request: AuthenticatedRequest): number {
    if (!request.user) {
      throw new UnauthorizedException();
    }

    return request.user.userId;
  }

  private validateId(id: number): void {
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      throw new BadRequestException('Invalid patient ID');
    }
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  register(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreatePatientDto,
  ) {
    return this.patients.register(this.actorId(request), dto);
  }

  @Get()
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

    return this.patients.list(this.actorId(request), limit, offset);
  }

  @Get(':patientId')
  @Header('Cache-Control', 'no-store')
  getPatient(
    @Req() request: AuthenticatedRequest,
    @Param('patientId', ParseIntPipe)
    patientId: number,
  ) {
    this.validateId(patientId);

    return this.patients.getPatient(this.actorId(request), patientId);
  }

  @Patch(':patientId')
  @Header('Cache-Control', 'no-store')
  update(
    @Req() request: AuthenticatedRequest,
    @Param('patientId', ParseIntPipe)
    patientId: number,
    @Body() dto: UpdatePatientDto,
  ) {
    this.validateId(patientId);

    return this.patients.update(this.actorId(request), patientId, dto);
  }
}
