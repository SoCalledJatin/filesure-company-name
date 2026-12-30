import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  ChevronDown,
  Eye,
  EyeOff,
} from 'lucide-react';
import type {
  CompanyStory,
  TimelineBadgeTone,
  TimelineEvent,
} from '../pipeline/types';

interface YearByYearTimelineProps {
  story: CompanyStory;
  onSelectIssue: (issueId: string) => void;
}

const PAGE_SIZE = 25;

const BADGE_CLASSES: Record<TimelineBadgeTone, string> = {
  neutral:
    'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  info:
    'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  warning:
    'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
  danger:
    'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
  success:
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
};

export function YearByYearTimeline({
  story,
  onSelectIssue,
}: YearByYearTimelineProps) {
  const [newestFirst, setNewestFirst] = useState(false);
  const [showRawRecords, setShowRawRecords] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const hiddenRawCount =
    story.stats.duplicatesRemoved + story.stats.supersededCount;

  // Flatten filtered events in selected order, then slice for pagination
  const { groupedVisible, totalMatching, hasMore } = useMemo(() => {
    const orderedGroups = newestFirst
      ? [...story.timelineYears].reverse()
      : story.timelineYears;

    const flat: Array<{ yearLabel: string; event: TimelineEvent }> = [];
    for (const group of orderedGroups) {
      const evs = newestFirst ? [...group.events].reverse() : group.events;
      for (const ev of evs) {
        if (!showRawRecords && (ev.isDuplicate || ev.isSuperseded)) continue;
        flat.push({ yearLabel: group.yearLabel, event: ev });
      }
    }

    const sliced = flat.slice(0, visibleLimit);
    const grouped: Array<{ yearLabel: string; events: TimelineEvent[] }> = [];
    for (const item of sliced) {
      const last = grouped[grouped.length - 1];
      if (last && last.yearLabel === item.yearLabel) {
        last.events.push(item.event);
      } else {
        grouped.push({ yearLabel: item.yearLabel, events: [item.event] });
      }
    }

    return {
      groupedVisible: grouped,
      totalMatching: flat.length,
      hasMore: flat.length > sliced.length,
    };
  }, [story.timelineYears, newestFirst, showRawRecords, visibleLimit]);

  return (
    <section
      id="timeline"
      className="section-anchor rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            Chronological history
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
            Year-by-year story
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Sorted by actual filing date (not array order or filing ID). Showing{' '}
            {Math.min(visibleLimit, totalMatching)} of {totalMatching} entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setNewestFirst((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{newestFirst ? 'Newest first' : 'Oldest first'}</span>
          </button>

          {hiddenRawCount > 0 && (
            <button
              type="button"
              aria-pressed={showRawRecords}
              onClick={() => setShowRawRecords((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                showRawRecords
                  ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {showRawRecords ? (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {showRawRecords ? 'Hide' : 'Show'} duplicate &amp; superseded ({hiddenRawCount})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Year groups */}
      <div className="mt-6 space-y-6">
        {groupedVisible.map((group) => (
          <div key={group.yearLabel} className="grid grid-cols-1 gap-3 sm:grid-cols-[88px_1fr] sm:gap-5">
            {/* Year marker */}
            <div className="sm:pt-1">
              <span
                className={`tabular-nums inline-flex rounded-lg px-2.5 py-1 text-sm font-bold ${
                  group.yearLabel === 'Undated'
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
                    : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {group.yearLabel}
              </span>
            </div>

            {/* Event cards */}
            <div className="space-y-2.5 border-l-2 border-slate-200 pl-4 dark:border-slate-800">
              {group.events.map((ev) => {
                const isMuted = ev.isDuplicate || ev.isSuperseded;
                const isMissing = ev.kind === 'missing_accounts';

                return (
                  <article
                    key={ev.eventKey}
                    className={`rounded-xl border p-3.5 transition-colors sm:p-4 ${
                      isMissing
                        ? 'border-dashed border-rose-300 bg-rose-50/40 dark:border-rose-800 dark:bg-rose-950/20'
                        : isMuted
                          ? 'border-dashed border-slate-300 bg-slate-50/70 opacity-85 dark:border-slate-700 dark:bg-slate-800/30'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {isMissing && (
                          <AlertCircle
                            className="h-4 w-4 text-rose-600 dark:text-rose-400"
                            aria-hidden="true"
                          />
                        )}
                        <h3 className="wrap-anywhere text-sm font-semibold text-slate-900 dark:text-white">
                          {ev.title}
                        </h3>
                      </div>

                      <div className="tabular-nums flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {ev.filed ? (
                          <span>{ev.filed.display}</span>
                        ) : isMissing ? (
                          <span className="text-rose-600 dark:text-rose-400">Missing</span>
                        ) : (
                          <span>Date unreadable</span>
                        )}
                        {ev.filingId !== '—' && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {ev.filingId}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="wrap-anywhere mt-1.5 text-xs leading-5 text-slate-600 sm:text-sm dark:text-slate-300">
                      {ev.summary}
                    </p>

                    {ev.details.length > 0 && (
                      <ul className="mt-2 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {ev.details.map((line) => (
                          <li key={line} className="wrap-anywhere">
                            • {line}
                          </li>
                        ))}
                      </ul>
                    )}

                    {ev.badges.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {ev.badges.map((badge) =>
                          badge.issueId ? (
                            <button
                              key={`${ev.eventKey}-${badge.label}`}
                              type="button"
                              onClick={() => onSelectIssue(badge.issueId!)}
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold transition-opacity hover:opacity-80 ${BADGE_CLASSES[badge.tone]}`}
                            >
                              {badge.label}
                            </button>
                          ) : (
                            <span
                              key={`${ev.eventKey}-${badge.label}`}
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE_CLASSES[badge.tone]}`}
                            >
                              {badge.label}
                            </span>
                          ),
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Pagination button for very long inputs */}
      {hasMore && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-teal-600 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-500 dark:hover:bg-slate-700"
          >
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
            <span>
              Show {Math.min(PAGE_SIZE, totalMatching - visibleLimit)} more entries (
              {totalMatching - visibleLimit} remaining)
            </span>
          </button>
        </div>
      )}
    </section>
  );
}
