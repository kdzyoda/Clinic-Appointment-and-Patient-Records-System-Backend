import { Client } from 'pg';
import { strict as assert } from 'node:assert';

import { loadEnvironment, requireValue } from '../../config/env.validation';

const specialties = [
  {
    name: 'General Medicine',
    description: 'General medical consultations',
  },
  {
    name: 'Pediatrics',
    description: 'Medical care for children',
  },
  {
    name: 'Internal Medicine',
    description: 'Adult medical consultations',
  },
];

async function main(): Promise<void> {
  const env = loadEnvironment('migration');

  const client = new Client({
    host: requireValue(env, 'DB_HOST'),
    port: Number(requireValue(env, 'DB_PORT')),
    database: requireValue(env, 'DB_NAME'),
    user: requireValue(env, 'DB_MIGRATION_USER'),
    password: requireValue(env, 'DB_MIGRATION_PASSWORD'),
    ssl: false,
    connectionTimeoutMillis: 5000,
    application_name: 'cliniq-dev-clinic-seed',
  });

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
      for (const specialty of specialties) {
        await client.query(
          `
          INSERT INTO clinic.specialties (
            name,
            description
          )
          VALUES ($1, $2)
          ON CONFLICT (name) DO NOTHING
          `,
          [specialty.name, specialty.description],
        );

        console.log(`[PASS] Specialty available: ${specialty.name}`);
      }

      const doctorAccount = await client.query<{
        user_id: number;
      }>(`
        SELECT u.user_id
        FROM iam.users AS u
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE u.email = 'doctor@cliniq.example'
          AND u.is_active = true
          AND r.name = 'doctor'
      `);

      assert.equal(
        doctorAccount.rowCount,
        1,
        'Active synthetic doctor account required',
      );

      const specialty = await client.query<{
        specialty_id: number;
      }>(`
        SELECT specialty_id
        FROM clinic.specialties
        WHERE name = 'General Medicine'
      `);

      assert.equal(specialty.rowCount, 1);

      const userId = doctorAccount.rows[0].user_id;
      const specialtyId = specialty.rows[0].specialty_id;

      await client.query(
        `
        INSERT INTO clinic.doctors (
          user_id,
          specialty_id,
          license_number,
          phone,
          is_active
        )
        VALUES ($1, $2, $3, $4, true)
        ON CONFLICT (user_id) DO NOTHING
        `,
        [userId, specialtyId, 'SYNTHETIC-DEV-001', '09000000000'],
      );

      const doctor = await client.query<{
        doctor_id: number;
        specialty_id: number;
        license_number: string;
        is_active: boolean;
      }>(
        `
        SELECT
          doctor_id,
          specialty_id,
          license_number,
          is_active
        FROM clinic.doctors
        WHERE user_id = $1
        `,
        [userId],
      );

      assert.equal(doctor.rowCount, 1);
      assert.equal(doctor.rows[0].specialty_id, specialtyId);
      assert.equal(doctor.rows[0].license_number, 'SYNTHETIC-DEV-001');
      assert.equal(doctor.rows[0].is_active, true);

      const doctorId = doctor.rows[0].doctor_id;

      console.log(`[PASS] Synthetic doctor profile verified: ID ${doctorId}`);

      for (let day = 1; day <= 5; day++) {
        const existing = await client.query<{
          schedule_id: number;
        }>(
          `
          SELECT schedule_id
          FROM clinic.doctor_schedules
          WHERE doctor_id = $1
            AND day_of_week = $2
            AND start_time = '08:00:00'
            AND end_time = '17:00:00'
            AND is_available = true
          `,
          [doctorId, day],
        );

        if (existing.rowCount === 0) {
          await client.query(
            `
            INSERT INTO clinic.doctor_schedules (
              doctor_id,
              day_of_week,
              start_time,
              end_time,
              is_available
            )
            VALUES (
              $1,
              $2,
              '08:00:00',
              '17:00:00',
              true
            )
            `,
            [doctorId, day],
          );
        }

        console.log(`[PASS] Doctor schedule verified: ISO day ${day}`);
      }

      const schedules = await client.query<{
        day_of_week: number;
      }>(
        `
        SELECT day_of_week
        FROM clinic.doctor_schedules
        WHERE doctor_id = $1
          AND day_of_week BETWEEN 1 AND 5
          AND start_time = '08:00:00'
          AND end_time = '17:00:00'
          AND is_available = true
        ORDER BY day_of_week
        `,
        [doctorId],
      );

      assert.deepEqual(
        schedules.rows.map((row) => row.day_of_week),
        [1, 2, 3, 4, 5],
      );

      await client.query('COMMIT');

      console.log('========================================');
      console.log('CLINIC DEVELOPMENT DATA PROVISIONED');
      console.log('Specialties: 3');
      console.log('Synthetic doctor profile: 1');
      console.log('Weekday schedules: 5');
      console.log('========================================');
    } catch (error: unknown) {
      await client.query('ROLLBACK');
      throw error;
    }
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error('[FAIL] Clinic development provisioning');

  if (error instanceof assert.AssertionError) {
    console.error('Assertion:', error.message);
  } else if (error instanceof Error) {
    const details = error as {
      code?: string;
    };

    console.error('Error type:', error.name);

    if (details.code) {
      console.error('Database error code:', details.code);
    }
  }

  process.exitCode = 1;
});
