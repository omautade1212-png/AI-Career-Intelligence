import { AlertTriangle, CheckCircle2, Cpu, Sparkles } from 'lucide-react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { useRef } from 'react';
import { EASE_OUT_EXPO } from './MotionPrimitives';

interface SampleRingProps {
  score: number;
  gradientId: string;
  gradientColors: [string, string, string];
  glowClass: string;
  label: string;
  delay?: number;
}

function SampleScoreRing({
  score,
  gradientId,
  gradientColors,
  glowClass,
  label,
  delay = 0.12,
}: SampleRingProps) {
  const ringRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const isInView = useInView(ringRef, { once: false, amount: 0.25 });

  const size = 80;
  const strokeWidth = 7.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (score / 100) * circumference;

  const shouldFill = prefersReduced || isInView;

  return (
    <div
      ref={ringRef}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${score} out of 100`}
    >
      {/* Soft ambient accent behind ring */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-2 rounded-full blur-md ${glowClass}`}
      />

      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="relative -rotate-90 drop-shadow-[0_2px_6px_rgba(99,102,241,0.22)]"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={gradientColors[0]} />
            <stop offset="55%" stopColor={gradientColors[1]} />
            <stop offset="100%" stopColor={gradientColors[2]} />
          </linearGradient>
        </defs>

        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#ede9fe"
          strokeOpacity="0.8"
          strokeWidth={strokeWidth}
        />

        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: prefersReduced ? targetOffset : circumference }}
          animate={{ strokeDashoffset: shouldFill ? targetOffset : circumference }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: 0.95, delay, ease: EASE_OUT_EXPO }
          }
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-display text-xl font-bold tracking-tight text-slate-900 tabular-nums">
          {score}
        </span>
        <span className="mt-0.5 text-[10px] font-medium text-slate-500 tabular-nums">
          / 100
        </span>
      </div>
    </div>
  );
}

const MATCHED_SKILLS = ['TypeScript', 'React', 'Node.js', 'REST APIs', 'SQL'] as const;
const NOT_MENTIONED_SKILLS = ['Docker', 'Unit Testing (Jest)', 'CI/CD Pipelines'] as const;

export function SamplePreviewCard() {
  const prefersReduced = useReducedMotion();

  return (
    <div className="home-preview-float relative">
      {/* Ambient purple & blue lighting halo behind card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-3 rounded-3xl bg-gradient-to-br from-indigo-500/18 via-violet-500/14 to-blue-500/16 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-4 right-6 hidden h-28 w-28 rounded-full bg-violet-400/20 blur-2xl sm:block"
      />

      {/* Subtle layered 3D backplate depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3.5 -bottom-2.5 hidden h-full rounded-2xl border border-indigo-200/55 bg-gradient-to-br from-indigo-50/75 via-white/65 to-violet-50/75 shadow-sm sm:block"
      />

      {/* Main Glassmorphic Dashboard Card */}
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: false, amount: 0.15 }}
        transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
        className="relative overflow-hidden rounded-2xl border border-indigo-200/70 bg-gradient-to-br from-white/95 via-white/92 to-indigo-50/65 p-5 backdrop-blur-md shadow-[0_26px_60px_-18px_rgba(79,70,229,0.2),0_10px_24px_-12px_rgba(15,23,42,0.1)] ring-1 ring-inset ring-white/80 transition-all duration-300 sm:p-6 lg:hover:[transform:rotateY(-1.5deg)_rotateX(1deg)_translateY(-3px)] lg:hover:shadow-[0_32px_68px_-18px_rgba(79,70,229,0.25),0_14px_30px_-12px_rgba(15,23,42,0.12)]"
      >
        {/* Specular top hairline & faint inner sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/65 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-14 -right-14 h-36 w-36 rounded-full bg-gradient-to-br from-indigo-400/12 to-violet-400/10 blur-xl"
        />

        {/* Top Header Section */}
        <div className="relative border-b border-indigo-100/80 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-gradient-to-r from-indigo-50/95 to-violet-50/90 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 shadow-2xs">
              <Sparkles className="h-3 w-3 shrink-0 text-indigo-600" aria-hidden="true" />
              <span>Sample Demonstration Preview — Illustrative Data Only</span>
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/85 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-2xs tabular-nums">
              <Cpu className="h-3 w-3 shrink-0 text-violet-600" aria-hidden="true" />
              <span>AI Estimate Demo</span>
            </span>
          </div>

          <h2 className="mt-2.5 font-display text-base font-bold tracking-tight text-slate-900 sm:text-[17px]">
            Software Engineering Intern · Sample Report
          </h2>
        </div>

        {/* Floating Dual Score Cards */}
        <div className="relative mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT_EXPO }}
            className="flex items-center gap-3.5 rounded-xl border border-indigo-100/90 bg-white/90 p-3.5 shadow-[0_10px_24px_-14px_rgba(79,70,229,0.22),0_2px_6px_-2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-[0_16px_30px_-14px_rgba(79,70,229,0.26)] sm:p-4"
          >
            <SampleScoreRing
              score={84}
              gradientId="sample-ring-readiness"
              gradientColors={['#6366f1', '#4f46e5', '#7c3aed']}
              glowClass="bg-indigo-400/18"
              label="Sample Resume Readiness Score"
              delay={0.14}
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Resume Readiness
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">Strong Structure</p>
              <p className="mt-1 text-xs font-medium text-indigo-700/90 tabular-nums">
                Sample: 84 / 100
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 0.5, delay: 0.16, ease: EASE_OUT_EXPO }}
            className="flex items-center gap-3.5 rounded-xl border border-violet-100/90 bg-white/90 p-3.5 shadow-[0_10px_24px_-14px_rgba(124,58,237,0.22),0_2px_6px_-2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-[0_16px_30px_-14px_rgba(124,58,237,0.26)] sm:p-4"
          >
            <SampleScoreRing
              score={78}
              gradientId="sample-ring-match"
              gradientColors={['#8b5cf6', '#6366f1', '#3b82f6']}
              glowClass="bg-violet-400/18"
              label="Sample Job Compatibility Score"
              delay={0.22}
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Job Compatibility
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">Good Role Fit</p>
              <p className="mt-1 text-xs font-medium text-violet-700/90 tabular-nums">
                Sample: 78 / 100
              </p>
            </div>
          </motion.div>
        </div>

        {/* Skill Alignment Progress Section */}
        <div className="relative mt-5 space-y-3.5 rounded-xl border border-slate-100/90 bg-slate-50/75 p-4">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">
                Required Skills Alignment (Sample)
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                28 / 35
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/75 ring-1 ring-inset ring-slate-200/60">
              <motion.div
                initial={prefersReduced ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: false, amount: 0.25 }}
                transition={{ duration: 0.75, delay: 0.16, ease: EASE_OUT_EXPO }}
                className="h-full w-4/5 origin-left rounded-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-blue-500 shadow-[0_0_12px_rgba(79,70,229,0.4)]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">
                Project &amp; Experience Relevance (Sample)
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                20 / 25
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/75 ring-1 ring-inset ring-slate-200/60">
              <motion.div
                initial={prefersReduced ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: false, amount: 0.25 }}
                transition={{ duration: 0.75, delay: 0.26, ease: EASE_OUT_EXPO }}
                className="h-full w-4/5 origin-left rounded-full bg-gradient-to-r from-violet-600 via-purple-500 to-indigo-500 shadow-[0_0_12px_rgba(124,58,237,0.38)]"
              />
            </div>
          </div>
        </div>

        {/* Matched Skills & Not Mentioned Skills */}
        <div className="relative mt-5 grid grid-cols-1 gap-4 border-t border-indigo-100/75 pt-4 sm:grid-cols-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Matched Skills (Sample)</span>
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {MATCHED_SKILLS.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center rounded-md border border-emerald-200/90 bg-emerald-50/85 px-2 py-0.5 text-[11px] font-medium text-emerald-800 transition-colors duration-150 hover:bg-emerald-100/80"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Not Mentioned (Sample)</span>
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {NOT_MENTIONED_SKILLS.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center rounded-md border border-amber-200/90 bg-amber-50/85 px-2 py-0.5 text-[11px] font-medium text-amber-800 transition-colors duration-150 hover:bg-amber-100/80"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Disclaimer */}
        <p className="relative mt-4 border-t border-indigo-100/75 pt-3 text-[11px] leading-relaxed text-slate-500">
          Demonstration preview using sample metrics. Upload your resume to generate a real AI
          evaluation.
        </p>
      </motion.div>
    </div>
  );
}
