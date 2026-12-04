import { Client } from 'pg';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { loadEnvironment, requireValue } from '../../config/env.validation';

interface Fixtures {
  roleIds: number[];
  userIds: number[];
  specialtyId: number;
  doctorOne: number;
  doctorTwo: number;
  patientOne: number;
  patientTwo: number;
  receptionist: number;
}

interface Booking {
  patientId: number;
  doctorId: number;
  creatorId: number;
  slot: string;
}

interface DatabaseError {
  code?: string;
  constraint?: string;
}

type BookingResult = { ok: true } | { ok: false; error: unknown };

const env = loadEnvironment('migration');

const fixtureTag = randomUUID().replace(/-/g, '').slice(0, 12);

function createClient(name: string): Client {
  return new Client({
    host: requireValue(env, 'DB_HOST'),
    port: Number(requireValue(env, 'DB_PORT')),
    database: requireValue(env, 'DB_NAME'),
    user: requireValue(env, 'DB_MIGRATION_USER'),
    password: requireValue(env, 'DB_MIGRATION_PASSWORD'),
    ssl: false,
    application_name: name,
    connectionTimeoutMillis: 5000,
  });
}

async function initialize(client: Client): Promise<number> {
  await client.connect();

  await client.query(`
    SET statement_timeout = '20s';
    SET lock_timeout = '15s';
    SET idle_in_transaction_session_timeout = '30s';
    SET SESSION CHARACTERISTICS AS TRANSACTION
      ISOLATION LEVEL READ COMMITTED;
  `);

  const result = await client.query<{
    database_name: string;
    account_name: string;
    pid: number;
  }>(`
    SELECT
      current_database() AS database_name,
      current_user AS account_name,
      pg_backend_pid() AS pid
  `);

  const identity = result.rows[0];

  assert.equal(identity.database_name, 'clinic_db_dev');
  assert.equal(identity.account_name, 'clinic_migrator');

  return identity.pid;
}

async function verifyEmptyDatabase(client: Client): Promise<void> {
  const result = await client.query<{
    table_name: string;
    records: number;
  }>(`
    SELECT 'iam.roles' AS table_name,
      COUNT(*)::int AS records FROM iam.roles
    UNION ALL
    SELECT 'iam.users', COUNT(*)::int FROM iam.users
    UNION ALL
    SELECT 'iam.permissions', COUNT(*)::int
      FROM iam.permissions
    UNION ALL
    SELECT 'iam.role_permissions', COUNT(*)::int
      FROM iam.role_permissions
    UNION ALL
    SELECT 'iam.refresh_sessions', COUNT(*)::int
      FROM iam.refresh_sessions
    UNION ALL
    SELECT 'iam.mfa_credentials', COUNT(*)::int
      FROM iam.mfa_credentials
    UNION ALL
    SELECT 'clinic.specialties', COUNT(*)::int
      FROM clinic.specialties
    UNION ALL
    SELECT 'clinic.doctors', COUNT(*)::int
      FROM clinic.doctors
    UNION ALL
    SELECT 'clinic.patients', COUNT(*)::int
      FROM clinic.patients
    UNION ALL
    SELECT 'clinic.doctor_schedules', COUNT(*)::int
      FROM clinic.doctor_schedules
    UNION ALL
    SELECT 'clinic.appointments', COUNT(*)::int
      FROM clinic.appointments
    UNION ALL
    SELECT 'clinic.appointment_statuses', COUNT(*)::int
      FROM clinic.appointment_statuses
  `);

  assert.equal(result.rows.length, 12);

  for (const row of result.rows) {
    const expected = row.table_name === 'clinic.appointment_statuses' ? 6 : 0;

    assert.equal(
      row.records,
      expected,
      `Unexpected record count: ${row.table_name}`,
    );
  }

  console.log('[PASS] Database cleanliness verified.');
}

async function insertId(
  client: Client,
  sql: string,
  values: unknown[],
): Promise<number> {
  const result = await client.query<{ id: number }>(sql, values);

  assert.equal(result.rowCount, 1);

  return result.rows[0].id;
}

async function createFixtures(client: Client): Promise<Fixtures> {
  await client.query('BEGIN');

  try {
    const doctorRole = await insertId(
      client,
      `INSERT INTO iam.roles (name)
       VALUES ($1)
       RETURNING role_id AS id`,
      ['doctor'],
    );

    const receptionistRole = await insertId(
      client,
      `INSERT INTO iam.roles (name)
       VALUES ($1)
       RETURNING role_id AS id`,
      ['receptionist'],
    );

    async function createUser(roleId: number, label: string): Promise<number> {
      return insertId(
        client,
        `INSERT INTO iam.users
          (role_id, first_name, last_name,
           email, password_hash)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING user_id AS id`,
        [
          roleId,
          'ConcurrencyTest',
          label,
          `${fixtureTag}-${label}@example.invalid`,
          'TEST_ONLY_NOT_A_REAL_HASH',
        ],
      );
    }

    const doctorUserOne = await createUser(doctorRole, 'doctor-one');

    const doctorUserTwo = await createUser(doctorRole, 'doctor-two');

    const receptionist = await createUser(receptionistRole, 'receptionist');

    const specialtyId = await insertId(
      client,
      `INSERT INTO clinic.specialties (name)
       VALUES ($1)
       RETURNING specialty_id AS id`,
      [`Concurrency Test ${fixtureTag}`],
    );

    async function createDoctor(
      userId: number,
      label: string,
    ): Promise<number> {
      return insertId(
        client,
        `INSERT INTO clinic.doctors
          (user_id, specialty_id, license_number)
         VALUES ($1, $2, $3)
         RETURNING doctor_id AS id`,
        [userId, specialtyId, `CT-${fixtureTag}-${label}`],
      );
    }

    const doctorOne = await createDoctor(doctorUserOne, 'D1');

    const doctorTwo = await createDoctor(doctorUserTwo, 'D2');

    async function createPatient(label: string): Promise<number> {
      return insertId(
        client,
        `INSERT INTO clinic.patients
          (patient_number, first_name, last_name,
           date_of_birth, gender)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING patient_id AS id`,
        [
          `CT-${fixtureTag}-${label}`,
          'Synthetic',
          label,
          '2000-01-01',
          'female',
        ],
      );
    }

    const patientOne = await createPatient('P1');
    const patientTwo = await createPatient('P2');

    await client.query(
      `INSERT INTO clinic.doctor_schedules
        (doctor_id, day_of_week, start_time, end_time)
       VALUES
        ($1, 1, '09:00', '12:00'),
        ($2, 1, '09:00', '12:00')`,
      [doctorOne, doctorTwo],
    );

    await client.query('COMMIT');

    console.log('[PASS] Synthetic fixtures created.');

    return {
      roleIds: [doctorRole, receptionistRole],
      userIds: [doctorUserOne, doctorUserTwo, receptionist],
      specialtyId,
      doctorOne,
      doctorTwo,
      patientOne,
      patientTwo,
      receptionist,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function insertBooking(client: Client, booking: Booking): Promise<void> {
  const result = await client.query(
    `INSERT INTO clinic.appointments
      (patient_id, doctor_id, created_by, scheduled_at)
     VALUES ($1, $2, $3, $4)`,
    [booking.patientId, booking.doctorId, booking.creatorId, booking.slot],
  );

  assert.equal(result.rowCount, 1);
}

async function waitForBlocking(
  observer: Client,
  blockedPid: number,
  blockerPid: number,
): Promise<void> {
  const deadline = Date.now() + 5000;

  while (Date.now() < deadline) {
    const result = await observer.query<{
      blocked: boolean;
    }>(
      `SELECT
        $2::int = ANY(pg_blocking_pids($1::int))
          AS blocked`,
      [blockedPid, blockerPid],
    );

    if (result.rows[0].blocked) {
      return;
    }

    await delay(100);
  }

  throw new Error('Expected transaction blocking was not observed.');
}

async function countBookings(
  client: Client,
  fixtures: Fixtures,
  slot: string,
): Promise<number> {
  const result = await client.query<{
    records: number;
  }>(
    `SELECT COUNT(*)::int AS records
     FROM clinic.appointments
     WHERE doctor_id = ANY($1::int[])
       AND patient_id = ANY($2::int[])
       AND created_by = $3
       AND scheduled_at = $4`,
    [
      [fixtures.doctorOne, fixtures.doctorTwo],
      [fixtures.patientOne, fixtures.patientTwo],
      fixtures.receptionist,
      slot,
    ],
  );

  return result.rows[0].records;
}

async function runConcurrentTest(
  observer: Client,
  fixtures: Fixtures,
  label: string,
  bookingA: Booking,
  bookingB: Booking,
  expectedConstraint: string | null,
): Promise<void> {
  const clientA = createClient(`${label}-A`);
  const clientB = createClient(`${label}-B`);

  let pending: Promise<BookingResult> | undefined;

  try {
    const pidA = await initialize(clientA);
    const pidB = await initialize(clientB);

    assert.notEqual(pidA, pidB);

    await clientA.query('BEGIN');
    await clientB.query('BEGIN');

    await insertBooking(clientA, bookingA);

    // Start B without waiting for its completion.
    // Attach rejection handling immediately.
    pending = insertBooking(clientB, bookingB).then(
      (): BookingResult => ({ ok: true }),
      (error: unknown): BookingResult => ({
        ok: false,
        error,
      }),
    );

    // Verify that B is actually blocked by A.
    await waitForBlocking(observer, pidB, pidA);

    console.log(`[PASS] ${label}: transaction blocking observed.`);

    if (expectedConstraint !== null) {
      await clientA.query('COMMIT');

      const result = await pending;

      if (result.ok) {
        throw new Error(`${label}: conflicting booking was accepted.`);
      }

      const error = result.error as DatabaseError;

      assert.equal(error.code, '23505');
      assert.equal(error.constraint, expectedConstraint);

      await clientB.query('ROLLBACK');

      console.log(`[PASS] ${label}: SQLSTATE 23505; ${expectedConstraint}`);
    } else {
      // Releasing A through rollback should allow B.
      await clientA.query('ROLLBACK');

      const result = await pending;

      if (!result.ok) {
        throw result.error;
      }

      await clientB.query('COMMIT');

      console.log(`[PASS] ${label}: waiting booking succeeded after rollback.`);
    }

    const remaining = await countBookings(observer, fixtures, bookingA.slot);

    assert.equal(remaining, 1, `${label}: exactly one booking must survive`);

    console.log(`[PASS] ${label}: exactly one booking persisted.`);
  } finally {
    // Release A first so B cannot remain blocked.
    await clientA.end().catch(() => undefined);

    if (pending) {
      await pending;
    }

    await clientB.end().catch(() => undefined);
  }
}

async function cleanupFixtures(
  client: Client,
  fixtures: Fixtures,
): Promise<void> {
  await client.query('BEGIN');

  try {
    await client.query(
      `DELETE FROM clinic.appointments
       WHERE doctor_id = ANY($1::int[])
         AND patient_id = ANY($2::int[])
         AND created_by = $3`,
      [
        [fixtures.doctorOne, fixtures.doctorTwo],
        [fixtures.patientOne, fixtures.patientTwo],
        fixtures.receptionist,
      ],
    );

    await client.query(
      `DELETE FROM clinic.doctor_schedules
       WHERE doctor_id = ANY($1::int[])`,
      [[fixtures.doctorOne, fixtures.doctorTwo]],
    );

    await client.query(
      `DELETE FROM clinic.doctors
       WHERE doctor_id = ANY($1::int[])`,
      [[fixtures.doctorOne, fixtures.doctorTwo]],
    );

    await client.query(
      `DELETE FROM clinic.patients
       WHERE patient_id = ANY($1::int[])`,
      [[fixtures.patientOne, fixtures.patientTwo]],
    );

    await client.query(
      `DELETE FROM clinic.specialties
       WHERE specialty_id = $1`,
      [fixtures.specialtyId],
    );

    await client.query(
      `DELETE FROM iam.users
       WHERE user_id = ANY($1::int[])`,
      [fixtures.userIds],
    );

    await client.query(
      `DELETE FROM iam.roles
       WHERE role_id = ANY($1::int[])`,
      [fixtures.roleIds],
    );

    await client.query('COMMIT');

    console.log('[PASS] Synthetic fixtures removed.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main(): Promise<void> {
  const observer = createClient('clinic-concurrency-observer');

  let fixtures: Fixtures | undefined;
  let passed = 0;

  try {
    await initialize(observer);

    await verifyEmptyDatabase(observer);

    console.log(`Synthetic fixture tag: ${fixtureTag}`);

    fixtures = await createFixtures(observer);

    const f = fixtures;

    // CT-01: Same doctor, different patients.
    await runConcurrentTest(
      observer,
      f,
      'CT-01',
      {
        patientId: f.patientOne,
        doctorId: f.doctorOne,
        creatorId: f.receptionist,
        slot: '2030-01-07 09:00:00+08',
      },
      {
        patientId: f.patientTwo,
        doctorId: f.doctorOne,
        creatorId: f.receptionist,
        slot: '2030-01-07 09:00:00+08',
      },
      'uq_appointments_doctor_slot',
    );

    passed++;

    // CT-02: Same patient, different doctors.
    await runConcurrentTest(
      observer,
      f,
      'CT-02',
      {
        patientId: f.patientOne,
        doctorId: f.doctorOne,
        creatorId: f.receptionist,
        slot: '2030-01-07 10:00:00+08',
      },
      {
        patientId: f.patientOne,
        doctorId: f.doctorTwo,
        creatorId: f.receptionist,
        slot: '2030-01-07 10:00:00+08',
      },
      'uq_appointments_patient_slot',
    );

    passed++;

    // CT-03: A rolls back; B can proceed.
    await runConcurrentTest(
      observer,
      f,
      'CT-03',
      {
        patientId: f.patientOne,
        doctorId: f.doctorOne,
        creatorId: f.receptionist,
        slot: '2030-01-07 11:00:00+08',
      },
      {
        patientId: f.patientTwo,
        doctorId: f.doctorOne,
        creatorId: f.receptionist,
        slot: '2030-01-07 11:00:00+08',
      },
      null,
    );

    passed++;
  } finally {
    try {
      if (fixtures) {
        await cleanupFixtures(observer, fixtures);
        await verifyEmptyDatabase(observer);
      }
    } finally {
      await observer.end();
    }
  }

  assert.equal(passed, 3);

  console.log('----------------------------------------');
  console.log(`CONCURRENCY TESTS PASSED: ${passed}/3`);
  console.log('----------------------------------------');
}

main().catch((error: unknown) => {
  const databaseError = error as DatabaseError;

  console.error('[FAIL] Concurrency acceptance test.');
  console.error('Fixture tag:', fixtureTag);

  if (databaseError?.code) {
    console.error('Error code:', databaseError.code);
  }

  if (databaseError?.constraint) {
    console.error('Constraint:', databaseError.constraint);
  }

  console.error('Inspect database cleanliness before retrying.');

  process.exitCode = 1;
});
