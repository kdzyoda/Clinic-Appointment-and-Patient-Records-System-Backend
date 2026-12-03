import type { DataSourceOptions } from 'typeorm';

import {
  Environment,
  RuntimeAccount,
  loadEnvironment,
  requireValue,
  validateEnvironment,
} from './env.validation';

// Restrict TypeORM configuration to PostgreSQL only.
export type PostgresDatabaseOptions = Extract<
  DataSourceOptions,
  { type: 'postgres' }
>;

function createDatabaseOptions(
  env: Environment,
  username: string,
  password: string,
): PostgresDatabaseOptions {
  return {
    type: 'postgres',

    host: requireValue(env, 'DB_HOST'),
    port: Number(requireValue(env, 'DB_PORT')),
    database: requireValue(env, 'DB_NAME'),

    username,
    password,

    ssl: false,
    uuidExtension: 'pgcrypto',
    installExtensions: false,

    // Prevent automatic database schema changes.
    synchronize: false,

    // Prevent automatic schema deletion.
    dropSchema: false,

    // Require deliberate migration execution.
    migrationsRun: false,

    // Prevent routine SQL parameter logging.
    logging: false,

    entities: [],
    migrations: [],

    extra: {
      max: 3,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    },
  };
}

export function createRuntimeDatabaseOptions(
  account: RuntimeAccount,
  env: Environment = loadEnvironment('runtime'),
): PostgresDatabaseOptions {
  validateEnvironment(env, 'runtime');

  return createDatabaseOptions(
    env,
    requireValue(env, `DB_${account}_USER`),
    requireValue(env, `DB_${account}_PASSWORD`),
  );
}

export function createMigrationDatabaseOptions(): PostgresDatabaseOptions {
  const env = loadEnvironment('migration');

  return createDatabaseOptions(
    env,
    requireValue(env, 'DB_MIGRATION_USER'),
    requireValue(env, 'DB_MIGRATION_PASSWORD'),
  );
}
