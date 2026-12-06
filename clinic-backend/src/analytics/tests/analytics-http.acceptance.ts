import { strict as assert } from 'node:assert';

import { loadEnvironment, requireValue } from '../../config/env.validation';

const baseUrl = 'http://127.0.0.1:3000';

const routes = [
  {
    name: 'overview',
    path: '/analytics/overview',
    expected: {
      activeDoctors: 1,
      totalAppointments: 2,
      registeredPatients: 3,
      completedAppointments: 2,
    },
  },
  {
    name: 'daily',
    path: '/analytics/appointments/daily' + '?from=2026-12-05&to=2026-12-08',
    expected: [0, 0, 2, 0],
    countField: 'total_appointments',
    dateField: 'appointment_date',
    expectedDates: ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'],
  },
  {
    name: 'monthly',
    path: '/analytics/appointments/monthly' + '?from=2026-11-01&to=2026-12-01',
    expected: [0, 2],
    countField: 'total_appointments',
    dateField: 'appointment_month',
    expectedDates: ['2026-11-01', '2026-12-01'],
  },
  {
    name: 'status-summary',
    path: '/analytics/appointments/status-summary',
    expected: [0, 0, 0, 2, 0, 0],
    countField: 'total_appointments',
  },
  {
    name: 'doctor-workload',
    path: '/analytics/doctors/workload',
    expected: [2],
    countField: 'workload_appointments',
  },
  {
    name: 'specialty-demand',
    path: '/analytics/specialties/demand',
    expected: [2, 0, 0],
    countField: 'demand_appointments',
  },
  {
    name: 'patient-registration',
    path:
      '/analytics/patients/registration-trends' +
      '?from=2026-12-05&to=2026-12-07',
    expected: [1, 2, 0],
    countField: 'registered_patients',
    dateField: 'registration_date',
    expectedDates: ['2026-12-05', '2026-12-06', '2026-12-07'],
  },
];

const invalidQueries = [
  {
    name: 'missing reporting dates',
    path: '/analytics/appointments/daily',
  },
  {
    name: 'missing end date',
    path: '/analytics/appointments/daily' + '?from=2026-12-01',
  },
  {
    name: 'invalid calendar date',
    path: '/analytics/appointments/daily' + '?from=2026-02-30&to=2026-03-01',
  },
  {
    name: 'invalid date format',
    path: '/analytics/appointments/daily' + '?from=12-01-2026&to=2026-12-07',
  },
  {
    name: 'timestamp instead of calendar date',
    path:
      '/analytics/appointments/daily' +
      '?from=2026-12-01T00:00:00Z&to=2026-12-07',
  },
  {
    name: 'reversed date range',
    path: '/analytics/appointments/daily' + '?from=2026-12-07&to=2026-12-01',
  },
  {
    name: 'oversized daily range',
    path: '/analytics/appointments/daily' + '?from=2025-01-01&to=2026-12-31',
  },
  {
    name: 'invalid monthly start boundary',
    path: '/analytics/appointments/monthly' + '?from=2026-01-02&to=2026-12-01',
  },
  {
    name: 'invalid monthly end boundary',
    path: '/analytics/appointments/monthly' + '?from=2026-01-01&to=2026-12-02',
  },
  {
    name: 'oversized monthly range',
    path: '/analytics/appointments/monthly' + '?from=2024-01-01&to=2026-12-01',
  },
  {
    name: 'unexpected overview dates',
    path: '/analytics/overview' + '?from=2026-12-01&to=2026-12-07',
  },
  {
    name: 'administrator actor injection',
    path: '/analytics/overview?actorId=58',
  },
  {
    name: 'actor injection in dated report',
    path:
      '/analytics/appointments/daily' +
      '?from=2026-12-01&to=2026-12-07' +
      '&actorId=58',
  },
  {
    name: 'duplicate reporting parameter',
    path:
      '/analytics/appointments/daily' +
      '?from=2026-12-01&from=2026-12-02' +
      '&to=2026-12-07',
  },
  {
    name: 'SQL-like reporting date',
    path:
      '/analytics/appointments/daily' +
      '?from=2026-12-01%27%20OR%201%3D1' +
      '&to=2026-12-07',
  },
];

interface LoginResponse {
  accessToken: string;
}

interface HttpResult {
  status: number;
  body: unknown;
  cacheControl: string | null;
}

let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`[PASS ${passed}] ${message}`);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function login(email: string, password: string): Promise<string> {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
    }),
    signal: AbortSignal.timeout(15000),
  });

  assert.equal(response.status, 200, 'Staff authentication failed');

  const result = (await response.json()) as LoginResponse;

  assert.equal(typeof result.accessToken, 'string');

  assert.equal(result.accessToken.split('.').length, 3);

  return result.accessToken;
}

async function get(path: string, token?: string): Promise<HttpResult> {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : {},
    signal: AbortSignal.timeout(15000),
  });

  const body: unknown = await response.json();

  return {
    status: response.status,
    body,
    cacheControl: response.headers.get('cache-control'),
  };
}

function assertCollection(
  value: unknown,
): asserts value is Record<string, unknown>[] {
  assert.ok(Array.isArray(value));

  for (const row of value) {
    assert.ok(isObject(row));
  }
}

function assertNoConfidentialFields(value: unknown): void {
  const prohibited = new Set([
    'patientid',
    'patientnumber',
    'patientname',
    'firstname',
    'lastname',
    'dateofbirth',
    'gender',
    'phone',
    'address',
    'email',
    'diagnosis',
    'treatment',
    'notes',
    'reason',
    'medicationname',
    'dosage',
    'frequency',
    'duration',
    'prescriptionnotes',
    'knownallergies',
    'passwordhash',
    'password',
    'secret',
    'privatekey',
    'publiccertificate',
    'storagekey',
    'medicalrecordid',
    'documentid',
  ]);

  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoConfidentialFields(item);
    }

    return;
  }

  if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      const normalized = key.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

      assert.equal(
        prohibited.has(normalized),
        false,
        `Prohibited analytics field: ${key}`,
      );

      assertNoConfidentialFields(item);
    }
  }
}

async function main(): Promise<void> {
  const env = loadEnvironment('migration');

  const password = requireValue(env, 'DEV_STAFF_PASSWORD');

  assert.match(password, /^[a-f0-9]{48}$/);

  const adminToken = await login('admin@cliniq.example', password);

  pass('Administrator authenticated');

  const doctorToken = await login('doctor@cliniq.example', password);

  pass('Doctor authenticated');

  const receptionistToken = await login(
    'receptionist@cliniq.example',
    password,
  );

  pass('Receptionist authenticated');

  const acceptedReports: unknown[] = [];

  for (const route of routes) {
    const response = await get(route.path, adminToken);

    assert.equal(response.status, 200);

    assert.ok(
      response.cacheControl?.includes('no-store'),
      'Analytics response must not be cached',
    );

    assert.ok(response.cacheControl?.includes('private'));

    if (route.countField) {
      assertCollection(response.body);

      const countField = route.countField;

      assert.deepEqual(
        response.body.map((row) => row[countField]),
        route.expected,
      );

      if (route.dateField && route.expectedDates) {
        const dateField = route.dateField;

        assert.deepEqual(
          response.body.map((row) => row[dateField]),
          route.expectedDates,
        );
      }

      if (route.name === 'status-summary') {
        assert.deepEqual(
          response.body.map((row) => row.status_code),
          [
            'scheduled',
            'checked_in',
            'in_progress',
            'completed',
            'cancelled',
            'no_show',
          ],
        );
      }
    } else {
      assert.deepEqual(response.body, route.expected);
    }

    acceptedReports.push(response.body);

    pass(`Administrator ${route.name} report verified`);
  }

  for (const route of routes) {
    const response = await get(route.path);

    assert.equal(response.status, 401);

    pass(`Unauthenticated ${route.name} rejected`);
  }

  for (const route of routes) {
    const response = await get(route.path, doctorToken);

    assert.equal(response.status, 403);

    pass(`Doctor ${route.name} rejected`);
  }

  for (const route of routes) {
    const response = await get(route.path, receptionistToken);

    assert.equal(response.status, 403);

    pass(`Receptionist ${route.name} rejected`);
  }

  const invalidToken = await get('/analytics/overview', 'invalid-access-token');

  assert.equal(invalidToken.status, 401);

  pass('Invalid JWT rejected');

  const parts = adminToken.split('.');

  const signature = parts[2];

  parts[2] = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);

  const tamperedToken = await get('/analytics/overview', parts.join('.'));

  assert.equal(tamperedToken.status, 401);

  pass('Tampered administrator JWT rejected');

  for (const scenario of invalidQueries) {
    const response = await get(scenario.path, adminToken);

    assert.equal(response.status, 400, `Expected HTTP 400: ${scenario.name}`);

    pass(`${scenario.name} rejected`);
  }

  const singleDay = await get(
    '/analytics/appointments/daily' + '?from=2026-12-07&to=2026-12-07',
    adminToken,
  );

  assert.equal(singleDay.status, 200);

  assertCollection(singleDay.body);

  assert.equal(singleDay.body.length, 1);

  assert.equal(singleDay.body[0].total_appointments, 2);

  pass('Single-day reporting boundary accepted');

  const maximumDays = await get(
    '/analytics/appointments/daily' + '?from=2024-01-01&to=2024-12-31',
    adminToken,
  );

  assert.equal(maximumDays.status, 200);

  assertCollection(maximumDays.body);

  assert.equal(maximumDays.body.length, 366);

  pass('Maximum 366-day reporting range accepted');

  const maximumMonths = await get(
    '/analytics/appointments/monthly' + '?from=2025-01-01&to=2026-12-01',
    adminToken,
  );

  assert.equal(maximumMonths.status, 200);

  assertCollection(maximumMonths.body);

  assert.equal(maximumMonths.body.length, 24);

  pass('Maximum 24-month reporting range accepted');

  for (const report of acceptedReports) {
    assertNoConfidentialFields(report);
  }

  pass('No prohibited confidential response fields');

  assert.equal(passed, 52);

  console.log('========================================');

  console.log(`ANALYTICS HTTP SECURITY ACCEPTANCE: ${passed}/52 PASS`);

  console.log('Clinical records modified: NO');
  console.log('New appointments created: NO');
  console.log('Credentials displayed: NO');
  console.log('========================================');
}

void main().catch((error: unknown) => {
  console.error('[FAIL] Analytics HTTP security acceptance');

  console.error(`Completed assertions: ${passed}/52`);

  if (error instanceof Error) {
    console.error(error.message);
  }

  process.exitCode = 1;
});
