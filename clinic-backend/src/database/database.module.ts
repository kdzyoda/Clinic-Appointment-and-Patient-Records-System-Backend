import { Module } from '@nestjs/common';

import { AuthDatabaseService } from './services/auth-database.service';
import { OpsDatabaseService } from './services/ops-database.service';
import { ClinicalDatabaseService } from './services/clinical-database.service';
import { DocumentDatabaseService } from './services/document-database.service';
import { AnalyticsDatabaseService } from './services/analytics-database.service';
import { AuditWriterDatabaseService } from './services/audit-writer-database.service';
import { AuditReaderDatabaseService } from './services/audit-reader-database.service';

@Module({
  providers: [
    AuthDatabaseService,
    OpsDatabaseService,
    ClinicalDatabaseService,
    DocumentDatabaseService,
    AnalyticsDatabaseService,
    AuditWriterDatabaseService,
    AuditReaderDatabaseService,
  ],
  exports: [
    AuthDatabaseService,
    OpsDatabaseService,
    ClinicalDatabaseService,
    DocumentDatabaseService,
    AnalyticsDatabaseService,
    AuditWriterDatabaseService,
    AuditReaderDatabaseService,
  ],
})
export class DatabaseModule {}
