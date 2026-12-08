import { strict as assert } from 'node:assert';

import { createCorsOptions, resolveAllowedOrigins } from '../http.config';

let passed = 0;

function pass(message: string): void {
  passed++;
  console.log(`[PASS ${passed}] ${message}`);
}

function main(): void {
  const development = {
    NODE_ENV: 'development',
  };

  const production = {
    NODE_ENV: 'production',
    CORS_ALLOWED_ORIGINS: 'https://frontend.example.invalid',
  };

  const defaults = resolveAllowedOrigins(development);

  assert.equal(defaults.length, 6);

  assert.ok(defaults.includes('http://localhost:5173'));

  pass('Development localhost defaults accepted');

  assert.deepEqual(
    resolveAllowedOrigins({
      ...development,
      CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
    }),
    ['http://localhost:3001'],
  );

  pass('Explicit development origin accepted');

  assert.deepEqual(resolveAllowedOrigins(production), [
    'https://frontend.example.invalid',
  ]);

  pass('Explicit production HTTPS origin accepted');

  assert.equal(
    resolveAllowedOrigins({
      ...production,
      CORS_ALLOWED_ORIGINS:
        'https://frontend.example.invalid,https://admin.example.invalid',
    }).length,
    2,
  );

  pass('Multiple approved origins accepted');

  assert.throws(() =>
    resolveAllowedOrigins({
      NODE_ENV: 'production',
    }),
  );

  pass('Missing production origin rejected');

  for (const origin of [
    '*',
    'null',
    'http://frontend.example.invalid',
    'https://localhost:3001',
    'https://127.0.0.1:3001',
    'https://frontend.example.invalid/path',
    'https://frontend.example.invalid?query=1',
    'https://frontend.example.invalid#fragment',
    'https://user:password@frontend.example.invalid',
    'https://frontend.example.invalid/',
    'https://frontend.example.invalid,',
    'https://frontend.example.invalid,https://frontend.example.invalid',
  ]) {
    assert.throws(() =>
      resolveAllowedOrigins({
        ...production,
        CORS_ALLOWED_ORIGINS: origin,
      }),
    );

    pass(`Invalid production origin rejected: ${origin}`);
  }

  assert.throws(() =>
    resolveAllowedOrigins({
      ...development,
      CORS_ALLOWED_ORIGINS: 'https://external.example.invalid',
    }),
  );

  pass('External development origin rejected');

  const options = createCorsOptions(production);

  assert.equal(options.credentials, false);

  pass('Cookie credential sharing disabled');

  assert.ok(options.allowedHeaders.includes('Authorization'));

  pass('JWT authorization header supported');

  assert.ok(options.exposedHeaders.includes('Content-Disposition'));

  assert.ok(options.exposedHeaders.includes('X-Content-SHA256'));

  pass('Prescription integrity headers exposed');

  assert.ok(options.methods.includes('OPTIONS'));

  assert.equal(options.optionsSuccessStatus, 204);

  pass('Browser preflight configuration verified');

  assert.equal(passed, 22);

  console.log('========================================');

  console.log(`HTTP CONFIGURATION ACCEPTANCE: ${passed}/22 PASS`);

  console.log('========================================');
}

try {
  main();
} catch (error: unknown) {
  console.error('[FAIL] HTTP configuration acceptance');

  if (error instanceof Error) {
    console.error(error.message);
  }

  process.exitCode = 1;
}
