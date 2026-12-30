import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  TrendingUp,
} from 'lucide-react';
import type { CompanyStory, DisplayUnit } from '../pipeline/types';
import {
  formatInrInUnit,
  formatInrSmart,
  formatPercent,
} from '../utils/format';

interface StorySummaryProps {
  story: CompanyStory;
  displayUnit: DisplayUnit;
  useEstimatedUnitFix: boolean;
}

export function StorySummary({
  story,
  displayUnit,
  useEstimatedUnitFix,
}: StorySummaryProps) {
  const validYears = story.financialSeries.filter(
    (p) => !p.isMissing && p.revenueInr !== null && p.profitInr !== null,
  );
  const firstYear = validYears[0] ?? null;
  const latestYear = validYears[validYears.length - 1] ?? null;

  const latestRevInr =
    latestYear === null
      ? null
      : useEstimatedUnitFix && latestYear.unitMismatchHint?.adjustedRevenueInr !== undefined
        ? latestYear.unitMismatchHint.adjustedRevenueInr
        : latestYear.revenueInr;

  const latestProfitInr =
    latestYear === null
      ? null
      : useEstimatedUnitFix && latestYear.unitMismatchHint?.adjustedProfitInr !== undefined
        ? latestYear.unitMismatchHint.adjustedProfitInr
        : latestYear.profitInr;

  const growthMultiple =
    firstYear?.revenueInr && latestRevInr && firstYear !== latestYear && firstYear.revenueInr > 0
      ? latestRevInr / firstYear.revenueInr
      : null;

  const isLatestLoss = latestProfitInr !== null && latestProfitInr < 0;
  const hasHighIssues = story.issueCounts.high > 0;
  const totalAttention = story.issueCounts.high + story.issueCounts.medium;

  // Compact list of key data-quality facts for the KPI card caption
  const qualityParts: string[] = [];
  if (story.stats.duplicatesRemoved > 0) {
    qualityParts.push(`${story.stats.duplicatesRemoved} duplicate`);
  }
  if (story.stats.supersededCount > 0) {
    qualityParts.push(`${story.stats.supersededCount} revised`);
  }
  if (story.stats.missingFinancialYearsCount > 0) {
    qualityParts.push(`${story.stats.missingFinancialYearsCount} missing FY`);
  }
  if (story.hasSuspectedUnitError) {
    qualityParts.push('unit typo');
  }
  if (story.loans.some((l) => l.status === 'date_conflict')) {
    qualityParts.push('date conflict');
  }
  if (qualityParts.length === 0 && story.governance.missingAnnualReturnYears.length > 0) {
    qualityParts.push(
      `${story.governance.missingAnnualReturnYears.length} missing AR`,
    );
  }

  return (
    <section
      id="summary"
      className="section-anchor space-y-4"
    >
      {/* 1-minute plain-English executive narrative */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            The 1-minute story
          </p>
          {hasHighIssues && (
            <a
              href="#data-checks"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/50"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {story.issueCounts.high} high-priority data{' '}
                {story.issueCounts.high === 1 ? 'check' : 'checks'} found
              </span>
            </a>
          )}
        </div>

        <div className="mt-3 space-y-2 text-sm leading-6 text-slate-700 sm:text-[15px] dark:text-slate-300">
          {story.executiveSummary.map((sentence) => (
            <p key={sentence} className="wrap-anywhere">
              {sentence}
            </p>
          ))}
        </div>

        {useEstimatedUnitFix && story.hasSuspectedUnitError && (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
            Chart estimate toggle is <strong>ON</strong>: suspected unit-typo year(s) are
            previewed in estimated crores below. Reported raw figures are never overwritten.
          </p>
        )}
      </div>

      {/* 4 Headline KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {/* KPI 1: Latest Revenue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>
              Latest revenue
              {latestYear ? ` (FY ${latestYear.financialYear})` : ''}
            </span>
            <TrendingUp className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {formatInrInUnit(latestRevInr, displayUnit)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {growthMultiple !== null && firstYear
              ? `~${growthMultiple.toFixed(0)}× since FY ${firstYear.financialYear}`
              : latestYear?.accounts?.filed
                ? `Filed ${latestYear.accounts.filed.display}`
                : 'No accounts reported'}
          </p>
        </div>

        {/* KPI 2: Latest Profit & Margin */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>
              Latest net {isLatestLoss ? 'loss' : 'profit'}
              {latestYear ? ` (FY ${latestYear.financialYear})` : ''}
            </span>
            {isLatestLoss ? (
              <ArrowDownRight className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            ) : (
              <ArrowUpRight className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            )}
          </div>
          <p
            className={`tabular-nums mt-2 text-2xl font-bold tracking-tight ${
              isLatestLoss
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatInrInUnit(latestProfitInr, displayUnit)}
          </p>
          <p className="tabular-nums mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {latestYear?.marginPct !== null && latestYear?.marginPct !== undefined
              ? `${formatPercent(latestYear.marginPct)} net margin`
              : 'Margin unavailable'}
          </p>
        </div>

        {/* KPI 3: Equity Raised */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Equity raised</span>
            <Coins className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {story.governance.totalEquityRaisedInr > 0
              ? formatInrInUnit(story.governance.totalEquityRaisedInr, displayUnit)
              : formatInrSmart(story.governance.incorporationCapitalInr)}
          </p>
          <p className="tabular-nums mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {story.governance.shareAllotments.length > 0
              ? `${story.governance.shareAllotments.length} share allotment${story.governance.shareAllotments.length > 1 ? 's' : ''}${
                  story.governance.incorporationCapitalInr !== null
                    ? ` · ${formatInrSmart(story.governance.incorporationCapitalInr)} initial`
                    : ''
                }`
              : 'Initial capital only'}
          </p>
        </div>

        {/* KPI 4: Data Quality Summary (clickable anchor) */}
        <a
          href="#data-checks"
          className={`group rounded-2xl border p-4 shadow-xs transition-colors sm:p-5 ${
            hasHighIssues
              ? 'border-amber-200 bg-amber-50/40 hover:border-amber-400 dark:border-amber-800/70 dark:bg-amber-950/20 dark:hover:border-amber-600'
              : 'border-slate-200 bg-white hover:border-teal-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-600'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>Data quality checks</span>
            {hasHighIssues ? (
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            )}
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {totalAttention}{' '}
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {totalAttention === 1 ? 'flag' : 'flags'}
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-600 group-hover:text-teal-800 dark:text-slate-400 dark:group-hover:text-teal-300">
            {qualityParts.length > 0
              ? `${qualityParts.join(' · ')} →`
              : `${story.issueCounts.info} info note${story.issueCounts.info === 1 ? '' : 's'} →`}
          </p>
        </a>
      </div>
    </section>
  );
}
