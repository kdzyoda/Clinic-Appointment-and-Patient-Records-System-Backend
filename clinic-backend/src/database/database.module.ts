import { Module } from '@nestjs/common';

import { AuthDatabaseService } from './services/auth-database.service';
import { OpsDatabaseService } from './services/ops-database.service';
import { ClinicalDatabaseService } from './services/clinical-database.service';

@Module({
  providers: [AuthDatabaseService, OpsDatabaseService, ClinicalDatabaseService],
  exports: [AuthDatabaseService, OpsDatabaseService, ClinicalDatabaseService],
})
export class DatabaseModule {}
