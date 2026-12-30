import { Building2, Calendar, FileCheck2, Upload, Users } from 'lucide-react';
import type { CompanyStory, DisplayUnit } from '../pipeline/types';

interface HeaderProps {
  story: CompanyStory;
  displayUnit: DisplayUnit;
  isSampleData: boolean;
  onChangeDisplayUnit: (unit: DisplayUnit) => void;
  onOpenInputModal: () => void;
}

const NAV_ITEMS = [
  { href: '#summary', label: 'Summary' },
  { href: '#financials', label: 'Financials' },
  { href: '#governance', label: 'People & loans' },
  { href: '#timeline', label: 'Timeline' },
  { href: '#data-checks', label: 'Data checks' },
] as const;

export function Header({
  story,
  displayUnit,
  isSampleData,
  onChangeDisplayUnit,
  onOpenInputModal,
}: HeaderProps) {
  const activeCount = story.governance.activeDirectorNames.length;
  const attentionCount = story.issueCounts.high + story.issueCounts.medium;

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
          {/* Top row: Brand mark + Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-600">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-slate-900">FileSure</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-500">Company Story</span>
              {isSampleData && (
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                  Sample data
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {story.status === 'ok' && (
                <div
                  role="group"
                  aria-label="Display currency unit"
                  className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => onChangeDisplayUnit('lakhs')}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                      displayUnit === 'lakhs'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ₹ Lakhs
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeDisplayUnit('crores')}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                      displayUnit === 'crores'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ₹ Crores
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onOpenInputModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Load JSON</span>
              </button>
            </div>
          </div>

          {/* Company Title + Metadata */}
          <div className="mt-5">
            <h1 className="wrap-anywhere text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {story.companyName}
            </h1>

            {story.sourceNote && (
              <p className="wrap-anywhere mt-1 text-xs text-slate-500">
                {story.sourceNote}
              </p>
            )}

            {story.status === 'ok' && (
              <dl className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 sm:text-sm">
                {story.governance.incorporationDate && (
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <dt className="sr-only">Incorporated</dt>
                    <dd>
                      Incorporated{' '}
                      <span className="tabular-nums font-medium text-slate-800">
                        {story.governance.incorporationDate.display}
                      </span>
                    </dd>
                  </div>
                )}

                {activeCount > 0 && (
                  <div className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <dt className="sr-only">Active directors</dt>
                    <dd className="wrap-anywhere">
                      <span className="font-medium text-slate-800">
                        {story.governance.activeDirectorNames.join(', ')}
                      </span>{' '}
                      <span className="text-slate-500">(current)</span>
                    </dd>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <FileCheck2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <dt className="sr-only">Filings analyzed</dt>
                  <dd className="tabular-nums">
                    <span className="font-medium text-slate-800">
                      {story.stats.uniqueFilingCount} unique
                    </span>{' '}
                    filings
                    {story.stats.duplicatesRemoved > 0 && (
                      <span className="text-slate-500">
                        {' '}
                        ({story.stats.duplicatesRemoved} duplicate removed from{' '}
                        {story.stats.rawFilingCount})
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </div>
      </header>

      {/* Sticky quick-jump navigation (only shown when a company story is loaded) */}
      {story.status === 'ok' && (
        <nav
          aria-label="Report sections"
          className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-4 py-2 sm:gap-2 sm:px-6">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 sm:text-sm"
              >
                <span>{item.label}</span>
                {item.href === '#data-checks' && attentionCount > 0 && (
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                      story.issueCounts.high > 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {attentionCount}
                  </span>
                )}
              </a>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
