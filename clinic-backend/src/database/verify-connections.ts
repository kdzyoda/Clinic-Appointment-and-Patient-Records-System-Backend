import 'reflect-metadata';

import { DataSource, DataSourceOptions } from 'typeorm';

import {
  createMigrationDatabaseOptions,
  createRuntimeDatabaseOptions,
} from '../config/database.config';

import {
  RUNTIME_ACCOUNTS,
  RuntimeAccount,
  loadEnvironment,
} from '../config/env.validation';

interface ConnectionIdentity {
  username: string;
  database_name: string;
}

async function verifyConnection(
  expectedUser: string,
  options: DataSourceOptions,
): Promise<boolean> {
  const dataSource = new DataSource(options);

  try {
    await dataSource.initialize();

    const rows: ConnectionIdentity[] = await dataSource.query(
      `SELECT
          current_user AS username,
          current_database() AS database_name`,
    );

    const identity = rows[0];

    if (
      identity?.username !== expectedUser ||
      identity?.database_name !==
        ('database' in options ? options.database : undefined)
    ) {
      throw new Error('Unexpected database connection identity.');
    }

    console.log(`[PASS] ${expectedUser} -> ${identity.database_name}`);

    return true;
  } catch {
    console.error(`[FAIL] ${expectedUser} -> Connection verification failed.`);

    return false;
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

async function main(): Promise<void> {
  const mode = process.argv[2];

  if (mode !== 'runtime' && mode !== 'migration') {
    throw new Error('Specify runtime or migration mode.');
  }

  let passed = 0;
  let total = 0;

  if (mode === 'migration') {
    total = 1;

    if (
      await verifyConnection(
        'clinic_migrator',
        createMigrationDatabaseOptions(),
      )
    ) {
      passed++;
    }
  } else {
    const env = loadEnvironment('runtime');

    const accounts = Object.entries(RUNTIME_ACCOUNTS) as [
      RuntimeAccount,
      string,
    ][];

    total = accounts.length;

    for (const [account, username] of accounts) {
      if (
        await verifyConnection(
          username,
          createRuntimeDatabaseOptions(account, env),
        )
      ) {
        passed++;
      }
    }
  }

  console.log('----------------------------------------');
  console.log(`Connection tests passed: ${passed}/${total}`);
  console.log('----------------------------------------');

  if (passed !== total) {
    process.exitCode = 1;
  }
}

main().catch(() => {
  console.error('[FAIL] Environment validation or initialization failed.');

  process.exitCode = 1;
});
