import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';

import { loadEnvironment, requireValue } from '../../config/env.validation';

const baseUrl = 'http://127.0.0.1:3000';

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

function assertCollection(
  value: unknown,
): asserts value is Record<string, unknown>[] {
  assert.ok(Array.isArray(value));

  for (const row of value) {
    assert.ok(isObject(row));
  }
}

function assertPrivateResponse(response: HttpResult): void {
  assert.equal(response.status, 200);
  assert.ok(response.cacheControl?.includes('private'));
  assert.ok(response.cacheControl?.includes('no-store'));
}

async function loginRequest(
  email: string,
  password: string,
): Promise<HttpResult> {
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

  const body: unknown = await response.json();

  return {
    status: response.status,
    body,
    cacheControl: response.headers.get('cache-control'),
  };
}

async function login(email: string, password: string): Promise<string> {
  const response = await loginRequest(email, password);

  assert.equal(response.status, 200, 'Staff authentication failed');

  assert.ok(isObject(response.body));

  const token = response.body.accessToken;

  assert.equal(typeof token, 'string');

  assert.ok(typeof token === 'string');

  assert.equal(token.split('.').length, 3);

  return token;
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

function manilaDate(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === 'year')?.value;

  const month = parts.find((part) => part.type === 'month')?.value;

  const day = parts.find((part) => part.type === 'day')?.value;

  assert.ok(year && month && day);

  return `${year}-${month}-${day}`;
}

function assertNoSensitiveFields(value: unknown): void {
  const prohibited = new Set([
    'email',
    'password',
    'passwordhash',
    'accesstoken',
    'refreshtoken',
    'authorization',
    'secret',
    'passphrase',
    'privatekey',
    'phone',
    'address',
    'diagnosis',
    'treatment',
    'notes',
    'medicationname',
    'dosage',
    'prescriptionnotes',
    'requestbody',
    'storagekey',
  ]);

  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoSensitiveFields(item);
    }

    return;
  }

  if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      const normalized = key.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

      assert.equal(
        prohibited.has(normalized),
        false,
        `Prohibited audit field: ${key}`,
      );

      assertNoSensitiveFields(item);
    }
  }
}

async function main(): Promise<void> {
  const env = loadEnvironment('migration');

  const password = requireValue(env, 'DEV_STAFF_PASSWORD');

  assert.match(password, /^[a-f0-9]{48}$/);

  const today = manilaDate();

  const securityPath =
    '/analytics/security-events' + `?from=${today}&to=${today}`;

  const paths = [
    '/audit/events',
    '/audit/appointments/162/history',
    securityPath,
  ];

  const adminToken = await login('admin@cliniq.example', password);

  pass('Administrator authenticated');

  const doctorToken = await login('doctor@cliniq.example', password);

  pass('Doctor authenticated');

  const receptionistToken = await login(
    'receptionist@cliniq.example',
    password,
  );

  pass('Receptionist authenticated');

  const baseline = await get('/audit/events?limit=100&offset=0', adminToken);

  assertPrivateResponse(baseline);

  assertCollection(baseline.body);

  const knownIds = new Set(baseline.body.map((row) => row.audit_log_id));

  const incorrectPassword = randomBytes(24).toString('hex');

  assert.ok(incorrectPassword !== password);

  const invalidLogin = await loginRequest(
    'admin@cliniq.example',
    incorrectPassword,
  );

  assert.equal(invalidLogin.status, 401);

  pass('Incorrect password rejected with HTTP 401');

  const events = await get('/audit/events?limit=100&offset=0', adminToken);

  assertPrivateResponse(events);

  assertCollection(events.body);

  pass('Administrator audit event retrieval verified');

  for (const staff of [
    { id: 58, role: 'admin' },
    { id: 59, role: 'doctor' },
    { id: 60, role: 'receptionist' },
  ]) {
    assert.ok(
      events.body.some(
        (row) =>
          row.actor_user_id === staff.id &&
          row.actor_role === staff.role &&
          row.event_type === 'auth.login.succeeded' &&
          row.outcome === 'success',
      ),
      'Staff authentication audit event missing',
    );

    pass(`${staff.role} login attribution verified`);
  }

  const newFailures = events.body.filter(
    (row) =>
      !knownIds.has(row.audit_log_id) &&
      row.event_type === 'auth.login.failed' &&
      row.outcome === 'failure' &&
      row.actor_user_id === null &&
      row.actor_role === null &&
      row.resource_type === null &&
      row.resource_id === null,
  );

  assert.equal(newFailures.length, 1);

  pass('New anonymous failed login event verified');

  const firstPage = await get('/audit/events?limit=1&offset=0', adminToken);

  assertPrivateResponse(firstPage);

  assertCollection(firstPage.body);

  assert.equal(firstPage.body.length, 1);

  assert.equal(firstPage.body[0].audit_log_id, events.body[0].audit_log_id);

  pass('Audit pagination limit verified');

  const secondPage = await get('/audit/events?limit=1&offset=1', adminToken);

  assertPrivateResponse(secondPage);

  assertCollection(secondPage.body);

  assert.equal(secondPage.body.length, 1);

  assert.equal(secondPage.body[0].audit_log_id, events.body[1].audit_log_id);

  pass('Audit pagination offset verified');

  const history = await get('/audit/appointments/162/history', adminToken);

  assertPrivateResponse(history);

  assert.deepEqual(history.body, {
    appointmentId: 162,
    currentStatus: 'completed',
    hasRecordedHistory: false,
    history: [],
  });

  pass('Historical appointment accurately represented');

  const missingAppointment = await get(
    '/audit/appointments/2147483647/history',
    adminToken,
  );

  assert.equal(missingAppointment.status, 404);

  pass('Nonexistent appointment returns HTTP 404');

  const security = await get(securityPath, adminToken);

  assertPrivateResponse(security);

  assertCollection(security.body);

  assert.equal(security.body.length, 1);

  const summary = security.body[0];

  assert.equal(summary.event_date, today);

  for (const field of [
    'successful_logins',
    'failed_logins',
    'authorization_denials',
    'total_security_events',
  ]) {
    const value = summary[field];

    assert.ok(
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 0,
    );
  }

  pass('Security event reporting structure verified');

  assert.ok(Number(summary.successful_logins) >= 3);

  assert.ok(Number(summary.failed_logins) >= 1);

  pass('Recorded authentication event totals verified');

  assert.equal(
    summary.total_security_events,
    Number(summary.successful_logins) +
      Number(summary.failed_logins) +
      Number(summary.authorization_denials),
  );

  pass('Security event aggregate consistency verified');

  for (const path of paths) {
    const response = await get(path);

    assert.equal(response.status, 401);

    pass(`Unauthenticated request rejected: ${path}`);
  }

  for (const path of paths) {
    const response = await get(path, doctorToken);

    assert.equal(response.status, 403);

    pass(`Doctor access rejected: ${path}`);
  }

  for (const path of paths) {
    const response = await get(path, receptionistToken);

    assert.equal(response.status, 403);

    pass(`Receptionist access rejected: ${path}`);
  }

  const invalidToken = await get('/audit/events', 'invalid-token');

  assert.equal(invalidToken.status, 401);

  pass('Invalid JWT rejected');

  const parts = adminToken.split('.');

  const signature = parts[2];

  parts[2] = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);

  const tamperedToken = await get('/audit/events', parts.join('.'));

  assert.equal(tamperedToken.status, 401);

  pass('Tampered administrator JWT rejected');

  const invalidQueries = [
    '/audit/events?limit=0',
    '/audit/events?limit=101',
    '/audit/events?limit=abc',
    '/audit/events?offset=-1',
    '/audit/events?offset=100001',
    '/audit/events?actorId=58',
    '/audit/events?limit=1&limit=2',
    '/audit/appointments/-1/history',
    '/audit/appointments/2147483648/history',
    '/audit/appointments/162/history?actorId=58',
    '/analytics/security-events',
    '/analytics/security-events?from=2026-02-30&to=2026-03-01',
    '/analytics/security-events?from=2026-12-07&to=2026-12-01',
    '/analytics/security-events?from=2025-01-01&to=2026-12-31',
  ];

  for (const path of invalidQueries) {
    const response = await get(path, adminToken);

    assert.equal(response.status, 400, `Expected HTTP 400: ${path}`);

    pass(`Invalid reporting request rejected: ${path}`);
  }

  assertNoSensitiveFields(events.body);
  assertNoSensitiveFields(history.body);
  assertNoSensitiveFields(security.body);

  pass('No prohibited confidential response fields');

  assert.equal(passed, 42);

  console.log('========================================');

  console.log(`AUDIT HTTP SECURITY ACCEPTANCE: ${passed}/42 PASS`);

  console.log('Clinical records modified: NO');
  console.log('New appointments created: NO');
  console.log('Credentials displayed: NO');
  console.log('Authentication audit events retained: YES');
  console.log('========================================');
}

void main().catch((error: unknown) => {
  console.error('[FAIL] Audit HTTP security acceptance');

  console.error(`Completed assertions: ${passed}/42`);

  if (error instanceof Error) {
    console.error(error.message);
  }

  process.exitCode = 1;
});
