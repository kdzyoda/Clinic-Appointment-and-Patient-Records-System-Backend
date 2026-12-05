import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { SecurityModule } from '../security/security.module';
import { RolesGuard } from '../auth/guards/roles.guard';

import { ClinicController } from './clinic.controller';
import { ClinicService } from './clinic.service';

import { DoctorDirectoryController } from './doctor-directory.controller';
import { DoctorDirectoryService } from './doctor-directory.service';

import { PatientController } from './patient.controller';
import { PatientService } from './patient.service';

import { AppointmentController } from './appointment.controller';
import { AppointmentService } from './appointment.service';

@Module({
  imports: [AuthModule, DatabaseModule, SecurityModule],

  controllers: [
    ClinicController,
    DoctorDirectoryController,
    PatientController,
    AppointmentController,
  ],

  providers: [
    ClinicService,
    DoctorDirectoryService,
    PatientService,
    AppointmentService,
    RolesGuard,
  ],
})
export class ClinicModule {}
