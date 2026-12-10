import { isIP } from 'node:net';

export class ConfigError extends Error {}

function requiredText(env, name, fallback) {
  const value = (env[name] ?? fallback)?.trim();
  if (!value) throw new ConfigError(`${name} is required.`);
  return value;
}

function integer(env, name, fallback, max) {
  const text = env[name] ?? String(fallback);
  const number = Number(text);
  if (!/^\d+$/.test(text) || !Number.isInteger(number) || number < 1 || number > max) {
    throw new ConfigError(`${name} must be an integer from 1 to ${max}.`);
  }
  return number;
}

function applicationOrigin(env, name, fallback) {
  const value = env[name]?.trim() || fallback;
  if (!value) return undefined;
  const parsed = URL.parse(value);
  if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== value) {
    throw new ConfigError(`${name} must be an HTTP or HTTPS origin without a path.`);
  }
  return value;
}

export function readConfig(env) {
  const mode = env.NODE_ENV ?? 'development';
  if (!['development', 'test', 'production'].includes(mode)) {
    throw new ConfigError('NODE_ENV must be development, test, or production.');
  }

  const host = requiredText(env, 'HOST', '127.0.0.1');
  const port = integer(env, 'PORT', 3000, 65535);
  const dbHost = requiredText(env, 'DB_HOST');
  const dbPort = integer(env, 'DB_PORT', 3306, 65535);
  const user = requiredText(env, 'DB_USER');
  const database = requiredText(env, 'DB_NAME');
  const connectionLimit = integer(env, 'DB_CONNECTION_LIMIT', 5, 1000);

  if (typeof env.DB_PASSWORD !== 'string') {
    throw new ConfigError('DB_PASSWORD must be explicitly configured.');
  }
  if (mode === 'production' && env.DB_PASSWORD.length === 0) {
    throw new ConfigError('DB_PASSWORD must not be empty in production.');
  }

  const secret = env.SESSION_SECRET;
  if (typeof secret !== 'string' || Buffer.byteLength(secret.trim(), 'utf8') < 32) {
    throw new ConfigError('SESSION_SECRET must contain at least 32 bytes.');
  }
  const trustProxy = env.TRUST_PROXY || false;
  if (trustProxy && (!isIP(trustProxy) || trustProxy.includes('%')
    || ['0.0.0.0', '::'].includes(trustProxy))) {
    throw new ConfigError('TRUST_PROXY must be empty or a single trusted proxy IP address.');
  }
  const origin = applicationOrigin(env, 'FEEDBACK_APP_ORIGIN');
  const pilotEnabled = env.PILOT_EVENTS_ENABLED ?? 'false';
  if (!['true', 'false'].includes(pilotEnabled)) {
    throw new ConfigError('PILOT_EVENTS_ENABLED must be true or false.');
  }

  return {
    mode,
    host,
    port,
    db: { host: dbHost, port: dbPort, user, database, password: env.DB_PASSWORD, connectionLimit },
    trustProxy,
    pdfMaxBytes: integer(env, 'PDF_UPLOAD_MAX_MIB', 10, 25) * 1024 * 1024,
    feedback: {
      origin,
      windowMs: integer(env, 'FEEDBACK_WINDOW_SECONDS', 60, 3600) * 1000,
      clientLimit: integer(env, 'FEEDBACK_CLIENT_LIMIT', 5, 1000),
      globalLimit: integer(env, 'FEEDBACK_GLOBAL_LIMIT', 60, 10000)
    },
    pilot: {
      enabled: pilotEnabled === 'true',
      origin: applicationOrigin(env, 'PILOT_APP_ORIGIN', origin),
      windowMs: integer(env, 'PILOT_WINDOW_SECONDS', 60, 3600) * 1000,
      clientLimit: integer(env, 'PILOT_CLIENT_LIMIT', 30, 1000),
      globalLimit: integer(env, 'PILOT_GLOBAL_LIMIT', 300, 10000)
    },
    auth: {
      secret,
      secure: mode === 'production',
      maxAgeMs: integer(env, 'SESSION_MAX_AGE_MINUTES', 30, 1440) * 60_000,
      loginMaxAttempts: integer(env, 'AUTH_LOGIN_MAX_ATTEMPTS', 10, 100),
      loginWindowMs: integer(env, 'AUTH_LOGIN_WINDOW_MINUTES', 15, 60) * 60_000
    }
  };
}
