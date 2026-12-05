import { Client } from 'pg';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';

import { loadEnvironment, requireValue } from '../../config/env.validation';

interface DatabaseError {
  code?: string;
}

interface Fixture {
  roleId: number;
  userId: number;
}

interface NegativeTest {
  label: string;
  sql: string;
  parameters?: unknown[];
}

const migrationEnv = loadEnvironment('migration');
const runtimeEnv = loadEnvironment('runtime');

const fixtureEmail = `auth-test-${randomUUID()}@example.invalid`;
const fixtureHash = 'TEST_ONLY_NOT_A_REAL_HASH';

function createClient(mode: 'migration' | 'auth'): Client {
  const env = mode === 'migration' ? migrationEnv : runtimeEnv;
  const prefix = mode === 'migration' ? 'MIGRATION' : 'AUTH';

  return new Client({
    host: requireValue(env, 'DB_HOST'),
    port: Number(requireValue(env, 'DB_PORT')),
    database: requireValue(env, 'DB_NAME'),
    user: requireValue(env, `DB_${prefix}_USER`),
    password: requireValue(env, `DB_${prefix}_PASSWORD`),
    ssl: false,
    connectionTimeoutMillis: 5000,
    application_name: `auth-acceptance-${mode}`,
  });
}

async function verifyIdentity(client: Client, username: string): Promise<void> {
  const result = await client.query<{
    username: string;
    database_name: string;
  }>(`
    SELECT
      current_user AS username,
      current_database() AS database_name
  `);

  assert.equal(result.rowCount, 1);
  assert.equal(result.rows[0].username, username);
  assert.equal(result.rows[0].database_name, 'clinic_db_dev');

  await client.query(`
    SET statement_timeout = '15s';
    SET lock_timeout = '10s';
    SET idle_in_transaction_session_timeout = '30s';

    SET SESSION CHARACTERISTICS AS TRANSACTION
      ISOLATION LEVEL READ COMMITTED;
  `);
}

async function verifyEmptyIam(client: Client): Promise<void> {
  const result = await client.query<{
    records: number;
  }>(`
    SELECT (
      (SELECT COUNT(*) FROM iam.roles) +
      (SELECT COUNT(*) FROM iam.users) +
      (SELECT COUNT(*) FROM iam.permissions) +
      (SELECT COUNT(*) FROM iam.role_permissions) +
      (SELECT COUNT(*) FROM iam.refresh_sessions) +
      (SELECT COUNT(*) FROM iam.mfa_credentials)
    )::int AS records
  `);

  assert.equal(result.rows[0].records, 0, 'IAM database must be empty');
}

async function createFixture(migrator: Client): Promise<Fixture> {
  await migrator.query('BEGIN');

  try {
    const role = await migrator.query<{
      role_id: number;
    }>(`
      INSERT INTO iam.roles (name)
      VALUES ('doctor')
      RETURNING role_id
    `);

    assert.equal(role.rowCount, 1);

    const roleId = role.rows[0].role_id;

    const user = await migrator.query<{
      user_id: number;
    }>(
      `
      INSERT INTO iam.users (
        role_id,
        first_name,
        last_name,
        email,
        password_hash
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING user_id
      `,
      [roleId, 'Synthetic', 'AuthTest', fixtureEmail, fixtureHash],
    );

    assert.equal(user.rowCount, 1);

    const userId = user.rows[0].user_id;

    await migrator.query('COMMIT');

    return { roleId, userId };
  } catch (error: unknown) {
    await migrator.query('ROLLBACK');
    throw error;
  }
}

async function cleanupFixture(
  migrator: Client,
  fixture: Fixture,
): Promise<void> {
  await migrator.query('BEGIN');

  try {
    const deletedUser = await migrator.query(
      `
      DELETE FROM iam.users
      WHERE user_id = $1
        AND email = $2
      `,
      [fixture.userId, fixtureEmail],
    );

    assert.equal(deletedUser.rowCount, 1, 'Synthetic user cleanup failed');

    const deletedRole = await migrator.query(
      `
      DELETE FROM iam.roles
      WHERE role_id = $1
        AND name = 'doctor'
      `,
      [fixture.roleId],
    );

    assert.equal(deletedRole.rowCount, 1, 'Synthetic role cleanup failed');

    await migrator.query('COMMIT');

    console.log('[PASS] Synthetic fixtures removed');
  } catch (error: unknown) {
    await migrator.query('ROLLBACK');
    throw error;
  }

  await verifyEmptyIam(migrator);

  console.log('[PASS] IAM cleanliness verified');
}

async function expectDenied(
  client: Client,
  label: string,
  sql: string,
  parameters: unknown[] = [],
): Promise<void> {
  await client.query('BEGIN');

  try {
    let rejected = false;

    try {
      await client.query(sql, parameters);
    } catch (error: unknown) {
      const databaseError = error as DatabaseError;

      assert.equal(
        databaseError.code,
        '42501',
        `${label}: unexpected SQLSTATE`,
      );

      rejected = true;
    }

    assert.equal(rejected, true, `${label}: unauthorized operation accepted`);
  } finally {
    await client.query('ROLLBACK');
  }

  console.log(`[PASS] ${label}`);
}

async function runAcceptanceTests(
  auth: Client,
  migrator: Client,
  fixture: Fixture,
): Promise<number> {
  const { roleId, userId } = fixture;

  let passed = 0;

  // =====================================================
  // POSITIVE PERMISSION TESTS
  // =====================================================

  // AUTH-01: Credential lookup.

  const credentials = await auth.query<{
    password_hash: string;
    is_active: boolean;
  }>(
    `
    SELECT password_hash, is_active
    FROM iam.users
    WHERE user_id = $1
    `,
    [userId],
  );

  assert.equal(credentials.rowCount, 1);
  assert.equal(credentials.rows[0].password_hash, fixtureHash);
  assert.equal(credentials.rows[0].is_active, true);

  passed++;

  console.log('[PASS] AUTH-01: Credential lookup');

  // AUTH-02: Assigned role lookup.

  const role = await auth.query<{
    name: string;
  }>(
    `
    SELECT r.name
    FROM iam.users u
    JOIN iam.roles r
      ON r.role_id = u.role_id
    WHERE u.user_id = $1
    `,
    [userId],
  );

  assert.equal(role.rowCount, 1);
  assert.equal(role.rows[0].name, 'doctor');

  passed++;

  console.log('[PASS] AUTH-02: Role lookup');

  // AUTH-03: Update an actual staff record.

  const update = await auth.query<{
    last_login_at: Date;
    updated_at: Date;
  }>(
    `
    UPDATE iam.users
    SET last_login_at = now(),
        updated_at = now()
    WHERE user_id = $1
    RETURNING last_login_at, updated_at
    `,
    [userId],
  );

  assert.equal(update.rowCount, 1);
  assert.ok(update.rows[0].last_login_at);
  assert.ok(update.rows[0].updated_at);

  passed++;

  console.log('[PASS] AUTH-03: Login timestamp updated');

  // AUTH-04: Permission catalog lookup.

  await auth.query('SELECT COUNT(*) FROM iam.permissions');

  passed++;

  console.log('[PASS] AUTH-04: Permission lookup');

  // AUTH-05: Role-permission mapping lookup.

  await auth.query('SELECT COUNT(*) FROM iam.role_permissions');

  passed++;

  console.log('[PASS] AUTH-05: Role-permission lookup');

  // =====================================================
  // NEGATIVE PERMISSION TESTS
  // =====================================================

  const negativeTests: NegativeTest[] = [
    {
      label: 'AUTH-06: User role modification denied',
      sql: `
        UPDATE iam.users
        SET role_id = -1
        WHERE user_id = $1
      `,
      parameters: [userId],
    },
    {
      label: 'AUTH-07: Password modification denied',
      sql: `
        UPDATE iam.users
        SET password_hash = 'UNAUTHORIZED'
        WHERE user_id = $1
      `,
      parameters: [userId],
    },
    {
      label: 'AUTH-08: Account deactivation denied',
      sql: `
        UPDATE iam.users
        SET is_active = false
        WHERE user_id = $1
      `,
      parameters: [userId],
    },
    {
      label: 'AUTH-09: Email modification denied',
      sql: `
        UPDATE iam.users
        SET email = 'changed@example.invalid'
        WHERE user_id = $1
      `,
      parameters: [userId],
    },
    {
      label: 'AUTH-10: User deletion denied',
      sql: `
        DELETE FROM iam.users
        WHERE user_id = $1
      `,
      parameters: [userId],
    },
    {
      label: 'AUTH-11: User provisioning denied',
      sql: `
        INSERT INTO iam.users (
          role_id,
          first_name,
          last_name,
          email,
          password_hash
        )
        VALUES (
          $1,
          'Unauthorized',
          'User',
          $2,
          'TEST_ONLY'
        )
      `,
      parameters: [roleId, `blocked-${fixtureEmail}`],
    },
    {
      label: 'AUTH-12: Permission creation denied',
      sql: `
        INSERT INTO iam.permissions (code)
        VALUES ('unauthorized.test')
      `,
    },
    {
      label: 'AUTH-13: Role catalog modification denied',
      sql: `
        UPDATE iam.roles
        SET description = 'UNAUTHORIZED'
        WHERE role_id = $1
      `,
      parameters: [roleId],
    },
    {
      label: 'AUTH-14: Clinical access denied',
      sql: `
        SELECT COUNT(*)
        FROM clinical.medical_records
      `,
    },
    {
      label: 'AUTH-15: Prescription access denied',
      sql: `
        SELECT COUNT(*)
        FROM clinical.prescriptions
      `,
    },
    {
      label: 'AUTH-16: Patient access denied',
      sql: `
        SELECT COUNT(*)
        FROM clinic.patients
      `,
    },
    {
      label: 'AUTH-17: Appointment access denied',
      sql: `
        SELECT COUNT(*)
        FROM clinic.appointments
      `,
    },
    {
      label: 'AUTH-18: Migration history denied',
      sql: `
        SELECT COUNT(*)
        FROM iam.typeorm_migrations
      `,
    },
    {
      label: 'AUTH-19: Refresh sessions denied',
      sql: `
        SELECT COUNT(*)
        FROM iam.refresh_sessions
      `,
    },
    {
      label: 'AUTH-20: MFA credentials denied',
      sql: `
        SELECT COUNT(*)
        FROM iam.mfa_credentials
      `,
    },
    {
      label: 'AUTH-21: Schema creation denied',
      sql: `
        CREATE SCHEMA auth_unauthorized_test
      `,
    },
    {
      label: 'AUTH-22: Table creation denied',
      sql: `
        CREATE TABLE iam.auth_unauthorized_test (
          id integer
        )
      `,
    },
    {
      label: 'AUTH-23: Temporary table denied',
      sql: `
        CREATE TEMP TABLE auth_unauthorized_temp (
          id integer
        )
      `,
    },
    {
      label: 'AUTH-24: Migration role escalation denied',
      sql: `
        SET ROLE clinic_migrator
      `,
    },
  ];

  for (const test of negativeTests) {
    await expectDenied(auth, test.label, test.sql, test.parameters);

    passed++;
  }

  // =====================================================
  // AUTH-25: FINAL FIXTURE INTEGRITY
  // =====================================================

  const finalState = await migrator.query<{
    role_id: number;
    email: string;
    password_hash: string;
    is_active: boolean;
    last_login_at: Date;
    updated_at: Date;
  }>(
    `
    SELECT
      role_id,
      email,
      password_hash,
      is_active,
      last_login_at,
      updated_at
    FROM iam.users
    WHERE user_id = $1
    `,
    [userId],
  );

  assert.equal(finalState.rowCount, 1);

  const staff = finalState.rows[0];

  assert.equal(staff.role_id, roleId);
  assert.equal(staff.email, fixtureEmail);
  assert.equal(staff.password_hash, fixtureHash);
  assert.equal(staff.is_active, true);
  assert.ok(staff.last_login_at);
  assert.ok(staff.updated_at);

  passed++;

  console.log('[PASS] AUTH-25: Final fixture integrity');

  return passed;
}

// =====================================================
// FAILURE REPORTING
// =====================================================

function reportFailure(label: string, error: unknown): void {
  console.error(`[FAIL] ${label}`);

  if (error instanceof Error) {
    const databaseError = error as DatabaseError;

    if (databaseError.code) {
      console.error('Error code:', databaseError.code);
    }

    if (error instanceof assert.AssertionError) {
      console.error('Assertion failed:', error.message);
    }
  }
}

// =====================================================
// MAIN ACCEPTANCE TEST EXECUTION
// =====================================================

async function main(): Promise<void> {
  const migrator = createClient('migration');
  const auth = createClient('auth');

  let fixture: Fixture | undefined;
  let passed = 0;

  const failures: unknown[] = [];

  try {
    await migrator.connect();
    await auth.connect();

    await verifyIdentity(migrator, 'clinic_migrator');
    await verifyIdentity(auth, 'clinic_auth_runtime');

    console.log('[PASS] Connection identities');

    await verifyEmptyIam(migrator);

    console.log('[PASS] IAM safety preconditions');

    fixture = await createFixture(migrator);

    console.log('[PASS] Synthetic fixture created');

    passed = await runAcceptanceTests(auth, migrator, fixture);
  } catch (error: unknown) {
    failures.push(error);

    reportFailure('Authentication acceptance tests', error);
  }

  // Cleanup is outside the finally block to avoid
  // unsafe control flow and preserve test failures.

  if (fixture) {
    try {
      await cleanupFixture(migrator, fixture);
    } catch (error: unknown) {
      failures.push(error);

      reportFailure('Synthetic fixture cleanup', error);
    }
  }

  // Close both database connections.

  const connectionResults = await Promise.allSettled([
    auth.end(),
    migrator.end(),
  ]);

  for (const result of connectionResults) {
    if (result.status === 'rejected') {
      const error: unknown = result.reason;

      failures.push(error);

      reportFailure('Database connection cleanup', error);
    }
  }

  // Preserve original test and cleanup failures.

  if (failures.length > 0) {
    throw new AggregateError(
      failures,
      'Authentication privilege acceptance failed',
    );
  }

  assert.equal(passed, 25);

  console.log('========================================');
  console.log(`AUTH PRIVILEGE TESTS PASSED: ${passed}/25`);
  console.log('========================================');
}

main().catch((error: unknown) => {
  reportFailure('Authentication privilege verification', error);

  console.error('Fixture email:', fixtureEmail);
  console.error('Inspect database cleanliness before retrying.');

  process.exitCode = 1;
});
