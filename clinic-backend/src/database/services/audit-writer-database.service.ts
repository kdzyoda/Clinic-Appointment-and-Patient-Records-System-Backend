import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';

import { DataSource } from 'typeorm';

import { createRuntimeDatabaseOptions } from '../../config/database.config';

import { loadEnvironment } from '../../config/env.validation';

interface DatabaseIdentity {
  username: string;
  database_name: string;
}

@Injectable()
export class AuditWriterDatabaseService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(AuditWriterDatabaseService.name);

  private readonly dataSource = new DataSource(
    createRuntimeDatabaseOptions('AUDIT_WRITER', loadEnvironment('runtime')),
  );

  async onModuleInit(): Promise<void> {
    try {
      await this.dataSource.initialize();

      const rows = await this.dataSource.query<DatabaseIdentity[]>(`
          SELECT
            current_user AS username,
            current_database() AS database_name
        `);

      const identity = rows[0];

      if (
        !identity ||
        identity.username !== 'clinic_audit_writer' ||
        identity.database_name !== this.dataSource.options.database
      ) {
        throw new Error('Unexpected AUDIT_WRITER database identity');
      }

      this.logger.log('AUDIT_WRITER runtime database connection established');
    } catch {
      if (this.dataSource.isInitialized) {
        await this.dataSource.destroy();
      }

      throw new Error('AUDIT_WRITER runtime database initialization failed');
    }
  }

  getConnection(): DataSource {
    if (!this.dataSource.isInitialized) {
      throw new Error('AUDIT_WRITER runtime database is not initialized');
    }

    return this.dataSource;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.dataSource.isInitialized) {
      await this.dataSource.destroy();

      this.logger.log('AUDIT_WRITER runtime database connection closed');
    }
  }
}
