import { Client } from 'pg';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

import { loadEnvironment, requireValue } from '../../config/env.validation';

interface Fixture {
  doctorRoleId: number;
  receptionistRoleId: number;
  doctorUserId: number;
  receptionistUserId: number;
  specialtyId: number;
  doctorId: number;
  patientId: number;
  scheduleId: number;
  inProgressId: number;
  checkedInId: number;
}

type QueryOutcome =
  { ok: true; rowCount: number | null } | { ok: false; error: unknown };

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
    connectionTimeoutMillis: 5000,
    application_name: `clinical-concurrency-${name}`,
  });
}

async function prepareClient(client: Client): Promise<number> {
  await client.connect();

  const result = await client.query<{
    username: string;
    database_name: string;
    pid: number;
  }>(`
    SELECT
      current_user AS username,
      current_database() AS database_name,
      pg_backend_pid() AS pid
  `);

  const identity = result.rows[0];

  assert.equal(identity.username, 'clinic_migrator');
  assert.equal(identity.database_name, 'clinic_db_dev');

  await client.query(`
    SET statement_timeout = '20s';
    SET lock_timeout = '15s';
    SET idle_in_transaction_session_timeout = '30s';

    SET SESSION CHARACTERISTICS AS TRANSACTION
      ISOLATION LEVEL READ COMMITTED;
  `);

  return identity.pid;
}

async function verifyEmptyDatabase(client: Client): Promise<void> {
  const result = await client.query<{
    records: number;
    statuses: number;
  }>(`
    SELECT
      (
        (SELECT COUNT(*) FROM iam.roles) +
        (SELECT COUNT(*) FROM iam.users) +
        (SELECT COUNT(*) FROM iam.permissions) +
        (SELECT COUNT(*) FROM iam.role_permissions) +
        (SELECT COUNT(*) FROM iam.refresh_sessions) +
        (SELECT COUNT(*) FROM iam.mfa_credentials) +
        (SELECT COUNT(*) FROM clinic.specialties) +
        (SELECT COUNT(*) FROM clinic.doctors) +
        (SELECT COUNT(*) FROM clinic.patients) +
        (SELECT COUNT(*) FROM clinic.doctor_schedules) +
        (SELECT COUNT(*) FROM clinic.appointments) +
        (SELECT COUNT(*) FROM clinical.medical_records) +
        (SELECT COUNT(*) FROM clinical.prescriptions)
      )::integer AS records,
      (
        SELECT COUNT(*)::integer
        FROM clinic.appointment_statuses
      ) AS statuses
  `);

  assert.equal(
    result.rows[0].records,
    0,
    'Tests require an empty development database',
  );

  assert.equal(result.rows[0].statuses, 6);
}

async function insertId(
  client: Client,
  sql: string,
  parameters: unknown[] = [],
): Promise<number> {
  const result = await client.query<{
    id: number;
  }>(sql, parameters);

  assert.equal(result.rowCount, 1);
  assert.ok(Number.isInteger(result.rows[0].id));

  return result.rows[0].id;
}

async function createFixture(client: Client): Promise<Fixture> {
  await client.query('BEGIN');

  try {
    const doctorRoleId = await insertId(
      client,
      `
      INSERT INTO iam.roles (name)
      VALUES ('doctor')
      RETURNING role_id AS id
      `,
    );

    const receptionistRoleId = await insertId(
      client,
      `
      INSERT INTO iam.roles (name)
      VALUES ('receptionist')
      RETURNING role_id AS id
      `,
    );

    const doctorUserId = await insertId(
      client,
      `
      INSERT INTO iam.users (
        role_id,
        first_name,
        last_name,
        email,
        password_hash
      )
      VALUES ($1, 'Synthetic', 'Doctor', $2, $3)
      RETURNING user_id AS id
      `,
      [
        doctorRoleId,
        `cc-doctor-${fixtureTag}@example.invalid`,
        'TEST_ONLY_NOT_A_REAL_HASH',
      ],
    );

    const receptionistUserId = await insertId(
      client,
      `
      INSERT INTO iam.users (
        role_id,
        first_name,
        last_name,
        email,
        password_hash
      )
      VALUES ($1, 'Synthetic', 'Receptionist', $2, $3)
      RETURNING user_id AS id
      `,
      [
        receptionistRoleId,
        `cc-receptionist-${fixtureTag}@example.invalid`,
        'TEST_ONLY_NOT_A_REAL_HASH',
      ],
    );

    const specialtyId = await insertId(
      client,
      `
      INSERT INTO clinic.specialties (name)
      VALUES ($1)
      RETURNING specialty_id AS id
      `,
      [`CC-SPECIALTY-${fixtureTag}`],
    );

    const doctorId = await insertId(
      client,
      `
      INSERT INTO clinic.doctors (
        user_id,
        specialty_id,
        license_number
      )
      VALUES ($1, $2, $3)
      RETURNING doctor_id AS id
      `,
      [doctorUserId, specialtyId, `CC-${fixtureTag}`],
    );

    const patientId = await insertId(
      client,
      `
      INSERT INTO clinic.patients (
        patient_number,
        first_name,
        last_name,
        date_of_birth,
        gender
      )
      VALUES (
        $1,
        'Synthetic',
        'Patient',
        '2000-01-01',
        'female'
      )
      RETURNING patient_id AS id
      `,
      [`CC-P-${fixtureTag}`],
    );

    const scheduleId = await insertId(
      client,
      `
      INSERT INTO clinic.doctor_schedules (
        doctor_id,
        day_of_week,
        start_time,
        end_time
      )
      VALUES ($1, 1, '09:00', '13:00')
      RETURNING schedule_id AS id
      `,
      [doctorId],
    );

    const inProgressId = await insertId(
      client,
      `
      INSERT INTO clinic.appointments (
        patient_id,
        doctor_id,
        created_by,
        scheduled_at
      )
      VALUES (
        $1,
        $2,
        $3,
        '2030-01-07 09:00:00+08'
      )
      RETURNING appointment_id AS id
      `,
      [patientId, doctorId, receptionistUserId],
    );

    const checkedInId = await insertId(
      client,
      `
      INSERT INTO clinic.appointments (
        patient_id,
        doctor_id,
        created_by,
        scheduled_at
      )
      VALUES (
        $1,
        $2,
        $3,
        '2030-01-07 09:30:00+08'
      )
      RETURNING appointment_id AS id
      `,
      [patientId, doctorId, receptionistUserId],
    );

    await client.query(
      `
      UPDATE clinic.appointments
      SET status_id = 2
      WHERE appointment_id IN ($1, $2)
      `,
      [inProgressId, checkedInId],
    );

    await client.query(
      `
      UPDATE clinic.appointments
      SET status_id = 3
      WHERE appointment_id = $1
      `,
      [inProgressId],
    );

    await client.query('COMMIT');

    return {
      doctorRoleId,
      receptionistRoleId,
      doctorUserId,
      receptionistUserId,
      specialtyId,
      doctorId,
      patientId,
      scheduleId,
      inProgressId,
      checkedInId,
    };
  } catch (error: unknown) {
    await client.query('ROLLBACK');
    throw error;
  }
}

function captureQuery(
  client: Client,
  sql: string,
  parameters: unknown[],
): Promise<QueryOutcome> {
  return client.query(sql, parameters).then(
    (result): QueryOutcome => ({
      ok: true,
      rowCount: result.rowCount,
    }),
    (error: unknown): QueryOutcome => ({
      ok: false,
      error,
    }),
  );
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
      `
      SELECT
        $2::integer = ANY(
          pg_blocking_pids($1::integer)
        ) AS blocked
      `,
      [blockedPid, blockerPid],
    );

    if (result.rows[0].blocked) {
      return;
    }

    await delay(100);
  }

  throw new Error('Expected transaction blocking was not observed');
}

function assertRejected(
  outcome: QueryOutcome,
  expectedCode: string,
  expectedMessage: string,
): void {
  if (outcome.ok) {
    assert.fail('Unauthorized operation was accepted');
  }

  const error = outcome.error as {
    code?: string;
    message?: string;
  };

  assert.equal(error.code, expectedCode);
  assert.equal(error.message, expectedMessage);
}

async function verifyFixtureState(
  observer: Client,
  fixture: Fixture,
): Promise<void> {
  const records = await observer.query<{
    count: number;
  }>(`
    SELECT COUNT(*)::integer AS count
    FROM clinical.medical_records
  `);

  assert.equal(records.rows[0].count, 0);

  const prescriptions = await observer.query<{
    count: number;
  }>(`
    SELECT COUNT(*)::integer AS count
    FROM clinical.prescriptions
  `);

  assert.equal(prescriptions.rows[0].count, 0);

  const appointments = await observer.query<{
    appointment_id: number;
    status_id: number;
  }>(
    `
    SELECT appointment_id, status_id
    FROM clinic.appointments
    WHERE appointment_id IN ($1, $2)
    `,
    [fixture.inProgressId, fixture.checkedInId],
  );

  assert.equal(appointments.rowCount, 2);

  const statuses = new Map(
    appointments.rows.map((row) => [row.appointment_id, row.status_id]),
  );

  assert.equal(statuses.get(fixture.inProgressId), 3);

  assert.equal(statuses.get(fixture.checkedInId), 2);
}

const insertMedicalRecordSql = `
  INSERT INTO clinical.medical_records (
    appointment_id,
    author_doctor_id,
    diagnosis
  )
  VALUES ($1, $2, $3)
`;

async function testConcurrentCreation(
  observer: Client,
  a: Client,
  b: Client,
  aPid: number,
  bPid: number,
  fixture: Fixture,
): Promise<void> {
  let pending: Promise<QueryOutcome> | undefined;

  await a.query('BEGIN');
  await b.query('BEGIN');

  try {
    const first = await a.query(insertMedicalRecordSql, [
      fixture.inProgressId,
      fixture.doctorId,
      'TEST_ONLY_CC01_A',
    ]);

    assert.equal(first.rowCount, 1);

    pending = captureQuery(b, insertMedicalRecordSql, [
      fixture.inProgressId,
      fixture.doctorId,
      'TEST_ONLY_CC01_B',
    ]);

    await waitForBlocking(observer, bPid, aPid);

    console.log('[PASS] CC-01: transaction blocking observed');

    await a.query('ROLLBACK');

    const outcome = await pending;

    assert.equal(outcome.ok, true);

    if (outcome.ok) {
      assert.equal(outcome.rowCount, 1);
    }

    const visibleRecords = await b.query<{
      count: number;
    }>(
      `
      SELECT COUNT(*)::integer AS count
      FROM clinical.medical_records
      WHERE appointment_id = $1
      `,
      [fixture.inProgressId],
    );

    assert.equal(visibleRecords.rows[0].count, 1);

    await b.query('ROLLBACK');
  } finally {
    await a.query('ROLLBACK');

    if (pending) {
      await pending;
    }

    await b.query('ROLLBACK');
  }

  await verifyFixtureState(observer, fixture);

  console.log('[PASS] CC-01: waiting record creation succeeded after rollback');
}

async function testConsultationRollback(
  observer: Client,
  a: Client,
  b: Client,
  aPid: number,
  bPid: number,
  fixture: Fixture,
): Promise<void> {
  let pending: Promise<QueryOutcome> | undefined;

  await a.query('BEGIN');
  await b.query('BEGIN');

  try {
    const update = await a.query(
      `
      UPDATE clinic.appointments
      SET status_id = 3
      WHERE appointment_id = $1
      `,
      [fixture.checkedInId],
    );

    assert.equal(update.rowCount, 1);

    pending = captureQuery(b, insertMedicalRecordSql, [
      fixture.checkedInId,
      fixture.doctorId,
      'TEST_ONLY_CC02',
    ]);

    await waitForBlocking(observer, bPid, aPid);

    console.log('[PASS] CC-02: transaction blocking observed');

    await a.query('ROLLBACK');

    const outcome = await pending;

    assertRejected(
      outcome,
      '23514',
      'Medical record requires an in-progress appointment',
    );

    await b.query('ROLLBACK');
  } finally {
    await a.query('ROLLBACK');

    if (pending) {
      await pending;
    }

    await b.query('ROLLBACK');
  }

  await verifyFixtureState(observer, fixture);

  console.log(
    '[PASS] CC-02: record creation rejected after consultation rollback',
  );
}

async function testConcurrentStatusUpdates(
  observer: Client,
  a: Client,
  b: Client,
  aPid: number,
  bPid: number,
  fixture: Fixture,
): Promise<void> {
  let pending: Promise<QueryOutcome> | undefined;

  await a.query('BEGIN');
  await b.query('BEGIN');

  try {
    const first = await a.query(
      `
      UPDATE clinic.appointments
      SET status_id = 3
      WHERE appointment_id = $1
      `,
      [fixture.checkedInId],
    );

    assert.equal(first.rowCount, 1);

    pending = captureQuery(
      b,
      `
      UPDATE clinic.appointments
      SET status_id = 5
      WHERE appointment_id = $1
      `,
      [fixture.checkedInId],
    );

    await waitForBlocking(observer, bPid, aPid);

    console.log('[PASS] CC-03: transaction blocking observed');

    await a.query('ROLLBACK');

    const outcome = await pending;

    assert.equal(outcome.ok, true);

    if (outcome.ok) {
      assert.equal(outcome.rowCount, 1);
    }

    const result = await b.query<{
      status_id: number;
    }>(
      `
      SELECT status_id
      FROM clinic.appointments
      WHERE appointment_id = $1
      `,
      [fixture.checkedInId],
    );

    assert.equal(result.rows[0].status_id, 5);

    await b.query('ROLLBACK');
  } finally {
    await a.query('ROLLBACK');

    if (pending) {
      await pending;
    }

    await b.query('ROLLBACK');
  }

  await verifyFixtureState(observer, fixture);

  console.log('[PASS] CC-03: valid status transition accepted after rollback');
}

async function cleanupFixture(client: Client, fixture: Fixture): Promise<void> {
  await client.query('BEGIN');

  try {
    await verifyFixtureState(client, fixture);

    const appointments = await client.query(
      `
      DELETE FROM clinic.appointments
      WHERE appointment_id IN ($1, $2)
      `,
      [fixture.inProgressId, fixture.checkedInId],
    );

    assert.equal(appointments.rowCount, 2);

    const schedule = await client.query(
      `
      DELETE FROM clinic.doctor_schedules
      WHERE schedule_id = $1
        AND doctor_id = $2
      `,
      [fixture.scheduleId, fixture.doctorId],
    );

    assert.equal(schedule.rowCount, 1);

    const patient = await client.query(
      `
      DELETE FROM clinic.patients
      WHERE patient_id = $1
        AND patient_number = $2
      `,
      [fixture.patientId, `CC-P-${fixtureTag}`],
    );

    assert.equal(patient.rowCount, 1);

    const doctor = await client.query(
      `
      DELETE FROM clinic.doctors
      WHERE doctor_id = $1
        AND license_number = $2
      `,
      [fixture.doctorId, `CC-${fixtureTag}`],
    );

    assert.equal(doctor.rowCount, 1);

    const specialty = await client.query(
      `
      DELETE FROM clinic.specialties
      WHERE specialty_id = $1
        AND name = $2
      `,
      [fixture.specialtyId, `CC-SPECIALTY-${fixtureTag}`],
    );

    assert.equal(specialty.rowCount, 1);

    const users = await client.query(
      `
      DELETE FROM iam.users
      WHERE user_id IN ($1, $2)
        AND email IN ($3, $4)
      `,
      [
        fixture.doctorUserId,
        fixture.receptionistUserId,
        `cc-doctor-${fixtureTag}@example.invalid`,
        `cc-receptionist-${fixtureTag}@example.invalid`,
      ],
    );

    assert.equal(users.rowCount, 2);

    const roles = await client.query(
      `
      DELETE FROM iam.roles
      WHERE role_id IN ($1, $2)
      `,
      [fixture.doctorRoleId, fixture.receptionistRoleId],
    );

    assert.equal(roles.rowCount, 2);

    await client.query('COMMIT');
  } catch (error: unknown) {
    await client.query('ROLLBACK');
    throw error;
  }

  await verifyEmptyDatabase(client);

  console.log('[PASS] Synthetic fixtures removed');
  console.log('[PASS] Database cleanliness verified');
}

function reportFailure(label: string, error: unknown): void {
  console.error(`[FAIL] ${label}`);

  if (error instanceof Error) {
    const details = error as {
      code?: string;
    };

    if (details.code) {
      console.error('Error code:', details.code);
    }

    if (error instanceof assert.AssertionError) {
      console.error('Assertion:', error.message);
    }
  }
}

async function main(): Promise<void> {
  const observer = createClient('observer');
  const a = createClient('transaction-a');
  const b = createClient('transaction-b');

  const failures: unknown[] = [];

  let fixture: Fixture | undefined;
  let passed = 0;

  try {
    await prepareClient(observer);

    const aPid = await prepareClient(a);
    const bPid = await prepareClient(b);

    assert.notEqual(aPid, bPid);

    console.log('[PASS] Independent database connections verified');

    await verifyEmptyDatabase(observer);

    console.log('[PASS] Database safety preconditions verified');

    console.log('Synthetic fixture tag:', fixtureTag);

    fixture = await createFixture(observer);

    console.log('[PASS] Synthetic fixtures created');

    await testConcurrentCreation(observer, a, b, aPid, bPid, fixture);

    passed++;

    await testConsultationRollback(observer, a, b, aPid, bPid, fixture);

    passed++;

    await testConcurrentStatusUpdates(observer, a, b, aPid, bPid, fixture);

    passed++;
  } catch (error: unknown) {
    failures.push(error);

    reportFailure('Clinical concurrency acceptance', error);
  }

  // Close worker connections before fixture cleanup.
  const workers = await Promise.allSettled([a.end(), b.end()]);

  for (const worker of workers) {
    if (worker.status === 'rejected') {
      const error: unknown = worker.reason;

      failures.push(error);

      reportFailure('Worker connection cleanup', error);
    }
  }

  // Cleanup outside finally to avoid no-unsafe-finally.
  if (fixture) {
    try {
      await cleanupFixture(observer, fixture);
    } catch (error: unknown) {
      failures.push(error);

      reportFailure('Synthetic fixture cleanup', error);
    }
  }

  try {
    await observer.end();
  } catch (error: unknown) {
    failures.push(error);

    reportFailure('Observer connection cleanup', error);
  }

  if (failures.length > 0) {
    throw new AggregateError(
      failures,
      'Clinical concurrency acceptance failed',
    );
  }

  assert.equal(passed, 3);

  console.log('========================================');
  console.log(`CLINICAL CONCURRENCY TESTS PASSED: ${passed}/3`);
  console.log('========================================');
}

main().catch((error: unknown) => {
  reportFailure('Clinical concurrency verification', error);

  console.error('Fixture tag:', fixtureTag);

  console.error('Inspect database cleanliness before retrying.');

  process.exitCode = 1;
});
