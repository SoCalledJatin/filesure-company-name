import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BarChart3, Table2 } from 'lucide-react';
import type {
  CompanyStory,
  DisplayUnit,
  FinancialYearPoint,
} from '../pipeline/types';
import {
  formatAxisTick,
  formatInrInUnit,
  formatPercent,
  formatSignedInrInUnit,
  getUnitFullLabel,
  inrToDisplayNumber,
} from '../utils/format';

interface FinancialChartProps {
  story: CompanyStory;
  displayUnit: DisplayUnit;
  isDark: boolean;
  useEstimatedUnitFix: boolean;
  onToggleEstimatedUnitFix: (next: boolean) => void;
}

type ChartMode = 'amounts' | 'margin';
type ViewMode = 'chart' | 'table';

interface ChartDatum {
  label: string;
  financialYear: string;
  revenue: number | null;
  profit: number | null;
  marginPct: number | null;
  isMissing: boolean;
  isFlaggedUnit: boolean;
  isShowingEstimate: boolean;
  point: FinancialYearPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: ChartDatum }>;
  displayUnit: DisplayUnit;
  useEstimatedUnitFix: boolean;
}

function ChartTooltip({
  active,
  payload,
  displayUnit,
  useEstimatedUnitFix,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;
  const { point } = datum;

  if (point.isMissing) {
    return (
      <div className="max-w-xs rounded-xl border border-rose-300 bg-white p-3 text-xs shadow-lg dark:border-rose-800 dark:bg-slate-900">
        <p className="font-semibold text-slate-900 dark:text-white">
          FY {point.financialYear}
        </p>
        <p className="mt-1 text-rose-700 dark:text-rose-400">
          Missing Accounts filing — shown as an intentional gap so this year is not
          hidden.
        </p>
      </div>
    );
  }

  const acc = point.accounts;
  const hint = point.unitMismatchHint;
  const showingEstimate = Boolean(useEstimatedUnitFix && hint);
  const shownRevInr = showingEstimate ? hint!.adjustedRevenueInr : point.revenueInr;
  const shownProfitInr = showingEstimate ? hint!.adjustedProfitInr : point.profitInr;

  return (
    <div className="max-w-xs rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold text-slate-900 dark:text-white">
          FY {point.financialYear}
        </p>
        {acc && (
          <span className="tabular-nums rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {acc.id}
            {acc.isRevised ? ' · Revised' : ''}
          </span>
        )}
      </div>

      <dl className="mt-2 space-y-1">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-slate-500 dark:text-slate-400">
            Revenue{showingEstimate ? ' (est.)' : ''}
          </dt>
          <dd className="tabular-nums font-semibold text-slate-900 dark:text-white">
            {formatInrInUnit(shownRevInr, displayUnit)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-slate-500 dark:text-slate-400">
            Net {shownProfitInr !== null && shownProfitInr < 0 ? 'loss' : 'profit'}
            {showingEstimate ? ' (est.)' : ''}
          </dt>
          <dd
            className={`tabular-nums font-semibold ${
              shownProfitInr !== null && shownProfitInr < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatInrInUnit(shownProfitInr, displayUnit)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-slate-500 dark:text-slate-400">Net margin</dt>
          <dd className="tabular-nums font-medium text-slate-700 dark:text-slate-200">
            {formatPercent(point.marginPct)}
          </dd>
        </div>
      </dl>

      {acc?.originalUnit && acc.originalRevenue !== null && (
        <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          As filed: {acc.originalRevenue} {acc.originalUnit} rev,{' '}
          {acc.originalProfit ?? '—'} {acc.originalUnit} profit
        </p>
      )}

      {point.revisionDelta && (
        <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
          Revision delta: {formatSignedInrInUnit(point.revisionDelta.revenueDeltaInr, displayUnit)}{' '}
          rev, {formatSignedInrInUnit(point.revisionDelta.profitDeltaInr, displayUnit)} profit
        </p>
      )}

      {hint && (
        <p className="mt-1.5 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
          {showingEstimate
            ? `Previewing ×${hint.suggestedMultiplier} correction (as ${hint.suggestedUnit}).`
            : `Suspected unit typo: filed as ${acc?.originalUnit ?? 'unknown'}, likely ${hint.suggestedUnit}.`}
        </p>
      )}
    </div>
  );
}

export function FinancialChart({
  story,
  displayUnit,
  isDark,
  useEstimatedUnitFix,
  onToggleEstimatedUnitFix,
}: FinancialChartProps) {
  const [chartMode, setChartMode] = useState<ChartMode>('amounts');
  const [viewMode, setViewMode] = useState<ViewMode>('chart');

  const data: ChartDatum[] = story.financialSeries.map((point) => {
    const useHint = Boolean(useEstimatedUnitFix && point.unitMismatchHint);
    const revInr = useHint
      ? point.unitMismatchHint!.adjustedRevenueInr
      : point.revenueInr;
    const profitInr = useHint
      ? point.unitMismatchHint!.adjustedProfitInr
      : point.profitInr;

    return {
      label: point.isMissing ? `${point.financialYear}\n(miss)` : point.financialYear,
      financialYear: point.financialYear,
      revenue: point.isMissing ? null : inrToDisplayNumber(revInr, displayUnit),
      profit: point.isMissing ? null : inrToDisplayNumber(profitInr, displayUnit),
      marginPct: point.isMissing ? null : point.marginPct,
      isMissing: point.isMissing,
      isFlaggedUnit: point.unitMismatchHint !== null,
      isShowingEstimate: useHint,
      point,
    };
  });

  const missingYears = story.financialSeries
    .filter((p) => p.isMissing)
    .map((p) => `FY ${p.financialYear}`);
  const flaggedPoint = story.financialSeries.find((p) => p.unitMismatchHint !== null);

  // Theme-aware chart SVG colors
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#475569';
  const revenueColor = isDark ? '#14b8a6' : '#0f766e';
  const revenueEstimateColor = isDark ? '#fbbf24' : '#d97706';
  const profitPosColor = isDark ? '#34d399' : '#059669';
  const profitNegColor = isDark ? '#fb7185' : '#e11d48';
  const zeroLineColor = isDark ? '#475569' : '#94a3b8';

  const minChartWidth = Math.max(520, data.length * 64);

  return (
    <section
      id="financials"
      className="section-anchor rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header + Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            Financial performance
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
            Revenue &amp; net profit by financial year
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            All mixed units normalized to {getUnitFullLabel(displayUnit)}.
            {missingYears.length > 0 && (
              <>
                {' '}
                Intentional gap shown for{' '}
                <strong className="text-rose-600 dark:text-rose-400">
                  {missingYears.join(', ')}
                </strong>
                .
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Revenue/Profit vs Margin toggle */}
          <div
            role="group"
            aria-label="Chart metric"
            className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            <button
              type="button"
              aria-pressed={chartMode === 'amounts'}
              onClick={() => setChartMode('amounts')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                chartMode === 'amounts'
                  ? 'bg-teal-700 text-white shadow-xs dark:bg-teal-500 dark:text-slate-950'
                  : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              Rev &amp; Profit
            </button>
            <button
              type="button"
              aria-pressed={chartMode === 'margin'}
              onClick={() => setChartMode('margin')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                chartMode === 'margin'
                  ? 'bg-teal-700 text-white shadow-xs dark:bg-teal-500 dark:text-slate-950'
                  : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              Margin %
            </button>
          </div>

          {/* Chart vs Table toggle */}
          <div
            role="group"
            aria-label="View mode"
            className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'chart'}
              aria-label="Chart view"
              onClick={() => setViewMode('chart')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                viewMode === 'chart'
                  ? 'bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Chart</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'table'}
              aria-label="Table view"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                viewMode === 'table'
                  ? 'bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Table</span>
            </button>
          </div>
        </div>
      </div>

      {/* Transparent Unit-Typo Callout & Toggle (only rendered if heuristic finds one) */}
      {flaggedPoint?.unitMismatchHint && (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/80 dark:bg-amber-950/35">
          <div className="flex items-start gap-2.5 text-xs leading-5 text-amber-950 dark:text-amber-200">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <p>
              <strong>FY {flaggedPoint.financialYear} ({flaggedPoint.accounts?.id})</strong>{' '}
              was filed in{' '}
              <strong>{flaggedPoint.accounts?.originalUnit ?? 'unknown unit'}</strong> (
              {formatInrInUnit(flaggedPoint.revenueInr, displayUnit)} rev), which looks like
              a unit typo for{' '}
              <strong>{flaggedPoint.unitMismatchHint.suggestedUnit}</strong> (
              {formatInrInUnit(
                flaggedPoint.unitMismatchHint.adjustedRevenueInr,
                displayUnit,
              )}
              ). Toggle to compare both views honestly:
            </p>
          </div>

          <div
            role="group"
            aria-label="Unit typo view"
            className="inline-flex shrink-0 self-start rounded-lg border border-amber-300 bg-amber-100/80 p-0.5 sm:self-center dark:border-amber-700 dark:bg-amber-950"
          >
            <button
              type="button"
              aria-pressed={!useEstimatedUnitFix}
              onClick={() => onToggleEstimatedUnitFix(false)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                !useEstimatedUnitFix
                  ? 'bg-amber-700 text-white shadow-xs dark:bg-amber-500 dark:text-slate-950'
                  : 'text-amber-900 hover:bg-amber-200/70 dark:text-amber-200 dark:hover:bg-amber-900/60'
              }`}
            >
              As filed
            </button>
            <button
              type="button"
              aria-pressed={useEstimatedUnitFix}
              onClick={() => onToggleEstimatedUnitFix(true)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                useEstimatedUnitFix
                  ? 'bg-amber-700 text-white shadow-xs dark:bg-amber-500 dark:text-slate-950'
                  : 'text-amber-900 hover:bg-amber-200/70 dark:text-amber-200 dark:hover:bg-amber-900/60'
              }`}
            >
              Est. {flaggedPoint.unitMismatchHint.suggestedUnit}
            </button>
          </div>
        </div>
      )}

      {/* Body: Empty guard / Chart / Table */}
      {data.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No Accounts filings with financial years are available in this dataset to plot.
        </p>
      ) : viewMode === 'chart' ? (
        <div className="mt-5">
          {/* Legend */}
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {chartMode === 'amounts' ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: revenueColor }}
                  />
                  Revenue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: profitPosColor }}
                  />
                  Net profit
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: profitNegColor }}
                  />
                  Net loss
                </span>
                {flaggedPoint && (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: revenueEstimateColor }}
                    />
                    {useEstimatedUnitFix ? 'Estimated fix' : 'Flagged unit'}
                  </span>
                )}
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-0.5 w-4 rounded-full"
                  style={{ backgroundColor: revenueColor }}
                />
                Net profit margin % (broken line = missing filing)
              </span>
            )}
          </div>

          <p className="mb-1 text-[11px] text-slate-400 sm:hidden dark:text-slate-500">
            Swipe sideways to view all years →
          </p>
          <div className="overflow-x-auto pb-2">
            <div style={{ minWidth: `${minChartWidth}px`, height: '320px' }}>
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'amounts' ? (
                  <BarChart
                    data={data}
                    margin={{ top: 10, right: 16, left: 6, bottom: 16 }}
                    barGap={3}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={gridColor}
                    />
                    <XAxis
                      dataKey="financialYear"
                      tick={{ fill: tickColor, fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: gridColor }}
                      tickFormatter={(fy: string) => {
                        const row = data.find((d) => d.financialYear === fy);
                        return row?.isMissing ? `${fy}*` : fy;
                      }}
                    />
                    <YAxis
                      tick={{ fill: tickColor, fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={62}
                      tickFormatter={(v: number) => formatAxisTick(v, displayUnit)}
                    />
                    <ReferenceLine y={0} stroke={zeroLineColor} />
                    <Tooltip
                      cursor={{
                        fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)',
                      }}
                      content={
                        <ChartTooltip
                          displayUnit={displayUnit}
                          useEstimatedUnitFix={useEstimatedUnitFix}
                        />
                      }
                    />
                    <Bar
                      dataKey="revenue"
                      name="Revenue"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={32}
                    >
                      {data.map((entry) => (
                        <Cell
                          key={`rev-${entry.financialYear}`}
                          fill={entry.isFlaggedUnit ? revenueEstimateColor : revenueColor}
                          fillOpacity={entry.isShowingEstimate ? 0.85 : 1}
                          stroke={entry.isFlaggedUnit ? revenueEstimateColor : 'none'}
                          strokeDasharray={entry.isShowingEstimate ? '4 2' : undefined}
                        />
                      ))}
                    </Bar>
                    <Bar
                      dataKey="profit"
                      name="Net profit / loss"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    >
                      {data.map((entry) => (
                        <Cell
                          key={`prof-${entry.financialYear}`}
                          fill={
                            entry.profit !== null && entry.profit < 0
                              ? profitNegColor
                              : entry.isShowingEstimate
                                ? revenueEstimateColor
                                : profitPosColor
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                ) : (
                  <LineChart
                    data={data}
                    margin={{ top: 10, right: 16, left: 6, bottom: 16 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={gridColor}
                    />
                    <XAxis
                      dataKey="financialYear"
                      tick={{ fill: tickColor, fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: gridColor }}
                      tickFormatter={(fy: string) => {
                        const row = data.find((d) => d.financialYear === fy);
                        return row?.isMissing ? `${fy}*` : fy;
                      }}
                    />
                    <YAxis
                      tick={{ fill: tickColor, fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={48}
                      tickFormatter={(v: number) => `${v}%`}
                    />
                    <ReferenceLine y={0} stroke={zeroLineColor} strokeDasharray="3 3" />
                    <Tooltip
                      content={
                        <ChartTooltip
                          displayUnit={displayUnit}
                          useEstimatedUnitFix={useEstimatedUnitFix}
                        />
                      }
                    />
                    {/* connectNulls={false} ensures missing FY 2020-21 breaks the line honestly */}
                    <Line
                      type="monotone"
                      dataKey="marginPct"
                      name="Net margin %"
                      stroke={revenueColor}
                      strokeWidth={2.5}
                      connectNulls={false}
                      dot={{ r: 4, fill: revenueColor, strokeWidth: 2, stroke: isDark ? '#0f172a' : '#ffffff' }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {missingYears.length > 0 && (
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              * {missingYears.join(', ')} has no Accounts filing in this dataset (left
              blank intentionally). Scroll horizontally on small screens to view all years.
            </p>
          )}
        </div>
      ) : (
        /* Accessible Data Table View */
        <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm dark:divide-slate-800">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
              <tr>
                <th className="px-3.5 py-2.5">FY</th>
                <th className="px-3.5 py-2.5">Filing</th>
                <th className="px-3.5 py-2.5 text-right">
                  Revenue ({displayUnit === 'crores' ? 'Cr' : 'L'})
                </th>
                <th className="px-3.5 py-2.5 text-right">
                  Profit ({displayUnit === 'crores' ? 'Cr' : 'L'})
                </th>
                <th className="px-3.5 py-2.5 text-right">Margin</th>
                <th className="px-3.5 py-2.5">Status / note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800/70 dark:bg-slate-900">
              {data.map((entry) => {
                const { point } = entry;
                const revInr = entry.isShowingEstimate
                  ? point.unitMismatchHint!.adjustedRevenueInr
                  : point.revenueInr;
                const profInr = entry.isShowingEstimate
                  ? point.unitMismatchHint!.adjustedProfitInr
                  : point.profitInr;

                return (
                  <tr
                    key={point.financialYear}
                    className={
                      point.isMissing
                        ? 'bg-rose-50/40 dark:bg-rose-950/20'
                        : entry.isFlaggedUnit
                          ? 'bg-amber-50/40 dark:bg-amber-950/20'
                          : ''
                    }
                  >
                    <td className="tabular-nums whitespace-nowrap px-3.5 py-2.5 font-medium text-slate-900 dark:text-white">
                      {point.financialYear}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {point.accounts?.id ?? '—'}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-3.5 py-2.5 text-right font-medium text-slate-900 dark:text-slate-100">
                      {point.isMissing ? 'Missing' : formatInrInUnit(revInr, displayUnit)}
                    </td>
                    <td
                      className={`tabular-nums whitespace-nowrap px-3.5 py-2.5 text-right font-medium ${
                        profInr !== null && profInr < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {point.isMissing ? '—' : formatInrInUnit(profInr, displayUnit)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-3.5 py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {point.isMissing ? '—' : formatPercent(point.marginPct)}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                      {point.isMissing && (
                        <span className="font-medium text-rose-700 dark:text-rose-400">
                          No filing present
                        </span>
                      )}
                      {!point.isMissing && point.accounts?.isRevised && (
                        <span className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          Revised
                        </span>
                      )}
                      {!point.isMissing && entry.isFlaggedUnit && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-300">
                          {entry.isShowingEstimate ? 'Est. crores' : 'Possible unit typo'}
                        </span>
                      )}
                      {!point.isMissing &&
                        !point.accounts?.isRevised &&
                        !entry.isFlaggedUnit && (
                          <span className="text-slate-400">
                            {point.accounts?.originalUnit
                              ? `Filed in ${point.accounts.originalUnit}`
                              : 'OK'}
                          </span>
                        )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
