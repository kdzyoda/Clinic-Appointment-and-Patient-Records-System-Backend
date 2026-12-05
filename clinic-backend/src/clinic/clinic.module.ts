import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { RolesGuard } from '../auth/guards/roles.guard';

import { ClinicController } from './clinic.controller';
import { ClinicService } from './clinic.service';

import { DoctorDirectoryController } from './doctor-directory.controller';
import { DoctorDirectoryService } from './doctor-directory.service';

@Module({
  imports: [AuthModule, DatabaseModule],

  controllers: [ClinicController, DoctorDirectoryController],

  providers: [ClinicService, DoctorDirectoryService, RolesGuard],
})
export class ClinicModule {}
