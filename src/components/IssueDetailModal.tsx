import { useEffect } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  Info,
  X,
} from 'lucide-react';
import type { DataIssue, IssueSeverity } from '../pipeline/types';

interface IssueDetailModalProps {
  issue: DataIssue | null;
  onClose: () => void;
  onJumpToAuditLog: (issueId: string) => void;
}

const SEVERITY_BADGE: Record<IssueSeverity, { label: string; cls: string }> = {
  high: {
    label: 'High severity',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
  },
  medium: {
    label: 'Medium severity',
    cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
  },
  info: {
    label: 'Info',
    cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  },
};

function SeverityGlyph({ severity }: { severity: IssueSeverity }) {
  if (severity === 'high') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </span>
    );
  }
  if (severity === 'medium') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400">
      <Info className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}

/**
 * Compact popup showing a single data-quality issue right where the user clicked,
 * avoiding jarring jumps to the bottom of the page. Includes an optional link to
 * jump straight to the full Data checks audit log.
 */
export function IssueDetailModal({
  issue,
  onClose,
  onJumpToAuditLog,
}: IssueDetailModalProps) {
  useEffect(() => {
    if (!issue) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [issue, onClose]);

  if (!issue) return null;

  const badge = SEVERITY_BADGE[issue.severity];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6 dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <SeverityGlyph severity={issue.severity} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                  {badge.label}
                </span>
                {issue.financialYear && (
                  <span className="tabular-nums rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    FY {issue.financialYear}
                  </span>
                )}
                {issue.filingIds.slice(0, 4).map((fid) => (
                  <span
                    key={`modal-${issue.id}-${fid}`}
                    className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {fid}
                  </span>
                ))}
              </div>
              <h2
                id="issue-modal-title"
                className="wrap-anywhere mt-1.5 text-base font-semibold text-slate-900 dark:text-white"
              >
                {issue.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close issue details"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="mt-4 space-y-3 text-sm leading-6 text-slate-700 dark:text-slate-300">
          <p className="wrap-anywhere">{issue.explanation}</p>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700/80 dark:bg-slate-800/60">
            <p className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              How we handled it
            </p>
            <p className="wrap-anywhere mt-1 text-slate-800 dark:text-slate-200">
              {issue.handling}
            </p>
          </div>

          {(issue.rawValue || issue.handledValue) && (
            <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-700/80 dark:bg-slate-950/40">
              {issue.rawValue && (
                <p className="wrap-anywhere text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    Raw:{' '}
                  </span>
                  {issue.rawValue}
                </p>
              )}
              {issue.handledValue && (
                <p className="wrap-anywhere mt-1 text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    Handled:{' '}
                  </span>
                  {issue.handledValue}
                </p>
              )}
            </div>
          )}

          {issue.recommendedCheck && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <strong className="text-slate-700 dark:text-slate-300">
                Suggested check:
              </strong>{' '}
              {issue.recommendedCheck}
            </p>
          )}
        </div>

        {/* Footer actions */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onJumpToAuditLog(issue.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-teal-600 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-500 dark:hover:bg-teal-950/60 dark:hover:text-teal-200"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            View in full audit log
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
