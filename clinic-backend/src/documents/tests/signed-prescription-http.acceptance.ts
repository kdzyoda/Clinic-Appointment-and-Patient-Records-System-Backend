import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

interface LoginResponse {
  accessToken: string;
}

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

async function main(): Promise<void> {
  const baseUrl = 'http://127.0.0.1:3000';

  const documentId = '84eefb90-89fc-42e3-a4eb-80df873aeef6';

  const documentNumber = 'CLQ-RX-84EEFB9089FC42E3A4EB80DF873AEEF6';

  const expectedHash =
    '3231adb64df03190d39a54ebce1dad6d2fa4278a0e3848c6a767a333ee90e9bb';

  const route = `${baseUrl}/documents/prescriptions`;

  const endpoint = `${route}/${documentId}/download`;

  const localAppData = process.env.LOCALAPPDATA;

  if (!localAppData) {
    throw new Error('LOCALAPPDATA unavailable.');
  }

  const permanentFile = join(
    localAppData,
    'ClinicBackend',
    'private-documents',
    'prescriptions',
    `${documentId}.pdf`,
  );

  const originalPdf = await readFile(permanentFile);

  assert.equal(sha256(originalPdf), expectedHash);
  assert.equal(originalPdf.length, 34905);

  const environment = parseEnv(await readFile('.env.migration', 'utf8'));

  const staffPassword = environment.DEV_STAFF_PASSWORD;

  if (!staffPassword) {
    throw new Error('Development staff credentials unavailable.');
  }

  let passed = 0;

  function pass(name: string): void {
    passed++;
    console.log(`[PASS ${passed}] ${name}`);
  }

  async function login(email: string): Promise<string> {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password: staffPassword,
      }),
      signal: AbortSignal.timeout(15000),
    });

    assert.equal(response.status, 200, `Authentication failed for ${email}`);

    const payload = (await response.json()) as LoginResponse;

    assert.equal(typeof payload.accessToken, 'string');

    assert.ok(payload.accessToken.length > 0);

    return payload.accessToken;
  }

  async function download(url: string, token?: string): Promise<Response> {
    const headers: Record<string, string> = {};

    if (token !== undefined) {
      headers.Authorization = `Bearer ${token}`;
    }

    return fetch(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(15000),
    });
  }

  async function expectStatus(
    url: string,
    status: number,
    name: string,
    token?: string,
  ): Promise<void> {
    const response = await download(url, token);

    assert.equal(response.status, status, name);

    assert.ok(
      !response.headers.get('content-type')?.includes('application/pdf'),
      'Unauthorized response must not expose PDF content.',
    );

    await response.arrayBuffer();

    pass(name);
  }

  const doctorToken = await login('doctor@cliniq.example');

  pass('Prescribing doctor authenticated');

  const adminToken = await login('admin@cliniq.example');

  pass('Administrator authenticated');

  const receptionistToken = await login('receptionist@cliniq.example');

  pass('Receptionist authenticated');

  const authorized = await download(endpoint, doctorToken);

  assert.equal(authorized.status, 200);

  pass('Authorized signed prescription retrieval');

  assert.ok(
    authorized.headers.get('content-type')?.startsWith('application/pdf'),
  );

  pass('PDF content type verified');

  assert.equal(
    authorized.headers.get('content-disposition'),
    `attachment; filename="${documentNumber}.pdf"`,
  );

  pass('Registered download filename verified');

  assert.equal(authorized.headers.get('content-length'), '34905');

  pass('Content length header verified');

  assert.equal(authorized.headers.get('x-content-sha256'), expectedHash);

  pass('Registered SHA256 response header verified');

  const downloaded = Buffer.from(await authorized.arrayBuffer());

  assert.equal(downloaded.length, 34905);

  pass('Downloaded PDF byte length verified');

  assert.equal(sha256(downloaded), expectedHash);

  pass('Downloaded PDF SHA256 verified');

  assert.ok(downloaded.equals(originalPdf));

  pass('Downloaded bytes exactly match permanent signed PDF');

  const cacheControl = authorized.headers.get('cache-control') ?? '';

  assert.ok(cacheControl.includes('private'));
  assert.ok(cacheControl.includes('no-store'));

  pass('Private no-store caching policy verified');

  assert.equal(authorized.headers.get('pragma'), 'no-cache');

  pass('Legacy no-cache header verified');

  assert.equal(authorized.headers.get('x-content-type-options'), 'nosniff');

  pass('MIME sniffing prevention verified');

  assert.equal(authorized.headers.get('x-certificate-revoked'), 'false');

  pass('Certificate revocation status verified');

  assert.equal(
    authorized.headers.get('x-signature-trust'),
    'academic-self-signed',
  );

  pass('Academic certificate trust classification verified');

  await expectStatus(endpoint, 401, 'Unauthenticated retrieval rejected');

  await expectStatus(
    endpoint,
    401,
    'Invalid JWT rejected',
    'invalid-test-token',
  );

  const tokenParts = doctorToken.split('.');

  assert.equal(tokenParts.length, 3);

  tokenParts[2] =
    (tokenParts[2][0] === 'A' ? 'B' : 'A') + tokenParts[2].slice(1);

  await expectStatus(
    endpoint,
    401,
    'Modified JWT signature rejected',
    tokenParts.join('.'),
  );

  await expectStatus(
    endpoint,
    403,
    'Administrator document retrieval rejected',
    adminToken,
  );

  await expectStatus(
    endpoint,
    403,
    'Receptionist document retrieval rejected',
    receptionistToken,
  );

  await expectStatus(
    `${route}/invalid-uuid/download`,
    400,
    'Invalid document UUID rejected',
    doctorToken,
  );

  await expectStatus(
    `${route}/${randomUUID()}/download`,
    404,
    'Nonexistent signed document rejected',
    doctorToken,
  );

  const repeated = await download(endpoint, doctorToken);

  assert.equal(repeated.status, 200);

  const repeatedPdf = Buffer.from(await repeated.arrayBuffer());

  assert.ok(repeatedPdf.equals(originalPdf));

  pass('Repeated retrieval returns unchanged signed bytes');

  const persistedPdf = await readFile(permanentFile);

  assert.equal(sha256(persistedPdf), expectedHash);
  assert.ok(persistedPdf.equals(originalPdf));

  pass('Original permanent signed PDF preserved');

  assert.equal(passed, 25);

  console.log('========================================');

  console.log(`SIGNED PRESCRIPTION HTTP ACCEPTANCE: ${passed}/25 PASS`);

  console.log('Document ID:', documentId);
  console.log('PDF bytes:', downloaded.length);
  console.log('SHA256:', sha256(downloaded));

  console.log('New document issuance: NONE');
  console.log('PKCS12 passphrase required: NO');

  console.log('========================================');
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'HTTP acceptance failed.',
  );

  process.exitCode = 1;
});
