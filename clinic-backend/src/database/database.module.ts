import { Module } from '@nestjs/common';

import { AuthDatabaseService } from './services/auth-database.service';

@Module({
  providers: [AuthDatabaseService],
  exports: [AuthDatabaseService],
})
export class DatabaseModule {}
