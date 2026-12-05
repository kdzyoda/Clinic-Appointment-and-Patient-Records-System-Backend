import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import type { AuthenticatedRequest } from '../auth/auth.types';

import {
  CreateMedicalRecordDto,
  UpdateMedicalRecordDto,
} from './dto/medical-record.dto';

import { MedicalRecordService } from './medical-record.service';

@Controller('clinical')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('doctor')
export class MedicalRecordController {
  constructor(private readonly medicalRecords: MedicalRecordService) {}

  private actorId(request: AuthenticatedRequest): number {
    if (!request.user) {
      throw new UnauthorizedException();
    }

    return request.user.userId;
  }

  private validateId(id: number): void {
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      throw new BadRequestException('Invalid clinical resource ID');
    }
  }

  @Post('appointments/:appointmentId/medical-record')
  @Header('Cache-Control', 'no-store')
  create(
    @Req() request: AuthenticatedRequest,
    @Param('appointmentId', ParseIntPipe)
    appointmentId: number,
    @Body() dto: CreateMedicalRecordDto,
  ) {
    this.validateId(appointmentId);

    return this.medicalRecords.create(
      this.actorId(request),
      appointmentId,
      dto,
    );
  }

  @Get('appointments/:appointmentId/medical-record')
  @Header('Cache-Control', 'no-store')
  get(
    @Req() request: AuthenticatedRequest,
    @Param('appointmentId', ParseIntPipe)
    appointmentId: number,
  ) {
    this.validateId(appointmentId);

    return this.medicalRecords.get(this.actorId(request), appointmentId);
  }

  @Patch('medical-records/:recordId')
  @Header('Cache-Control', 'no-store')
  update(
    @Req() request: AuthenticatedRequest,
    @Param('recordId', ParseIntPipe)
    recordId: number,
    @Body() dto: UpdateMedicalRecordDto,
  ) {
    this.validateId(recordId);

    return this.medicalRecords.update(this.actorId(request), recordId, dto);
  }

  @Patch('medical-records/:recordId/finalize')
  @Header('Cache-Control', 'no-store')
  finalize(
    @Req() request: AuthenticatedRequest,
    @Param('recordId', ParseIntPipe)
    recordId: number,
    @Body() body: unknown,
  ) {
    this.validateId(recordId);

    if (
      body !== undefined &&
      (body === null ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).length !== 0)
    ) {
      throw new BadRequestException(
        'Finalization does not accept request fields',
      );
    }

    return this.medicalRecords.finalize(this.actorId(request), recordId);
  }
}
