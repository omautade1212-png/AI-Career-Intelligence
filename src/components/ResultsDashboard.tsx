import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Lightbulb,
  PlusCircle,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type { CareerAnalysisReport, ResumeKeyTip } from '../types/analysis';
import { CopyButton } from './CopyButton';
import { ScoreRing } from './ScoreRing';

interface ResultsDashboardProps {
  report: CareerAnalysisReport;
  onAnalyzeAnother: () => void;
  onViewHistory: () => void;
}

function getScoreDescriptor(score: number): string {
  if (score >= 85) return 'Strong Alignment';
  if (score >= 70) return 'Solid Foundation';
  if (score >= 50) return 'Moderate Fit';
  return 'Needs Targeted Updates';
}

export function ResultsDashboard({
  report,
  onAnalyzeAnother,
  onViewHistory,
}: ResultsDashboardProps) {
  const formattedDate = new Date(report.createdAt).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const allBulletsText = report.improvedContent.rewrittenBullets
    .map((b) => `• ${b.improvedBullet}`)
    .join('\n');

  const [expandedTipIds, setExpandedTipIds] = useState<number[]>(() => {
    const firstId = report.keyTips?.[0]?.id;
    return typeof firstId === 'number' ? [firstId] : [];
  });

  const toggleTip = (tipId: number) => {
    setExpandedTipIds((prev) =>
      prev.includes(tipId) ? prev.filter((id) => id !== tipId) : [...prev, tipId]
    );
  };

  const formatTipForCopy = (tip: ResumeKeyTip): string => {
    const lines = [
      `Tip ${tip.id}: ${tip.title} (${tip.priority} Priority)`,
      `What to Improve: ${tip.whatToImprove}`,
      `Why This Matters: ${tip.whyItMatters}`,
      `How to Improve:`,
      ...tip.howToImprove.map((step, i) => `${i + 1}. ${step}`),
    ];
    if (tip.example) {
      lines.push(`Example: ${tip.example}`);
    }
    return lines.join('\n');
  };

  const keyTips = report.keyTips ?? [];
  const presentKeywordCount = report.keywords.filter((k) => k.present).length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
            <button
              type="button"
              onClick={onViewHistory}
              className="inline-flex items-center gap-1 text-indigo-700 hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Analysis History</span>
            </button>
            <span aria-hidden="true">/</span>
            <span>{report.resumeFileName}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formattedDate}</span>
          </div>

          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {report.targetJobTitle}
            {report.companyName ? ` — ${report.companyName}` : ''}
          </h1>
        </div>

        <button
          type="button"
          onClick={onAnalyzeAnother}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          <span>Analyze Another Resume</span>
        </button>
      </div>

      {/* Transparent AI Estimate & Privacy Notice */}
      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-slate-900">AI-Generated Estimate:</strong>{' '}
            These scores and insights are AI-generated estimates designed to help you improve
            your resume. They are not official scores from any employer ATS and do not guarantee
            interview selection.
          </span>
        </div>
        {report.redactedItemsCount > 0 && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 shrink-0">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              {report.redactedItemsCount} contact item(s) redacted
            </span>
          </div>
        )}
      </div>

      {/* TOP SECTION: ANALYSIS OVERVIEW */}
      <section aria-labelledby="overview-heading" className="mt-8">
        <h2
          id="overview-heading"
          className="font-display text-lg font-semibold text-slate-900"
        >
          Analysis Overview
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Resume Readiness Score */}
          <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5">
            <ScoreRing
              score={report.resumeReadinessScore}
              size={84}
              strokeWidth={7}
              accentColor="indigo"
              label="Resume Readiness Score Estimate"
            />
            <div>
              <p className="text-xs font-medium text-slate-500">
                Resume Readiness (AI Estimate)
              </p>
              <p className="mt-1 font-display text-base font-semibold text-slate-900">
                {getScoreDescriptor(report.resumeReadinessScore)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Structure, skills &amp; clarity</p>
            </div>
          </div>

          {/* Card 2: Job Match Score */}
          <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5">
            <ScoreRing
              score={report.jobMatchScore}
              size={84}
              strokeWidth={7}
              accentColor="violet"
              label="Job Match Score Estimate"
            />
            <div>
              <p className="text-xs font-medium text-slate-500">
                Job Match Score (AI Estimate)
              </p>
              <p className="mt-1 font-display text-base font-semibold text-slate-900">
                {getScoreDescriptor(report.jobMatchScore)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Role qualification alignment</p>
            </div>
          </div>

          {/* Card 3: Matched Skills Count */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Matched Skills</p>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            </div>
            <div className="mt-3">
              <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {report.matchedSkills.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Verified in resume &amp; relevant to role
              </p>
            </div>
          </div>

          {/* Card 4: Missing Skills Count */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Not Mentioned Skills</p>
              <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </div>
            <div className="mt-3">
              <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {report.missingSkills.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Requested in JD, absent from resume
              </p>
            </div>
          </div>
        </div>

        {/* Executive Summary & Scoring Methodology Breakdown */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <p className="text-sm font-semibold text-slate-900">Evaluation Summary</p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
            {report.executiveSummary}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-8 border-t border-slate-200 pt-6 lg:grid-cols-2">
            {/* Resume Readiness Rubric Breakdown */}
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Resume Readiness Criteria
                </h3>
                <span className="font-mono text-xs font-semibold text-indigo-700 tabular-nums">
                  {report.resumeReadinessScore} / 100
                </span>
              </div>
              <div className="mt-3 divide-y divide-slate-100">
                {report.readinessBreakdown.map((item) => {
                  const pct = Math.round((item.score / item.maxPoints) * 100);
                  return (
                    <div key={item.category} className="py-3 first:pt-1 last:pb-0">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800">{item.category}</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                          {item.score} / {item.maxPoints}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {item.evidence}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Job Match Rubric Breakdown */}
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Job Match Criteria
                </h3>
                <span className="font-mono text-xs font-semibold text-violet-700 tabular-nums">
                  {report.jobMatchScore} / 100
                </span>
              </div>
              <div className="mt-3 divide-y divide-slate-100">
                {report.jobMatchBreakdown.map((item) => {
                  const pct = Math.round((item.score / item.maxPoints) * 100);
                  return (
                    <div key={item.category} className="py-3 first:pt-1 last:pb-0">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800">{item.category}</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                          {item.score} / {item.maxPoints}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-violet-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {item.evidence}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B: RESUME STRENGTHS */}
      <section aria-labelledby="strengths-heading" className="mt-10">
        <h2
          id="strengths-heading"
          className="font-display text-lg font-semibold text-slate-900"
        >
          Resume Strengths
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Verified strengths identified directly from your submitted resume content.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {report.strengths.map((strength, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <p className="text-sm leading-relaxed text-slate-800">{strength}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION C: SKILL MATCHING */}
      <section aria-labelledby="skills-heading" className="mt-10">
        <h2
          id="skills-heading"
          className="font-display text-lg font-semibold text-slate-900"
        >
          Skill Gap &amp; Alignment Analysis
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Skills compared directly against the target job description. Items not found are
          marked as absent from the resume rather than assumed lacking.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Matched Skills */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Matched Skills
                </h3>
              </div>
              <span className="font-mono text-xs font-medium text-emerald-700 tabular-nums">
                {report.matchedSkills.length} found
              </span>
            </div>

            {report.matchedSkills.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No direct skill matches were detected.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {report.matchedSkills.map((item) => (
                  <li key={item.skill} className="py-3 first:pt-1 last:pb-0">
                    <p className="text-sm font-semibold text-emerald-800">{item.skill}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {item.relevance}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Missing Skills */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Missing From Resume
                </h3>
              </div>
              <span className="font-mono text-xs font-medium text-amber-700 tabular-nums">
                {report.missingSkills.length} gaps
              </span>
            </div>

            {report.missingSkills.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No major required skills appear to be missing from your resume.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {report.missingSkills.map((item) => (
                  <li key={item.skill} className="py-3 first:pt-1 last:pb-0">
                    <p className="text-sm font-semibold text-amber-900">{item.skill}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {item.relevance}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Recommended Skills */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-600" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Recommended to Develop
                </h3>
              </div>
              <span className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                {report.recommendedSkills.length} items
              </span>
            </div>

            {report.recommendedSkills.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No additional role-specific skill priorities identified.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {report.recommendedSkills.map((item) => (
                  <li key={item.skill} className="py-3 first:pt-1 last:pb-0">
                    <p className="text-sm font-semibold text-blue-800">{item.skill}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {item.relevance}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* SECTION D: KEYWORD ANALYSIS */}
      <section aria-labelledby="keywords-heading" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="keywords-heading"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Job Description Keyword Analysis
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Important terms extracted from the job posting and whether they appear in your
              resume.
            </p>
          </div>
          <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
            {presentKeywordCount} of {report.keywords.length} keywords present
          </span>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold text-slate-700"
                  >
                    Keyword
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold text-slate-700"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-xs font-semibold text-slate-700"
                  >
                    Context &amp; Note
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {report.keywords.map((kw) => (
                  <tr key={kw.keyword} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {kw.keyword}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {kw.present ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Present</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Not Mentioned</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs leading-relaxed text-slate-600">
                      {kw.context}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION E: AI IMPROVEMENT SUGGESTIONS */}
      <section aria-labelledby="suggestions-heading" className="mt-10">
        <h2
          id="suggestions-heading"
          className="font-display text-lg font-semibold text-slate-900"
        >
          AI Improvement Suggestions
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Targeted recommendations for structure, clarity, keyword integration, and role
          relevance.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {report.improvementSuggestions.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-indigo-700">
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.area}</span>
                </span>
                <span
                  className={`font-semibold ${
                    item.priority === 'High'
                      ? 'text-rose-700'
                      : item.priority === 'Medium'
                        ? 'text-amber-700'
                        : 'text-slate-600'
                  }`}
                >
                  {item.priority} Priority
                </span>
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {item.recommendation}
              </p>
            </div>
          ))}
        </div>

        {/* SUBSECTION: KEY TIPS TO STRENGTHEN YOUR RESUME */}
        {keyTips.length > 0 && (
          <div className="mt-8 border-t border-slate-200 pt-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                  <Lightbulb className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 sm:text-lg">
                    Key Tips to Strengthen Your Resume
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Get personalized, actionable tips to make your resume stronger and more
                    relevant to your target job.
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-medium text-slate-500 tabular-nums shrink-0">
                {keyTips.length} personalized tips
              </span>
            </div>

            <div className="mt-5 space-y-3">
              {keyTips.map((tip) => {
                const isExpanded = expandedTipIds.includes(tip.id);
                const formattedNumber = String(tip.id).padStart(2, '0');
                return (
                  <div
                    key={tip.id}
                    className={`rounded-xl border transition-colors ${
                      isExpanded
                        ? 'border-indigo-200 bg-white'
                        : 'border-slate-200 bg-white hover:border-indigo-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 px-5 py-4">
                      <button
                        type="button"
                        onClick={() => toggleTip(tip.id)}
                        aria-expanded={isExpanded}
                        aria-controls={`key-tip-panel-${tip.id}`}
                        className="flex min-w-0 flex-1 items-center gap-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 font-mono text-xs font-semibold text-indigo-700 tabular-nums">
                          {formattedNumber}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                            <span className="font-display text-sm font-semibold text-slate-900 sm:text-base">
                              {tip.title}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                tip.priority === 'High'
                                  ? 'text-rose-700'
                                  : tip.priority === 'Medium'
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {tip.priority} Priority
                            </span>
                          </div>
                          {!isExpanded && (
                            <p className="mt-1 truncate text-xs text-slate-500">
                              {tip.whatToImprove}
                            </p>
                          )}
                        </div>
                      </button>

                      <div
                        className="flex items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <CopyButton
                          text={formatTipForCopy(tip)}
                          label="Copy Tip"
                        />
                        <button
                          type="button"
                          onClick={() => toggleTip(tip.id)}
                          aria-label={isExpanded ? `Collapse tip ${tip.id}` : `Expand tip ${tip.id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div
                        id={`key-tip-panel-${tip.id}`}
                        className="border-t border-slate-100 px-5 py-4 space-y-4"
                      >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <div>
                            <p className="text-xs font-semibold text-indigo-700">
                              What You Should Improve
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-slate-700">
                              {tip.whatToImprove}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs font-semibold text-violet-700">
                              Why This Matters
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-slate-700">
                              {tip.whyItMatters}
                            </p>
                          </div>
                        </div>

                        <div className="border-t border-slate-100 pt-3">
                          <p className="text-xs font-semibold text-slate-900">
                            How to Improve It
                          </p>
                          <ol className="mt-2 space-y-1.5 pl-4 text-sm leading-relaxed text-slate-700 list-decimal">
                            {tip.howToImprove.map((step, stepIdx) => (
                              <li key={stepIdx}>{step}</li>
                            ))}
                          </ol>
                        </div>

                        {tip.example && (
                          <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-3.5">
                            <p className="text-xs font-semibold text-indigo-800">
                              Example Based on Your Resume
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-slate-800">
                              {tip.example}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* SECTION F: IMPROVED RESUME CONTENT */}
      <section aria-labelledby="improved-content-heading" className="mt-10">
        <h2
          id="improved-content-heading"
          className="font-display text-lg font-semibold text-slate-900"
        >
          Improved Resume Content
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Suggested phrasings grounded strictly in the qualifications and projects present in
          your resume. Review and customize any placeholders before adding them to your
          document.
        </p>

        <div className="mt-4 space-y-6">
          {/* Improved Professional Summary */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Suggested Professional Summary
                </h3>
                <p className="text-xs text-slate-500">
                  Tailored to {report.targetJobTitle} using your verified background
                </p>
              </div>
              <CopyButton
                text={report.improvedContent.professionalSummary}
                label="Copy Summary"
              />
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-800">
              {report.improvedContent.professionalSummary}
            </p>
          </div>

          {/* Suggested Rewritten Bullet Points */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Suggested Rewritten Bullet Points
                </h3>
                <p className="text-xs text-slate-500">
                  Action-oriented phrasing based on your existing projects and experience
                </p>
              </div>
              {allBulletsText && (
                <CopyButton text={allBulletsText} label="Copy All Bullets" />
              )}
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {report.improvedContent.rewrittenBullets.map((bullet, idx) => (
                <div key={idx} className="py-4 first:pt-1 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-indigo-700">
                        {bullet.context}
                      </p>
                      <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-900">
                        &bull; {bullet.improvedBullet}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                        Why it helps: {bullet.rationale}
                      </p>
                    </div>
                    <CopyButton text={bullet.improvedBullet} label="Copy" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recommended Action Verbs */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
              <BookOpen className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Recommended Action Verbs
              </h3>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-3">
              {report.improvedContent.actionVerbs.map((group) => (
                <div
                  key={group.category}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">{group.category}</p>
                    <CopyButton text={group.verbs.join(', ')} label="Copy" />
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                    {group.verbs.join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION G: NEW ANALYSIS */}
      <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row">
        <div>
          <p className="font-display text-base font-semibold text-slate-900">
            Want to test another role or updated resume draft?
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            This report has been saved automatically in your local browser Analysis History.
          </p>
        </div>
        <button
          type="button"
          onClick={onAnalyzeAnother}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Analyze Another Resume</span>
        </button>
      </div>
    </main>
  );
}
