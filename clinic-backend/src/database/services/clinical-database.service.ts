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
export class ClinicalDatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ClinicalDatabaseService.name);

  private readonly dataSource = new DataSource(
    createRuntimeDatabaseOptions('CLINICAL', loadEnvironment('runtime')),
  );

  async onModuleInit(): Promise<void> {
    try {
      await this.dataSource.initialize();

      const identity = await this.dataSource.query<DatabaseIdentity[]>(`
          SELECT
            current_user AS username,
            current_database() AS database_name
        `);

      if (
        identity.length !== 1 ||
        identity[0].username !== 'clinic_clinical_runtime' ||
        identity[0].database_name !== this.dataSource.options.database
      ) {
        throw new Error('CLINICAL database identity mismatch');
      }

      this.logger.log('CLINICAL runtime database connection established');
    } catch {
      if (this.dataSource.isInitialized) {
        await this.dataSource.destroy();
      }

      this.logger.error('CLINICAL runtime database initialization failed');

      throw new Error('Clinical database unavailable');
    }
  }

  getConnection(): DataSource {
    if (!this.dataSource.isInitialized) {
      throw new Error('Clinical database is not initialized');
    }

    return this.dataSource;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.dataSource.isInitialized) {
      await this.dataSource.destroy();

      this.logger.log('CLINICAL runtime database connection closed');
    }
  }
}
