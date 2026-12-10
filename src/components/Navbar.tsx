import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { AuthUser } from '../types/analysis';

export type AppView = 'home' | 'analyze' | 'results' | 'history' | 'login' | 'signup';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  authUser?: AuthUser | null;
  authLoading?: boolean;
  onLogout?: () => void;
}

function getUserInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Navbar({
  currentView,
  onNavigate,
  authUser = null,
  authLoading = false,
  onLogout,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (view: AppView) => {
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  const handleSignOutClick = () => {
    setMobileMenuOpen(false);
    onLogout?.();
  };

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 ${
      active
        ? 'text-indigo-700 border-indigo-600'
        : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandLogo size="header" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            AI Career Intelligence
          </span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          className="hidden md:flex items-center gap-5 lg:gap-7"
          aria-label="Primary Navigation"
        >
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={navLinkClass(currentView === 'home')}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleNav('analyze')}
            className={navLinkClass(currentView === 'analyze' || currentView === 'results')}
          >
            Analyze Resume
          </button>
          <button
            type="button"
            onClick={() => handleNav('history')}
            className={navLinkClass(currentView === 'history')}
          >
            Analysis History
          </button>
        </nav>

        {/* Zone 3: Auth Status + Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {!authLoading && !authUser && (
            <button
              type="button"
              onClick={() => handleNav('login')}
              className={`hidden sm:inline-flex items-center justify-center rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentView === 'login' || currentView === 'signup'
                  ? 'border-indigo-200 bg-indigo-50/70 text-indigo-700'
                  : 'border-slate-200/90 bg-white text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/40 hover:text-indigo-700'
              }`}
            >
              Sign In
            </button>
          )}

          {!authLoading && authUser && (
            <div className="hidden sm:flex items-center gap-2">
              <div
                title={authUser.email}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200/90 bg-slate-50/90 px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-[10px] font-bold text-white">
                  {getUserInitials(authUser.fullName)}
                </span>
                <span className="hidden max-w-[110px] truncate lg:inline">
                  {authUser.fullName}
                </span>
              </div>
              <button
                type="button"
                onClick={handleSignOutClick}
                aria-label="Sign out"
                title="Sign Out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">Sign Out</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => handleNav('analyze')}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Analyze My Resume
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-2" aria-label="Mobile Navigation">
            {!authLoading && authUser && (
              <div className="mb-1 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-xs font-bold text-white">
                    {getUserInitials(authUser.fullName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {authUser.fullName}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{authUser.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOutClick}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 shrink-0 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleNav('home')}
              className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                currentView === 'home'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleNav('analyze')}
              className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                currentView === 'analyze' || currentView === 'results'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              Analyze Resume
            </button>
            <button
              type="button"
              onClick={() => handleNav('history')}
              className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                currentView === 'history'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              Analysis History
            </button>

            {!authLoading && !authUser && (
              <button
                type="button"
                onClick={() => handleNav('login')}
                className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                  currentView === 'login' || currentView === 'signup'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => handleNav('analyze')}
              className="mt-2 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Analyze My Resume
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
