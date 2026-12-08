import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';

import { RolesGuard } from '../auth/guards/roles.guard';

import { AuditController, SecurityEventsController } from './audit.controller';

import { AuditService } from './audit.service';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [AuditController, SecurityEventsController],
  providers: [AuditService, RolesGuard],
  exports: [AuditService],
})
export class AuditModule {}
