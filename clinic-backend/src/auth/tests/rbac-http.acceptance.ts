import { strict as assert } from 'node:assert';

import { loadEnvironment, requireValue } from '../../config/env.validation';

type StaffRole = 'admin' | 'doctor' | 'receptionist';

interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: {
    email: string;
    role: StaffRole;
  };
}

interface AccessResponse {
  authorized: boolean;
  resource: string;
  user: {
    email: string;
    role: StaffRole;
  };
}

const baseUrl = 'http://127.0.0.1:3000';

const roles: StaffRole[] = ['admin', 'doctor', 'receptionist'];

async function main(): Promise<void> {
  const env = loadEnvironment('migration');

  const password = requireValue(env, 'DEV_STAFF_PASSWORD');

  const tokens = new Map<StaffRole, string>();

  let passed = 0;

  // ==========================================
  // AUTHENTICATE ALL THREE STAFF ROLES
  // ==========================================

  for (const role of roles) {
    const email: string = `${role}@cliniq.example`;

    const response: Response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password,
      }),
      signal: AbortSignal.timeout(10000),
    });

    assert.equal(response.status, 200, `${role}: login failed`);

    const body = (await response.json()) as LoginResponse;

    assert.equal(body.user.role, role);
    assert.equal(body.user.email, email);
    assert.equal(body.tokenType, 'Bearer');
    assert.equal(body.expiresIn, 900);
    assert.ok(body.accessToken);

    tokens.set(role, body.accessToken);

    passed++;

    console.log(`[PASS] ${role}: authentication successful`);
  }

  // ==========================================
  // TEST ALL NINE ROLE COMBINATIONS
  // ==========================================

  for (const callerRole of roles) {
    const token: string | undefined = tokens.get(callerRole);

    assert.ok(token);

    for (const targetRole of roles) {
      const endpoint: string = `${baseUrl}/rbac/${targetRole}`;

      const expectedStatus: number = callerRole === targetRole ? 200 : 403;

      const response: Response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(10000),
      });

      assert.equal(
        response.status,
        expectedStatus,
        `${callerRole} -> ${targetRole}`,
      );

      if (expectedStatus === 200) {
        const body = (await response.json()) as AccessResponse;

        assert.equal(body.authorized, true);
        assert.equal(body.user.role, callerRole);
        assert.equal(body.user.email, `${callerRole}@cliniq.example`);
      }

      passed++;

      console.log(
        `[PASS] ${callerRole} -> ${targetRole}: HTTP ${response.status}`,
      );
    }
  }

  // ==========================================
  // MISSING TOKEN TESTS
  // ==========================================

  for (const role of roles) {
    const response: Response = await fetch(`${baseUrl}/rbac/${role}`, {
      method: 'GET',
      signal: AbortSignal.timeout(10000),
    });

    assert.equal(
      response.status,
      401,
      `Anonymous access to ${role} must be rejected`,
    );

    passed++;

    console.log(`[PASS] Anonymous -> ${role}: HTTP 401`);
  }

  // ==========================================
  // INVALID TOKEN TESTS
  // ==========================================

  for (const role of roles) {
    const response: Response = await fetch(`${baseUrl}/rbac/${role}`, {
      method: 'GET',
      headers: {
        Authorization: 'Bearer invalid.synthetic.token',
      },
      signal: AbortSignal.timeout(10000),
    });

    assert.equal(
      response.status,
      401,
      `Invalid token access to ${role} must be rejected`,
    );

    passed++;

    console.log(`[PASS] Invalid token -> ${role}: HTTP 401`);
  }

  // ==========================================
  // FINAL VERIFICATION
  // ==========================================

  assert.equal(passed, 18);

  console.log('========================================');
  console.log(`RBAC HTTP TESTS PASSED: ${passed}/18`);
  console.log('========================================');
}

main().catch((error: unknown) => {
  console.error('[FAIL] RBAC HTTP acceptance tests');

  if (error instanceof assert.AssertionError) {
    console.error('Assertion:', error.message);
  } else if (error instanceof Error) {
    console.error('Error type:', error.name);
  }

  process.exitCode = 1;
});
