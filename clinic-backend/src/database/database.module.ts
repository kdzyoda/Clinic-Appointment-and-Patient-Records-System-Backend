import { Module } from '@nestjs/common';

import { AuthDatabaseService } from './services/auth-database.service';
import { OpsDatabaseService } from './services/ops-database.service';

@Module({
  providers: [AuthDatabaseService, OpsDatabaseService],
  exports: [AuthDatabaseService, OpsDatabaseService],
})
export class DatabaseModule {}
