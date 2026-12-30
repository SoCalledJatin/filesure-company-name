import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldCheck,
} from 'lucide-react';
import type { CompanyStory, DataIssue, IssueSeverity } from '../pipeline/types';

interface DataHealthPanelProps {
  story: CompanyStory;
  highlightedIssueId: string | null;
  filter: FilterOption;
  onChangeFilter: (next: FilterOption) => void;
}

export type FilterOption = 'all' | IssueSeverity;

const SEVERITY_STYLE: Record<
  IssueSeverity,
  { badge: string; border: string; label: string }
> = {
  high: {
    badge:
      'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
    border:
      'border-rose-200 dark:border-rose-900/70',
    label: 'High',
  },
  medium: {
    badge:
      'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
    border:
      'border-amber-200 dark:border-amber-900/70',
    label: 'Medium',
  },
  info: {
    badge:
      'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
    border:
      'border-slate-200 dark:border-slate-800',
    label: 'Info',
  },
};

function SeverityIcon({ severity }: { severity: IssueSeverity }) {
  if (severity === 'high') {
    return (
      <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
    );
  }
  if (severity === 'medium') {
    return (
      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
    );
  }
  return <Info className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />;
}

export function DataHealthPanel({
  story,
  highlightedIssueId,
  filter = 'all',
  onChangeFilter,
}: DataHealthPanelProps) {
  const safeFilter: FilterOption =
    filter === 'all' || filter === 'high' || filter === 'medium' || filter === 'info'
      ? filter
      : 'all';

  const filteredIssues: DataIssue[] =
    safeFilter === 'all'
      ? story.issues
      : story.issues.filter((i) => i.severity === safeFilter);

  const tabs: Array<{ key: FilterOption; label: string; count: number }> = [
    { key: 'all', label: 'All', count: story.issueCounts.total },
    { key: 'high', label: 'High', count: story.issueCounts.high },
    { key: 'medium', label: 'Medium', count: story.issueCounts.medium },
    { key: 'info', label: 'Info', count: story.issueCounts.info },
  ];

  return (
    <section
      id="data-checks"
      className="section-anchor rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Transparency &amp; audit log
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white">
              Problems found &amp; how we handled them
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Every cleaning decision is documented here — no numbers or dates are ever
              silently altered.
            </p>
          </div>
        </div>

        {/* Filter pills */}
        <div
          role="tablist"
          aria-label="Filter data issues by severity"
          className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
        >
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={safeFilter === tab.key}
              onClick={() => onChangeFilter(tab.key)}
              className={`tabular-nums rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                safeFilter === tab.key
                  ? 'bg-teal-700 text-white shadow-xs dark:bg-teal-500 dark:text-slate-950'
                  : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>
      </div>

      {filteredIssues.length === 0 ? (
        <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            No {safeFilter === 'all' ? '' : `${safeFilter}-severity `}issues found.
          </span>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {filteredIssues.map((issue) => {
            const style = SEVERITY_STYLE[issue.severity];
            const isHighlighted = highlightedIssueId === issue.id;

            return (
              <article
                key={issue.id}
                id={`issue-${issue.id}`}
                className={`section-anchor rounded-xl border p-4 transition-all ${style.border} ${
                  isHighlighted
                    ? 'bg-teal-50/70 ring-2 ring-teal-500 dark:bg-teal-950/30 dark:ring-teal-400'
                    : 'bg-slate-50/40 dark:bg-slate-800/30'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <SeverityIcon severity={issue.severity} />
                    <h3 className="wrap-anywhere text-sm font-semibold text-slate-900 dark:text-white">
                      {issue.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {issue.financialYear && (
                      <span className="tabular-nums rounded bg-slate-200/80 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        FY {issue.financialYear}
                      </span>
                    )}
                    {issue.filingIds.slice(0, 4).map((fid) => (
                      <span
                        key={`${issue.id}-${fid}`}
                        className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {fid}
                      </span>
                    ))}
                    {issue.filingIds.length > 4 && (
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        +{issue.filingIds.length - 4} more
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}
                    >
                      {style.label}
                    </span>
                  </div>
                </div>

                <p className="wrap-anywhere mt-2 text-xs leading-5 text-slate-700 sm:text-sm dark:text-slate-300">
                  {issue.explanation}
                </p>

                <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-700/80 dark:bg-slate-900/70">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      How we handled it
                    </p>
                    <p className="wrap-anywhere mt-0.5 text-slate-700 dark:text-slate-200">
                      {issue.handling}
                    </p>
                  </div>

                  {(issue.rawValue || issue.handledValue) && (
                    <div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-700/80 dark:bg-slate-900/70">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Raw vs. handled
                      </p>
                      <p className="wrap-anywhere mt-0.5 text-slate-700 dark:text-slate-200">
                        {issue.rawValue && (
                          <span className="block">
                            <span className="text-slate-500 dark:text-slate-400">Raw: </span>
                            {issue.rawValue}
                          </span>
                        )}
                        {issue.handledValue && (
                          <span className="block">
                            <span className="text-slate-500 dark:text-slate-400">
                              Handled:{' '}
                            </span>
                            {issue.handledValue}
                          </span>
                        )}
                      </p>
                    </div>
                  )}
                </div>

                {issue.recommendedCheck && (
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <strong className="text-slate-700 dark:text-slate-300">
                      Suggested check:
                    </strong>{' '}
                    {issue.recommendedCheck}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
