import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { DoctorDirectoryService } from './doctor-directory.service';

@Controller('clinic/doctors')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'doctor', 'receptionist')
export class DoctorDirectoryController {
  constructor(private readonly directory: DoctorDirectoryService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listDoctors() {
    return this.directory.listDoctors();
  }

  @Get(':doctorId/schedules')
  @Header('Cache-Control', 'no-store')
  listSchedules(
    @Param('doctorId', ParseIntPipe)
    doctorId: number,
  ) {
    if (
      !Number.isSafeInteger(doctorId) ||
      doctorId <= 0 ||
      doctorId > 2147483647
    ) {
      throw new BadRequestException('Invalid doctor ID');
    }

    return this.directory.listSchedules(doctorId);
  }
}
