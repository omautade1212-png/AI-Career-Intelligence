import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import path from 'node:path';
import { sanitizeResumeText } from './sanitize.ts';
import { analyzeCareerMatch, GeminiApiError } from './geminiAnalyzer.ts';
import {
  SESSION_COOKIE_NAME,
  createUserSession,
  getSessionRecord,
  parseCookieValue,
  revokeSessionToken,
  updateSessionTokens,
  type PublicAuthUser,
} from './authStore.ts';
import {
  SupabaseServiceError,
  clearUserAnalysesFromSupabase,
  deleteUserAnalysisFromSupabase,
  getSupabaseDiagnostics,
  isSupabaseConfigured,
  listUserAnalysesFromSupabase,
  recordUserEntryInSupabase,
  requestPasswordResetInSupabase,
  saveUserAnalysisToSupabase,
  signInWithSupabase,
  signOutFromSupabase,
  signUpWithSupabase,
  verifyAccessTokenWithSupabase,
} from './supabaseService.ts';

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

async function extractPdfText(buffer: Buffer): Promise<string> {
  const uint8 = new Uint8Array(buffer);
  const result = await extractText(uint8, { mergePages: true });
  if (typeof result.text === 'string') {
    return result.text;
  }
  if (Array.isArray(result.text)) {
    return (result.text as string[]).join('\n');
  }
  return '';
}

async function extractDocxText(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });
  return result.value || '';
}

function runSingleFileUpload(req: Request, res: Response): Promise<void> {
  return new Promise((resolve, reject) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

function isAllowedApiOrigin(origin: string, requestHost: string | undefined): boolean {
  try {
    const parsed = new URL(origin);
    if (requestHost && parsed.host.toLowerCase() === requestHost.toLowerCase()) {
      return true;
    }

    const envHosts = [
      process.env.VERCEL_URL?.trim(),
      process.env.VERCEL_BRANCH_URL?.trim(),
      process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim(),
    ].filter((h): h is string => Boolean(h));

    for (const host of envHosts) {
      const normalized = host.replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
      if (normalized && parsed.host.toLowerCase() === normalized) {
        return true;
      }
    }

    const appUrl = process.env.APP_URL?.trim();
    if (appUrl && !appUrl.includes('MY_APP_URL')) {
      try {
        if (new URL(appUrl).origin === parsed.origin) {
          return true;
        }
      } catch {
        // Ignore malformed APP_URL
      }
    }

    const ngAllowed = (process.env.NG_ALLOWED_HOSTS || '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    if (ngAllowed.includes(parsed.hostname.toLowerCase())) {
      return true;
    }

    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]'
    ) {
      return true;
    }

    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.run.app') || parsed.hostname === 'aistudio.google.com')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

interface AuthenticatedRequest extends Request {
  authUser?: PublicAuthUser;
  supabaseAccessToken?: string;
}

const authAttemptBuckets = new Map<string, number[]>();
const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
const AUTH_RATE_MAX_ATTEMPTS = 40;

function checkAuthRateLimit(req: Request, bucketName: string): boolean {
  const forwardedFor = req.headers['x-forwarded-for'];
  const clientIp =
    typeof forwardedFor === 'string' && forwardedFor.trim()
      ? forwardedFor.split(',')[0].trim()
      : req.ip || req.socket.remoteAddress || 'unknown';
  const key = `${bucketName}:${clientIp}`;
  const now = Date.now();
  const windowStart = now - AUTH_RATE_WINDOW_MS;
  const recent = (authAttemptBuckets.get(key) || []).filter((ts) => ts > windowStart);
  if (recent.length >= AUTH_RATE_MAX_ATTEMPTS) {
    authAttemptBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  authAttemptBuckets.set(key, recent);
  return true;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  if (process.env.VERCEL === '1') return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.startsWith('https://')) {
    return true;
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.startsWith('https://')) {
    return true;
  }
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host']
      : req.headers.host || '';
  const hostLower = forwardedHost.toLowerCase();
  if (
    hostLower &&
    !hostLower.startsWith('localhost') &&
    !hostLower.startsWith('127.0.0.1') &&
    process.env.APP_URL?.startsWith('https://')
  ) {
    return true;
  }
  return false;
}

function buildSessionCookieHeader(
  req: Request,
  value: string,
  options: { maxAgeSeconds?: number; clear?: boolean }
): string {
  const parts = [`${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly'];

  if (options.clear) {
    parts.push('Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  } else if (typeof options.maxAgeSeconds === 'number') {
    parts.push(`Max-Age=${options.maxAgeSeconds}`);
  }

  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  return parts.join('; ');
}

function setSessionCookie(
  req: Request,
  res: Response,
  rawToken: string,
  ttlMs: number,
  rememberMe: boolean
): void {
  const cookieHeader = buildSessionCookieHeader(req, rawToken, {
    maxAgeSeconds: rememberMe ? Math.floor(ttlMs / 1000) : undefined,
  });
  res.setHeader('Set-Cookie', cookieHeader);
}

function clearSessionCookie(req: Request, res: Response): void {
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', { clear: true }));
}

function verifyMutationOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host']
      : req.headers.host;

  if (origin && !isAllowedApiOrigin(origin, forwardedHost)) {
    res.status(403).json({
      success: false,
      error: {
        code: 'CSRF_ORIGIN_FORBIDDEN',
        message: 'Request origin is not permitted.',
      },
    });
    return;
  }
  next();
}

function resolveRedirectBaseUrl(req: Request): string | undefined {
  const origin = req.headers.origin;
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host']
      : req.headers.host;

  if (origin && isAllowedApiOrigin(origin, forwardedHost)) {
    return origin;
  }

  if (forwardedHost) {
    const proto = isHttpsRequest(req) ? 'https' : 'http';
    return `${proto}://${forwardedHost}`;
  }

  const vercelProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProdUrl) {
    return vercelProdUrl.startsWith('http') ? vercelProdUrl : `https://${vercelProdUrl}`;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return vercelUrl.startsWith('http') ? vercelUrl : `https://${vercelUrl}`;
  }

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && !appUrl.includes('MY_APP_URL')) {
    try {
      return new URL(appUrl).origin;
    } catch {
      // Ignore malformed APP_URL
    }
  }

  return undefined;
}

async function resolveAuthenticatedSession(
  req: Request,
  res: Response,
  options?: { recordEntry?: boolean }
): Promise<
  | { status: 'none' }
  | { status: 'expired' }
  | {
      status: 'ok';
      user: PublicAuthUser;
      accessToken: string;
      syncStatus?: { synced: boolean; tablesMissing?: boolean };
    }
> {
  const rawToken = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
  const lookup = getSessionRecord(rawToken);

  if (!lookup) {
    return { status: 'none' };
  }

  if (lookup.expired || !lookup.session) {
    clearSessionCookie(req, res);
    return { status: 'expired' };
  }

  const userAgentHeader =
    typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;

  const verified = await verifyAccessTokenWithSupabase({
    accessToken: lookup.session.supabaseAccessToken,
    refreshToken: lookup.session.supabaseRefreshToken,
    recordEntry: options?.recordEntry,
    userAgent: userAgentHeader,
  });

  if (!verified) {
    revokeSessionToken(rawToken);
    clearSessionCookie(req, res);
    return { status: 'expired' };
  }

  if (verified.refreshed && rawToken) {
    const rotated = updateSessionTokens(rawToken, {
      user: verified.user,
      supabaseAccessToken: verified.accessToken,
      supabaseRefreshToken: verified.refreshToken,
      supabaseExpiresAt: verified.expiresAtMs,
    });
    if (rotated) {
      setSessionCookie(req, res, rotated.nextRawToken, rotated.ttlMs, rotated.rememberMe);
    }
  }

  return {
    status: 'ok',
    user: verified.user,
    accessToken: verified.accessToken,
    syncStatus: verified.syncStatus,
  };
}

async function requireAuthenticatedUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const resolved = await resolveAuthenticatedSession(req, res);

    if (resolved.status === 'none') {
      res.status(401).json({
        success: false,
        error: 'Please sign in to access resume analysis.',
        code: 'UNAUTHENTICATED',
      });
      return;
    }

    if (resolved.status === 'expired') {
      res.status(401).json({
        success: false,
        error: 'Your session has expired. Please sign in again.',
        code: 'SESSION_EXPIRED',
      });
      return;
    }

    req.authUser = resolved.user;
    req.supabaseAccessToken = resolved.accessToken;
    next();
  } catch (err) {
    console.error(
      '[auth] Session verification failed:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    res.status(500).json({
      success: false,
      error: 'Unable to verify your session right now. Please try again.',
      code: 'AUTH_VERIFICATION_ERROR',
    });
  }
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', true);

  // Environment-aware CORS and OPTIONS preflight support for /api/*
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    const forwardedHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host']
        : req.headers.host;

    if (origin) {
      if (isAllowedApiOrigin(origin, forwardedHost)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
      } else if (req.method === 'OPTIONS') {
        res.status(403).json({
          success: false,
          error: {
            code: 'CORS_ORIGIN_FORBIDDEN',
            message: 'Origin is not permitted for API access.',
          },
        });
        return;
      }
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Accept, X-Requested-With'
    );

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const supabaseDiag = getSupabaseDiagnostics();
    res.json({
      ok: true,
      status: 'healthy',
      runtime: process.env.VERCEL ? 'vercel' : 'node',
      supabaseConfigured: isSupabaseConfigured(),
      supabase: {
        configured: supabaseDiag.configured,
        host: supabaseDiag.host,
        authEndpoint: supabaseDiag.authEndpoint,
        keyPresent: supabaseDiag.keyPresent,
      },
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
      routes: {
        extractResume: '/api/extract-resume',
        analyze: '/api/analyze',
        authMe: '/api/auth/me',
        history: '/api/history',
      },
    });
  });

  // Authentication Routes (backed by Supabase Auth + Postgres RLS tables)
  app.get('/api/auth/me', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const recordEntry = req.query.entry === '1';
      const resolved = await resolveAuthenticatedSession(req, res, { recordEntry });

      if (resolved.status === 'none') {
        res.json({
          success: true,
          data: { authenticated: false, expired: false, user: null },
        });
        return;
      }

      if (resolved.status === 'expired') {
        res.json({
          success: true,
          data: { authenticated: false, expired: true, user: null },
        });
        return;
      }

      res.json({
        success: true,
        data: {
          authenticated: true,
          expired: false,
          user: resolved.user,
          supabaseSync: resolved.syncStatus,
        },
      });
    } catch (err) {
      console.error(
        '[/api/auth/me] Unexpected error:',
        err instanceof Error ? err.message : 'Unknown error'
      );
      res.json({
        success: true,
        data: { authenticated: false, expired: false, user: null },
      });
    }
  });

  app.post(
    '/api/auth/signup',
    verifyMutationOrigin,
    express.json({ limit: '32kb' }),
    async (req: Request, res: Response) => {
      if (!checkAuthRateLimit(req, 'signup')) {
        res.status(429).json({
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many registration attempts. Please wait a few minutes and try again.',
          },
        });
        return;
      }

      try {
        const body = (req.body ?? {}) as {
          fullName?: unknown;
          email?: unknown;
          password?: unknown;
          confirmPassword?: unknown;
          acceptTerms?: unknown;
        };

        const fullName = typeof body.fullName === 'string' ? body.fullName : '';
        const email = typeof body.email === 'string' ? body.email : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const confirmPassword =
          typeof body.confirmPassword === 'string' ? body.confirmPassword : '';
        const acceptTerms = body.acceptTerms === true;

        if (!fullName.trim() || !email.trim() || !password || !confirmPassword) {
          res.status(400).json({
            success: false,
            error: {
              code: 'MISSING_FIELDS',
              message: 'Please complete all required fields.',
            },
          });
          return;
        }

        if (password !== confirmPassword) {
          res.status(400).json({
            success: false,
            error: {
              code: 'PASSWORD_MISMATCH',
              message: 'Passwords do not match.',
            },
          });
          return;
        }

        if (!acceptTerms) {
          res.status(400).json({
            success: false,
            error: {
              code: 'TERMS_REQUIRED',
              message: 'Please accept the Terms and Conditions to create your account.',
            },
          });
          return;
        }

        const userAgentHeader =
          typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
        const result = await signUpWithSupabase({
          fullName,
          email,
          password,
          emailRedirectTo: resolveRedirectBaseUrl(req),
          userAgent: userAgentHeader,
        });

        if (result.needsEmailConfirmation || !result.accessToken) {
          console.info(
            `[/api/auth/signup] Created pending verification userId=${result.user.id} status=201`
          );
          res.status(201).json({
            success: true,
            data: {
              user: result.user,
              needsEmailConfirmation: true,
              message:
                'Your account has been created. Please verify your email address to complete registration.',
            },
          });
          return;
        }

        const session = createUserSession({
          user: result.user,
          supabaseAccessToken: result.accessToken,
          supabaseRefreshToken: result.refreshToken,
          supabaseExpiresAt: result.expiresAtMs ?? Date.now() + 3600 * 1000,
          rememberMe: true,
        });
        setSessionCookie(req, res, session.rawToken, session.ttlMs, true);

        console.info(
          `[/api/auth/signup] Registered userId=${result.user.id} supabaseSynced=${result.syncStatus.synced} status=201`
        );
        res.status(201).json({
          success: true,
          data: {
            user: result.user,
            needsEmailConfirmation: false,
            supabaseSync: result.syncStatus,
          },
        });
      } catch (err) {
        if (err instanceof SupabaseServiceError) {
          res.status(err.status).json({
            success: false,
            error: {
              code: err.code,
              message: err.message,
            },
          });
          return;
        }
        console.error(
          '[/api/auth/signup] Unexpected error:',
          err instanceof Error ? err.message : 'Unknown error'
        );
        res.status(500).json({
          success: false,
          error: {
            code: 'AUTH_SERVER_ERROR',
            message: 'Unable to complete your request right now. Please try again.',
          },
        });
      }
    }
  );

  app.post(
    '/api/auth/login',
    verifyMutationOrigin,
    express.json({ limit: '32kb' }),
    async (req: Request, res: Response) => {
      if (!checkAuthRateLimit(req, 'login')) {
        res.status(429).json({
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
          },
        });
        return;
      }

      try {
        const body = (req.body ?? {}) as {
          email?: unknown;
          password?: unknown;
          rememberMe?: unknown;
        };

        const email = typeof body.email === 'string' ? body.email : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const rememberMe = body.rememberMe === true;

        if (!email.trim() || !password) {
          res.status(400).json({
            success: false,
            error: {
              code: 'MISSING_FIELDS',
              message: 'Please complete all required fields.',
            },
          });
          return;
        }

        const userAgentHeader =
          typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
        const result = await signInWithSupabase({
          email,
          password,
          userAgent: userAgentHeader,
        });

        const session = createUserSession({
          user: result.user,
          supabaseAccessToken: result.accessToken,
          supabaseRefreshToken: result.refreshToken,
          supabaseExpiresAt: result.expiresAtMs,
          rememberMe,
        });
        setSessionCookie(req, res, session.rawToken, session.ttlMs, rememberMe);

        console.info(
          `[/api/auth/login] Authenticated userId=${result.user.id} supabaseSynced=${result.syncStatus.synced} status=200`
        );
        res.json({
          success: true,
          data: {
            user: result.user,
            supabaseSync: result.syncStatus,
          },
        });
      } catch (err) {
        if (err instanceof SupabaseServiceError) {
          res.status(err.status).json({
            success: false,
            error: {
              code: err.code,
              message: err.message,
            },
          });
          return;
        }
        console.error(
          '[/api/auth/login] Unexpected error:',
          err instanceof Error ? err.message : 'Unknown error'
        );
        res.status(500).json({
          success: false,
          error: {
            code: 'AUTH_SERVER_ERROR',
            message: 'Unable to complete your request right now. Please try again.',
          },
        });
      }
    }
  );

  app.post(
    '/api/auth/supabase-session',
    verifyMutationOrigin,
    express.json({ limit: '32kb' }),
    async (req: Request, res: Response) => {
      try {
        const body = (req.body ?? {}) as {
          accessToken?: unknown;
          refreshToken?: unknown;
        };

        const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
        const refreshToken =
          typeof body.refreshToken === 'string' && body.refreshToken.trim()
            ? body.refreshToken.trim()
            : null;

        if (!accessToken) {
          res.status(400).json({
            success: false,
            error: {
              code: 'MISSING_TOKEN',
              message: 'Missing verification token.',
            },
          });
          return;
        }

        const userAgentHeader =
          typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
        const verified = await verifyAccessTokenWithSupabase({
          accessToken,
          refreshToken,
          recordEntry: false,
        });

        if (!verified) {
          res.status(401).json({
            success: false,
            error: {
              code: 'INVALID_TOKEN',
              message: 'Verification link is invalid or has expired. Please sign in again.',
            },
          });
          return;
        }

        const syncStatus = await recordUserEntryInSupabase(
          verified.accessToken,
          verified.user,
          'sign_in',
          userAgentHeader
        );

        const session = createUserSession({
          user: verified.user,
          supabaseAccessToken: verified.accessToken,
          supabaseRefreshToken: verified.refreshToken,
          supabaseExpiresAt: verified.expiresAtMs,
          rememberMe: true,
        });
        setSessionCookie(req, res, session.rawToken, session.ttlMs, true);

        console.info(
          `[/api/auth/supabase-session] Verified callback userId=${verified.user.id} supabaseSynced=${syncStatus.synced}`
        );
        res.json({
          success: true,
          data: {
            user: verified.user,
            supabaseSync: syncStatus,
          },
        });
      } catch (err) {
        console.error(
          '[/api/auth/supabase-session] Error:',
          err instanceof Error ? err.message : 'Unknown error'
        );
        res.status(500).json({
          success: false,
          error: {
            code: 'AUTH_SERVER_ERROR',
            message: 'Unable to complete verification right now. Please sign in manually.',
          },
        });
      }
    }
  );

  app.post(
    '/api/auth/forgot-password',
    verifyMutationOrigin,
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      if (!checkAuthRateLimit(req, 'forgot-password')) {
        res.status(429).json({
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Please wait a few minutes before requesting another password reset email.',
          },
        });
        return;
      }

      try {
        const body = (req.body ?? {}) as { email?: unknown };
        const email = typeof body.email === 'string' ? body.email : '';
        await requestPasswordResetInSupabase(email, resolveRedirectBaseUrl(req));
        res.json({
          success: true,
          data: {
            message:
              'If an account exists for that email address, a password reset link has been sent.',
          },
        });
      } catch (err) {
        if (err instanceof SupabaseServiceError) {
          res.status(err.status).json({
            success: false,
            error: {
              code: err.code,
              message: err.message,
            },
          });
          return;
        }
        res.status(500).json({
          success: false,
          error: {
            code: 'AUTH_SERVER_ERROR',
            message: 'Unable to send password reset email right now.',
          },
        });
      }
    }
  );

  app.post('/api/auth/logout', verifyMutationOrigin, async (req: Request, res: Response) => {
    const rawToken = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
    const revoked = revokeSessionToken(rawToken);
    if (revoked?.supabaseAccessToken) {
      await signOutFromSupabase(revoked.supabaseAccessToken);
    }
    clearSessionCookie(req, res);
    res.json({ success: true });
  });

  app.post(
    '/api/extract-resume',
    verifyMutationOrigin,
    requireAuthenticatedUser,
    express.json({ limit: '10mb' }),
    async (req: Request, res: Response) => {
      const startedAt = Date.now();
      let stage = 'before_reception';
      let transport: 'multipart' | 'json' | 'unknown' = 'unknown';

      try {
        let fileBuffer: Buffer | null = null;
        let originalName = 'resume';
        let fileSize = 0;
        let mime = '';

        const contentType = (req.headers['content-type'] || '').toLowerCase();
        if (contentType.includes('application/json')) {
          transport = 'json';
          const body = (req.body ?? {}) as {
            fileName?: unknown;
            mimeType?: unknown;
            dataBase64?: unknown;
          };
          if (typeof body.dataBase64 === 'string' && body.dataBase64.length > 0) {
            fileBuffer = Buffer.from(body.dataBase64, 'base64');
            originalName =
              typeof body.fileName === 'string' && body.fileName.trim()
                ? body.fileName.trim()
                : 'resume';
            mime = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase() : '';
            fileSize = fileBuffer.length;
          }
        } else {
          transport = contentType.includes('multipart/form-data') ? 'multipart' : 'unknown';
          try {
            await runSingleFileUpload(req, res);
          } catch (uploadErr: unknown) {
            if (uploadErr instanceof multer.MulterError) {
              if (uploadErr.code === 'LIMIT_FILE_SIZE') {
                console.warn(
                  `[/api/extract-resume] stage=${stage} transport=${transport} status=413 reason=LIMIT_FILE_SIZE durationMs=${Date.now() - startedAt}`
                );
                res.status(413).json({
                  error: 'Your resume exceeds the 5 MB file size limit.',
                  code: 'FILE_TOO_LARGE',
                });
                return;
              }
              console.error(
                `[/api/extract-resume] stage=${stage} transport=${transport} status=400 multerCode=${uploadErr.code} durationMs=${Date.now() - startedAt}`
              );
              res.status(400).json({
                error: 'Resume upload could not be processed. Please try uploading the file again.',
                code: 'UPLOAD_MIDDLEWARE_ERROR',
              });
              return;
            }
            console.error(
              `[/api/extract-resume] stage=${stage} transport=${transport} status=400 streamError=${uploadErr instanceof Error ? uploadErr.message : 'Unknown'} durationMs=${Date.now() - startedAt}`
            );
            res.status(400).json({
              error: 'Resume upload failed while transferring the file. Please try again.',
              code: 'UPLOAD_STREAM_ERROR',
            });
            return;
          }

          if (req.file) {
            fileBuffer = req.file.buffer;
            originalName = req.file.originalname || 'resume';
            fileSize = req.file.size;
            mime = (req.file.mimetype || '').toLowerCase();
          }
        }

        stage = 'file_validation';

        if (!fileBuffer || fileBuffer.length === 0) {
          console.warn(
            `[/api/extract-resume] stage=${stage} transport=${transport} status=400 reason=EMPTY_FILE durationMs=${Date.now() - startedAt}`
          );
          res.status(400).json({
            error: 'No resume file was uploaded. Please select a PDF or DOCX file.',
            code: 'NO_FILE',
          });
          return;
        }

        if (fileSize > MAX_FILE_SIZE_BYTES || fileBuffer.length > MAX_FILE_SIZE_BYTES) {
          console.warn(
            `[/api/extract-resume] stage=${stage} transport=${transport} bytes=${fileBuffer.length} status=413 reason=FILE_TOO_LARGE durationMs=${Date.now() - startedAt}`
          );
          res.status(413).json({
            error: 'Your resume exceeds the 5 MB file size limit.',
            code: 'FILE_TOO_LARGE',
          });
          return;
        }

        const safeFileName = path.basename(originalName);
        const ext = path.extname(safeFileName).toLowerCase();

        const isPdf = ext === '.pdf' || mime === 'application/pdf';
        const isDocx =
          ext === '.docx' ||
          mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

        if (ext === '.doc') {
          console.warn(
            `[/api/extract-resume] stage=${stage} transport=${transport} ext=.doc status=400 durationMs=${Date.now() - startedAt}`
          );
          res.status(400).json({
            error:
              'Legacy .doc files are not supported. Please upload a valid PDF or DOCX file, or paste your resume content.',
            code: 'UNSUPPORTED_DOC_FORMAT',
          });
          return;
        }

        if (!isPdf && !isDocx) {
          console.warn(
            `[/api/extract-resume] stage=${stage} transport=${transport} ext=${ext || 'none'} status=400 reason=INVALID_TYPE durationMs=${Date.now() - startedAt}`
          );
          res.status(400).json({
            error: 'Please upload a valid PDF or DOCX file.',
            code: 'INVALID_FILE_TYPE',
          });
          return;
        }

        stage = 'extraction';
        let rawExtracted = '';
        try {
          if (isPdf) {
            rawExtracted = await extractPdfText(fileBuffer);
          } else {
            rawExtracted = await extractDocxText(fileBuffer);
          }
        } catch (extractErr: unknown) {
          console.error(
            `[/api/extract-resume] stage=${stage} transport=${transport} ext=${ext || 'unknown'} bytes=${fileSize} status=422 error=${extractErr instanceof Error ? extractErr.message : 'Unknown extraction error'} durationMs=${Date.now() - startedAt}`
          );
          res.status(422).json({
            error:
              'We could not extract readable text from this resume. Please try another file or paste your resume content.',
            code: 'TEXT_EXTRACTION_FAILED',
          });
          return;
        }

        const cleaned = rawExtracted.replace(/\s+/g, ' ').trim();
        if (cleaned.length < 40) {
          console.warn(
            `[/api/extract-resume] stage=${stage} transport=${transport} ext=${ext || 'unknown'} bytes=${fileSize} status=422 reason=INSUFFICIENT_TEXT durationMs=${Date.now() - startedAt}`
          );
          res.status(422).json({
            error: isPdf
              ? 'We could not extract readable text from this resume. If it is a scanned PDF, please upload a text-based PDF, a DOCX file, or paste your resume content.'
              : 'We could not extract readable text from this resume. Please try another file or paste your resume content.',
            code: 'INSUFFICIENT_READABLE_TEXT',
          });
          return;
        }

        stage = 'response';
        const { sanitizedText, redactedItemsCount } = sanitizeResumeText(rawExtracted);
        const wordCount = sanitizedText
          .split(/\s+/)
          .filter((w) => w.length > 0).length;

        console.info(
          `[/api/extract-resume] stage=${stage} transport=${transport} ext=${ext || 'unknown'} bytes=${fileSize} words=${wordCount} status=200 durationMs=${Date.now() - startedAt}`
        );

        res.json({
          text: sanitizedText,
          fileName: safeFileName,
          fileSize,
          characterCount: sanitizedText.length,
          wordCount,
          redactedItemsCount,
        });
      } catch (err) {
        console.error(
          `[/api/extract-resume] stage=${stage} transport=${transport} status=500 error=${err instanceof Error ? err.message : 'Unknown error'} durationMs=${Date.now() - startedAt}`
        );
        res.status(500).json({
          error: 'Resume processing failed. Please try again.',
          code: 'UPLOAD_SERVER_ERROR',
        });
      }
    }
  );

  app.post(
    '/api/analyze',
    verifyMutationOrigin,
    requireAuthenticatedUser,
    express.json({ limit: '2mb' }),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = (req.body ?? {}) as {
          resumeText?: unknown;
          jobDescription?: unknown;
          jobTitle?: unknown;
          companyName?: unknown;
          fileName?: unknown;
          resumeSource?: unknown;
          priorRedactedCount?: unknown;
        };

        const rawResumeText =
          typeof body.resumeText === 'string' ? body.resumeText.trim() : '';
        const jobDescription =
          typeof body.jobDescription === 'string' ? body.jobDescription.trim() : '';
        const jobTitle =
          typeof body.jobTitle === 'string' ? body.jobTitle.trim().slice(0, 120) : '';
        const companyName =
          typeof body.companyName === 'string' ? body.companyName.trim().slice(0, 120) : '';
        const fileName =
          typeof body.fileName === 'string' && body.fileName.trim()
            ? body.fileName.trim().slice(0, 180)
            : 'Pasted Resume';
        const resumeSource: 'upload' | 'pasted' =
          body.resumeSource === 'upload' ? 'upload' : 'pasted';

        if (rawResumeText.length < 80) {
          res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_RESUME_TEXT',
              message:
                'Please provide a complete resume (at least 80 characters) by uploading a PDF/DOCX or pasting your resume text.',
            },
          });
          return;
        }

        if (rawResumeText.length > 40000) {
          res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_RESUME_TEXT',
              message:
                'Resume text is too long (maximum 40,000 characters). Please trim extra content and try again.',
            },
          });
          return;
        }

        if (jobDescription.length < 60) {
          res.status(400).json({
            success: false,
            error: {
              code: 'MISSING_JOB_DESCRIPTION',
              message:
                'Please paste a target job description (at least 60 characters) so we can evaluate compatibility.',
            },
          });
          return;
        }

        if (jobDescription.length > 25000) {
          res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_JOB_DESCRIPTION',
              message:
                'Job description is too long (maximum 25,000 characters). Please shorten it and try again.',
            },
          });
          return;
        }

        const { sanitizedText, redactedItemsCount } = sanitizeResumeText(rawResumeText);
        const priorRedacted =
          typeof body.priorRedactedCount === 'number' && Number.isFinite(body.priorRedactedCount)
            ? Math.max(0, body.priorRedactedCount)
            : 0;

        const report = await analyzeCareerMatch({
          resumeText: sanitizedText,
          jobDescription,
          jobTitle,
          companyName,
          fileName,
          resumeSource,
          redactedItemsCount: redactedItemsCount + priorRedacted,
        });

        const scopedReport = {
          ...report,
          ownerUserId: req.authUser?.id,
        };

        if (req.supabaseAccessToken && req.authUser?.id) {
          await saveUserAnalysisToSupabase(
            req.supabaseAccessToken,
            req.authUser.id,
            scopedReport
          );
        }

        res.json({
          success: true,
          data: scopedReport,
        });
      } catch (err) {
        if (err instanceof GeminiApiError) {
          console.error(
            `[/api/analyze] Failed status=${err.status} code=${err.code}`
          );
          res.status(err.status).json({
            success: false,
            error: {
              code: err.code,
              message: err.message,
            },
          });
          return;
        }
        console.error(
          `[/api/analyze] Unexpected server error status=500:`,
          err instanceof Error ? err.message : 'Unknown error'
        );
        res.status(500).json({
          success: false,
          error: {
            code: 'SERVER_ERROR',
            message: 'Failed to analyze resume due to an unexpected server error.',
          },
        });
      }
    }
  );

  // Supabase-backed Resume Analysis History Routes
  app.get(
    '/api/history',
    requireAuthenticatedUser,
    async (req: AuthenticatedRequest, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      if (!req.supabaseAccessToken || !req.authUser?.id) {
        res.status(401).json({
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Please sign in to view history.' },
        });
        return;
      }

      const result = await listUserAnalysesFromSupabase(
        req.supabaseAccessToken,
        req.authUser.id
      );
      res.json({
        success: true,
        data: result,
      });
    }
  );

  app.delete(
    '/api/history/:id',
    verifyMutationOrigin,
    requireAuthenticatedUser,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!req.supabaseAccessToken || !req.authUser?.id) {
        res.status(401).json({
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Please sign in first.' },
        });
        return;
      }

      const reportId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
      if (!reportId) {
        res.status(400).json({
          success: false,
          error: { code: 'INVALID_ID', message: 'Report ID is required.' },
        });
        return;
      }

      const result = await deleteUserAnalysisFromSupabase(
        req.supabaseAccessToken,
        req.authUser.id,
        reportId
      );
      res.json({ success: true, data: result });
    }
  );

  app.delete(
    '/api/history',
    verifyMutationOrigin,
    requireAuthenticatedUser,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!req.supabaseAccessToken || !req.authUser?.id) {
        res.status(401).json({
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Please sign in first.' },
        });
        return;
      }

      const result = await clearUserAnalysesFromSupabase(
        req.supabaseAccessToken,
        req.authUser.id
      );
      res.json({ success: true, data: result });
    }
  );

  // Ensure any unknown /api/* route returns JSON instead of HTML fallback
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `API endpoint not found: ${req.path}`,
      },
    });
  });

  // Always return JSON for API middleware/body-parser errors
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error: 'Your resume exceeds the 5 MB file size limit.',
          code: 'FILE_TOO_LARGE',
        });
        return;
      }
      res.status(400).json({
        error: `Upload error: ${err.message}`,
        code: 'UPLOAD_MIDDLEWARE_ERROR',
      });
      return;
    }
    const errObj = err as { type?: string; status?: number; statusCode?: number } | null;
    if (errObj?.type === 'entity.too.large' || errObj?.status === 413 || errObj?.statusCode === 413) {
      res.status(413).json({
        error: 'Your resume exceeds the 5 MB file size limit.',
        code: 'FILE_TOO_LARGE',
      });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_JSON',
          message: 'Invalid JSON request payload.',
        },
      });
      return;
    }
    if (req.path.startsWith('/api')) {
      console.error(
        `[${req.path}] API middleware error status=500:`,
        err instanceof Error ? err.message : 'Unknown error'
      );
      res.status(500).json({
        success: false,
        error: {
          code: 'SERVER_ERROR',
          message: 'Server processing failed. Please try again.',
        },
      });
      return;
    }
    next(err);
  });

  return app;
}
