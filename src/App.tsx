import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { MotionConfig } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { Navbar, type AppView } from './components/Navbar';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { HomePage } from './components/HomePage';
import { AnalyzePage } from './components/AnalyzePage';
import { ResultsDashboard } from './components/ResultsDashboard';
import { HistoryPage } from './components/HistoryPage';
import { AuthPages } from './components/AuthPages';
import type { AuthUser, CareerAnalysisReport } from './types/analysis';
import {
  clearAnalysisHistory,
  deleteAnalysisReport,
  getAnalysisHistory,
  mergeAnalysisHistoryCache,
  saveAnalysisReport,
} from './utils/historyStorage';

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
};

const PROTECTED_VIEWS: ReadonlySet<AppView> = new Set(['analyze', 'results', 'history']);

function resolveApiUrl(endpoint: string): string {
  const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configuredBase) {
    return `${configuredBase.replace(/\/+$/, '')}${endpoint}`;
  }
  return endpoint;
}

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>('home');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [intendedView, setIntendedView] = useState<AppView | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [history, setHistory] = useState<CareerAnalysisReport[]>([]);
  const [activeReport, setActiveReport] = useState<CareerAnalysisReport | null>(null);
  const [useCssPageFallback, setUseCssPageFallback] = useState(false);

  const loadSyncedHistory = async (userId: string): Promise<CareerAnalysisReport[]> => {
    try {
      const res = await fetch(resolveApiUrl('/api/history'), {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        return getAnalysisHistory(userId);
      }
      const payload = (await res.json()) as {
        success?: boolean;
        data?: { available?: boolean; reports?: CareerAnalysisReport[] };
      };
      if (payload?.success && payload.data?.available && Array.isArray(payload.data.reports)) {
        return mergeAnalysisHistoryCache(payload.data.reports, userId);
      }
    } catch {
      // Fallback to local per-user history cache
    }
    return getAnalysisHistory(userId);
  };

  useEffect(() => {
    let cancelled = false;
    async function verifySession() {
      try {
        // Handle Supabase email confirmation / magic-link hash callback if present
        const rawHash = typeof window !== 'undefined' ? window.location.hash : '';
        if (rawHash && rawHash.includes('access_token=')) {
          const hashParams = new URLSearchParams(rawHash.replace(/^#/, ''));
          const accessToken = hashParams.get('access_token');
          const refreshToken = hashParams.get('refresh_token');

          if (typeof window !== 'undefined' && window.history?.replaceState) {
            window.history.replaceState(
              null,
              '',
              window.location.pathname + window.location.search
            );
          }

          if (accessToken) {
            const cbRes = await fetch(resolveApiUrl('/api/auth/supabase-session'), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
              },
              credentials: 'same-origin',
              body: JSON.stringify({ accessToken, refreshToken }),
            });
            const cbPayload = (await cbRes.json()) as {
              success?: boolean;
              data?: { user?: AuthUser };
            };
            if (!cancelled && cbRes.ok && cbPayload?.success && cbPayload.data?.user) {
              const verifiedUser = cbPayload.data.user;
              const synced = await loadSyncedHistory(verifiedUser.id);
              if (cancelled) return;
              setAuthUser(verifiedUser);
              setHistory(synced);
              setCurrentView('analyze');
              return;
            }
          }
        }

        const res = await fetch(resolveApiUrl('/api/auth/me?entry=1'), {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const payload = (await res.json()) as {
          success?: boolean;
          data?: { authenticated?: boolean; expired?: boolean; user?: AuthUser | null };
        };
        if (cancelled) return;
        const user = payload?.data?.authenticated ? payload.data.user ?? null : null;
        setAuthUser(user);
        if (user) {
          const synced = await loadSyncedHistory(user.id);
          if (!cancelled) {
            setHistory(synced);
          }
        } else {
          setHistory([]);
        }
        if (payload?.data?.expired) {
          setAuthNotice('Your previous session expired. Please sign in again.');
        }
      } catch {
        if (!cancelled) {
          setAuthUser(null);
          setHistory([]);
        }
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    }
    void verifySession();
    return () => {
      cancelled = true;
    };
  }, []);

  const transitionToView = (view: AppView, beforeStateCommit?: () => void) => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const doc = typeof document !== 'undefined' ? (document as ViewTransitionDocument) : null;

    if (doc && typeof doc.startViewTransition === 'function' && !prefersReduced) {
      setUseCssPageFallback(false);
      doc.startViewTransition(() => {
        flushSync(() => {
          beforeStateCommit?.();
          setCurrentView(view);
        });
        window.scrollTo({ top: 0, behavior: 'auto' });
      });
      return;
    }

    setUseCssPageFallback(!prefersReduced);
    beforeStateCommit?.();
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const navigateTo = (view: AppView) => {
    if (PROTECTED_VIEWS.has(view) && !authLoading && !authUser) {
      const target = view === 'results' ? 'analyze' : view;
      const notice =
        target === 'history'
          ? 'Please sign in to view your saved Analysis History.'
          : 'Please sign in to access Analyze Resume.';
      transitionToView('login', () => {
        setIntendedView(target);
        setAuthNotice(notice);
      });
      return;
    }

    if ((view === 'login' || view === 'signup') && authUser) {
      transitionToView('analyze');
      return;
    }

    if (view === currentView) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    transitionToView(view, () => {
      if (view !== 'login' && view !== 'signup') {
        setAuthNotice(null);
      }
    });
  };

  const handleAuthSuccess = (user: AuthUser) => {
    const nextView: AppView =
      intendedView && PROTECTED_VIEWS.has(intendedView) ? intendedView : 'analyze';
    const userHistory = getAnalysisHistory(user.id);
    transitionToView(nextView, () => {
      setAuthUser(user);
      setHistory(userHistory);
      setActiveReport(null);
      setIntendedView(null);
      setAuthNotice(null);
    });
    void loadSyncedHistory(user.id).then((synced) => {
      setHistory(synced);
    });
  };

  const handleLogout = async () => {
    try {
      await fetch(resolveApiUrl('/api/auth/logout'), {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
      });
    } catch {
      // Clear local session view even if logout request encounters a transient network error
    }
    transitionToView('home', () => {
      setAuthUser(null);
      setHistory([]);
      setActiveReport(null);
      setIntendedView(null);
      setAuthNotice(null);
    });
  };

  const handleSessionExpired = () => {
    transitionToView('login', () => {
      setAuthUser(null);
      setHistory([]);
      setActiveReport(null);
      setIntendedView('analyze');
      setAuthNotice('Your session has expired. Please sign in again.');
    });
  };

  const handleAnalysisComplete = (report: CareerAnalysisReport) => {
    const updatedHistory = saveAnalysisReport(report, authUser?.id);
    transitionToView('results', () => {
      setHistory(updatedHistory);
      setActiveReport(report);
    });
  };

  const handleOpenReport = (report: CareerAnalysisReport) => {
    transitionToView('results', () => {
      setActiveReport(report);
    });
  };

  const handleDeleteReport = (id: string) => {
    const updated = deleteAnalysisReport(id, authUser?.id);
    setHistory(updated);
    if (activeReport?.id === id) {
      setActiveReport(null);
    }
    void fetch(resolveApiUrl(`/api/history/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'same-origin',
    }).catch(() => {});
  };

  const handleClearHistory = () => {
    const updated = clearAnalysisHistory(authUser?.id);
    setHistory(updated);
    setActiveReport(null);
    void fetch(resolveApiUrl('/api/history'), {
      method: 'DELETE',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'same-origin',
    }).catch(() => {});
  };

  const isProtectedView = PROTECTED_VIEWS.has(currentView);
  const effectiveView: AppView =
    !authLoading && isProtectedView && !authUser ? 'login' : currentView;

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen flex flex-col text-slate-900">
        <AmbientBackdrop
          variant={
            effectiveView === 'home' || effectiveView === 'login' || effectiveView === 'signup'
              ? 'hero'
              : 'workspace'
          }
        />

        <div className="relative z-10 flex min-h-screen flex-col">
          <Navbar
            currentView={effectiveView}
            onNavigate={navigateTo}
            authUser={authUser}
            authLoading={authLoading}
            onLogout={handleLogout}
          />

          <div
            key={useCssPageFallback ? effectiveView : 'vt-stage'}
            className={`flex-1 flex flex-col app-page-stage ${useCssPageFallback ? 'app-page-enter' : ''}`}
          >
            {authLoading && isProtectedView ? (
              <div className="flex flex-1 items-center justify-center px-4 py-20">
                <div className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white/90 px-4 py-3 text-sm font-medium text-slate-600 shadow-xs">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" aria-hidden="true" />
                  <span>Verifying your session...</span>
                </div>
              </div>
            ) : (
              <>
                {effectiveView === 'home' && <HomePage onNavigate={navigateTo} />}

                {(effectiveView === 'login' || effectiveView === 'signup') && !authUser && (
                  <AuthPages
                    mode={effectiveView}
                    noticeMessage={authNotice}
                    onSwitchMode={(nextMode) => {
                      setAuthNotice(null);
                      transitionToView(nextMode);
                    }}
                    onAuthSuccess={handleAuthSuccess}
                  />
                )}

                {effectiveView === 'analyze' && authUser && (
                  <AnalyzePage
                    onAnalysisComplete={handleAnalysisComplete}
                    onAuthExpired={handleSessionExpired}
                  />
                )}

                {effectiveView === 'results' && authUser && activeReport && (
                  <ResultsDashboard
                    report={activeReport}
                    onAnalyzeAnother={() => navigateTo('analyze')}
                    onViewHistory={() => navigateTo('history')}
                  />
                )}

                {effectiveView === 'results' && authUser && !activeReport && (
                  <AnalyzePage
                    onAnalysisComplete={handleAnalysisComplete}
                    onAuthExpired={handleSessionExpired}
                  />
                )}

                {effectiveView === 'history' && authUser && (
                  <HistoryPage
                    history={history}
                    onOpenReport={handleOpenReport}
                    onDeleteReport={handleDeleteReport}
                    onClearHistory={handleClearHistory}
                    onStartNewAnalysis={() => navigateTo('analyze')}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
