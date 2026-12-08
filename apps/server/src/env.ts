import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { z } from 'zod';

const emptyToUndefined = (v: unknown) =>
  typeof v === 'string' && v.trim() === '' ? undefined : v;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3100),
  HOST: z.string().default('0.0.0.0'),
  CORS_ORIGIN: z.string().default('*'),
  DATA_DIR: z.preprocess(emptyToUndefined, z.string().min(1).default('./data')),
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  JWT_SECRET: z.preprocess(emptyToUndefined, z.string().min(8).optional()),
  ENCRYPTION_KEY: z.preprocess(emptyToUndefined, z.string().min(8).optional()),
  ALLOW_REGISTRATION: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});

export interface ServerEnv {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  HOST: string;
  CORS_ORIGIN: string;
  DATA_DIR: string;
  DATABASE_URL: string;
  JWT_SECRET: string;
  ENCRYPTION_KEY: string;
  ALLOW_REGISTRATION: boolean;
}

function loadOrCreatePersistedSecrets(dataDir: string): {
  jwtSecret: string;
  encryptionKey: string;
} {
  const secretsPath = resolve(process.cwd(), dataDir, '.secrets.json');
  let parsed: { jwtSecret?: unknown; encryptionKey?: unknown } = {};

  if (existsSync(secretsPath)) {
    try {
      const raw = readFileSync(secretsPath, 'utf8');
      const data = JSON.parse(raw) as unknown;
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        parsed = data as { jwtSecret?: unknown; encryptionKey?: unknown };
      }
    } catch {
      parsed = {};
    }
  }

  let changed = !existsSync(secretsPath);
  const jwtSecret =
    typeof parsed.jwtSecret === 'string' && parsed.jwtSecret.length >= 16
      ? parsed.jwtSecret
      : (changed = true, randomBytes(32).toString('hex'));
  const encryptionKey =
    typeof parsed.encryptionKey === 'string' && parsed.encryptionKey.length >= 16
      ? parsed.encryptionKey
      : (changed = true, randomBytes(32).toString('hex'));

  if (changed) {
    mkdirSync(dirname(secretsPath), { recursive: true });
    writeFileSync(secretsPath, JSON.stringify({ jwtSecret, encryptionKey }, null, 2), {
      mode: 0o600,
    });
  }

  return { jwtSecret, encryptionKey };
}

export function loadEnv(overrides: Partial<Record<string, string | undefined>> = {}): ServerEnv {
  const parsed = envSchema.parse({
    ...process.env,
    ...overrides,
  });

  const databaseUrl = parsed.DATABASE_URL
    ? parsed.DATABASE_URL
    : parsed.NODE_ENV === 'test'
      ? 'pglite://memory'
      : `pglite://${resolve(process.cwd(), parsed.DATA_DIR, 'bentodesk-pg')}`;

  let jwtSecret = parsed.JWT_SECRET;
  let encryptionKey = parsed.ENCRYPTION_KEY;

  if (!jwtSecret || !encryptionKey) {
    if (parsed.NODE_ENV === 'test' && !overrides.DATA_DIR) {
      jwtSecret ??= 'bentodesk-test-jwt-secret-change-in-production';
      encryptionKey ??= 'bentodesk-test-encryption-key-32-chars';
    } else {
      const persisted = loadOrCreatePersistedSecrets(parsed.DATA_DIR);
      jwtSecret ??= persisted.jwtSecret;
      encryptionKey ??= persisted.encryptionKey;
    }
  }

  return {
    NODE_ENV: parsed.NODE_ENV,
    PORT: parsed.PORT,
    HOST: parsed.HOST,
    CORS_ORIGIN: parsed.CORS_ORIGIN,
    DATA_DIR: parsed.DATA_DIR,
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    ENCRYPTION_KEY: encryptionKey,
    ALLOW_REGISTRATION: parsed.ALLOW_REGISTRATION,
  };
}
