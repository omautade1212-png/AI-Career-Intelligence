import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { CareerAnalysisReport } from '../types/analysis.ts';

export interface PublicAuthUser {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
}

export interface SupabaseSyncStatus {
  synced: boolean;
  tablesMissing?: boolean;
}

export type EntryEventType = 'sign_up' | 'sign_in' | 'website_entry';

export class SupabaseServiceError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface NormalizedSupabaseConfig {
  url: string;
  host: string;
  publishableKey: string;
}

const KNOWN_STRIPPED_SERVICE_PREFIXES = [
  '/rest/v1',
  '/auth/v1',
  '/storage/v1',
  '/realtime/v1',
  '/functions/v1',
  '/graphql/v1',
];

function stripQuotesAndWhitespace(value: string | undefined): string {
  if (!value) return '';
  let cleaned = value.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function isPlaceholderValue(value: string): boolean {
  const upper = value.toUpperCase();
  return (
    !value ||
    upper === 'UNDEFINED' ||
    upper === 'NULL' ||
    upper.startsWith('MY_') ||
    upper.startsWith('YOUR_')
  );
}

export function normalizeSupabaseProjectUrl(rawUrl: string | undefined, projectId?: string): string {
  const cleanedUrl = stripQuotesAndWhitespace(rawUrl);
  const cleanedProjectId = stripQuotesAndWhitespace(projectId);

  let candidate = cleanedUrl;
  if (!candidate || isPlaceholderValue(candidate)) {
    if (cleanedProjectId && /^[a-z0-9-]+$/i.test(cleanedProjectId)) {
      candidate = `https://${cleanedProjectId}.supabase.co`;
    } else {
      throw new SupabaseServiceError(
        500,
        'SUPABASE_NOT_CONFIGURED',
        'Supabase Project URL is not configured on the server.'
      );
    }
  }

  if (!/^https?:\/\//i.test(candidate)) {
    if (/^[a-z0-9-]+\.supabase\.co(\/.*)?$/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      throw new SupabaseServiceError(
        500,
        'INVALID_SUPABASE_URL',
        'Supabase Project URL is malformed. Expected format: https://<project-ref>.supabase.co'
      );
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new SupabaseServiceError(
      500,
      'INVALID_SUPABASE_URL',
      'Supabase Project URL could not be parsed. Expected format: https://<project-ref>.supabase.co'
    );
  }

  const isLocalHost =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '[::1]';

  if (parsed.protocol !== 'https:' && !(isLocalHost && parsed.protocol === 'http:')) {
    throw new SupabaseServiceError(
      500,
      'INVALID_SUPABASE_URL',
      'Supabase Project URL must use HTTPS.'
    );
  }

  if (parsed.pathname && parsed.pathname !== '/') {
    const lowerPath = parsed.pathname.toLowerCase();
    const matchedPrefix = KNOWN_STRIPPED_SERVICE_PREFIXES.find(
      (prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`)
    );
    if (matchedPrefix) {
      console.warn(
        `[supabase] Stripped service subpath (${parsed.pathname}) from configured SUPABASE_URL; using base origin ${parsed.origin}`
      );
    } else {
      console.warn(
        `[supabase] Stripped unexpected path (${parsed.pathname}) from configured SUPABASE_URL; using base origin ${parsed.origin}`
      );
    }
  }

  return parsed.origin;
}

function getSupabaseConfig(): NormalizedSupabaseConfig {
  const rawUrl =
    process.env.SUPABASE_URL ??
    process.env.VITE_SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL;
  const projectId = process.env.SUPABASE_PROJECT_ID;
  const rawKey = stripQuotesAndWhitespace(
    process.env.SUPABASE_PUBLISHABLE_KEY ??
      process.env.SUPABASE_ANON_KEY ??
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
      process.env.VITE_SUPABASE_ANON_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  const url = normalizeSupabaseProjectUrl(rawUrl, projectId);
  if (isPlaceholderValue(rawKey)) {
    throw new SupabaseServiceError(
      500,
      'SUPABASE_NOT_CONFIGURED',
      'Supabase API key is not configured on the server.'
    );
  }

  const host = new URL(url).host;
  return { url, host, publishableKey: rawKey };
}

export function getSupabaseDiagnostics(): {
  configured: boolean;
  host: string | null;
  authEndpoint: string | null;
  keyPresent: boolean;
  error?: string;
} {
  try {
    const cfg = getSupabaseConfig();
    return {
      configured: true,
      host: cfg.host,
      authEndpoint: `${cfg.url}/auth/v1`,
      keyPresent: Boolean(cfg.publishableKey),
    };
  } catch (err) {
    return {
      configured: false,
      host: null,
      authEndpoint: null,
      keyPresent: false,
      error: err instanceof Error ? err.message : 'Not configured',
    };
  }
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseDiagnostics().configured;
}

// Single reusable anonymous Supabase client for stateless server-side auth calls
let cachedAnonClient: SupabaseClient | null = null;
let cachedAnonSignature = '';

export function getSupabaseAuthClient(): SupabaseClient {
  const { url, publishableKey } = getSupabaseConfig();
  const signature = `${url}|${publishableKey.length}`;
  if (!cachedAnonClient || cachedAnonSignature !== signature) {
    cachedAnonClient = createClient(url, publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: 'implicit',
      },
    });
    cachedAnonSignature = signature;
  }
  return cachedAnonClient;
}

function getSupabaseAdminClient(): SupabaseClient | null {
  const serviceKey = stripQuotesAndWhitespace(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (isPlaceholderValue(serviceKey)) {
    return null;
  }
  const { url } = getSupabaseConfig();
  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function createAuthedSupabaseClient(accessToken: string): SupabaseClient {
  const { url, publishableKey } = getSupabaseConfig();
  return createClient(url, publishableKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmailFormat(email: string): boolean {
  if (email.length < 5 || email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters and include at least one letter and one number.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must be at least 8 characters and include at least one letter and one number.';
  }
  return null;
}

function mapSupabaseUser(user: User, fallbackFullName?: string): PublicAuthUser {
  const metadataName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name.trim()
      : '';
  const email = (user.email || '').trim().toLowerCase();
  const emailFallback = email.includes('@') ? email.split('@')[0] : 'User';
  const fullName = metadataName || fallbackFullName?.trim() || emailFallback;

  return {
    id: user.id,
    fullName,
    email,
    createdAt: user.created_at || new Date().toISOString(),
  };
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    Boolean(error.message && error.message.includes('schema cache'))
  );
}

function mapSupabaseAuthError(
  error: { message?: string; status?: number; code?: string },
  flow: 'signup' | 'login' | 'reset'
): SupabaseServiceError {
  const msg = error.message || '';
  const msgLower = msg.toLowerCase();
  const status = error.status ?? 0;

  if (
    msgLower.includes('invalid path specified in request url') ||
    (status === 404 && !msgLower.includes('user'))
  ) {
    console.error('[supabase] Auth endpoint path error:', msg);
    return new SupabaseServiceError(
      500,
      'INVALID_AUTH_ENDPOINT',
      'Authentication endpoint could not be reached due to an invalid Supabase URL path configuration.'
    );
  }

  if (
    msgLower.includes('invalid api key') ||
    msgLower.includes('no api key') ||
    error.code === 'UNAUTHORIZED_INVALID_API_KEY_TYPE' ||
    error.code === 'invalid_api_key'
  ) {
    console.error('[supabase] API key rejected by Supabase gateway');
    return new SupabaseServiceError(
      500,
      'INVALID_API_KEY',
      'Supabase rejected the configured API key. Please verify your project URL and publishable key belong to the same project.'
    );
  }

  if (
    msgLower.includes('fetch failed') ||
    msgLower.includes('enotfound') ||
    msgLower.includes('econnrefused') ||
    msgLower.includes('etimedout') ||
    msgLower.includes('network')
  ) {
    console.error('[supabase] Network error contacting Supabase:', msg);
    return new SupabaseServiceError(
      500,
      'SUPABASE_NETWORK_ERROR',
      'Unable to reach the authentication service right now. Please try again in a moment.'
    );
  }

  if (
    error.code === 'over_email_send_rate_limit' ||
    msgLower.includes('email rate limit')
  ) {
    console.warn('[supabase] Email send rate limit reached on project');
    return new SupabaseServiceError(
      429,
      'EMAIL_RATE_LIMIT_EXCEEDED',
      'Supabase confirmation email limit (2 emails/hour on default SMTP) was reached. Turn off "Confirm email" in Supabase Dashboard → Authentication → Providers → Email (or set up Custom SMTP), or wait for the hourly reset.'
    );
  }

  if (status === 429 || msgLower.includes('rate limit') || msgLower.includes('too many requests')) {
    return new SupabaseServiceError(
      429,
      'RATE_LIMITED',
      'Too many attempts. Please wait a few minutes and try again.'
    );
  }

  if (flow === 'signup') {
    if (
      msgLower.includes('already registered') ||
      msgLower.includes('already exists') ||
      error.code === 'user_already_exists'
    ) {
      return new SupabaseServiceError(
        409,
        'EMAIL_ALREADY_EXISTS',
        'An account with this email address already exists.'
      );
    }
    if (msgLower.includes('password')) {
      return new SupabaseServiceError(400, 'WEAK_PASSWORD', msg);
    }
    return new SupabaseServiceError(
      status >= 400 && status < 500 ? status : 400,
      'SUPABASE_SIGNUP_ERROR',
      msg || 'Unable to create your account right now.'
    );
  }

  if (flow === 'login') {
    if (msgLower.includes('email not confirmed')) {
      return new SupabaseServiceError(
        401,
        'EMAIL_NOT_CONFIRMED',
        'Please verify your email address using the confirmation link sent to your inbox before signing in.'
      );
    }
    if (
      msgLower.includes('invalid login credentials') ||
      msgLower.includes('invalid credentials') ||
      error.code === 'invalid_credentials'
    ) {
      return new SupabaseServiceError(
        401,
        'INVALID_CREDENTIALS',
        'Invalid email address or password.'
      );
    }
    if (status >= 500) {
      return new SupabaseServiceError(
        500,
        'SUPABASE_SERVICE_ERROR',
        'Authentication service is temporarily unavailable. Please try again.'
      );
    }
    return new SupabaseServiceError(
      status >= 400 && status < 500 && status !== 403 ? status : 401,
      'SUPABASE_LOGIN_ERROR',
      msg || 'Unable to sign in right now. Please try again.'
    );
  }

  return new SupabaseServiceError(
    status >= 400 && status < 500 ? status : 400,
    'RESET_PASSWORD_ERROR',
    msg || 'Unable to send password reset email right now.'
  );
}

function sanitizeUserAgent(userAgent: string | undefined): string | null {
  if (!userAgent || typeof userAgent !== 'string') return null;
  const trimmed = userAgent.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 300);
}

export async function recordUserEntryInSupabase(
  accessToken: string,
  user: PublicAuthUser,
  eventType: EntryEventType,
  userAgent?: string
): Promise<SupabaseSyncStatus> {
  if (!accessToken || !user.id) {
    return { synced: false };
  }

  try {
    const authed = createAuthedSupabaseClient(accessToken);
    const nowIso = new Date().toISOString();

    const { data: existingProfile, error: selectError } = await authed
      .from('profiles')
      .select('id, sign_in_count, created_at')
      .eq('id', user.id)
      .maybeSingle();

    if (selectError) {
      if (isMissingTableError(selectError)) {
        console.warn(
          '[supabase] Table public.profiles not found yet. Run supabase/schema.sql in Supabase SQL Editor to enable profile & entry tracking.'
        );
        return { synced: false, tablesMissing: true };
      }
      console.warn('[supabase] Failed reading profile (check RLS policies):', selectError.message);
      return { synced: false };
    }

    const currentCount =
      existingProfile && typeof existingProfile.sign_in_count === 'number'
        ? existingProfile.sign_in_count
        : 0;
    const nextCount = existingProfile ? currentCount + 1 : 1;

    const { error: upsertError } = await authed.from('profiles').upsert(
      {
        id: user.id,
        full_name: user.fullName,
        email: user.email,
        sign_in_count: nextCount,
        last_sign_in_at: nowIso,
        created_at:
          (existingProfile?.created_at as string | undefined) ||
          user.createdAt ||
          nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'id' }
    );

    if (upsertError) {
      if (isMissingTableError(upsertError)) {
        console.warn(
          '[supabase] Table public.profiles not found yet. Run supabase/schema.sql in Supabase SQL Editor.'
        );
        return { synced: false, tablesMissing: true };
      }
      console.warn('[supabase] Failed upserting profile:', upsertError.message);
      return { synced: false };
    }

    const { error: insertEventError } = await authed.from('user_sign_ins').insert({
      user_id: user.id,
      full_name: user.fullName,
      email: user.email,
      event_type: eventType,
      user_agent: sanitizeUserAgent(userAgent),
      entered_at: nowIso,
    });

    if (insertEventError) {
      if (isMissingTableError(insertEventError)) {
        console.warn(
          '[supabase] Table public.user_sign_ins not found yet. Run supabase/schema.sql in Supabase SQL Editor.'
        );
        return { synced: false, tablesMissing: true };
      }
      console.warn('[supabase] Failed inserting user_sign_ins:', insertEventError.message);
      return { synced: false };
    }

    return { synced: true, tablesMissing: false };
  } catch (err) {
    console.warn(
      '[supabase] Non-fatal error recording user entry:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    return { synced: false };
  }
}

export async function signUpWithSupabase(input: {
  fullName: string;
  email: string;
  password: string;
  emailRedirectTo?: string;
  userAgent?: string;
}): Promise<{
  user: PublicAuthUser;
  accessToken: string | null;
  refreshToken: string | null;
  expiresAtMs: number | null;
  needsEmailConfirmation: boolean;
  syncStatus: SupabaseSyncStatus;
}> {
  const fullName = input.fullName.trim().replace(/\s+/g, ' ');
  const email = normalizeEmail(input.email);

  if (fullName.length < 2 || fullName.length > 100) {
    throw new SupabaseServiceError(
      400,
      'INVALID_FULL_NAME',
      'Please enter your full name (2 to 100 characters).'
    );
  }
  if (!isValidEmailFormat(email)) {
    throw new SupabaseServiceError(
      400,
      'INVALID_EMAIL',
      'Please enter a valid email address.'
    );
  }
  const passwordIssue = validatePasswordStrength(input.password);
  if (passwordIssue) {
    throw new SupabaseServiceError(400, 'WEAK_PASSWORD', passwordIssue);
  }

  const supabase = getSupabaseAuthClient();
  let data: Awaited<ReturnType<typeof supabase.auth.signUp>>['data'];
  let error: Awaited<ReturnType<typeof supabase.auth.signUp>>['error'];

  try {
    const res = await supabase.auth.signUp({
      email,
      password: input.password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: input.emailRedirectTo,
      },
    });
    data = res.data;
    error = res.error;
  } catch (networkErr) {
    throw mapSupabaseAuthError(
      { message: networkErr instanceof Error ? networkErr.message : 'Network error' },
      'signup'
    );
  }

  if (error) {
    const isEmailRateLimit =
      error.code === 'over_email_send_rate_limit' ||
      (error.message || '').toLowerCase().includes('email rate limit');

    if (isEmailRateLimit) {
      const adminClient = getSupabaseAdminClient();
      if (adminClient) {
        const { data: createdData, error: createErr } =
          await adminClient.auth.admin.createUser({
            email,
            password: input.password,
            email_confirm: true,
            user_metadata: { full_name: fullName },
          });

        if (createErr) {
          throw mapSupabaseAuthError(createErr, 'signup');
        }
        if (createdData.user) {
          const signedIn = await signInWithSupabase({
            email,
            password: input.password,
            userAgent: input.userAgent,
          });
          return {
            ...signedIn,
            needsEmailConfirmation: false,
          };
        }
      }
    }

    throw mapSupabaseAuthError(error, 'signup');
  }

  if (!data.user) {
    throw new SupabaseServiceError(
      500,
      'SUPABASE_SIGNUP_ERROR',
      'Unable to complete registration. Please try again.'
    );
  }

  if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new SupabaseServiceError(
      409,
      'EMAIL_ALREADY_EXISTS',
      'An account with this email address already exists.'
    );
  }

  const mappedUser = mapSupabaseUser(data.user, fullName);
  const session = data.session;

  if (!session) {
    return {
      user: mappedUser,
      accessToken: null,
      refreshToken: null,
      expiresAtMs: null,
      needsEmailConfirmation: true,
      syncStatus: { synced: false },
    };
  }

  const syncStatus = await recordUserEntryInSupabase(
    session.access_token,
    mappedUser,
    'sign_up',
    input.userAgent
  );

  return {
    user: mappedUser,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAtMs: session.expires_at ? session.expires_at * 1000 : Date.now() + 3600 * 1000,
    needsEmailConfirmation: false,
    syncStatus,
  };
}

export async function signInWithSupabase(input: {
  email: string;
  password: string;
  userAgent?: string;
}): Promise<{
  user: PublicAuthUser;
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number;
  syncStatus: SupabaseSyncStatus;
}> {
  const email = normalizeEmail(input.email);
  if (!isValidEmailFormat(email) || !input.password) {
    throw new SupabaseServiceError(
      400,
      'INVALID_CREDENTIALS',
      'Please enter a valid email address and password.'
    );
  }

  const supabase = getSupabaseAuthClient();
  let data: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>['data'];
  let error: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>['error'];

  try {
    const res = await supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });
    data = res.data;
    error = res.error;
  } catch (networkErr) {
    throw mapSupabaseAuthError(
      { message: networkErr instanceof Error ? networkErr.message : 'Network error' },
      'login'
    );
  }

  if (error) {
    throw mapSupabaseAuthError(error, 'login');
  }

  if (!data.user || !data.session) {
    throw new SupabaseServiceError(
      401,
      'INVALID_CREDENTIALS',
      'Invalid email address or password.'
    );
  }

  const mappedUser = mapSupabaseUser(data.user);
  const syncStatus = await recordUserEntryInSupabase(
    data.session.access_token,
    mappedUser,
    'sign_in',
    input.userAgent
  );

  return {
    user: mappedUser,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAtMs: data.session.expires_at
      ? data.session.expires_at * 1000
      : Date.now() + 3600 * 1000,
    syncStatus,
  };
}

export async function verifyAccessTokenWithSupabase(input: {
  accessToken: string;
  refreshToken?: string | null;
  recordEntry?: boolean;
  userAgent?: string;
}): Promise<{
  user: PublicAuthUser;
  accessToken: string;
  refreshToken: string | null;
  expiresAtMs: number;
  refreshed: boolean;
  syncStatus?: SupabaseSyncStatus;
} | null> {
  const anon = getSupabaseAuthClient();
  let activeAccessToken = input.accessToken;
  let activeRefreshToken = input.refreshToken || null;
  let expiresAtMs = Date.now() + 3600 * 1000;
  let refreshed = false;

  const { data: userData, error: userError } = await anon.auth.getUser(activeAccessToken);
  let resolvedUser: User | null = userData.user ?? null;

  if (userError || !resolvedUser) {
    if (!activeRefreshToken) {
      return null;
    }

    const { data: refreshData, error: refreshError } = await anon.auth.refreshSession({
      refresh_token: activeRefreshToken,
    });

    if (refreshError || !refreshData.session || !refreshData.user) {
      return null;
    }

    resolvedUser = refreshData.user;
    activeAccessToken = refreshData.session.access_token;
    activeRefreshToken = refreshData.session.refresh_token;
    expiresAtMs = refreshData.session.expires_at
      ? refreshData.session.expires_at * 1000
      : Date.now() + 3600 * 1000;
    refreshed = true;
  }

  const mappedUser = mapSupabaseUser(resolvedUser);
  let syncStatus: SupabaseSyncStatus | undefined;

  if (input.recordEntry) {
    syncStatus = await recordUserEntryInSupabase(
      activeAccessToken,
      mappedUser,
      'website_entry',
      input.userAgent
    );
  }

  return {
    user: mappedUser,
    accessToken: activeAccessToken,
    refreshToken: activeRefreshToken,
    expiresAtMs,
    refreshed,
    syncStatus,
  };
}

export async function requestPasswordResetInSupabase(
  email: string,
  redirectTo?: string
): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!isValidEmailFormat(normalized)) {
    throw new SupabaseServiceError(
      400,
      'INVALID_EMAIL',
      'Please enter a valid email address.'
    );
  }

  const supabase = getSupabaseAuthClient();
  const { error } = await supabase.auth.resetPasswordForEmail(normalized, {
    redirectTo,
  });

  if (error) {
    throw mapSupabaseAuthError(error, 'reset');
  }
}

export async function signOutFromSupabase(accessToken: string | undefined): Promise<void> {
  if (!accessToken) return;
  try {
    const authed = createAuthedSupabaseClient(accessToken);
    await authed.auth.signOut({ scope: 'local' });
  } catch {
    // Non-fatal during logout cleanup
  }
}

export async function listUserAnalysesFromSupabase(
  accessToken: string,
  userId: string
): Promise<{ available: boolean; reports: CareerAnalysisReport[] }> {
  try {
    const authed = createAuthedSupabaseClient(accessToken);
    const { data, error } = await authed
      .from('resume_analyses')
      .select('report_data')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(25);

    if (error) {
      if (isMissingTableError(error)) {
        return { available: false, reports: [] };
      }
      console.warn('[supabase] Failed listing resume_analyses:', error.message);
      return { available: false, reports: [] };
    }

    const reports = (data || [])
      .map((row) => (row as { report_data?: CareerAnalysisReport }).report_data)
      .filter((item): item is CareerAnalysisReport =>
        Boolean(item && typeof item.id === 'string' && typeof item.createdAt === 'string')
      );

    return { available: true, reports };
  } catch {
    return { available: false, reports: [] };
  }
}

export async function saveUserAnalysisToSupabase(
  accessToken: string,
  userId: string,
  report: CareerAnalysisReport
): Promise<{ saved: boolean; tablesMissing?: boolean }> {
  try {
    const authed = createAuthedSupabaseClient(accessToken);
    const { error } = await authed.from('resume_analyses').upsert(
      {
        id: report.id,
        user_id: userId,
        resume_file_name: report.resumeFileName,
        resume_source: report.resumeSource,
        target_job_title: report.targetJobTitle,
        company_name: report.companyName || '',
        resume_readiness_score: Math.round(report.resumeReadinessScore),
        job_match_score: Math.round(report.jobMatchScore),
        report_data: { ...report, ownerUserId: userId },
        created_at: report.createdAt || new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (error) {
      if (isMissingTableError(error)) {
        return { saved: false, tablesMissing: true };
      }
      console.warn('[supabase] Failed saving resume analysis:', error.message);
      return { saved: false };
    }

    return { saved: true };
  } catch {
    return { saved: false };
  }
}

export async function deleteUserAnalysisFromSupabase(
  accessToken: string,
  userId: string,
  reportId: string
): Promise<{ deleted: boolean }> {
  try {
    const authed = createAuthedSupabaseClient(accessToken);
    const { error } = await authed
      .from('resume_analyses')
      .delete()
      .eq('id', reportId)
      .eq('user_id', userId);

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[supabase] Failed deleting resume analysis:', error.message);
      }
      return { deleted: false };
    }
    return { deleted: true };
  } catch {
    return { deleted: false };
  }
}

export async function clearUserAnalysesFromSupabase(
  accessToken: string,
  userId: string
): Promise<{ cleared: boolean }> {
  try {
    const authed = createAuthedSupabaseClient(accessToken);
    const { error } = await authed
      .from('resume_analyses')
      .delete()
      .eq('user_id', userId);

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[supabase] Failed clearing resume analyses:', error.message);
      }
      return { cleared: false };
    }
    return { cleared: true };
  } catch {
    return { cleared: false };
  }
}
