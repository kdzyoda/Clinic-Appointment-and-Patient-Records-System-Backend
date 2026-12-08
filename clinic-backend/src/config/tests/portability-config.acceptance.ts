import { strict as assert } from 'node:assert';

import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';

import { resolve, join, parse } from 'node:path';

import { tmpdir } from 'node:os';

import { spawnSync } from 'node:child_process';

import {
  resolveDocumentStorageRoot,
  verifyPrivateStorageRoot,
} from '../document.config';

import {
  resolveOpenSslExecutable,
  verifyOpenSslExecutable,
} from '../openssl.config';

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
  };

  const temporary = mkdtempSync(join(tmpdir(), 'cliniq-portability-'));

  try {
    const localRoot = resolveDocumentStorageRoot(development, temporary);

    assert.equal(
      localRoot,
      resolve(temporary, 'ClinicBackend', 'private-documents'),
    );

    pass('Development storage structure preserved');

    assert.throws(() => resolveDocumentStorageRoot(development, ''));

    pass('Unavailable development storage rejected');

    const productionRoot = join(temporary, 'private-documents');

    assert.equal(
      resolveDocumentStorageRoot({
        ...production,
        DOCUMENT_STORAGE_ROOT: productionRoot,
      }),
      productionRoot,
    );

    pass('Absolute production storage accepted');

    assert.throws(() => resolveDocumentStorageRoot(production));

    pass('Missing production storage rejected');

    assert.throws(() =>
      resolveDocumentStorageRoot({
        ...production,
        DOCUMENT_STORAGE_ROOT: 'relative/storage',
      }),
    );

    pass('Relative production storage rejected');

    assert.throws(() =>
      resolveDocumentStorageRoot({
        ...production,
        DOCUMENT_STORAGE_ROOT: parse(temporary).root,
      }),
    );

    pass('Filesystem root rejected');

    assert.throws(() =>
      resolveDocumentStorageRoot({
        ...production,
        DOCUMENT_STORAGE_ROOT: resolve(process.cwd(), 'documents'),
      }),
    );

    pass('Application directory storage rejected');

    assert.throws(() => verifyPrivateStorageRoot(productionRoot));

    pass('Missing storage directory rejected');

    mkdirSync(productionRoot, {
      mode: 0o700,
    });

    mkdirSync(join(productionRoot, 'prescriptions'), {
      mode: 0o700,
    });

    verifyPrivateStorageRoot(productionRoot);

    pass('Provisioned private storage accepted');

    const windowsExecutable = resolveOpenSslExecutable('development', 'win32');

    assert.equal(
      windowsExecutable,
      'C:\\Program Files\\Git\\usr\\bin\\openssl.exe',
    );

    pass('Windows OpenSSL default preserved');

    assert.equal(
      resolveOpenSslExecutable('development', 'linux'),
      '/usr/bin/openssl',
    );

    pass('Linux OpenSSL default supported');

    assert.throws(() =>
      resolveOpenSslExecutable('production', process.platform, ''),
    );

    pass('Missing production OpenSSL path rejected');

    assert.throws(() =>
      resolveOpenSslExecutable('production', process.platform, 'openssl'),
    );

    pass('Relative OpenSSL executable rejected');

    const executable = resolveOpenSslExecutable(
      'development',
      process.platform,
    );

    assert.equal(
      resolveOpenSslExecutable('production', process.platform, executable),
      executable,
    );

    pass('Explicit production executable accepted');

    verifyOpenSslExecutable(executable);

    pass('Local OpenSSL executable verified');

    const result = spawnSync(executable, ['version'], {
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
    });

    assert.ifError(result.error);

    assert.equal(result.status, 0);

    assert.match(result.stdout, /^OpenSSL 3\./);

    pass('OpenSSL 3 execution verified');

    console.log(`PORTABILITY CONFIGURATION ACCEPTANCE: ${passed}/16 PASS`);

    assert.equal(passed, 16);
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
  console.error('[FAIL] Portability configuration acceptance');

  if (error instanceof Error) {
    console.error(error.message);
  }

  process.exitCode = 1;
}
