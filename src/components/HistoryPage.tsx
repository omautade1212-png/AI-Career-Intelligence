import { useState } from 'react';
import {
  ArrowRight,
  Clock,
  FileText,
  FolderOpen,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { EASE_OUT_EXPO, RevealOnScroll } from './MotionPrimitives';
import type { CareerAnalysisReport } from '../types/analysis';

interface HistoryPageProps {
  history: CareerAnalysisReport[];
  onOpenReport: (report: CareerAnalysisReport) => void;
  onDeleteReport: (id: string) => void;
  onClearHistory: () => void;
  onStartNewAnalysis: () => void;
}

export function HistoryPage({
  history,
  onOpenReport,
  onDeleteReport,
  onClearHistory,
  onStartNewAnalysis,
}: HistoryPageProps) {
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const handleConfirmClear = () => {
    onClearHistory();
    setConfirmClearOpen(false);
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      <RevealOnScroll className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
            Analysis History
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Saved report summaries stored locally in your browser. Original uploaded resume
            files are never stored.
          </p>
        </div>

        {history.length > 0 && (
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/90 bg-white/90 px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 active:translate-y-0 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Analysis History</span>
            </button>
            <button
              type="button"
              onClick={onStartNewAnalysis}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_20px_-8px_rgba(79,70,229,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-700 hover:to-violet-700 hover:shadow-[0_12px_24px_-8px_rgba(79,70,229,0.6)] active:translate-y-0 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <span>New Analysis</span>
            </button>
          </div>
        )}
      </RevealOnScroll>

      {/* Inline Clear Confirmation Dialog */}
      <AnimatePresence>
        {confirmClearOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-history-title"
            className="mt-6 flex flex-col justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50/95 p-5 shadow-xs backdrop-blur-xs sm:flex-row sm:items-center"
          >
            <div>
              <h2
                id="clear-history-title"
                className="font-display text-sm font-semibold text-rose-900"
              >
                Clear all saved analysis reports?
              </h2>
              <p className="mt-1 text-xs text-rose-800">
                This will permanently remove all {history.length} saved report(s) from this
                browser.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClear}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                Confirm Clear All
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Empty State */}
      {history.length === 0 ? (
        <RevealOnScroll variant="mask" delayMs={70} className="mt-10">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white/90 px-6 py-16 text-center backdrop-blur-sm shadow-[0_16px_38px_-18px_rgba(15,23,42,0.12)]">
            <div className="flex h-13 w-13 items-center justify-center rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-blue-50 text-indigo-600 shadow-xs">
              <Clock className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
              No saved analyses yet
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
              Once you analyze a resume against a target job description, your career
              intelligence report will appear here for quick reference.
            </p>
            <button
              type="button"
              onClick={onStartNewAnalysis}
              className="group mt-6 inline-flex items-center gap-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(79,70,229,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-700 hover:to-violet-700 hover:shadow-[0_14px_28px_-8px_rgba(79,70,229,0.65)] active:translate-y-0 active:scale-[0.99] cursor-pointer whitespace-nowrap min-h-[44px]"
            >
              <span>Analyze Your First Resume</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>
          </div>
        </RevealOnScroll>
      ) : (
        <RevealOnScroll variant="mask" delayMs={80} className="mt-6">
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 backdrop-blur-sm shadow-[0_14px_34px_-18px_rgba(15,23,42,0.12)]">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200/80 text-left text-sm">
                <thead className="bg-slate-50/90">
                  <tr>
                    <th
                      scope="col"
                      className="px-5 py-3.5 text-xs font-semibold text-slate-700"
                    >
                      Target Role &amp; Resume
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3.5 text-xs font-semibold text-slate-700"
                    >
                      Analysis Date
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3.5 text-right text-xs font-semibold text-slate-700"
                    >
                      Readiness Score
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3.5 text-right text-xs font-semibold text-slate-700"
                    >
                      Job Match Score
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3.5 text-right text-xs font-semibold text-slate-700"
                    >
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white/70">
                  {history.map((item, idx) => {
                    const dateLabel = new Date(item.createdAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    });
                    const readinessWidth = Math.max(0, Math.min(100, item.resumeReadinessScore));
                    const matchWidth = Math.max(0, Math.min(100, item.jobMatchScore));

                    return (
                      <motion.tr
                        key={item.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.32,
                          delay: Math.min(idx * 0.045, 0.25),
                          ease: EASE_OUT_EXPO,
                        }}
                        className="group transition-colors duration-150 hover:bg-indigo-50/35"
                      >
                        <td className="px-5 py-4">
                          <p className="font-display text-sm font-semibold text-slate-900">
                            {item.targetJobTitle}
                            {item.companyName ? ` · ${item.companyName}` : ''}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate max-w-xs">{item.resumeFileName}</span>
                          </p>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {dateLabel}
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <div className="inline-flex flex-col items-end">
                            <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums">
                              {item.resumeReadinessScore} / 100
                            </span>
                            <div
                              aria-hidden="true"
                              className="mt-1.5 h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"
                            >
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{
                                  duration: 0.55,
                                  delay: 0.1 + Math.min(idx * 0.04, 0.2),
                                  ease: EASE_OUT_EXPO,
                                }}
                                style={{ width: `${readinessWidth}%` }}
                                className="h-full origin-left rounded-full bg-gradient-to-r from-indigo-600 to-blue-500"
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <div className="inline-flex flex-col items-end">
                            <span className="font-mono text-sm font-semibold text-violet-700 tabular-nums">
                              {item.jobMatchScore} / 100
                            </span>
                            <div
                              aria-hidden="true"
                              className="mt-1.5 h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"
                            >
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{
                                  duration: 0.55,
                                  delay: 0.15 + Math.min(idx * 0.04, 0.2),
                                  ease: EASE_OUT_EXPO,
                                }}
                                style={{ width: `${matchWidth}%` }}
                                className="h-full origin-left rounded-full bg-gradient-to-r from-violet-600 to-indigo-500"
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenReport(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-700 hover:shadow-xs active:translate-y-0 active:scale-95 cursor-pointer"
                            >
                              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Open</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteReport(item.id)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 active:translate-y-0 active:scale-95 cursor-pointer"
                              aria-label={`Delete analysis for ${item.targetJobTitle}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </RevealOnScroll>
      )}
    </main>
  );
}
