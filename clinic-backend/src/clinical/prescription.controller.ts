import {
  BadRequestException,
  Body,
  Controller,
  Delete,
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
  CreatePrescriptionDto,
  UpdatePrescriptionDto,
} from './dto/prescription.dto';

import { PrescriptionService } from './prescription.service';

@Controller('clinical')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('doctor')
export class PrescriptionController {
  constructor(private readonly prescriptions: PrescriptionService) {}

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

  @Post('medical-records/:recordId/prescriptions')
  @Header('Cache-Control', 'no-store')
  create(
    @Req() request: AuthenticatedRequest,
    @Param('recordId', ParseIntPipe)
    recordId: number,
    @Body() dto: CreatePrescriptionDto,
  ) {
    this.validateId(recordId);

    return this.prescriptions.create(this.actorId(request), recordId, dto);
  }

  @Get('medical-records/:recordId/prescriptions')
  @Header('Cache-Control', 'no-store')
  list(
    @Req() request: AuthenticatedRequest,
    @Param('recordId', ParseIntPipe)
    recordId: number,
  ) {
    this.validateId(recordId);

    return this.prescriptions.list(this.actorId(request), recordId);
  }

  @Patch('prescriptions/:prescriptionId')
  @Header('Cache-Control', 'no-store')
  update(
    @Req() request: AuthenticatedRequest,
    @Param('prescriptionId', ParseIntPipe)
    prescriptionId: number,
    @Body() dto: UpdatePrescriptionDto,
  ) {
    this.validateId(prescriptionId);

    return this.prescriptions.update(
      this.actorId(request),
      prescriptionId,
      dto,
    );
  }

  @Delete('prescriptions/:prescriptionId')
  @Header('Cache-Control', 'no-store')
  remove(
    @Req() request: AuthenticatedRequest,
    @Param('prescriptionId', ParseIntPipe)
    prescriptionId: number,
    @Body() body: unknown,
  ) {
    this.validateId(prescriptionId);

    if (
      body !== undefined &&
      (body === null ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).length !== 0)
    ) {
      throw new BadRequestException('Deletion does not accept request fields');
    }

    return this.prescriptions.remove(this.actorId(request), prescriptionId);
  }
}
