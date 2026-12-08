import { isAbsolute, resolve } from 'node:path';

import { accessSync, constants, statSync } from 'node:fs';

export function resolveOpenSslExecutable(
  nodeEnvironment = process.env.NODE_ENV,
  platform = process.platform,
  configuredPath = process.env.OPENSSL_PATH,
): string {
  if (nodeEnvironment === 'production') {
    if (
      !configuredPath ||
      configuredPath.trim() !== configuredPath ||
      !isAbsolute(configuredPath)
    ) {
      throw new Error(
        'Production requires an absolute OpenSSL executable path.',
      );
    }

    return resolve(configuredPath);
  }

  if (platform === 'win32') {
    return 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe';
  }

  return '/usr/bin/openssl';
}

export function verifyOpenSslExecutable(executable: string): void {
  if (!isAbsolute(executable) || !statSync(executable).isFile()) {
    throw new Error('Invalid OpenSSL executable.');
  }

  accessSync(executable, constants.X_OK);
}
