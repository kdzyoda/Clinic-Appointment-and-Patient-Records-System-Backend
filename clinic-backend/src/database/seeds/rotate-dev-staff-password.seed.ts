import { Client } from 'pg';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

import {
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
  unlinkSync,
} from 'node:fs';

import { resolve } from 'node:path';

import { loadEnvironment, requireValue } from '../../config/env.validation';

import { PasswordService } from '../../auth/services/password.service';

const accounts = [
  {
    userId: 58,
    roleId: 41,
    role: 'admin',
    email: 'admin@cliniq.example',
  },
  {
    userId: 59,
    roleId: 42,
    role: 'doctor',
    email: 'doctor@cliniq.example',
  },
  {
    userId: 60,
    roleId: 43,
    role: 'receptionist',
    email: 'receptionist@cliniq.example',
  },
] as const;

interface StaffRow {
  user_id: number;
  role_id: number;
  role: string;
  email: string;
  password_hash: string;
  is_active: boolean;
}

async function main(): Promise<void> {
  const env = loadEnvironment('migration');

  const oldPassword = requireValue(env, 'DEV_STAFF_PASSWORD');

  assert.match(oldPassword, /^[a-f0-9]{48}$/);

  const newPassword = randomBytes(24).toString('hex');

  assert.match(newPassword, /^[a-f0-9]{48}$/);
  assert.notEqual(newPassword, oldPassword);

  const envPath = resolve('.env.migration');

  const pendingPath = resolve('.env.migration.rotation-pending');

  assert.ok(
    !existsSync(pendingPath),
    'Existing credential rotation requires reconciliation',
  );

  const originalConfig = readFileSync(envPath, 'utf8');

  const passwordPattern = /^DEV_STAFF_PASSWORD=.*$/gm;

  assert.equal(
    [...originalConfig.matchAll(passwordPattern)].length,
    1,
    'Expected exactly one development credential entry',
  );

  const updatedConfig = originalConfig.replace(
    passwordPattern,
    `DEV_STAFF_PASSWORD=${newPassword}`,
  );

  const passwords = new PasswordService();

  const client = new Client({
    host: requireValue(env, 'DB_HOST'),
    port: Number(requireValue(env, 'DB_PORT')),
    database: requireValue(env, 'DB_NAME'),
    user: requireValue(env, 'DB_MIGRATION_USER'),
    password: requireValue(env, 'DB_MIGRATION_PASSWORD'),
    ssl: false,
    connectionTimeoutMillis: 5000,
    application_name: 'cliniq-dev-staff-rotation',
  });

  let transactionStarted = false;
  let commitAttempted = false;
  let committed = false;
  let pendingCreated = false;

  let passed = 0;

  function pass(message: string): void {
    passed++;
    console.log(`[PASS ${passed}] ${message}`);
  }

  await client.connect();

  try {
    const identity = await client.query<{
      username: string;
      database_name: string;
    }>(`
      SELECT
        current_user AS username,
        current_database() AS database_name
    `);

    assert.equal(identity.rows[0].username, 'clinic_migrator');

    assert.equal(identity.rows[0].database_name, 'clinic_db_dev');

    pass('Restricted development environment verified');

    const replacements = new Map<number, string>();

    for (const account of accounts) {
      const hash = await passwords.hash(newPassword);

      assert.ok(hash.startsWith('$argon2id$'));

      assert.equal(await passwords.verify(hash, newPassword), true);

      assert.equal(await passwords.verify(hash, oldPassword), false);

      replacements.set(account.userId, hash);
    }

    assert.equal(new Set(replacements.values()).size, accounts.length);

    pass('Independent replacement Argon2id hashes generated');

    await client.query('BEGIN');
    transactionStarted = true;

    await client.query("SET LOCAL lock_timeout = '5s'");

    await client.query("SET LOCAL statement_timeout = '15s'");

    const existing = await client.query<StaffRow>(
      `
      SELECT
        u.user_id,
        u.role_id,
        r.name AS role,
        u.email,
        u.password_hash,
        u.is_active
      FROM iam.users AS u
      JOIN iam.roles AS r
        ON r.role_id = u.role_id
      WHERE u.user_id = ANY($1::integer[])
      ORDER BY u.user_id
      FOR UPDATE OF u
      `,
      [accounts.map((account) => account.userId)],
    );

    assert.equal(existing.rowCount, 3);

    for (const account of accounts) {
      const row = existing.rows.find(
        (staff) => staff.user_id === account.userId,
      );

      assert.ok(row);

      assert.equal(row.role_id, account.roleId);
      assert.equal(row.role, account.role);
      assert.equal(row.email, account.email);
      assert.equal(row.is_active, true);

      assert.equal(
        await passwords.verify(row.password_hash, oldPassword),
        true,
        'Existing credential does not match configuration',
      );
    }

    pass('All existing staff identities and credentials verified');

    // Stage the replacement configuration before
    // committing database changes.

    writeFileSync(pendingPath, updatedConfig, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });

    pendingCreated = true;

    assert.equal(readFileSync(pendingPath, 'utf8'), updatedConfig);

    pass('Replacement configuration safely staged');

    for (const account of accounts) {
      const hash = replacements.get(account.userId);

      assert.ok(hash);

      const result = await client.query(
        `
        UPDATE iam.users
        SET
          password_hash = $1,
          updated_at = clock_timestamp()
        WHERE user_id = $2
          AND role_id = $3
          AND email = $4
          AND is_active = true
        `,
        [hash, account.userId, account.roleId, account.email],
      );

      assert.equal(result.rowCount, 1);
    }

    pass('Exactly three existing staff accounts updated');

    const verification = await client.query<StaffRow>(
      `
      SELECT
        u.user_id,
        u.role_id,
        r.name AS role,
        u.email,
        u.password_hash,
        u.is_active
      FROM iam.users AS u
      JOIN iam.roles AS r
        ON r.role_id = u.role_id
      WHERE u.user_id = ANY($1::integer[])
      ORDER BY u.user_id
      `,
      [accounts.map((account) => account.userId)],
    );

    assert.equal(verification.rowCount, 3);

    for (const account of accounts) {
      const row = verification.rows.find(
        (staff) => staff.user_id === account.userId,
      );

      assert.ok(row);

      assert.equal(row.role_id, account.roleId);
      assert.equal(row.role, account.role);
      assert.equal(row.email, account.email);
      assert.equal(row.is_active, true);

      assert.equal(
        await passwords.verify(row.password_hash, newPassword),
        true,
      );

      assert.equal(
        await passwords.verify(row.password_hash, oldPassword),
        false,
      );
    }

    pass('New credential accepted and old credential rejected');

    commitAttempted = true;

    await client.query('COMMIT');

    transactionStarted = false;
    committed = true;

    pass('Credential rotation committed');

    // Replace the local configuration only after
    // PostgreSQL confirms the commit.

    renameSync(pendingPath, envPath);

    pendingCreated = false;

    const synchronized = loadEnvironment('migration');

    assert.equal(requireValue(synchronized, 'DEV_STAFF_PASSWORD'), newPassword);

    pass('Local credential configuration synchronized');

    console.log('========================================');

    console.log(`DEVELOPMENT CREDENTIAL ROTATION: ${passed}/8 PASS`);

    console.log('Staff identities preserved: 3/3');
    console.log('Credential values displayed: NO');
    console.log('Clinical records modified: NO');
    console.log('Signing certificate modified: NO');
    console.log('========================================');
  } catch (error: unknown) {
    let rollbackConfirmed = !transactionStarted;

    if (transactionStarted && !committed) {
      try {
        await client.query('ROLLBACK');
        rollbackConfirmed = true;
      } catch {
        console.error('Database rollback could not be confirmed.');
      }
    }

    if (
      !commitAttempted &&
      rollbackConfirmed &&
      pendingCreated &&
      existsSync(pendingPath)
    ) {
      unlinkSync(pendingPath);
    }

    if (commitAttempted || committed || !rollbackConfirmed) {
      console.error('Rotation state requires reconciliation. Do not rerun.');
    }

    throw error;
  } finally {
    await client.end();
  }
}

void main().catch((error: unknown) => {
  console.error('[FAIL] Development credential rotation');

  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    console.error('Error code:', error.code);
  }

  console.error('Do not disclose environment credentials or password hashes.');

  process.exitCode = 1;
});
