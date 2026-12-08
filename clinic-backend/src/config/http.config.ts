import type { Environment } from './env.validation';

const DEVELOPMENT_ORIGINS = [
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4200',
  'http://127.0.0.1:4200',
];

export function resolveAllowedOrigins(env: Environment): string[] {
  const production = env.NODE_ENV === 'production';

  const raw = env.CORS_ALLOWED_ORIGINS;

  if (raw === undefined) {
    if (production) {
      throw new Error('Production frontend origins must be configured.');
    }

    return [...DEVELOPMENT_ORIGINS];
  }

  const origins = raw.split(',').map((origin) => origin.trim());

  if (
    origins.length < 1 ||
    origins.length > 10 ||
    origins.some((origin) => origin.length === 0)
  ) {
    throw new Error('Invalid frontend origin configuration.');
  }

  const unique = new Set<string>();

  for (const origin of origins) {
    let parsed: URL;

    try {
      parsed = new URL(origin);
    } catch {
      throw new Error('Invalid frontend origin.');
    }

    if (
      parsed.origin !== origin ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      parsed.pathname !== '/'
    ) {
      throw new Error(
        'Frontend origins must contain only scheme, host and port.',
      );
    }

    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(
      parsed.hostname,
    );

    if (production) {
      if (
        parsed.protocol !== 'https:' ||
        loopback ||
        parsed.hostname.endsWith('.localhost')
      ) {
        throw new Error(
          'Production frontend origins must use remote HTTPS addresses.',
        );
      }
    } else {
      if (!loopback || !['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error(
          'Development frontend origins must use loopback addresses.',
        );
      }
    }

    if (unique.has(origin)) {
      throw new Error('Duplicate frontend origin.');
    }

    unique.add(origin);
  }

  return [...unique];
}

export function createCorsOptions(env: Environment) {
  return {
    origin: resolveAllowedOrigins(env),

    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],

    allowedHeaders: ['Authorization', 'Content-Type', 'Accept'],

    exposedHeaders: [
      'Content-Disposition',
      'X-Content-SHA256',
      'X-Certificate-Revoked',
      'X-Signature-Trust',
    ],

    credentials: false,

    maxAge: 600,

    optionsSuccessStatus: 204,
  };
}
