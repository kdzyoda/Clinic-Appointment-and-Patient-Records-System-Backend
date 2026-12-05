import { strict as assert } from 'node:assert';

import { PasswordService } from '../services/password.service';

async function main(): Promise<void> {
  const service = new PasswordService();

  const password = 'Synthetic-Test-Password!2026';

  const firstHash = await service.hash(password);

  assert.ok(firstHash.startsWith('$argon2id$'));

  console.log('[PASS] PW-01: Argon2id hash generated');

  assert.notEqual(firstHash, password);

  console.log('[PASS] PW-02: Plaintext password not stored');

  assert.equal(await service.verify(firstHash, password), true);

  console.log('[PASS] PW-03: Correct password accepted');

  assert.equal(await service.verify(firstHash, 'IncorrectPassword'), false);

  console.log('[PASS] PW-04: Incorrect password rejected');

  const secondHash = await service.hash(password);

  assert.notEqual(firstHash, secondHash);

  console.log('[PASS] PW-05: Independent password salts');

  assert.equal(await service.verify('INVALID_HASH', password), false);

  console.log('[PASS] PW-06: Invalid hash rejected');

  assert.equal(await service.verify('$argon2id$invalid', password), false);

  console.log('[PASS] PW-07: Malformed Argon2id hash rejected');

  assert.equal(await service.verify(firstHash, password + ' '), false);

  console.log('[PASS] PW-08: Modified password rejected');

  console.log('========================================');
  console.log('PASSWORD SECURITY TESTS PASSED: 8/8');
  console.log('========================================');
}

main().catch(() => {
  console.error('[FAIL] Password security acceptance tests');
  process.exitCode = 1;
});
