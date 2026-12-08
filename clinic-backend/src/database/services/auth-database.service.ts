import 'reflect-metadata';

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
export class AuthDatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthDatabaseService.name);

  private readonly dataSource = new DataSource(
    createRuntimeDatabaseOptions('AUTH', loadEnvironment('runtime')),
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
        identity[0].username !== 'clinic_auth_runtime' ||
        identity[0].database_name !== this.dataSource.options.database
      ) {
        throw new Error('Database identity mismatch');
      }

      this.logger.log('AUTH runtime database connection established');
    } catch {
      if (this.dataSource.isInitialized) {
        await this.dataSource.destroy();
      }

      this.logger.error('AUTH runtime database initialization failed');

      throw new Error('Authentication database unavailable');
    }
  }

  getConnection(): DataSource {
    if (!this.dataSource.isInitialized) {
      throw new Error('Authentication database is not initialized');
    }

    return this.dataSource;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.dataSource.isInitialized) {
      await this.dataSource.destroy();

      this.logger.log('AUTH runtime database connection closed');
    }
  }
}
