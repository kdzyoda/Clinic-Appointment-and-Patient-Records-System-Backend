import 'reflect-metadata';
import { DataSource } from 'typeorm';

import { createMigrationDatabaseOptions } from '../../config/database.config';

const MigrationDataSource = new DataSource({
  ...createMigrationDatabaseOptions(),
  schema: 'iam',
  migrationsTableName: 'typeorm_migrations',
});

export default MigrationDataSource;
