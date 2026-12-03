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

export function loadEnvironment(mode: EnvironmentMode): Environment {
  const filename = mode === 'migration' ? '.env.migration' : '.env';

  const filepath = resolve(process.cwd(), filename);

  const env = parseEnv(readFileSync(filepath, 'utf8'));

  validateEnvironment(env, mode);

  return env;
}

export function validateEnvironment(
  env: Environment,
  mode: EnvironmentMode,
): void {
  const nodeEnv = requireValue(env, 'NODE_ENV');
  const host = requireValue(env, 'DB_HOST');
  const port = Number(requireValue(env, 'DB_PORT'));
  const database = requireValue(env, 'DB_NAME');
  const ssl = requireValue(env, 'DB_SSL');

  // This initial configuration is for local development only.
  if (nodeEnv !== 'development') {
    throw new Error('Only development mode is currently supported.');
  }

  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    throw new Error('Development database must use a loopback address.');
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid DB_PORT.');
  }

  if (database !== 'clinic_db_dev') {
    throw new Error('Unexpected development database name.');
  }

  if (ssl !== 'false') {
    throw new Error('Unexpected local development SSL configuration.');
  }

  if (mode === 'migration') {
    if (requireValue(env, 'DB_MIGRATION_USER') !== 'clinic_migrator') {
      throw new Error('Invalid migration database account.');
    }

    requireValue(env, 'DB_MIGRATION_PASSWORD');

    return;
  }

  if ('DB_MIGRATION_PASSWORD' in env || 'DB_MIGRATION_USER' in env) {
    throw new Error(
      'Migration credentials must not be in runtime configuration.',
    );
  }

  for (const [prefix, expectedUser] of Object.entries(RUNTIME_ACCOUNTS)) {
    const username = requireValue(env, `DB_${prefix}_USER`);

    if (username !== expectedUser) {
      throw new Error(`Invalid database account: DB_${prefix}_USER`);
    }

    requireValue(env, `DB_${prefix}_PASSWORD`);
  }
}
