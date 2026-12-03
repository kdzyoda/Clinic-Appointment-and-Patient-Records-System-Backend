import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { join } from 'node:path';

import { createMigrationDatabaseOptions } from '../../config/database.config';

import { Role } from '../entities/iam/role.entity';
import { User } from '../entities/iam/user.entity';
import { Permission } from '../entities/iam/permission.entity';
import { RolePermission } from '../entities/iam/role-permission.entity';
import { RefreshSession } from '../entities/iam/refresh-session.entity';
import { MfaCredential } from '../entities/iam/mfa-credential.entity';

const MigrationDataSource = new DataSource({
  ...createMigrationDatabaseOptions(),

  schema: 'iam',
  migrationsTableName: 'typeorm_migrations',

  entities: [
    Role,
    User,
    Permission,
    RolePermission,
    RefreshSession,
    MfaCredential,
  ],

  migrations: [join(__dirname, '../migrations/*.{ts,js}')],

  synchronize: false,
  dropSchema: false,
  migrationsRun: false,
  installExtensions: false,
});

export default MigrationDataSource;
