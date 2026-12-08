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
export class AnalyticsDatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnalyticsDatabaseService.name);

  private readonly dataSource = new DataSource(
    createRuntimeDatabaseOptions('ANALYTICS', loadEnvironment('runtime')),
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
        identity.username !== 'clinic_analytics_reader' ||
        identity.database_name !== this.dataSource.options.database
      ) {
        throw new Error('Unexpected ANALYTICS database identity');
      }

      this.logger.log('ANALYTICS runtime database connection established');
    } catch {
      if (this.dataSource.isInitialized) {
        await this.dataSource.destroy();
      }

      throw new Error('ANALYTICS runtime database initialization failed');
    }
  }

  getConnection(): DataSource {
    if (!this.dataSource.isInitialized) {
      throw new Error('ANALYTICS runtime database is not initialized');
    }

    return this.dataSource;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.dataSource.isInitialized) {
      await this.dataSource.destroy();

      this.logger.log('ANALYTICS runtime database connection closed');
    }
  }
}
