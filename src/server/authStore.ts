import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PublicAuthUser } from './supabaseService.ts';

export type { PublicAuthUser };

export interface StoredSessionRecord {
  tokenHash: string;
  user: PublicAuthUser;
  supabaseAccessToken: string;
  supabaseRefreshToken: string | null;
  supabaseExpiresAt: number;
  rememberMe: boolean;
  createdAt: number;
  expiresAt: number;
}

interface PersistedSessionData {
  sessions: StoredSessionRecord[];
}

interface StatelessCookiePayload {
  at: string;
  rt: string | null;
  se: number;
  rm: boolean;
  ca: number;
  exp: number;
  u?: PublicAuthUser;
}

export const SESSION_COOKIE_NAME = 'aci_session';
export const SESSION_SHORT_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const SESSION_REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.resolve(DATA_DIR, 'auth-store.json');

const EPHEMERAL_LOCAL_KEY = crypto.randomBytes(32);

const sessionsByTokenHash = new Map<string, StoredSessionRecord>();
let storeLoaded = false;

function getConfiguredEncryptionKey(): Buffer | null {
  const secret = process.env.SESSION_SECRET?.trim() || process.env.AUTH_SESSION_SECRET?.trim();
  if (secret && secret.length >= 16) {
    return crypto.createHash('sha256').update(`aci-session-v1:${secret}`).digest();
  }
  return IS_VERCEL ? null : EPHEMERAL_LOCAL_KEY;
}

function sealSessionCookiePayload(payload: StatelessCookiePayload): string {
  const jsonBytes = Buffer.from(JSON.stringify(payload), 'utf8');
  const key = getConfiguredEncryptionKey();

  if (key) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(jsonBytes), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
  }

  // When deployed in multi-instance serverless without SESSION_SECRET, store only the
  // Supabase-signed JWT + refresh token inside the HttpOnly cookie and verify via Supabase on every request.
  const minimal: StatelessCookiePayload = {
    at: payload.at,
    rt: payload.rt,
    se: payload.se,
    rm: payload.rm,
    ca: payload.ca,
    exp: payload.exp,
  };
  return `v2.${Buffer.from(JSON.stringify(minimal), 'utf8').toString('base64url')}`;
}

function unsealSessionCookiePayload(rawToken: string): StatelessCookiePayload | null {
  if (rawToken.startsWith('v1.')) {
    const parts = rawToken.split('.');
    if (parts.length !== 4) return null;
    const key = getConfiguredEncryptionKey();
    if (!key) return null;

    try {
      const iv = Buffer.from(parts[1], 'base64url');
      const tag = Buffer.from(parts[2], 'base64url');
      const encrypted = Buffer.from(parts[3], 'base64url');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
      const parsed = JSON.parse(decrypted.toString('utf8')) as Partial<StatelessCookiePayload>;
      if (typeof parsed.at !== 'string' || typeof parsed.exp !== 'number') {
        return null;
      }
      return {
        at: parsed.at,
        rt: typeof parsed.rt === 'string' ? parsed.rt : null,
        se: typeof parsed.se === 'number' ? parsed.se : Date.now() + 3600 * 1000,
        rm: Boolean(parsed.rm),
        ca: typeof parsed.ca === 'number' ? parsed.ca : Date.now(),
        exp: parsed.exp,
        u: parsed.u,
      };
    } catch {
      return null;
    }
  }

  if (rawToken.startsWith('v2.')) {
    const encoded = rawToken.slice(3);
    if (!encoded) return null;
    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8')
      ) as Partial<StatelessCookiePayload>;
      if (typeof parsed.at !== 'string' || typeof parsed.exp !== 'number') {
        return null;
      }
      return {
        at: parsed.at,
        rt: typeof parsed.rt === 'string' ? parsed.rt : null,
        se: typeof parsed.se === 'number' ? parsed.se : Date.now() + 3600 * 1000,
        rm: Boolean(parsed.rm),
        ca: typeof parsed.ca === 'number' ? parsed.ca : Date.now(),
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  return null;
}

function ensureStoreLoaded(): void {
  if (IS_VERCEL || storeLoaded) return;
  storeLoaded = true;

  try {
    if (!fs.existsSync(STORE_FILE)) {
      return;
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw) as Partial<PersistedSessionData>;
    const now = Date.now();

    if (Array.isArray(parsed.sessions)) {
      for (const s of parsed.sessions) {
        if (
          s &&
          typeof s.tokenHash === 'string' &&
          s.user &&
          typeof s.user.id === 'string' &&
          typeof s.user.email === 'string' &&
          typeof s.supabaseAccessToken === 'string' &&
          typeof s.expiresAt === 'number' &&
          s.expiresAt > now
        ) {
          sessionsByTokenHash.set(s.tokenHash, {
            tokenHash: s.tokenHash,
            user: {
              id: s.user.id,
              fullName:
                typeof s.user.fullName === 'string' && s.user.fullName.trim()
                  ? s.user.fullName.trim()
                  : s.user.email.split('@')[0] || 'User',
              email: s.user.email,
              createdAt:
                typeof s.user.createdAt === 'string'
                  ? s.user.createdAt
                  : new Date().toISOString(),
            },
            supabaseAccessToken: s.supabaseAccessToken,
            supabaseRefreshToken:
              typeof s.supabaseRefreshToken === 'string' ? s.supabaseRefreshToken : null,
            supabaseExpiresAt:
              typeof s.supabaseExpiresAt === 'number' ? s.supabaseExpiresAt : now + 3600 * 1000,
            rememberMe: Boolean(s.rememberMe),
            createdAt: typeof s.createdAt === 'number' ? s.createdAt : now,
            expiresAt: s.expiresAt,
          });
        }
      }
    }
  } catch (err) {
    console.error(
      '[authStore] Failed to load persisted session store:',
      err instanceof Error ? err.message : 'Unknown error'
    );
  }
}

function persistStore(): void {
  if (IS_VERCEL) return;

  const now = Date.now();
  for (const [tokenHash, session] of sessionsByTokenHash.entries()) {
    if (session.expiresAt <= now) {
      sessionsByTokenHash.delete(tokenHash);
    }
  }

  const payload: PersistedSessionData = {
    sessions: Array.from(sessionsByTokenHash.values()),
  };

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const tempFile = `${STORE_FILE}.tmp.${process.pid}`;
    fs.writeFileSync(tempFile, JSON.stringify(payload, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tempFile, STORE_FILE);
  } catch (err) {
    console.error(
      '[authStore] Failed to persist session store:',
      err instanceof Error ? err.message : 'Unknown error'
    );
  }
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createUserSession(input: {
  user: PublicAuthUser;
  supabaseAccessToken: string;
  supabaseRefreshToken: string | null;
  supabaseExpiresAt: number;
  rememberMe: boolean;
}): { rawToken: string; expiresAt: number; ttlMs: number } {
  ensureStoreLoaded();

  const now = Date.now();
  const ttlMs = input.rememberMe ? SESSION_REMEMBER_TTL_MS : SESSION_SHORT_TTL_MS;
  const expiresAt = now + ttlMs;

  const sealedToken = sealSessionCookiePayload({
    at: input.supabaseAccessToken,
    rt: input.supabaseRefreshToken,
    se: input.supabaseExpiresAt,
    rm: input.rememberMe,
    ca: now,
    exp: expiresAt,
    u: input.user,
  });

  if (!IS_VERCEL) {
    const tokenHash = hashSessionToken(sealedToken);
    sessionsByTokenHash.set(tokenHash, {
      tokenHash,
      user: input.user,
      supabaseAccessToken: input.supabaseAccessToken,
      supabaseRefreshToken: input.supabaseRefreshToken,
      supabaseExpiresAt: input.supabaseExpiresAt,
      rememberMe: input.rememberMe,
      createdAt: now,
      expiresAt,
    });
    persistStore();
  }

  return { rawToken: sealedToken, expiresAt, ttlMs };
}

export function getSessionRecord(
  rawToken: string | undefined
): { session: StoredSessionRecord; expired: false } | { session: null; expired: true } | null {
  ensureStoreLoaded();
  if (!rawToken || typeof rawToken !== 'string') {
    return null;
  }

  const unsealed = unsealSessionCookiePayload(rawToken);
  if (unsealed) {
    if (unsealed.exp <= Date.now()) {
      return { session: null, expired: true };
    }
    return {
      session: {
        tokenHash: hashSessionToken(rawToken),
        user: unsealed.u ?? {
          id: '',
          fullName: '',
          email: '',
          createdAt: '',
        },
        supabaseAccessToken: unsealed.at,
        supabaseRefreshToken: unsealed.rt,
        supabaseExpiresAt: unsealed.se,
        rememberMe: unsealed.rm,
        createdAt: unsealed.ca,
        expiresAt: unsealed.exp,
      },
      expired: false,
    };
  }

  if (IS_VERCEL) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const session = sessionsByTokenHash.get(tokenHash);
  if (!session) {
    return null;
  }

  if (session.expiresAt <= Date.now()) {
    sessionsByTokenHash.delete(tokenHash);
    persistStore();
    return { session: null, expired: true };
  }

  return { session, expired: false };
}

export function updateSessionTokens(
  rawToken: string,
  update: {
    user: PublicAuthUser;
    supabaseAccessToken: string;
    supabaseRefreshToken: string | null;
    supabaseExpiresAt: number;
  }
): { nextRawToken: string; ttlMs: number; rememberMe: boolean } | null {
  ensureStoreLoaded();

  const existingLookup = getSessionRecord(rawToken);
  if (!existingLookup || existingLookup.expired || !existingLookup.session) {
    return null;
  }

  const existing = existingLookup.session;
  const remainingTtlMs = Math.max(60 * 1000, existing.expiresAt - Date.now());

  const nextRawToken = sealSessionCookiePayload({
    at: update.supabaseAccessToken,
    rt: update.supabaseRefreshToken,
    se: update.supabaseExpiresAt,
    rm: existing.rememberMe,
    ca: existing.createdAt,
    exp: existing.expiresAt,
    u: update.user,
  });

  if (!IS_VERCEL) {
    sessionsByTokenHash.delete(existing.tokenHash);
    const nextHash = hashSessionToken(nextRawToken);
    sessionsByTokenHash.set(nextHash, {
      ...existing,
      tokenHash: nextHash,
      user: update.user,
      supabaseAccessToken: update.supabaseAccessToken,
      supabaseRefreshToken: update.supabaseRefreshToken,
      supabaseExpiresAt: update.supabaseExpiresAt,
    });
    persistStore();
  }

  return {
    nextRawToken,
    ttlMs: remainingTtlMs,
    rememberMe: existing.rememberMe,
  };
}

export function revokeSessionToken(rawToken: string | undefined): StoredSessionRecord | null {
  ensureStoreLoaded();
  if (!rawToken) return null;

  const lookup = getSessionRecord(rawToken);
  const existing =
    lookup && !lookup.expired && lookup.session
      ? lookup.session
      : sessionsByTokenHash.get(hashSessionToken(rawToken)) || null;

  if (!IS_VERCEL) {
    const tokenHash = hashSessionToken(rawToken);
    if (sessionsByTokenHash.delete(tokenHash)) {
      persistStore();
    }
  }

  return existing;
}

export function parseCookieValue(
  cookieHeader: string | undefined,
  cookieName: string
): string | undefined {
  if (!cookieHeader) return undefined;
  const segments = cookieHeader.split(';');
  for (const segment of segments) {
    const eqIndex = segment.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = segment.slice(0, eqIndex).trim();
    if (key === cookieName) {
      const value = segment.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}
