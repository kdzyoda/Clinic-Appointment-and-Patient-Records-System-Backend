import { Controller, Get, Header, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { ClinicService } from './clinic.service';

@Controller('clinic')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'doctor', 'receptionist')
export class ClinicController {
  constructor(private readonly clinicService: ClinicService) {}

  @Get('specialties')
  @Header('Cache-Control', 'no-store')
  async listSpecialties() {
    return this.clinicService.listSpecialties();
  }

  @Get('appointment-statuses')
  @Header('Cache-Control', 'no-store')
  async listAppointmentStatuses() {
    return this.clinicService.listAppointmentStatuses();
  }
}
