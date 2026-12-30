/**
 * Step 4a: Cross-filing Analysis & Anomaly Detection (pure TypeScript).
 *
 * Unlike parse.ts (which inspects one filing at a time), analyze.ts compares
 * filings *against each other* using general rules — zero hardcoded IDs:
 *   - Exact duplicate removal & conflicting-ID detection
 *   - Date-format normalization & invalid-date audit entries
 *   - Mixed monetary unit summary
 *   - Accounts revision resolution (prefers Revised / latest) + delta
 *   - Missing financial year gap detection (explicit gap rows)
 *   - Suspected unit-typo heuristic (e.g. lakhs entered instead of crores)
 *   - Loan registration vs. repayment chronology conflict check
 *   - Director tenure, equity raises, shareholders, and missing annual returns
 */

import type {
  AccountsFiling,
  AnnualReturnFiling,
  DataIssue,
  DirectorChangeFiling,
  DirectorTenure,
  FinancialYearPoint,
  GovernanceSummary,
  IncorporationFiling,
  IssueCounts,
  IssueSeverity,
  LoanFiling,
  LoanRecord,
  NormalizedFiling,
  PipelineStats,
  ShareAllotmentFiling,
  ShareAllotmentSummary,
  ShareholderSnapshot,
  UnitMismatchHint,
} from './types';

// ---------------------------------------------------------------------------
// Internal formatting & date math helpers
// ---------------------------------------------------------------------------

/** Formats canonical INR concisely for human-readable issue explanations. */
export function formatInrCompact(valueInr: number | null): string {
  if (valueInr === null || !Number.isFinite(valueInr)) return 'N/A';
  const sign = valueInr < 0 ? '-' : '';
  const abs = Math.abs(valueInr);
  if (abs >= 10_000_000) {
    return `${sign}₹${(abs / 10_000_000).toFixed(2)} Cr`;
  }
  if (abs >= 100_000) {
    return `${sign}₹${(abs / 100_000).toFixed(2)} L`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

/** Formats signed INR difference, e.g. "+₹10.00 L" or "-₹1.70 L". */
export function formatSignedInrCompact(deltaInr: number | null): string {
  if (deltaInr === null || !Number.isFinite(deltaInr)) return 'N/A';
  const prefix = deltaInr > 0 ? '+' : '';
  return `${prefix}${formatInrCompact(deltaInr)}`;
}

/** Computes exact calendar day difference (b - a) between two ISO YYYY-MM-DD strings. */
export function daysBetweenIso(isoA: string, isoB: string): number {
  const [ay, am, ad] = isoA.split('-').map(Number);
  const [by, bm, bd] = isoB.split('-').map(Number);
  const msA = Date.UTC(ay ?? 0, (am ?? 1) - 1, ad ?? 1);
  const msB = Date.UTC(by ?? 0, (bm ?? 1) - 1, bd ?? 1);
  return Math.round((msB - msA) / 86_400_000);
}

/** Extracts trailing digits from an ID (e.g. "S1190" -> 1190) if prefix matches. */
function compareFilingIdsNumerically(idA: string, idB: string): number | null {
  const matchA = /^([A-Za-z]+)(\d+)$/.exec(idA);
  const matchB = /^([A-Za-z]+)(\d+)$/.exec(idB);
  if (!matchA || !matchB) return null;
  if (matchA[1]?.toUpperCase() !== matchB[1]?.toUpperCase()) return null;
  return Number(matchB[2]) - Number(matchA[2]);
}

function fyLabelFromStartYear(startYear: number): string {
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

function sortByFiledDate(a: NormalizedFiling, b: NormalizedFiling): number {
  const dateA = a.filed?.iso ?? '9999-12-31';
  const dateB = b.filed?.iso ?? '9999-12-31';
  if (dateA !== dateB) return dateA.localeCompare(dateB);
  return a.rawIndex - b.rawIndex;
}

// ---------------------------------------------------------------------------
// 1. Deduplication & ID conflict detection
// ---------------------------------------------------------------------------

/** Builds a canonical semantic fingerprint so format differences still match. */
function canonicalPayloadKey(f: NormalizedFiling): string {
  const common = [
    f.kind,
    f.filed?.iso ?? String(f.rawFiled ?? ''),
    f.financialYear?.label ?? '',
    f.note ?? '',
  ];

  switch (f.kind) {
    case 'accounts':
      return [...common, f.revenueInr, f.profitInr, f.recognizedUnit].join('|');
    case 'annual_return':
      return [...common, f.shareholders].join('|');
    case 'incorporation':
      return [...common, f.capitalInr, [...f.directors].sort().join(',')].join('|');
    case 'share_allotment':
      return [...common, f.shares, f.raisedInr].join('|');
    case 'loan_registered':
    case 'loan_repaid':
      return [...common, f.lender.toLowerCase(), f.amountInr].join('|');
    case 'director_left':
    case 'director_joined':
      return [...common, f.name.toLowerCase()].join('|');
    default:
      return [...common, JSON.stringify(f.raw)].join('|');
  }
}

export interface DeduplicationResult {
  uniqueFilings: NormalizedFiling[];
  duplicateFilings: NormalizedFiling[];
  duplicateIssueByFilingId: Map<string, string>;
  conflictingIdSet: Set<string>;
}

function deduplicateFilings(
  filings: NormalizedFiling[],
  issues: DataIssue[],
): DeduplicationResult {
  const seenById = new Map<string, NormalizedFiling[]>();
  const uniqueFilings: NormalizedFiling[] = [];
  const duplicateFilings: NormalizedFiling[] = [];
  const duplicateIssueByFilingId = new Map<string, string>();
  const conflictingIdSet = new Set<string>();
  const reportedConflictIds = new Set<string>();

  for (const filing of filings) {
    if (filing.idWasMissing) {
      uniqueFilings.push(filing);
      continue;
    }

    const existingList = seenById.get(filing.id);
    if (!existingList) {
      seenById.set(filing.id, [filing]);
      uniqueFilings.push(filing);
      continue;
    }

    const payload = canonicalPayloadKey(filing);
    const exactMatch = existingList.find((prev) => canonicalPayloadKey(prev) === payload);

    if (exactMatch) {
      duplicateFilings.push(filing);
      // If existing copy had a non-ISO date and this copy has ISO, prefer the ISO version
      // as the kept representative while still preserving both in the audit log.
      const existingIdx = uniqueFilings.indexOf(exactMatch);
      if (
        existingIdx !== -1 &&
        exactMatch.filed?.normalizedFormat &&
        filing.filed &&
        !filing.filed.normalizedFormat
      ) {
        uniqueFilings[existingIdx] = filing;
        duplicateFilings[duplicateFilings.length - 1] = exactMatch;
      }

      if (!duplicateIssueByFilingId.has(filing.id)) {
        const issueId = `dup-${filing.id}`;
        duplicateIssueByFilingId.set(filing.id, issueId);
        const dateNote =
          exactMatch.filed?.originalRaw !== filing.filed?.originalRaw
            ? ` One copy used "${exactMatch.filed?.originalRaw ?? ''}" and the other used "${filing.filed?.originalRaw ?? ''}".`
            : '';
        issues.push({
          id: issueId,
          severity: 'medium',
          category: 'duplicate',
          title: `Duplicate filing removed (${filing.id})`,
          explanation: `Filing ${filing.id} (${filing.form}${filing.financialYear ? `, FY ${filing.financialYear.label}` : ''}) appears more than once with identical figures.${dateNote}`,
          handling:
            'Counted once in totals, charts, and the main timeline so figures are not double-counted. You can still inspect the removed copy in the timeline drawer.',
          recommendedCheck: 'Confirm whether this was an accidental re-export or duplicate upload.',
          filingIds: [filing.id],
          financialYear: filing.financialYear?.label,
          rawValue: `Duplicate ${filing.form} entries for ${filing.id}`,
          handledValue: '1 unique filing retained',
        });
      }
      continue;
    }

    // Same ID with *different* data: keep both visible and warn loudly.
    existingList.push(filing);
    uniqueFilings.push(filing);
    conflictingIdSet.add(filing.id);
    if (!reportedConflictIds.has(filing.id)) {
      reportedConflictIds.add(filing.id);
      issues.push({
        id: `conflict-dup-${filing.id}`,
        severity: 'high',
        category: 'conflicting_duplicate',
        title: `Conflicting records share ID ${filing.id}`,
        explanation: `Multiple filings use ID ${filing.id}, but their values do not match.`,
        handling: 'Both records were retained so conflicting official data is never hidden.',
        recommendedCheck: 'Check the source registry document to determine which version is valid.',
        filingIds: [filing.id],
      });
    }
  }

  return {
    uniqueFilings,
    duplicateFilings,
    duplicateIssueByFilingId,
    conflictingIdSet,
  };
}

// ---------------------------------------------------------------------------
// 2. Date-format, invalid-date, unknown-form & mixed-unit audit notes
// ---------------------------------------------------------------------------

function auditParsingNotes(
  allFilings: NormalizedFiling[],
  uniqueFilings: NormalizedFiling[],
  issues: DataIssue[],
): Map<string, string> {
  const dateFormatIssueByKey = new Map<string, string>();
  const unitsSeen = new Set<string>();

  for (const f of allFilings) {
    if (f.filed?.normalizedFormat) {
      const key = `${f.id}|${f.filed.originalRaw}`;
      if (!dateFormatIssueByKey.has(key)) {
        const issueId = `datefmt-${f.id}-${f.filed.originalRaw.replace(/\W+/g, '')}`;
        dateFormatIssueByKey.set(key, issueId);
        issues.push({
          id: issueId,
          severity: 'info',
          category: 'date_format',
          title: `Date format standardized (${f.id})`,
          explanation: `Filing ${f.id} used "${f.filed.originalRaw}" (DD/MM/YYYY) instead of ISO format (YYYY-MM-DD).`,
          handling: `Parsed strictly as Indian DD/MM/YYYY and normalized to "${f.filed.iso}" (${f.filed.display}) for accurate sorting and deduplication.`,
          filingIds: [f.id],
          financialYear: f.financialYear?.label,
          rawValue: f.filed.originalRaw,
          handledValue: `${f.filed.iso} (${f.filed.display})`,
        });
      }
    }

    if (f.filed === null && f.rawFiled !== null && f.rawFiled !== undefined) {
      issues.push({
        id: `baddate-${f.id}-${f.rawIndex}`,
        severity: 'medium',
        category: 'invalid_date',
        title: `Unreadable filing date (${f.id})`,
        explanation: `Filing ${f.id} has a date value "${String(f.rawFiled)}" that is not a valid calendar date.`,
        handling: 'Placed under "Undated" in the timeline so it is never hidden or guessed.',
        recommendedCheck: 'Verify the original filing date from the registry PDF.',
        filingIds: [f.id],
        rawValue: String(f.rawFiled),
        handledValue: 'Shown under Undated',
      });
    }
  }

  for (const f of uniqueFilings) {
    if (f.kind === 'accounts' && f.recognizedUnit) {
      unitsSeen.add(f.recognizedUnit);
    }
    if (f.kind === 'unknown') {
      issues.push({
        id: `unknown-form-${f.id}-${f.rawIndex}`,
        severity: 'info',
        category: 'unknown_form',
        title: `Unrecognized form type (${f.id})`,
        explanation: `Filing ${f.id} has form "${f.form}", which has no specialized analyzer rule.`,
        handling: 'Included safely in the chronological timeline with its raw metadata intact.',
        filingIds: [f.id],
      });
    }
  }

  if (unitsSeen.size > 1) {
    const unitList = [...unitsSeen].sort().join(', ');
    issues.push({
      id: 'mixed-units',
      severity: 'info',
      category: 'unit_normalization',
      title: `Mixed financial units normalized (${unitList})`,
      explanation: `Accounts filings report numbers in multiple units (${unitList}). Comparing raw figures directly would distort the chart.`,
      handling:
        'Converted every monetary value to canonical Indian Rupees (INR) internally. You can toggle display between ₹ Lakhs and ₹ Crores at the top of the page.',
      filingIds: uniqueFilings
        .filter((f): f is AccountsFiling => f.kind === 'accounts')
        .map((f) => f.id),
      rawValue: unitList,
      handledValue: 'Unified canonical INR',
    });
  }

  return dateFormatIssueByKey;
}

// ---------------------------------------------------------------------------
// 3. Accounts resolution, revisions, missing FYs & suspected unit typos
// ---------------------------------------------------------------------------

function resolveAccountsSeries(
  uniqueFilings: NormalizedFiling[],
  issues: DataIssue[],
): {
  financialSeries: FinancialYearPoint[];
  supersededAccountsList: AccountsFiling[];
  missingYearsCount: number;
  accountsYearsReported: number;
} {
  const accountsFilings = uniqueFilings.filter(
    (f): f is AccountsFiling => f.kind === 'accounts' && f.financialYear !== null,
  );

  const byStartYear = new Map<number, AccountsFiling[]>();
  for (const acc of accountsFilings) {
    const startYear = acc.financialYear!.startYear;
    const list = byStartYear.get(startYear);
    if (list) list.push(acc);
    else byStartYear.set(startYear, [acc]);
  }

  if (byStartYear.size === 0) {
    return {
      financialSeries: [],
      supersededAccountsList: [],
      missingYearsCount: 0,
      accountsYearsReported: 0,
    };
  }

  const years = [...byStartYear.keys()].sort((a, b) => a - b);
  const minYear = years[0]!;
  const maxYear = years[years.length - 1]!;

  const financialSeries: FinancialYearPoint[] = [];
  const supersededAccountsList: AccountsFiling[] = [];
  let missingYearsCount = 0;

  for (let startYear = minYear; startYear <= maxYear; startYear++) {
    const label = fyLabelFromStartYear(startYear);
    const candidates = byStartYear.get(startYear);

    if (!candidates || candidates.length === 0) {
      missingYearsCount++;
      const issueId = `missing-fy-${label}`;
      issues.push({
        id: issueId,
        severity: 'high',
        category: 'missing_accounts',
        title: `Missing Accounts filing for FY ${label}`,
        explanation: `No financial statements (Accounts form) were found for FY ${label}, even though filings exist before and after this year.`,
        handling:
          'Shown as an explicit gap ("Missing") on the revenue/profit chart and timeline — never bridged with a misleading straight line.',
        recommendedCheck: `Check MCA records to confirm whether FY ${label} accounts were filed separately or remain pending.`,
        filingIds: [],
        financialYear: label,
        rawValue: 'No filing present',
        handledValue: 'Explicit gap marker',
      });

      financialSeries.push({
        financialYear: label,
        startYear,
        isMissing: true,
        accounts: null,
        supersededAccounts: [],
        revisionDelta: null,
        revenueInr: null,
        profitInr: null,
        marginPct: null,
        unitMismatchHint: null,
        issueIds: [issueId],
      });
      continue;
    }

    // Prefer explicit "Revised" filings, then latest filing date, then later array entry.
    const sorted = [...candidates].sort((a, b) => {
      if (a.isRevised !== b.isRevised) return a.isRevised ? -1 : 1;
      const dateA = a.filed?.iso ?? '0000-01-01';
      const dateB = b.filed?.iso ?? '0000-01-01';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return b.rawIndex - a.rawIndex;
    });

    const active = sorted[0]!;
    const superseded = sorted.slice(1);
    const issueIds: string[] = [];
    let revisionDelta: { revenueDeltaInr: number | null; profitDeltaInr: number | null } | null =
      null;

    if (superseded.length > 0) {
      supersededAccountsList.push(...superseded);
      // Compare active against the earliest original filing
      const earliest = [...superseded].sort(sortByFiledDate)[0]!;
      const revenueDeltaInr =
        active.revenueInr !== null && earliest.revenueInr !== null
          ? active.revenueInr - earliest.revenueInr
          : null;
      const profitDeltaInr =
        active.profitInr !== null && earliest.profitInr !== null
          ? active.profitInr - earliest.profitInr
          : null;
      revisionDelta = { revenueDeltaInr, profitDeltaInr };

      const issueId = `revised-${label}`;
      issueIds.push(issueId);
      issues.push({
        id: issueId,
        severity: 'medium',
        category: 'revision',
        title: `Revised accounts used for FY ${label} (${active.id})`,
        explanation: `Two Accounts filings exist for FY ${label}: ${earliest.id} (original${earliest.filed ? `, ${earliest.filed.display}` : ''}) and ${active.id} (${active.note ?? 'later filing'}${active.filed ? `, ${active.filed.display}` : ''}).`,
        handling: `Used ${active.id} as the authoritative figure and excluded ${earliest.id} from totals. Change vs. original: Revenue ${formatSignedInrCompact(revenueDeltaInr)}, Profit ${formatSignedInrCompact(profitDeltaInr)}.`,
        recommendedCheck: 'Review the revision note in the original filing PDF to understand why figures changed.',
        filingIds: [earliest.id, active.id],
        financialYear: label,
        rawValue: `${earliest.id}: ${formatInrCompact(earliest.revenueInr)} rev / ${formatInrCompact(earliest.profitInr)} profit`,
        handledValue: `${active.id}: ${formatInrCompact(active.revenueInr)} rev / ${formatInrCompact(active.profitInr)} profit`,
      });
    }

    // Contextual note: unusually late filing (>240 days after March 31 FY end)
    if (active.filed) {
      const fyEndIso = `${startYear + 1}-03-31`;
      const daysAfterEnd = daysBetweenIso(fyEndIso, active.filed.iso);
      if (daysAfterEnd > 240) {
        const timingIssueId = `timing-${active.id}`;
        issueIds.push(timingIssueId);
        issues.push({
          id: timingIssueId,
          severity: 'info',
          category: 'filing_timing',
          title: `Accounts filed later than usual window (FY ${label})`,
          explanation: `${active.id} was filed on ${active.filed.display} (${daysAfterEnd} days after the 31 Mar ${startYear + 1} year-end), compared with the typical late-October window.`,
          handling: 'Flagged for context only — official extension windows (such as COVID-era deadlines) are not stored in this JSON.',
          filingIds: [active.id],
          financialYear: label,
          rawValue: active.filed.display,
          handledValue: `${daysAfterEnd} days after FY end`,
        });
      }
    }

    // Contextual note: loss year
    if (active.profitInr !== null && active.profitInr < 0) {
      const lossIssueId = `loss-${label}`;
      issueIds.push(lossIssueId);
      issues.push({
        id: lossIssueId,
        severity: 'info',
        category: 'loss_year',
        title: `Net loss reported in FY ${label}`,
        explanation: `The company reported a loss of ${formatInrCompact(active.profitInr)} on revenue of ${formatInrCompact(active.revenueInr)}${active.marginPct !== null ? ` (${active.marginPct.toFixed(1)}% margin)` : ''}.`,
        handling: 'Highlighted in red on the profit series so loss years stand out clearly.',
        filingIds: [active.id],
        financialYear: label,
      });
    }

    financialSeries.push({
      financialYear: label,
      startYear,
      isMissing: false,
      accounts: active,
      supersededAccounts: superseded,
      revisionDelta,
      revenueInr: active.revenueInr,
      profitInr: active.profitInr,
      marginPct: active.marginPct,
      unitMismatchHint: null,
      issueIds,
    });
  }

  // General outlier heuristic: detect likely lakhs <-> crores unit typos.
  detectUnitOutliers(financialSeries, issues);

  return {
    financialSeries,
    supersededAccountsList,
    missingYearsCount,
    accountsYearsReported: years.length,
  };
}

/**
 * Compares each reported FY revenue against adjacent valid FYs (no hardcoded IDs).
 * Flags cases where a >10× drop/spike aligns cleanly when shifting between lakhs & crores.
 */
function detectUnitOutliers(series: FinancialYearPoint[], issues: DataIssue[]): void {
  const validRows = series.filter(
    (p): p is FinancialYearPoint & { accounts: AccountsFiling; revenueInr: number } =>
      !p.isMissing && p.accounts !== null && p.revenueInr !== null && p.revenueInr > 0,
  );

  // Need at least 3 valid years so we don't invent anomalies on tiny datasets.
  if (validRows.length < 3) return;

  for (let i = 0; i < validRows.length; i++) {
    const current = validRows[i]!;
    const unit = current.accounts.recognizedUnit;
    if (unit !== 'lakhs' && unit !== 'crores') continue;

    const prev = i > 0 ? validRows[i - 1]! : null;
    const next = i < validRows.length - 1 ? validRows[i + 1]! : null;
    const neighbors = [prev, next].filter((n): n is NonNullable<typeof n> => n !== null);
    if (neighbors.length === 0) continue;

    // Geometric mean tracks steady percentage growth better than linear average.
    const baseline =
      neighbors.length === 2
        ? Math.sqrt(neighbors[0]!.revenueInr * neighbors[1]!.revenueInr)
        : neighbors[0]!.revenueInr;

    if (baseline <= 0) continue;

    let hint: UnitMismatchHint | null = null;

    if (unit === 'lakhs' && baseline / current.revenueInr >= 10) {
      const candidateRev = current.revenueInr * 100;
      const ratio = candidateRev / baseline;
      const minR = neighbors.length === 2 ? 0.35 : 0.45;
      const maxR = neighbors.length === 2 ? 2.8 : 2.2;
      if (ratio >= minR && ratio <= maxR) {
        const marginClose = isMarginConsistent(current, neighbors);
        const adjustedProfit =
          current.profitInr !== null ? current.profitInr * 100 : null;
        hint = {
          suggestedUnit: 'crores',
          suggestedMultiplier: 100,
          adjustedRevenueInr: candidateRev,
          adjustedProfitInr: adjustedProfit,
          confidence: marginClose ? 'high' : 'medium',
          reason:
            `Reported as ${current.accounts.originalRevenue ?? ''} lakhs (${formatInrCompact(current.revenueInr)}), which looks like a ~${Math.round(baseline / current.revenueInr)}× drop vs. adjacent years. ` +
            `If the unit was actually crores (${formatInrCompact(candidateRev)} rev${adjustedProfit !== null ? `, ${formatInrCompact(adjustedProfit)} profit` : ''}), it sits right on the trendline` +
            `${marginClose && current.marginPct !== null ? ` and its ${current.marginPct.toFixed(1)}% profit margin matches adjacent years.` : '.'}`,
        };
      }
    } else if (unit === 'crores' && current.revenueInr / baseline >= 10) {
      const candidateRev = current.revenueInr / 100;
      const ratio = candidateRev / baseline;
      const minR = neighbors.length === 2 ? 0.35 : 0.45;
      const maxR = neighbors.length === 2 ? 2.8 : 2.2;
      if (ratio >= minR && ratio <= maxR) {
        const marginClose = isMarginConsistent(current, neighbors);
        const adjustedProfit =
          current.profitInr !== null ? current.profitInr / 100 : null;
        hint = {
          suggestedUnit: 'lakhs',
          suggestedMultiplier: 0.01,
          adjustedRevenueInr: candidateRev,
          adjustedProfitInr: adjustedProfit,
          confidence: marginClose ? 'high' : 'medium',
          reason:
            `Reported as ${current.accounts.originalRevenue ?? ''} crores (${formatInrCompact(current.revenueInr)}), which looks like a ~${Math.round(current.revenueInr / baseline)}× spike vs. adjacent years. ` +
            `If the unit was actually lakhs (${formatInrCompact(candidateRev)}), it sits cleanly on the trendline.`,
        };
      }
    }

    if (hint) {
      current.unitMismatchHint = hint;
      const issueId = `unit-typo-${current.financialYear}`;
      current.issueIds.push(issueId);
      issues.push({
        id: issueId,
        severity: 'high',
        category: 'suspected_unit_error',
        title: `Possible unit typo in FY ${current.financialYear} (${current.accounts.id})`,
        explanation: hint.reason,
        handling:
          'We NEVER silently alter reported figures. Use the "As filed / Estimated crores" toggle on the chart to compare both views transparently.',
        recommendedCheck: `Verify the unit header on the original FY ${current.financialYear} balance sheet / AOC-4 PDF.`,
        filingIds: [current.accounts.id],
        financialYear: current.financialYear,
        rawValue: `${current.accounts.originalRevenue ?? ''} ${unit} (${formatInrCompact(current.revenueInr)})`,
        handledValue: `Flagged · estimated ${formatInrCompact(hint.adjustedRevenueInr)} if ${hint.suggestedUnit}`,
      });
    }
  }
}

function isMarginConsistent(
  current: FinancialYearPoint,
  neighbors: FinancialYearPoint[],
): boolean {
  if (current.marginPct === null) return false;
  const neighborMargins = neighbors
    .map((n) => n.marginPct)
    .filter((m): m is number => m !== null);
  if (neighborMargins.length === 0) return false;
  const avg = neighborMargins.reduce((sum, m) => sum + m, 0) / neighborMargins.length;
  return Math.abs(current.marginPct - avg) <= 10;
}

// ---------------------------------------------------------------------------
// 4. Loan pairing & chronology conflict detection
// ---------------------------------------------------------------------------

function analyzeLoans(uniqueFilings: NormalizedFiling[], issues: DataIssue[]): LoanRecord[] {
  const registrations = uniqueFilings
    .filter((f): f is LoanFiling => f.kind === 'loan_registered')
    .sort(sortByFiledDate);
  const repayments = uniqueFilings
    .filter((f): f is LoanFiling => f.kind === 'loan_repaid')
    .sort(sortByFiledDate);

  const usedRepayments = new Set<LoanFiling>();
  const records: LoanRecord[] = [];

  for (const reg of registrations) {
    const match = repayments.find(
      (rep) =>
        !usedRepayments.has(rep) &&
        rep.lender.toLowerCase().trim() === reg.lender.toLowerCase().trim() &&
        rep.amountInr === reg.amountInr,
    );

    if (match) {
      usedRepayments.add(match);
      const issueIds: string[] = [];
      let status: LoanRecord['status'] = 'repaid';
      let chronologyConflictDays: number | null = null;

      if (reg.filed && match.filed && match.filed.iso < reg.filed.iso) {
        chronologyConflictDays = daysBetweenIso(match.filed.iso, reg.filed.iso);
        status = 'date_conflict';
        const idDiff = compareFilingIdsNumerically(reg.id, match.id);
        const idClue =
          idDiff !== null && idDiff > 0
            ? ` Notably, ${match.id} has a higher filing ID than ${reg.id}, suggesting the repayment date may be a typo.`
            : '';

        const issueId = `loan-date-${reg.id}-${match.id}`;
        issueIds.push(issueId);
        issues.push({
          id: issueId,
          severity: 'high',
          category: 'chronology_conflict',
          title: `Loan repaid before it was registered (${reg.lender})`,
          explanation: `${match.id} records repayment of ${formatInrCompact(match.amountInr)} on ${match.filed.display}, which is ${chronologyConflictDays} days BEFORE ${reg.id} registered the same loan on ${reg.filed.display}.${idClue}`,
          handling:
            'Flagged as a high-severity chronology conflict. We do NOT guess or rewrite the date in the timeline or loan card.',
          recommendedCheck: 'Inspect the original charge creation and satisfaction certificates to verify the actual closure date.',
          filingIds: [reg.id, match.id],
          rawValue: `Registered ${reg.filed.display} (${reg.id}) · Repaid ${match.filed.display} (${match.id})`,
          handledValue: `Flagged: ${chronologyConflictDays}-day conflict`,
        });
      }

      records.push({
        key: `${reg.id}-${match.id}`,
        lender: reg.lender,
        amountInr: reg.amountInr,
        registered: reg,
        repaid: match,
        status,
        chronologyConflictDays,
        issueIds,
      });
    } else {
      records.push({
        key: reg.id,
        lender: reg.lender,
        amountInr: reg.amountInr,
        registered: reg,
        repaid: null,
        status: 'active_or_unrepaid',
        chronologyConflictDays: null,
        issueIds: [],
      });
    }
  }

  for (const rep of repayments) {
    if (usedRepayments.has(rep)) continue;
    const issueId = `loan-orphan-${rep.id}`;
    issues.push({
      id: issueId,
      severity: 'medium',
      category: 'chronology_conflict',
      title: `Loan repayment without matching registration (${rep.id})`,
      explanation: `${rep.id} reports repaying ${formatInrCompact(rep.amountInr)} to ${rep.lender}, with no matching loan registration found in this dataset.`,
      handling: 'Listed separately under Loans so it stays visible for verification.',
      filingIds: [rep.id],
    });
    records.push({
      key: rep.id,
      lender: rep.lender,
      amountInr: rep.amountInr,
      registered: null,
      repaid: rep,
      status: 'repaid_without_registration',
      chronologyConflictDays: null,
      issueIds: [issueId],
    });
  }

  return records;
}

// ---------------------------------------------------------------------------
// 5. Governance: Directors, Capital, Share Allotments & Annual Returns
// ---------------------------------------------------------------------------

function analyzeGovernance(
  uniqueFilings: NormalizedFiling[],
  financialSeries: FinancialYearPoint[],
  issues: DataIssue[],
): GovernanceSummary {
  const incorp = uniqueFilings
    .filter((f): f is IncorporationFiling => f.kind === 'incorporation')
    .sort(sortByFiledDate)[0];

  const directorMap = new Map<string, DirectorTenure>();
  if (incorp) {
    for (const name of incorp.directors) {
      directorMap.set(name.toLowerCase(), {
        name,
        source: 'incorporation',
        joinedDate: incorp.filed,
        leftDate: null,
        active: true,
        joinedFilingId: incorp.id,
        leftFilingId: null,
      });
    }
  }

  const directorEvents = uniqueFilings
    .filter(
      (f): f is DirectorChangeFiling =>
        f.kind === 'director_joined' || f.kind === 'director_left',
    )
    .sort((a, b) => {
      const dateCmp = sortByFiledDate(a, b);
      if (dateCmp !== 0) return dateCmp;
      // On same day, process exits before entries for clean handoff ordering.
      if (a.kind !== b.kind) return a.kind === 'director_left' ? -1 : 1;
      return a.rawIndex - b.rawIndex;
    });

  for (const ev of directorEvents) {
    const key = ev.name.toLowerCase();
    const existing = directorMap.get(key);
    if (ev.kind === 'director_joined') {
      directorMap.set(key, {
        name: ev.name,
        source: 'appointment',
        joinedDate: ev.filed,
        leftDate: null,
        active: true,
        joinedFilingId: ev.id,
        leftFilingId: null,
      });
    } else if (existing) {
      existing.leftDate = ev.filed;
      existing.active = false;
      existing.leftFilingId = ev.id;
    } else {
      directorMap.set(key, {
        name: ev.name,
        source: 'appointment',
        joinedDate: null,
        leftDate: ev.filed,
        active: false,
        joinedFilingId: ev.id,
        leftFilingId: ev.id,
      });
    }
  }

  const directors = [...directorMap.values()];
  const activeDirectorNames = directors.filter((d) => d.active).map((d) => d.name);

  const allotmentsRaw = uniqueFilings
    .filter((f): f is ShareAllotmentFiling => f.kind === 'share_allotment')
    .sort(sortByFiledDate);

  const shareAllotments: ShareAllotmentSummary[] = allotmentsRaw.map((a) => ({
    filingId: a.id,
    date: a.filed,
    shares: a.shares,
    raisedInr: a.raisedInr,
    impliedPricePerShareInr: a.impliedPricePerShareInr,
  }));

  for (const a of allotmentsRaw) {
    if (a.impliedPricePerShareInr !== null && a.shares !== null && a.raisedInr !== null) {
      issues.push({
        id: `share-context-${a.id}`,
        severity: 'info',
        category: 'share_context',
        title: `Implied share price: ₹${a.impliedPricePerShareInr.toLocaleString('en-IN')}/share (${a.id})`,
        explanation: `${a.shares.toLocaleString('en-IN')} shares raised ${formatInrCompact(a.raisedInr)}, implying ₹${a.impliedPricePerShareInr.toLocaleString('en-IN')} per share.`,
        handling:
          'Shown as informational context — face value vs. securities premium split is not included in this JSON.',
        filingIds: [a.id],
      });
    }
  }

  const totalEquityRaisedInr = shareAllotments.reduce(
    (sum, a) => sum + (a.raisedInr ?? 0),
    0,
  );

  const annualReturns = uniqueFilings
    .filter(
      (f): f is AnnualReturnFiling =>
        f.kind === 'annual_return' && f.financialYear !== null,
    )
    .sort((a, b) => a.financialYear!.startYear - b.financialYear!.startYear);

  const shareholderSnapshots: ShareholderSnapshot[] = annualReturns
    .filter((ar) => ar.shareholders !== null)
    .map((ar) => ({
      financialYear: ar.financialYear!.label,
      filedDate: ar.filed,
      count: ar.shareholders!,
      filingId: ar.id,
    }));

  const arYearsPresent = new Set(annualReturns.map((ar) => ar.financialYear!.label));
  const missingAnnualReturnYears = financialSeries
    .map((p) => p.financialYear)
    .filter((fy) => !arYearsPresent.has(fy));

  if (missingAnnualReturnYears.length > 0 && financialSeries.length > 0) {
    const firstSnap = shareholderSnapshots[0];
    const lastSnap = shareholderSnapshots[shareholderSnapshots.length - 1];
    const shareholderNote =
      firstSnap && lastSnap && firstSnap.count !== lastSnap.count
        ? ` Shareholder count moved from ${firstSnap.count} (FY ${firstSnap.financialYear}) to ${lastSnap.count} (FY ${lastSnap.financialYear}), but the exact year of change cannot be confirmed from this dataset.`
        : '';

    issues.push({
      id: 'missing-annual-returns',
      severity: 'medium',
      category: 'missing_annual_return',
      title: `Annual returns missing for ${missingAnnualReturnYears.length} of ${financialSeries.length} FYs`,
      explanation: `No Annual Return filing is included for: ${missingAnnualReturnYears.join(', ')}.${shareholderNote}`,
      handling: 'Listed transparently so ownership gaps are never mistaken for unchanged shareholding.',
      recommendedCheck: 'Download missing MGT-7 / MGT-7A filings to trace year-by-year shareholding changes.',
      filingIds: [],
      rawValue: `Present for ${arYearsPresent.size}/${financialSeries.length} FYs`,
      handledValue: `Missing: ${missingAnnualReturnYears.join(', ')}`,
    });
  }

  return {
    incorporationDate: incorp?.filed ?? null,
    incorporationCapitalInr: incorp?.capitalInr ?? null,
    directors,
    activeDirectorNames,
    shareAllotments,
    totalEquityRaisedInr,
    shareholderSnapshots,
    missingAnnualReturnYears,
  };
}

// ---------------------------------------------------------------------------
// Combined analysis entry point
// ---------------------------------------------------------------------------

export interface AnalyzedDataset {
  uniqueFilings: NormalizedFiling[];
  duplicateFilings: NormalizedFiling[];
  supersededAccounts: AccountsFiling[];
  duplicateIssueByFilingId: Map<string, string>;
  dateFormatIssueByKey: Map<string, string>;
  financialSeries: FinancialYearPoint[];
  governance: GovernanceSummary;
  loans: LoanRecord[];
  issues: DataIssue[];
  issueCounts: IssueCounts;
  stats: PipelineStats;
  hasSuspectedUnitError: boolean;
}

const SEVERITY_ORDER: Record<IssueSeverity, number> = {
  high: 0,
  medium: 1,
  info: 2,
};

export function analyzeParsedFilings(
  rawFilings: NormalizedFiling[],
  rawFilingCount: number,
): AnalyzedDataset {
  const issues: DataIssue[] = [];

  const dedup = deduplicateFilings(rawFilings, issues);
  const dateFormatIssueByKey = auditParsingNotes(rawFilings, dedup.uniqueFilings, issues);
  const accountsResult = resolveAccountsSeries(dedup.uniqueFilings, issues);
  const loans = analyzeLoans(dedup.uniqueFilings, issues);
  const governance = analyzeGovernance(dedup.uniqueFilings, accountsResult.financialSeries, issues);

  // Sort issues High -> Medium -> Info while preserving discovery order inside each group.
  const sortedIssues = [...issues].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  );

  const issueCounts: IssueCounts = {
    high: sortedIssues.filter((i) => i.severity === 'high').length,
    medium: sortedIssues.filter((i) => i.severity === 'medium').length,
    info: sortedIssues.filter((i) => i.severity === 'info').length,
    total: sortedIssues.length,
  };

  const stats: PipelineStats = {
    rawFilingCount,
    uniqueFilingCount: dedup.uniqueFilings.length,
    duplicatesRemoved: dedup.duplicateFilings.length,
    supersededCount: accountsResult.supersededAccountsList.length,
    missingFinancialYearsCount: accountsResult.missingYearsCount,
    accountsYearsReported: accountsResult.accountsYearsReported,
  };

  return {
    uniqueFilings: dedup.uniqueFilings,
    duplicateFilings: dedup.duplicateFilings,
    supersededAccounts: accountsResult.supersededAccountsList,
    duplicateIssueByFilingId: dedup.duplicateIssueByFilingId,
    dateFormatIssueByKey,
    financialSeries: accountsResult.financialSeries,
    governance,
    loans,
    issues: sortedIssues,
    issueCounts,
    stats,
    hasSuspectedUnitError: accountsResult.financialSeries.some(
      (p) => p.unitMismatchHint !== null,
    ),
  };
}
