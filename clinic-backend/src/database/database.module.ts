import { Module } from '@nestjs/common';

import { AuthDatabaseService } from './services/auth-database.service';
import { OpsDatabaseService } from './services/ops-database.service';
import { ClinicalDatabaseService } from './services/clinical-database.service';
import { DocumentDatabaseService } from './services/document-database.service';

@Module({
  providers: [
    AuthDatabaseService,
    OpsDatabaseService,
    ClinicalDatabaseService,
    DocumentDatabaseService,
  ],
  exports: [
    AuthDatabaseService,
    OpsDatabaseService,
    ClinicalDatabaseService,
    DocumentDatabaseService,
  ],
})
export class DatabaseModule {}
