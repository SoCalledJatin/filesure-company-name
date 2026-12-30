import {
  AlertTriangle,
  Landmark,
  PieChart,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import type { CompanyStory, DisplayUnit } from '../pipeline/types';
import { formatInrInUnit, formatInrSmart } from '../utils/format';

interface GovernanceStripProps {
  story: CompanyStory;
  displayUnit: DisplayUnit;
  onSelectIssue: (issueId: string) => void;
}

export function GovernanceStrip({
  story,
  displayUnit,
  onSelectIssue,
}: GovernanceStripProps) {
  const { governance, loans } = story;
  const firstSnap = governance.shareholderSnapshots[0] ?? null;
  const lastSnap =
    governance.shareholderSnapshots[governance.shareholderSnapshots.length - 1] ?? null;

  return (
    <section
      id="governance"
      className="section-anchor grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
    >
      {/* Card 1: Board of Directors */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
            <Users className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Board of directors
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {governance.activeDirectorNames.length} active ·{' '}
              {governance.directors.filter((d) => !d.active).length} exited
            </p>
          </div>
        </div>

        {governance.directors.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            No director filings found.
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {governance.directors.map((d) => (
              <li
                key={`${d.name}-${d.joinedFilingId}`}
                className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="min-w-0">
                  <p className="wrap-anywhere text-sm font-medium text-slate-900 dark:text-white">
                    {d.name}
                  </p>
                  <p className="tabular-nums mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {d.joinedDate ? d.joinedDate.display : 'Unknown start'} →{' '}
                    {d.active ? 'Present' : d.leftDate?.display ?? 'Exited'}
                  </p>
                </div>

                {d.active ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                    <UserCheck className="h-3 w-3" aria-hidden="true" />
                    Active
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                    <UserMinus className="h-3 w-3" aria-hidden="true" />
                    Left
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Card 2: Capital & Shareholding */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
            <PieChart className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Capital &amp; ownership
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Incorporation, allotments &amp; annual returns
            </p>
          </div>
        </div>

        <dl className="mt-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between rounded-xl bg-slate-50/70 px-3 py-2.5 dark:bg-slate-800/40">
            <dt className="text-slate-600 dark:text-slate-400">Initial capital</dt>
            <dd className="tabular-nums font-semibold text-slate-900 dark:text-white">
              {formatInrSmart(governance.incorporationCapitalInr)}
            </dd>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-50/70 px-3 py-2.5 dark:bg-slate-800/40">
            <dt className="text-slate-600 dark:text-slate-400">Total equity raised</dt>
            <dd className="tabular-nums font-semibold text-slate-900 dark:text-white">
              {governance.totalEquityRaisedInr > 0
                ? formatInrInUnit(governance.totalEquityRaisedInr, displayUnit)
                : '—'}
            </dd>
          </div>

          {governance.shareAllotments.slice(0, 2).map((a) => (
            <div
              key={a.filingId}
              className="rounded-xl border border-slate-100 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-300"
            >
              <span className="font-mono text-slate-500 dark:text-slate-400">
                {a.filingId}
              </span>{' '}
              · {a.shares?.toLocaleString('en-IN') ?? '—'} shares
              {a.impliedPricePerShareInr !== null &&
                ` (~₹${a.impliedPricePerShareInr.toLocaleString('en-IN')}/share)`}
              {a.date && ` · ${a.date.display}`}
            </div>
          ))}

          {governance.shareAllotments.length > 2 && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              + {governance.shareAllotments.length - 2} more allotment(s) in Timeline.
            </p>
          )}

          {firstSnap && lastSnap && (
            <div className="flex items-center justify-between rounded-xl bg-slate-50/70 px-3 py-2.5 dark:bg-slate-800/40">
              <dt className="text-slate-600 dark:text-slate-400">Shareholders</dt>
              <dd className="tabular-nums font-semibold text-slate-900 dark:text-white">
                {firstSnap.count === lastSnap.count
                  ? `${lastSnap.count}`
                  : `${firstSnap.count} → ${lastSnap.count}`}
                <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                  (FY {firstSnap.financialYear}–{lastSnap.financialYear})
                </span>
              </dd>
            </div>
          )}
        </dl>

        {governance.missingAnnualReturnYears.length > 0 && (
          <button
            type="button"
            onClick={() => onSelectIssue('missing-annual-returns')}
            className="mt-3 w-full rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-2 text-left text-[11px] text-amber-900 transition-colors hover:bg-amber-100/80 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200 dark:hover:bg-amber-950/60"
          >
            Annual returns missing for{' '}
            <strong>{governance.missingAnnualReturnYears.length} FYs</strong> — exact year
            of shareholder change cannot be confirmed.
          </button>
        )}
      </div>

      {/* Card 3: Loans & Charges */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors md:col-span-2 lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
            <Landmark className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Loans &amp; charges
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loans.length} loan record{loans.length === 1 ? '' : 's'} paired
            </p>
          </div>
        </div>

        {loans.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            No loan registrations or repayments reported.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {loans.map((loan) => (
              <div
                key={loan.key}
                className={`rounded-xl border p-3.5 text-xs ${
                  loan.status === 'date_conflict'
                    ? 'border-rose-300 bg-rose-50/60 dark:border-rose-800/80 dark:bg-rose-950/25'
                    : 'border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="wrap-anywhere text-sm font-semibold text-slate-900 dark:text-white">
                      {loan.lender}
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                      {formatInrInUnit(loan.amountInr, displayUnit)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      loan.status === 'date_conflict'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : loan.status === 'repaid'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {loan.status === 'date_conflict'
                      ? 'Date conflict'
                      : loan.status === 'repaid'
                        ? 'Repaid'
                        : loan.status === 'active_or_unrepaid'
                          ? 'Registered'
                          : 'Unmatched'}
                  </span>
                </div>

                <dl className="mt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="flex justify-between gap-2">
                    <dt>Registered</dt>
                    <dd className="tabular-nums font-medium">
                      {loan.registered?.filed?.display ?? '—'}{' '}
                      {loan.registered && (
                        <span className="font-mono text-slate-400">
                          ({loan.registered.id})
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Repaid</dt>
                    <dd className="tabular-nums font-medium">
                      {loan.repaid?.filed?.display ?? 'Not filed'}{' '}
                      {loan.repaid && (
                        <span className="font-mono text-slate-400">
                          ({loan.repaid.id})
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {loan.status === 'date_conflict' && loan.issueIds[0] && (
                  <button
                    type="button"
                    onClick={() => onSelectIssue(loan.issueIds[0]!)}
                    className="mt-3 inline-flex w-full items-center gap-1.5 rounded-lg bg-rose-100/80 px-2.5 py-1.5 text-left text-[11px] font-medium text-rose-900 transition-colors hover:bg-rose-200/80 dark:bg-rose-950/70 dark:text-rose-200 dark:hover:bg-rose-900/60"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Repaid {loan.chronologyConflictDays} days before registration — view
                      details
                    </span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
