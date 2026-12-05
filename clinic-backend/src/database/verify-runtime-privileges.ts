import 'reflect-metadata';

import { DataSource } from 'typeorm';

import { createRuntimeDatabaseOptions } from '../config/database.config';

import {
  RUNTIME_ACCOUNTS,
  RuntimeAccount,
  loadEnvironment,
} from '../config/env.validation';

interface PrivilegeSummary {
  username: string;
  schema_privileges: number;
  table_privileges: number;
  sequence_privileges: number;
  application_function_privileges: number;
  extension_functions: number;
  database_privileges: number;
}

const protectedSchemas = ['iam', 'clinic', 'clinical', 'documents', 'audit'];

async function verifyRuntimeIsolation(
  account: RuntimeAccount,
  expectedUser: string,
  env: ReturnType<typeof loadEnvironment>,
): Promise<boolean> {
  const dataSource = new DataSource(createRuntimeDatabaseOptions(account, env));

  try {
    await dataSource.initialize();

    const rows: PrivilegeSummary[] = await dataSource.query(
      `
      SELECT
        current_user AS username,

        (
          SELECT COUNT(*)::integer
          FROM pg_namespace n
          WHERE n.nspname = ANY($1::text[])
          AND (
            has_schema_privilege(current_user, n.oid, 'USAGE')
            OR has_schema_privilege(current_user, n.oid, 'CREATE')
          )
        ) AS schema_privileges,

        (
          SELECT COUNT(*)::integer
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = ANY($1::text[])
          AND c.relkind IN ('r', 'p', 'v', 'm')
          AND (
            has_table_privilege(current_user, c.oid, 'SELECT')
            OR has_table_privilege(current_user, c.oid, 'INSERT')
            OR has_table_privilege(current_user, c.oid, 'UPDATE')
            OR has_table_privilege(current_user, c.oid, 'DELETE')
            OR has_table_privilege(current_user, c.oid, 'TRUNCATE')
            OR has_table_privilege(current_user, c.oid, 'REFERENCES')
            OR has_table_privilege(current_user, c.oid, 'TRIGGER')
          )
        ) AS table_privileges,

        (
          SELECT COUNT(*)::integer
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = ANY($1::text[])
          AND c.relkind = 'S'
          AND (
            has_sequence_privilege(current_user, c.oid, 'USAGE')
            OR has_sequence_privilege(current_user, c.oid, 'SELECT')
            OR has_sequence_privilege(current_user, c.oid, 'UPDATE')
          )
        ) AS sequence_privileges,

        (
          SELECT COUNT(*)::integer
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = ANY($1::text[])
          AND NOT EXISTS (
            SELECT 1
            FROM pg_depend d
            WHERE d.classid = 'pg_proc'::regclass
            AND d.objid = p.oid
            AND d.refclassid = 'pg_extension'::regclass
            AND d.deptype = 'e'
          )
          AND has_function_privilege(
            current_user,
            p.oid,
            'EXECUTE'
          )
        ) AS application_function_privileges,

        (
          SELECT COUNT(*)::integer
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = ANY($1::text[])
          AND EXISTS (
            SELECT 1
            FROM pg_depend d
            WHERE d.classid = 'pg_proc'::regclass
            AND d.objid = p.oid
            AND d.refclassid = 'pg_extension'::regclass
            AND d.deptype = 'e'
          )
        ) AS extension_functions,

        (
          (
            has_database_privilege(
              current_user,
              current_database(),
              'CREATE'
            )
            OR has_database_privilege(
              current_user,
              current_database(),
              'TEMP'
            )
          )::integer
        ) AS database_privileges
      `,
      [protectedSchemas],
    );

    const result = rows[0];

    if (!result || result.username !== expectedUser) {
      throw new Error('Unexpected database connection identity.');
    }

    const checks = [
      result.schema_privileges,
      result.table_privileges,
      result.sequence_privileges,
      result.application_function_privileges,
      result.database_privileges,
    ];

    const passed = checks.every((count) => Number(count) === 0);

    console.log(`\nAccount: ${expectedUser}`);
    console.log(
      `Extension functions excluded from application checks: ${result.extension_functions}`,
    );

    if (passed) {
      console.log(`[PASS] ${expectedUser}: Runtime isolation verified.`);
    } else {
      console.error(`[FAIL] ${expectedUser}: Unexpected privileges found.`);

      console.error({
        schemas: result.schema_privileges,
        tables: result.table_privileges,
        sequences: result.sequence_privileges,
        applicationFunctions: result.application_function_privileges,
        database: result.database_privileges,
      });
    }

    return passed;
  } catch (error: unknown) {
    console.error(`[FAIL] ${expectedUser}: Isolation verification failed.`);

    if (error instanceof Error) {
      console.error(`${error.name}: ${error.message}`);
    }

    return false;
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

async function main(): Promise<void> {
  const env = loadEnvironment('runtime');

  const accounts = Object.entries(RUNTIME_ACCOUNTS) as [
    RuntimeAccount,
    string,
  ][];

  let passed = 0;

  for (const [account, username] of accounts) {
    if (await verifyRuntimeIsolation(account, username, env)) {
      passed++;
    }
  }

  console.log('\n----------------------------------------');
  console.log(`Runtime isolation tests: ${passed}/${accounts.length}`);
  console.log('----------------------------------------');

  if (passed !== accounts.length) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error('[FAIL] Runtime privilege verification could not complete.');

  if (error instanceof Error) {
    console.error(`${error.name}: ${error.message}`);
  }

  process.exitCode = 1;
});
