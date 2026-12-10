import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  FileSearch,
  FileText,
  Layers,
  Target,
  UploadCloud,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { AppView } from './Navbar';
import { RevealOnScroll } from './MotionPrimitives';
import { SamplePreviewCard } from './SamplePreviewCard';

interface HomePageProps {
  onNavigate: (view: AppView) => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Upload Your Resume',
    description: 'Upload your PDF or DOCX resume, or paste your resume text directly.',
    icon: UploadCloud,
  },
  {
    number: '02',
    title: 'Add Your Target Job',
    description: 'Paste the job description for your desired internship or full-time role.',
    icon: ClipboardList,
  },
  {
    number: '03',
    title: 'Get AI Career Insights',
    description:
      'Receive resume analysis, skill matching, and improvement recommendations.',
    icon: BarChart3,
  },
];

const CORE_FEATURES = [
  {
    title: 'Resume Intelligence',
    description:
      'Structured scoring across clarity, technical skills, projects, keywords, and academic background with clear evidence.',
    icon: FileSearch,
    accentGradient: 'from-indigo-500/80 to-blue-500/80',
    iconSurface: 'from-indigo-50 to-blue-50 text-indigo-700 border-indigo-100',
  },
  {
    title: 'Job Compatibility Analysis',
    description:
      'Direct comparison against required and preferred qualifications in your target job description.',
    icon: Target,
    accentGradient: 'from-violet-500/80 to-indigo-500/80',
    iconSurface: 'from-violet-50 to-indigo-50 text-violet-700 border-violet-100',
  },
  {
    title: 'Smart Skill Gap Detection',
    description:
      'Separates verified matched skills from missing terms and role-specific skills worth prioritizing.',
    icon: Layers,
    accentGradient: 'from-blue-500/80 to-indigo-500/80',
    iconSurface: 'from-blue-50 to-indigo-50 text-blue-700 border-blue-100',
  },
  {
    title: 'AI Resume Improvement',
    description:
      'Actionable bullet rewrites, tailored professional summaries, and stronger action verbs grounded strictly in your real experience.',
    icon: FileText,
    accentGradient: 'from-indigo-500/80 to-violet-500/80',
    iconSurface: 'from-indigo-50 to-violet-50 text-indigo-700 border-indigo-100',
  },
];

export function HomePage({ onNavigate }: HomePageProps) {
  const scrollToHowItWorks = () => {
    const el = document.getElementById('how-it-works');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="overflow-x-hidden">
      {/* SECTION A: HERO (Flows seamlessly into shared AmbientBackdrop) */}
      <section className="relative">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Left Copy */}
            <RevealOnScroll className="lg:col-span-6">
              <p className="inline-block border-b border-indigo-200/90 pb-1 text-sm font-semibold tracking-wide text-indigo-700">
                Resume &amp; Job Compatibility Analysis
              </p>

              <h1
                className="mt-4 font-display font-bold tracking-tight text-slate-900 text-balance"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.45rem)', lineHeight: 1.09 }}
              >
                Your Resume. Your{' '}
                <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 bg-clip-text text-transparent">
                  Career.
                </span>{' '}
                Powered by{' '}
                <span className="bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 bg-clip-text text-transparent">
                  Intelligence.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Discover your resume strength, identify missing skills, and improve your job
                compatibility with intelligent AI-powered career analysis.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('analyze')}
                  className="group inline-flex items-center gap-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(79,70,229,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-700 hover:to-violet-700 hover:shadow-[0_14px_28px_-8px_rgba(79,70,229,0.65)] active:translate-y-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  <span>Analyze My Resume</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={scrollToHowItWorks}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300/90 bg-white/90 px-5 py-3 text-sm font-semibold text-slate-800 shadow-xs backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-white hover:text-indigo-700 hover:shadow-sm active:translate-y-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  Explore How It Works
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500">
                <span>Supports PDF &amp; DOCX</span>
                <span aria-hidden="true">·</span>
                <span>Privacy-First Contact Redaction</span>
                <span aria-hidden="true">·</span>
                <span>Instant Structured Report</span>
              </div>
            </RevealOnScroll>

            {/* Right Preview Card (Clearly Labeled Demonstration Data) */}
            <RevealOnScroll
              variant="mask"
              delayMs={90}
              className="lg:col-span-6 lg:[perspective:1200px]"
            >
              <SamplePreviewCard />
            </RevealOnScroll>
          </div>
        </div>
      </section>

      {/* SECTION B: HOW IT WORKS (Connected translucent surface over shared backdrop) */}
      <section
        id="how-it-works"
        className="relative border-t border-slate-200/70 bg-white/50 py-16 backdrop-blur-[1px] lg:py-24"
      >
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <RevealOnScroll className="max-w-2xl">
            <p className="text-sm font-semibold text-indigo-700">How It Works</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
              Three steps from resume upload to clear career insight
            </h2>
          </RevealOnScroll>

          <div className="relative mt-10 grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8">
            {/* Subtle connecting track on desktop */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-11 right-12 left-12 hidden h-px bg-gradient-to-r from-indigo-100 via-violet-200/80 to-blue-100 md:block"
            />

            {HOW_IT_WORKS_STEPS.map((step, index) => {
              const StepIcon = step.icon;
              return (
                <RevealOnScroll
                  key={step.number}
                  delayMs={index * 80}
                  className="h-full"
                >
                  <div className="group relative h-full rounded-2xl border border-slate-200/90 bg-white/90 p-6 backdrop-blur-xs shadow-[0_8px_24px_-16px_rgba(15,23,42,0.12)] transition-all duration-200 md:hover:-translate-y-1.5 hover:border-indigo-200 hover:shadow-[0_20px_36px_-18px_rgba(79,70,229,0.22)]">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-indigo-500/0 to-transparent transition-all duration-200 group-hover:via-indigo-500/60"
                    />

                    <div className="flex items-center justify-between gap-4">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-blue-50 text-indigo-700 shadow-xs transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105">
                        <StepIcon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <span className="font-mono text-2xl font-bold tracking-tight bg-gradient-to-br from-indigo-600 to-violet-500 bg-clip-text text-transparent tabular-nums opacity-85 transition-opacity duration-200 group-hover:opacity-100">
                        {step.number}
                      </span>
                    </div>

                    <h3 className="mt-5 font-display text-lg font-semibold text-slate-900">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {step.description}
                    </p>
                  </div>
                </RevealOnScroll>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION C: CORE FEATURES (STRICTLY 4 CARDS) */}
      <section className="relative border-t border-slate-200/70 bg-slate-50/45 py-16 lg:py-24">
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <RevealOnScroll className="max-w-2xl">
            <p className="text-sm font-semibold text-indigo-700">Core Capabilities</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
              Focused intelligence for students, graduates, and job seekers
            </h2>
          </RevealOnScroll>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {CORE_FEATURES.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <RevealOnScroll
                  key={feature.title}
                  variant="mask"
                  delayMs={index * 70}
                  className="h-full"
                >
                  <div className="group relative h-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white/92 p-6 backdrop-blur-xs shadow-[0_8px_24px_-16px_rgba(15,23,42,0.1)] transition-all duration-200 md:hover:-translate-y-1 hover:border-indigo-200 hover:shadow-[0_20px_38px_-18px_rgba(79,70,229,0.2)]">
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${feature.accentGradient} opacity-0 transition-opacity duration-200 group-hover:opacity-100`}
                    />

                    <div className="flex items-start gap-4">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${feature.iconSurface} shadow-xs transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-lg font-semibold text-slate-900">
                          {feature.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600">
                          {feature.description}
                        </p>
                      </div>
                    </div>
                  </div>
                </RevealOnScroll>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION D: CALL TO ACTION */}
      <section className="relative overflow-hidden bg-slate-950 py-16 lg:py-20">
        {/* Subtle Animated Purple & Blue Lighting + Grid Depth */}
        <div
          aria-hidden="true"
          className="home-cta-grid pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="home-cta-glow-animate pointer-events-none absolute -top-24 left-[12%] h-72 w-72 rounded-full bg-indigo-600/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="home-cta-glow-animate pointer-events-none absolute -bottom-24 right-[10%] h-80 w-80 rounded-full bg-violet-600/25 blur-3xl [animation-delay:3s]"
        />

        <RevealOnScroll className="relative mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl text-balance">
              Make Your Next Career Move With Confidence.
            </h2>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed tracking-wide text-slate-300 sm:text-base">
              Upload your resume and target job description to get an explainable,
              evidence-based compatibility report in seconds.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('analyze')}
            className="group inline-flex items-center gap-2.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-8px_rgba(99,102,241,0.6)] transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-400 hover:to-violet-400 hover:shadow-[0_16px_34px_-8px_rgba(129,140,248,0.65)] active:translate-y-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <BarChart3
              className="h-4 w-4 transition-transform duration-200 group-hover:scale-110"
              aria-hidden="true"
            />
            <span>Start Your Analysis</span>
          </button>
        </RevealOnScroll>
      </section>

      {/* SECTION E: FOOTER */}
      <footer className="border-t border-slate-200/90 bg-white/90 py-12 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandLogo size="footer" />
              <p className="font-display text-base font-bold tracking-tight text-slate-900">
                AI Career Intelligence
              </p>
            </div>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
              AI-powered resume readiness, job compatibility, and skill gap intelligence for
              students, graduates, and job seekers.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="transition-colors duration-150 hover:text-indigo-700 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('analyze')}
              className="transition-colors duration-150 hover:text-indigo-700 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            >
              Analyze Resume
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="transition-colors duration-150 hover:text-indigo-700 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            >
              Analysis History
            </button>
          </nav>
        </div>

        <div className="mx-auto mt-8 max-w-6xl border-t border-slate-100 px-4 pt-6 sm:px-6 lg:px-8">
          <p className="text-xs text-slate-500">
            &copy; {new Date().getFullYear()} AI Career Intelligence. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
