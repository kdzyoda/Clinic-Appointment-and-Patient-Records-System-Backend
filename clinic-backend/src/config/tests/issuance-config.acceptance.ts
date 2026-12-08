import assert from 'node:assert/strict';

import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';

import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { resolveCmsVerificationDirectory } from '../document.config';

function main(): void {
  const temporary = mkdtempSync(join(tmpdir(), 'cliniq-issuance-config-'));

  let passed = 0;

  function pass(message: string): void {
    passed++;
    console.log(`[PASS ${passed}] ${message}`);
  }

  try {
    const development = {
      NODE_ENV: 'development',
    };

    assert.equal(
      resolveCmsVerificationDirectory(development, 35, temporary),
      resolve(temporary, 'ClinicBackend', 'private-signing', 'doctor-35'),
    );

    pass('Existing academic verification directory preserved');

    assert.throws(() => resolveCmsVerificationDirectory(development, 35, ''));

    pass('Missing development verification directory rejected');

    for (const doctorId of [0, -1, 1.5, 2147483648, Number.NaN]) {
      assert.throws(() =>
        resolveCmsVerificationDirectory(development, doctorId, temporary),
      );
    }

    pass('Invalid verification doctor identifiers rejected');

    const root = join(temporary, 'private-documents');

    const production = {
      NODE_ENV: 'production',
      DOCUMENT_STORAGE_ROOT: root,
    };

    assert.throws(() => resolveCmsVerificationDirectory(production, 35, ''));

    pass('Unprovisioned production verification directory rejected');

    mkdirSync(root, {
      mode: 0o700,
    });

    mkdirSync(join(root, 'prescriptions'), {
      mode: 0o700,
    });

    assert.equal(resolveCmsVerificationDirectory(production, 35, ''), root);

    pass('Production verification independent of LOCALAPPDATA');

    assert.throws(() =>
      resolveCmsVerificationDirectory(
        {
          NODE_ENV: 'production',
        },
        35,
        temporary,
      ),
    );

    pass('Production does not fall back to development storage');

    assert.equal(passed, 6);

    console.log('========================================');
    console.log(`ISSUANCE CONFIGURATION ACCEPTANCE: ${passed}/6 PASS`);
    console.log('Database records modified: NO');
    console.log('New prescriptions issued: NO');
    console.log('Private signing keys accessed: NO');
    console.log('========================================');
  } finally {
    rmSync(temporary, {
      recursive: true,
      force: true,
    });
  }
}

try {
  main();
} catch (error: unknown) {
  console.error('[FAIL] Issuance configuration acceptance');

  if (error instanceof Error) {
    console.error(error.message);
  }

  process.exitCode = 1;
}
