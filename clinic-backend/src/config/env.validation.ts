import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

export type Environment = Record<string, string | undefined>;

export type EnvironmentMode = 'runtime' | 'migration';

export const RUNTIME_ACCOUNTS = {
  AUTH: 'clinic_auth_runtime',
  OPS: 'clinic_ops_runtime',
  CLINICAL: 'clinic_clinical_runtime',
  DOCUMENT: 'clinic_document_runtime',
  AUDIT_WRITER: 'clinic_audit_writer',
  AUDIT_READER: 'clinic_audit_reader',
  ANALYTICS: 'clinic_analytics_reader',
} as const;

export type RuntimeAccount = keyof typeof RUNTIME_ACCOUNTS;

export function requireValue(env: Environment, key: string): string {
  const value = env[key];

  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

function validatePort(env: Environment, key: string): void {
  const raw = requireValue(env, key);

  if (!/^[1-9][0-9]{0,4}$/.test(raw)) {
    throw new Error(`Invalid ${key}.`);
  }

  const port = Number(raw);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid ${key}.`);
  }
}

export function loadEnvironment(mode: EnvironmentMode): Environment {
  let env: Environment;

  if (process.env.NODE_ENV === 'production') {
    env = { ...process.env };
  } else {
    const filename = mode === 'migration' ? '.env.migration' : '.env';

    const filepath = resolve(process.cwd(), filename);

    env = parseEnv(readFileSync(filepath, 'utf8'));

    if (env.NODE_ENV !== 'development') {
      throw new Error('Local configuration must use development mode.');
    }
  }

  validateEnvironment(env, mode);

  return env;
}

export function validateEnvironment(
  env: Environment,
  mode: EnvironmentMode,
): void {
  const nodeEnv = requireValue(env, 'NODE_ENV');

  if (nodeEnv !== 'development' && nodeEnv !== 'production') {
    throw new Error('Unsupported application environment.');
  }

  const production = nodeEnv === 'production';

  const host = requireValue(env, 'DB_HOST');
  const database = requireValue(env, 'DB_NAME');
  const ssl = requireValue(env, 'DB_SSL');

  validatePort(env, 'DB_PORT');

  if (!production) {
    if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
      throw new Error('Development database must use a loopback address.');
    }

    if (database !== 'clinic_db_dev') {
      throw new Error('Unexpected development database name.');
    }

    if (ssl !== 'false') {
      throw new Error('Unexpected local development SSL configuration.');
    }
  } else {
    if (
      !/^[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}$/.test(host) ||
      host.toLowerCase() === 'localhost' ||
      host.toLowerCase().endsWith('.localhost') ||
      /^[0-9.]+$/.test(host) ||
      !host.includes('.')
    ) {
      throw new Error('Production database requires a remote DNS hostname.');
    }

    if (
      !/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(database) ||
      ['clinic_db_dev', 'postgres', 'template0', 'template1'].includes(
        database.toLowerCase(),
      )
    ) {
      throw new Error('Invalid production database name.');
    }

    if (ssl !== 'true') {
      throw new Error('Production database TLS is required.');
    }

    if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
      throw new Error('Disabling TLS certificate verification is prohibited.');
    }

    if (
      env.DB_SSL_CA !== undefined &&
      (!env.DB_SSL_CA.includes('-----BEGIN CERTIFICATE-----') ||
        !env.DB_SSL_CA.includes('-----END CERTIFICATE-----'))
    ) {
      throw new Error('Invalid database CA certificate configuration.');
    }

    if ('DEV_STAFF_PASSWORD' in env) {
      throw new Error(
        'Development staff credentials are prohibited in production.',
      );
    }
  }

  if (mode === 'migration') {
    if (requireValue(env, 'DB_MIGRATION_USER') !== 'clinic_migrator') {
      throw new Error('Invalid migration database account.');
    }

    requireValue(env, 'DB_MIGRATION_PASSWORD');

    if (production) {
      for (const prefix of Object.keys(RUNTIME_ACCOUNTS)) {
        if (`DB_${prefix}_USER` in env || `DB_${prefix}_PASSWORD` in env) {
          throw new Error(
            'Runtime credentials must not be in production migration configuration.',
          );
        }
      }

      if ('JWT_SECRET' in env || 'FIELD_ENCRYPTION_KEY' in env) {
        throw new Error(
          'Application secrets must not be in production migration configuration.',
        );
      }
    }

    return;
  }

  if ('DB_MIGRATION_PASSWORD' in env || 'DB_MIGRATION_USER' in env) {
    throw new Error(
      'Migration credentials must not be in runtime configuration.',
    );
  }

  const passwords = new Set<string>();

  for (const [prefix, expectedUser] of Object.entries(RUNTIME_ACCOUNTS)) {
    const username = requireValue(env, `DB_${prefix}_USER`);

    if (username !== expectedUser) {
      throw new Error(`Invalid database account: DB_${prefix}_USER`);
    }

    const password = requireValue(env, `DB_${prefix}_PASSWORD`);

    if (production) {
      if (password.length < 32) {
        throw new Error(
          `Insufficient production credential length: DB_${prefix}_PASSWORD`,
        );
      }

      if (passwords.has(password)) {
        throw new Error(
          'Production database accounts must use distinct passwords.',
        );
      }

      passwords.add(password);
    }
  }

  validatePort(env, 'PORT');

  const appHost = requireValue(env, 'APP_HOST');

  if (
    production
      ? appHost !== '0.0.0.0'
      : !['127.0.0.1', 'localhost', '::1'].includes(appHost)
  ) {
    throw new Error('Invalid application binding address.');
  }

  if (requireValue(env, 'APP_TIMEZONE') !== 'Asia/Manila') {
    throw new Error('Unexpected application timezone.');
  }

  if (!/^[a-f0-9]{128}$/.test(requireValue(env, 'JWT_SECRET'))) {
    throw new Error('Invalid JWT secret configuration.');
  }

  if (!/^[a-f0-9]{64}$/.test(requireValue(env, 'FIELD_ENCRYPTION_KEY'))) {
    throw new Error('Invalid field encryption key configuration.');
  }
}
