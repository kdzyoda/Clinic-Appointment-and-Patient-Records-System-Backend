import type { DataSourceOptions } from 'typeorm';

import {
  Environment,
  RuntimeAccount,
  loadEnvironment,
  requireValue,
  validateEnvironment,
} from './env.validation';

export type PostgresDatabaseOptions = Extract<
  DataSourceOptions,
  { type: 'postgres' }
>;

function createDatabaseOptions(
  env: Environment,
  username: string,
  password: string,
): PostgresDatabaseOptions {
  const ssl =
    requireValue(env, 'DB_SSL') === 'true'
      ? {
          rejectUnauthorized: true,
          ...(env.DB_SSL_CA ? { ca: env.DB_SSL_CA } : {}),
        }
      : false;

  return {
    type: 'postgres',

    host: requireValue(env, 'DB_HOST'),
    port: Number(requireValue(env, 'DB_PORT')),
    database: requireValue(env, 'DB_NAME'),

    username,
    password,

    ssl,

    uuidExtension: 'pgcrypto',
    installExtensions: false,

    synchronize: false,
    dropSchema: false,
    migrationsRun: false,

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
