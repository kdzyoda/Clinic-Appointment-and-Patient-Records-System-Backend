import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { SecurityModule } from '../security/security.module';

import { RolesGuard } from '../auth/guards/roles.guard';

import { MedicalRecordController } from './medical-record.controller';
import { MedicalRecordService } from './medical-record.service';

import { PrescriptionController } from './prescription.controller';
import { PrescriptionService } from './prescription.service';

@Module({
  imports: [AuthModule, DatabaseModule, SecurityModule],
  controllers: [MedicalRecordController, PrescriptionController],
  providers: [MedicalRecordService, PrescriptionService, RolesGuard],
})
export class ClinicalModule {}
