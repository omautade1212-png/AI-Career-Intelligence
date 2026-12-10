import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BrandLogo } from './BrandLogo';
import { EASE_OUT_EXPO } from './MotionPrimitives';
import type { ApiErrorResponse, ApiSuccessResponse, AuthUser } from '../types/analysis';

export type AuthMode = 'login' | 'signup';

interface AuthPagesProps {
  mode: AuthMode;
  noticeMessage?: string | null;
  onSwitchMode: (mode: AuthMode) => void;
  onAuthSuccess: (user: AuthUser) => void;
}

function resolveApiUrl(endpoint: string): string {
  const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configuredBase) {
    return `${configuredBase.replace(/\/+$/, '')}${endpoint}`;
  }
  return endpoint;
}

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

function validatePassword(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters and include at least one letter and one number.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must be at least 8 characters and include at least one letter and one number.';
  }
  return null;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-300/90 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-200 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:shadow-[0_4px_16px_-6px_rgba(79,70,229,0.18)] disabled:bg-slate-50 disabled:text-slate-500';

const PASSWORD_INPUT_CLASS =
  'w-full rounded-lg border border-slate-300/90 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-200 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:shadow-[0_4px_16px_-6px_rgba(79,70,229,0.18)] disabled:bg-slate-50 disabled:text-slate-500';

export function AuthPages({
  mode,
  noticeMessage,
  onSwitchMode,
  onAuthSuccess,
}: AuthPagesProps) {
  const prefersReduced = useReducedMotion();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showRecoveryPanel, setShowRecoveryPanel] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(null);

  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoverySubmitting, setRecoverySubmitting] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);

  const switchAuthMode = (nextMode: AuthMode) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setPendingConfirmationEmail(null);
    setShowRecoveryPanel(false);
    setRecoveryError(null);
    setRecoverySuccess(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    onSwitchMode(nextMode);
  };

  const handleRecoverySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (recoverySubmitting) return;

    setRecoveryError(null);
    setRecoverySuccess(null);

    const trimmed = recoveryEmail.trim();
    if (!isValidEmail(trimmed)) {
      setRecoveryError('Please enter a valid email address.');
      return;
    }

    setRecoverySubmitting(true);
    try {
      const response = await fetch(resolveApiUrl('/api/auth/forgot-password'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ email: trimmed }),
      });

      const raw = await response.text();
      let parsed: ApiSuccessResponse<{ message?: string }> | ApiErrorResponse | null = null;
      try {
        parsed = raw
          ? (JSON.parse(raw) as ApiSuccessResponse<{ message?: string }> | ApiErrorResponse)
          : null;
      } catch {
        parsed = null;
      }

      if (!response.ok || !parsed || parsed.success === false) {
        setRecoveryError(
          (parsed && parsed.success === false && parsed.error?.message) ||
            'Unable to send password reset email right now. Please try again.'
        );
        return;
      }

      setRecoverySuccess(
        parsed.data?.message ||
          'If an account exists for that email address, a password reset link has been sent.'
      );
    } catch {
      setRecoveryError('Unable to send password reset email right now. Please try again.');
    } finally {
      setRecoverySubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting || successMessage) return;

    setErrorMessage(null);

    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (mode === 'login') {
      if (!trimmedEmail || !password) {
        setErrorMessage('Please complete all required fields.');
        return;
      }
      if (!isValidEmail(trimmedEmail)) {
        setErrorMessage('Please enter a valid email address.');
        return;
      }
    } else {
      if (!trimmedName || !trimmedEmail || !password || !confirmPassword) {
        setErrorMessage('Please complete all required fields.');
        return;
      }
      if (trimmedName.length < 2) {
        setErrorMessage('Please enter your full name (at least 2 characters).');
        return;
      }
      if (!isValidEmail(trimmedEmail)) {
        setErrorMessage('Please enter a valid email address.');
        return;
      }
      const passwordIssue = validatePassword(password);
      if (passwordIssue) {
        setErrorMessage(passwordIssue);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.');
        return;
      }
      if (!acceptTerms) {
        setErrorMessage('Please accept the Terms and Conditions to create your account.');
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const bodyPayload =
        mode === 'login'
          ? {
              email: trimmedEmail,
              password,
              rememberMe,
            }
          : {
              fullName: trimmedName,
              email: trimmedEmail,
              password,
              confirmPassword,
              acceptTerms,
            };

      const response = await fetch(resolveApiUrl(endpoint), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify(bodyPayload),
      });

      const raw = await response.text();
      let parsed:
        | ApiSuccessResponse<{
            user: AuthUser;
            needsEmailConfirmation?: boolean;
            message?: string;
          }>
        | ApiErrorResponse
        | null = null;
      try {
        parsed = raw
          ? (JSON.parse(raw) as
              | ApiSuccessResponse<{
                  user: AuthUser;
                  needsEmailConfirmation?: boolean;
                  message?: string;
                }>
              | ApiErrorResponse)
          : null;
      } catch {
        parsed = null;
      }

      if (!response.ok || !parsed || parsed.success === false) {
        const message =
          parsed && parsed.success === false && parsed.error?.message
            ? parsed.error.message
            : response.status >= 500
              ? 'Unable to complete your request right now. Please try again.'
              : mode === 'login'
                ? 'Invalid email address or password.'
                : 'Unable to complete your request right now. Please try again.';
        setErrorMessage(message);
        return;
      }

      if (parsed.data?.needsEmailConfirmation) {
        setPendingConfirmationEmail(trimmedEmail);
        setSuccessMessage(
          parsed.data.message ||
            'Your account has been created. Please verify your email address to complete registration.'
        );
        return;
      }

      const authenticatedUser = parsed.data?.user;
      if (!authenticatedUser || !authenticatedUser.id) {
        setErrorMessage('Unable to complete your request right now. Please try again.');
        return;
      }

      setSuccessMessage(
        mode === 'login'
          ? 'Welcome back!'
          : 'Your account has been created successfully.'
      );

      window.setTimeout(() => {
        onAuthSuccess(authenticatedUser);
      }, prefersReduced ? 50 : 450);
    } catch {
      setErrorMessage('Unable to complete your request right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
        {/* LEFT SIDE: Official Brand Lockup & Minimal SaaS Value Context */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
          className="lg:col-span-6"
        >
          {/* Official Brand Header (Mobile & Desktop Top Lockup) */}
          <div className="flex items-center gap-3.5">
            <BrandLogo size="header" />
            <div className="min-w-0">
              <p className="font-display text-lg font-bold tracking-tight text-slate-900">
                AI Career Intelligence
              </p>
              <p className="text-xs font-medium text-indigo-700">
                Your Resume. Your Career. Powered by Intelligence.
              </p>
            </div>
          </div>

          {/* Desktop Editorial Context */}
          <div className="mt-7 hidden lg:block">
            <h1
              className="font-display font-bold tracking-tight text-slate-900 text-balance"
              style={{ fontSize: 'clamp(1.9rem, 3vw, 2.55rem)', lineHeight: 1.14 }}
            >
              {mode === 'login' ? (
                <>
                  Intelligent Career{' '}
                  <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 bg-clip-text text-transparent">
                    Workspace
                  </span>{' '}
                  Built for Clarity.
                </>
              ) : (
                <>
                  Build a Stronger{' '}
                  <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 bg-clip-text text-transparent">
                    Career
                  </span>{' '}
                  With Structured AI Insight.
                </>
              )}
            </h1>

            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600">
              Evaluate resume readiness, uncover role-specific skill gaps, and access your
              private analysis history in a clean, focused environment.
            </p>

            <div className="mt-8 space-y-3.5 border-t border-slate-200/80 pt-6">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50/90 text-indigo-600">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Privacy-First Contact Redaction
                  </p>
                  <p className="text-xs leading-relaxed text-slate-500">
                    Emails, phone numbers, and street addresses are minimized automatically before
                    AI analysis.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet-100 bg-violet-50/90 text-violet-600">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Secure Cloud Account Sync
                  </p>
                  <p className="text-xs leading-relaxed text-slate-500">
                    Your account credentials, sign-in records, and saved career intelligence
                    reports are securely persisted per user.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* RIGHT SIDE: Clean White Authentication Card */}
        <motion.div
          key={mode}
          initial={prefersReduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
          className="lg:col-span-6"
        >
          <div className="relative mx-auto w-full max-w-md rounded-2xl border border-slate-200/90 bg-white/95 p-6 backdrop-blur-md shadow-[0_24px_60px_-20px_rgba(15,23,42,0.12),0_8px_24px_-12px_rgba(79,70,229,0.12)] sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent"
            />

            {showRecoveryPanel ? (
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Password Recovery
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                  Enter your account email address to receive a password reset link.
                </p>

                {recoveryError && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                    <span>{recoveryError}</span>
                  </div>
                )}

                {recoverySuccess && (
                  <div
                    role="status"
                    className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-emerald-800"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>{recoverySuccess}</span>
                  </div>
                )}

                <form onSubmit={handleRecoverySubmit} noValidate className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="recovery-email"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Email Address
                    </label>
                    <div className="relative mt-1.5">
                      <Mail
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="recovery-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={recoveryEmail}
                        onChange={(e) => {
                          setRecoveryEmail(e.target.value);
                          setRecoveryError(null);
                        }}
                        disabled={recoverySubmitting}
                        placeholder="Enter your email address."
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={recoverySubmitting}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(79,70,229,0.5)] transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-75 cursor-pointer"
                  >
                    {recoverySubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Sending Reset Link...</span>
                      </>
                    ) : (
                      <span>Send Reset Link</span>
                    )}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => {
                    setShowRecoveryPanel(false);
                    setRecoveryError(null);
                    setRecoverySuccess(null);
                  }}
                  className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <>
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                    {mode === 'login' ? 'Welcome Back' : 'Create Your Account'}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                    {mode === 'login'
                      ? 'Sign in to continue your career journey with AI-powered insights.'
                      : 'Start building a stronger career with intelligent resume analysis.'}
                  </p>
                </div>

                {/* Protected Route / Session Notice */}
                <AnimatePresence>
                  {noticeMessage && !errorMessage && !successMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2 }}
                      className="mt-4 flex items-start gap-2.5 rounded-lg border border-indigo-200/80 bg-indigo-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-indigo-800"
                    >
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                      <span>{noticeMessage}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Validation / Auth Error Feedback */}
                <AnimatePresence>
                  {errorMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2 }}
                      role="alert"
                      className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                        aria-hidden="true"
                      />
                      <span>{errorMessage}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Success Confirmation Feedback */}
                <AnimatePresence>
                  {successMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2 }}
                      role="status"
                      className="mt-4 space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-emerald-800"
                    >
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                        <span>{successMessage}</span>
                      </div>
                      {pendingConfirmationEmail && (
                        <div className="pl-6">
                          <button
                            type="button"
                            onClick={() => switchAuthMode('login')}
                            className="font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-800 cursor-pointer"
                          >
                            Continue to Sign In
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
                  {mode === 'signup' && (
                    <div>
                      <label
                        htmlFor="auth-full-name"
                        className="block text-sm font-medium text-slate-800"
                      >
                        Full Name
                      </label>
                      <div className="relative mt-1.5">
                        <User
                          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-full-name"
                          type="text"
                          autoComplete="name"
                          required
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            setErrorMessage(null);
                          }}
                          disabled={isSubmitting || Boolean(successMessage)}
                          placeholder="Enter your full name."
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Email Address
                    </label>
                    <div className="relative mt-1.5">
                      <Mail
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setErrorMessage(null);
                        }}
                        disabled={isSubmitting || Boolean(successMessage)}
                        placeholder="Enter your email address."
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        required
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setErrorMessage(null);
                        }}
                        disabled={isSubmitting || Boolean(successMessage)}
                        placeholder={
                          mode === 'login' ? 'Enter your password.' : 'Create a password.'
                        }
                        className={PASSWORD_INPUT_CLASS}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {mode === 'signup' && (
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        At least 8 characters, including a letter and a number.
                      </p>
                    )}
                  </div>

                  {mode === 'signup' && (
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-sm font-medium text-slate-800"
                      >
                        Confirm Password
                      </label>
                      <div className="relative mt-1.5">
                        <Lock
                          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            setErrorMessage(null);
                          }}
                          disabled={isSubmitting || Boolean(successMessage)}
                          placeholder="Confirm your password."
                          className={PASSWORD_INPUT_CLASS}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={
                            showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                          }
                          className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {mode === 'login' ? (
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          disabled={isSubmitting || Boolean(successMessage)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>Remember Me</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          setErrorMessage(null);
                          setRecoveryEmail(email.trim());
                          setRecoveryError(null);
                          setRecoverySuccess(null);
                          setShowRecoveryPanel(true);
                        }}
                        className="text-xs font-semibold text-indigo-600 transition-colors hover:text-indigo-700 hover:underline underline-offset-4 cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                  ) : (
                    <div className="pt-0.5">
                      <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600 select-none">
                        <input
                          type="checkbox"
                          checked={acceptTerms}
                          onChange={(e) => {
                            setAcceptTerms(e.target.checked);
                            setErrorMessage(null);
                          }}
                          disabled={isSubmitting || Boolean(successMessage)}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>
                          I agree to the{' '}
                          <span className="font-semibold text-slate-800">
                            Terms and Conditions
                          </span>{' '}
                          (resume contact details are redacted before AI analysis, and account
                          sign-ins and saved reports are stored securely).
                        </span>
                      </label>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting || Boolean(successMessage)}
                    className="group inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(79,70,229,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-700 hover:to-violet-700 hover:shadow-[0_14px_28px_-8px_rgba(79,70,229,0.65)] active:translate-y-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-75 disabled:shadow-none cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>
                          {mode === 'login' ? 'Signing In...' : 'Creating Account...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-600">
                  {mode === 'login' ? (
                    <>
                      Don&apos;t have an account?{' '}
                      <button
                        type="button"
                        onClick={() => switchAuthMode('signup')}
                        className="font-semibold text-indigo-600 transition-colors hover:text-indigo-700 hover:underline underline-offset-4 cursor-pointer"
                      >
                        Create Account
                      </button>
                    </>
                  ) : (
                    <>
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => switchAuthMode('login')}
                        className="font-semibold text-indigo-600 transition-colors hover:text-indigo-700 hover:underline underline-offset-4 cursor-pointer"
                      >
                        Sign In
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </main>
  );
}
