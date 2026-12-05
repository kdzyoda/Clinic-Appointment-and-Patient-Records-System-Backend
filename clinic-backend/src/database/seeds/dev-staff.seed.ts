import { Client } from 'pg';
import { strict as assert } from 'node:assert';

import { loadEnvironment, requireValue } from '../../config/env.validation';

import { PasswordService } from '../../auth/services/password.service';

const staffAccounts = [
  {
    role: 'admin',
    firstName: 'Synthetic',
    lastName: 'Administrator',
    email: 'admin@cliniq.example',
  },
  {
    role: 'doctor',
    firstName: 'Synthetic',
    lastName: 'Doctor',
    email: 'doctor@cliniq.example',
  },
  {
    role: 'receptionist',
    firstName: 'Synthetic',
    lastName: 'Receptionist',
    email: 'receptionist@cliniq.example',
  },
] as const;

async function main(): Promise<void> {
  const env = loadEnvironment('migration');

  const password = requireValue(env, 'DEV_STAFF_PASSWORD');

  assert.ok(
    /^[a-f0-9]{48}$/.test(password),
    'Invalid development staff password format',
  );

  const client = new Client({
    host: requireValue(env, 'DB_HOST'),
    port: Number(requireValue(env, 'DB_PORT')),
    database: requireValue(env, 'DB_NAME'),
    user: requireValue(env, 'DB_MIGRATION_USER'),
    password: requireValue(env, 'DB_MIGRATION_PASSWORD'),
    ssl: false,
    connectionTimeoutMillis: 5000,
    application_name: 'cliniq-dev-staff-seed',
  });

  const passwords = new PasswordService();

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

    console.log('[PASS] Development database verified');

    await client.query('BEGIN');

    try {
      for (const staff of staffAccounts) {
        await client.query(
          `
          INSERT INTO iam.roles (
            name,
            description
          )
          VALUES ($1, $2)
          ON CONFLICT (name) DO NOTHING
          `,
          [staff.role, `CliniQ ${staff.role} role`],
        );

        const role = await client.query<{
          role_id: number;
        }>(
          `
          SELECT role_id
          FROM iam.roles
          WHERE name = $1
          `,
          [staff.role],
        );

        assert.equal(role.rowCount, 1);

        const roleId = role.rows[0].role_id;

        const existing = await client.query<{
          role_id: number;
          first_name: string;
          last_name: string;
          password_hash: string;
          is_active: boolean;
        }>(
          `
          SELECT
            role_id,
            first_name,
            last_name,
            password_hash,
            is_active
          FROM iam.users
          WHERE email = $1
          `,
          [staff.email],
        );

        if (existing.rowCount === 1) {
          const account = existing.rows[0];

          assert.equal(account.role_id, roleId);
          assert.equal(account.first_name, staff.firstName);
          assert.equal(account.last_name, staff.lastName);
          assert.equal(account.is_active, true);

          assert.equal(
            await passwords.verify(account.password_hash, password),
            true,
            'Existing account password differs',
          );

          console.log(
            `[PASS] Existing synthetic account verified: ${staff.role}`,
          );

          continue;
        }

        const passwordHash = await passwords.hash(password);

        const inserted = await client.query(
          `
          INSERT INTO iam.users (
            role_id,
            first_name,
            last_name,
            email,
            password_hash,
            is_active
          )
          VALUES ($1, $2, $3, $4, $5, true)
          `,
          [roleId, staff.firstName, staff.lastName, staff.email, passwordHash],
        );

        assert.equal(inserted.rowCount, 1);

        console.log(`[PASS] Synthetic account created: ${staff.role}`);
      }

      await client.query('COMMIT');
    } catch (error: unknown) {
      await client.query('ROLLBACK');
      throw error;
    }

    const verification = await client.query<{
      email: string;
      role: string;
      is_active: boolean;
      has_argon2id_hash: boolean;
    }>(
      `
      SELECT
        u.email,
        r.name AS role,
        u.is_active,
        u.password_hash LIKE '$argon2id$%'
          AS has_argon2id_hash
      FROM iam.users AS u
      JOIN iam.roles AS r
        ON r.role_id = u.role_id
      WHERE u.email = ANY($1::text[])
      ORDER BY r.name
      `,
      [staffAccounts.map((staff) => staff.email)],
    );

    assert.equal(verification.rowCount, 3);

    for (const staff of verification.rows) {
      assert.equal(staff.is_active, true);
      assert.equal(staff.has_argon2id_hash, true);

      console.log(`[PASS] ${staff.role}: ${staff.email}`);
    }

    console.log('========================================');
    console.log('DEVELOPMENT STAFF PROVISIONED: 3/3');
    console.log('========================================');
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error('[FAIL] Development staff provisioning');

  if (error instanceof Error) {
    const details = error as { code?: string };

    if (details.code) {
      console.error('Error code:', details.code);
    }

    if (error instanceof assert.AssertionError) {
      console.error('Assertion:', error.message);
    }
  }

  process.exitCode = 1;
});
