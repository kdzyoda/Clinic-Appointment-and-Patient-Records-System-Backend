import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';

import {
  Environment,
  RUNTIME_ACCOUNTS,
  RuntimeAccount,
  validateEnvironment,
} from '../env.validation';

import { createRuntimeDatabaseOptions } from '../database.config';

let passed = 0;

function pass(message: string): void {
  passed++;

  console.log(`[PASS ${passed}] ${message}`);
}

function fixture(): Environment {
  const env: Environment = {
    NODE_ENV: 'production',
    APP_HOST: '0.0.0.0',
    APP_TIMEZONE: 'Asia/Manila',
    PORT: '10000',

    DB_HOST: 'database.example.invalid',
    DB_PORT: '5432',
    DB_NAME: 'clinic_db_demo',
    DB_SSL: 'true',

    JWT_SECRET: randomBytes(64).toString('hex'),
    FIELD_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  };

  for (const [prefix, username] of Object.entries(RUNTIME_ACCOUNTS)) {
    env[`DB_${prefix}_USER`] = username;

    env[`DB_${prefix}_PASSWORD`] = randomBytes(24).toString('hex');
  }

  return env;
}

function developmentFixture(): Environment {
  return {
    ...fixture(),
    NODE_ENV: 'development',
    APP_HOST: '127.0.0.1',
    PORT: '3000',
    DB_HOST: '127.0.0.1',
    DB_NAME: 'clinic_db_dev',
    DB_SSL: 'false',
  };
}

function rejected(
  changes: Environment,
  description: string,
  mode: 'runtime' | 'migration' = 'runtime',
): void {
  assert.throws(() => validateEnvironment({ ...fixture(), ...changes }, mode));

  pass(description);
}

function main(): void {
  const development = developmentFixture();

  validateEnvironment(development, 'runtime');

  pass('Development runtime configuration accepted');

  const production = fixture();

  validateEnvironment(production, 'runtime');

  pass('Production runtime configuration accepted');

  const migration: Environment = {
    NODE_ENV: 'production',
    DB_HOST: 'database.example.invalid',
    DB_PORT: '5432',
    DB_NAME: 'clinic_db_demo',
    DB_SSL: 'true',
    DB_MIGRATION_USER: 'clinic_migrator',
    DB_MIGRATION_PASSWORD: randomBytes(24).toString('hex'),
  };

  validateEnvironment(migration, 'migration');

  pass('Separate production migration configuration accepted');

  assert.throws(() =>
    validateEnvironment(
      {
        ...migration,
        DB_AUTH_PASSWORD: randomBytes(24).toString('hex'),
      },
      'migration',
    ),
  );

  pass('Production migration runtime credential contamination rejected');

  rejected(
    {
      DB_MIGRATION_USER: 'clinic_migrator',
    },
    'Runtime migration credential contamination rejected',
  );

  rejected({ DB_SSL: 'false' }, 'Unencrypted production database rejected');

  rejected(
    {
      NODE_TLS_REJECT_UNAUTHORIZED: '0',
    },
    'Disabled TLS certificate verification rejected',
  );

  rejected({ DB_HOST: 'localhost' }, 'Production localhost database rejected');

  rejected({ DB_HOST: '127.0.0.1' }, 'Production loopback IP rejected');

  rejected(
    { DB_NAME: 'clinic_db_dev' },
    'Development database name rejected in production',
  );

  rejected({ DB_NAME: 'postgres' }, 'Default maintenance database rejected');

  rejected({ DB_PORT: '65536' }, 'Invalid database port rejected');

  rejected({ PORT: '0' }, 'Invalid application port rejected');

  rejected(
    { APP_HOST: '127.0.0.1' },
    'Invalid production application binding rejected',
  );

  rejected(
    { DB_AUTH_USER: 'clinic_migrator' },
    'Privileged runtime identity rejected',
  );

  rejected(
    { DB_AUTH_PASSWORD: '' },
    'Missing runtime database password rejected',
  );

  rejected(
    { DB_AUTH_PASSWORD: 'weak-password' },
    'Short production database password rejected',
  );

  const duplicated = fixture();

  duplicated.DB_OPS_PASSWORD = duplicated.DB_AUTH_PASSWORD;

  assert.throws(() => validateEnvironment(duplicated, 'runtime'));

  pass('Reused production database password rejected');

  rejected({ JWT_SECRET: 'invalid' }, 'Invalid JWT secret rejected');

  rejected(
    { FIELD_ENCRYPTION_KEY: 'invalid' },
    'Invalid encryption key rejected',
  );

  rejected(
    {
      DEV_STAFF_PASSWORD: randomBytes(24).toString('hex'),
    },
    'Development staff credential rejected in production',
  );

  assert.throws(() =>
    validateEnvironment(
      {
        ...development,
        DB_HOST: 'database.example.invalid',
      },
      'runtime',
    ),
  );

  pass('Remote database rejected in development');

  const developmentOptions = createRuntimeDatabaseOptions('AUTH', development);

  assert.equal(developmentOptions.ssl, false);

  pass('Development connection preserves local SSL behavior');

  const productionOptions = createRuntimeDatabaseOptions('AUTH', production);

  assert.deepEqual(productionOptions.ssl, {
    rejectUnauthorized: true,
  });

  pass('Production connection requires verified TLS');

  for (const account of Object.keys(RUNTIME_ACCOUNTS) as RuntimeAccount[]) {
    const options = createRuntimeDatabaseOptions(account, production);

    assert.equal(options.username, RUNTIME_ACCOUNTS[account]);

    assert.equal(options.database, production.DB_NAME);

    assert.equal(options.synchronize, false);

    assert.equal(options.dropSchema, false);

    assert.equal(options.migrationsRun, false);

    assert.equal(options.logging, false);

    pass(`${account} restricted production configuration preserved`);
  }

  assert.equal(passed, 31);

  console.log('========================================');

  console.log(`DEPLOYMENT CONFIGURATION ACCEPTANCE: ${passed}/31 PASS`);

  console.log('Database connections opened: NO');
  console.log('Real credentials displayed: NO');
  console.log('Database records modified: NO');
  console.log('========================================');
}

try {
  main();
} catch (error: unknown) {
  console.error('[FAIL] Deployment configuration acceptance');

  console.error(`Completed assertions: ${passed}/31`);

  if (error instanceof Error) {
    console.error(error.message);
  }

  process.exitCode = 1;
}
