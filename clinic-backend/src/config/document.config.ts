import { isAbsolute, resolve, parse, relative, sep } from 'node:path';

import { lstatSync, realpathSync, accessSync, constants } from 'node:fs';

import type { Environment } from './env.validation';

export function resolveDocumentStorageRoot(
  env: Environment,
  localAppData = process.env.LOCALAPPDATA,
): string {
  if (env.NODE_ENV === 'production') {
    const configured = env.DOCUMENT_STORAGE_ROOT;

    if (
      !configured ||
      configured.trim() !== configured ||
      !isAbsolute(configured)
    ) {
      throw new Error(
        'Production private document storage requires an absolute directory.',
      );
    }

    const root = resolve(configured);

    if (root === parse(root).root) {
      throw new Error('Filesystem root cannot be used for document storage.');
    }

    const project = resolve(process.cwd());
    const relation = relative(project, root);

    if (
      relation === '' ||
      (relation !== '..' &&
        !relation.startsWith(`..${sep}`) &&
        !isAbsolute(relation))
    ) {
      throw new Error(
        'Production documents must be stored outside the application directory.',
      );
    }

    return root;
  }

  if (!localAppData || !isAbsolute(localAppData)) {
    throw new Error('Private document storage is unavailable.');
  }

  return resolve(localAppData, 'ClinicBackend', 'private-documents');
}

export function verifyPrivateStorageRoot(root: string): void {
  const directory = resolve(root, 'prescriptions');

  for (const path of [root, directory]) {
    const stats = lstatSync(path);

    if (!stats.isDirectory() || stats.isSymbolicLink()) {
      throw new Error('Invalid private document storage directory.');
    }

    if (process.platform !== 'win32' && (stats.mode & 0o077) !== 0) {
      throw new Error('Private document storage permissions are too broad.');
    }

    accessSync(path, constants.R_OK | constants.W_OK | constants.X_OK);
  }

  if (
    realpathSync(directory) !== resolve(realpathSync(root), 'prescriptions')
  ) {
    throw new Error('Private document storage directory mismatch.');
  }
}

export function resolveCmsVerificationDirectory(
  env: Environment,
  doctorId: number,
  localAppData = process.env.LOCALAPPDATA,
): string {
  if (
    !Number.isSafeInteger(doctorId) ||
    doctorId <= 0 ||
    doctorId > 2147483647
  ) {
    throw new Error('Invalid verification doctor identifier.');
  }

  if (env.NODE_ENV === 'production') {
    const root = resolveDocumentStorageRoot(env);

    verifyPrivateStorageRoot(root);

    return root;
  }

  if (!localAppData || !isAbsolute(localAppData)) {
    throw new Error('Academic verification directory unavailable.');
  }

  return resolve(
    localAppData,
    'ClinicBackend',
    'private-signing',
    `doctor-${doctorId}`,
  );
}
