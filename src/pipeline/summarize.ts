/**
 * Step 4b: Executive Summary & Timeline Builder (pure TypeScript).
 *
 * Turns AnalyzedDataset into the final CompanyStory view model consumed by React:
 *   - 1-minute plain-English summary bullets
 *   - Chronological, year-grouped story timeline (with optional raw/superseded rows)
 *   - Safe empty/error CompanyStory objects so the UI never crashes
 */

import {
  analyzeParsedFilings,
  formatInrCompact,
  formatSignedInrCompact,
  type AnalyzedDataset,
} from './analyze';
import { parseDatasetObject, parseDatasetText, type ParsedDatasetResult } from './parse';
import type {
  CompanyStory,
  NormalizedFiling,
  TimelineBadge,
  TimelineEvent,
  TimelineYearGroup,
} from './types';

function buildEmptyGovernance() {
  return {
    incorporationDate: null,
    incorporationCapitalInr: null,
    directors: [],
    activeDirectorNames: [],
    shareAllotments: [],
    totalEquityRaisedInr: 0,
    shareholderSnapshots: [],
    missingAnnualReturnYears: [],
  };
}

function buildExecutiveSummary(
  companyName: string,
  analyzed: AnalyzedDataset,
): string[] {
  const sentences: string[] = [];
  const { governance, financialSeries, loans, issueCounts, stats } = analyzed;

  // 1. Founding sentence
  if (governance.incorporationDate) {
    const foundingDirectors = governance.directors
      .filter((d) => d.source === 'incorporation')
      .map((d) => d.name);
    const capitalPart =
      governance.incorporationCapitalInr !== null
        ? ` with ${formatInrCompact(governance.incorporationCapitalInr)} initial capital`
        : '';
    const directorPart =
      foundingDirectors.length > 0 ? ` by ${foundingDirectors.join(' and ')}` : '';
    sentences.push(
      `${companyName} was incorporated on ${governance.incorporationDate.display}${directorPart}${capitalPart}.`,
    );
  } else {
    sentences.push(
      `${companyName} has ${stats.uniqueFilingCount} unique filings across the submitted dataset.`,
    );
  }

  // 2. Revenue & profit journey sentence
  const validYears = financialSeries.filter(
    (p) => !p.isMissing && p.revenueInr !== null && p.profitInr !== null,
  );
  if (validYears.length >= 2) {
    const first = validYears[0]!;
    const latest = validYears[validYears.length - 1]!;
    const firstRev = first.revenueInr!;
    const latestRev = latest.revenueInr!;
    const multiple = firstRev > 0 ? latestRev / firstRev : null;
    const growthPart =
      multiple !== null && multiple >= 1.5
        ? ` (about ${multiple.toFixed(0)}× growth)`
        : '';
    const latestProfitWord = latest.profitInr! >= 0 ? 'profit' : 'loss';
    const lossYears = validYears
      .filter((p) => p.profitInr! < 0)
      .map((p) => p.financialYear);
    const lossNote =
      lossYears.length > 0
        ? ` It recorded net losses in ${lossYears.join(' and ')}.`
        : '';

    sentences.push(
      `Reported revenue grew from ${formatInrCompact(firstRev)} in FY ${first.financialYear} to ${formatInrCompact(latestRev)} in FY ${latest.financialYear}${growthPart}, reaching a net ${latestProfitWord} of ${formatInrCompact(latest.profitInr!)}.${lossNote}`,
    );
  } else if (validYears.length === 1) {
    const only = validYears[0]!;
    sentences.push(
      `FY ${only.financialYear} reports ${formatInrCompact(only.revenueInr!)} in revenue and ${formatInrCompact(only.profitInr!)} in net profit/loss.`,
    );
  }

  // 3. Capital, ownership & debt sentence
  const milestoneParts: string[] = [];
  if (governance.totalEquityRaisedInr > 0) {
    milestoneParts.push(`raised ${formatInrCompact(governance.totalEquityRaisedInr)} in equity`);
  }
  const departed = governance.directors.filter((d) => !d.active);
  const appointed = governance.directors.filter((d) => d.source === 'appointment' && d.active);
  if (departed.length > 0 && appointed.length > 0) {
    milestoneParts.push(
      `refreshed its board (${departed.map((d) => d.name).join(', ')} exited; ${appointed.map((d) => d.name).join(', ')} joined)`,
    );
  }
  if (loans.length > 0) {
    const hasConflict = loans.some((l) => l.status === 'date_conflict');
    milestoneParts.push(
      hasConflict
        ? `logged ${loans.length} bank loan${loans.length > 1 ? 's' : ''} (with a repayment date conflict)`
        : `logged ${loans.length} bank loan${loans.length > 1 ? 's' : ''}`,
    );
  }
  if (milestoneParts.length > 0) {
    sentences.push(`Along the way, the company ${milestoneParts.join(', ')}.`);
  }

  // 4. Data-health alert sentence
  if (issueCounts.high > 0 || issueCounts.medium > 0) {
    const parts: string[] = [];
    if (stats.duplicatesRemoved > 0) {
      parts.push(`${stats.duplicatesRemoved} duplicate removed`);
    }
    if (stats.supersededCount > 0) {
      parts.push(`${stats.supersededCount} revised filing handled`);
    }
    if (stats.missingFinancialYearsCount > 0) {
      parts.push(`${stats.missingFinancialYearsCount} missing FY`);
    }
    if (analyzed.hasSuspectedUnitError) {
      parts.push('1 suspected unit typo');
    }
    if (loans.some((l) => l.status === 'date_conflict')) {
      parts.push('1 loan date conflict');
    }
    if (parts.length > 0) {
      sentences.push(`Data checks flagged key items before drawing conclusions: ${parts.join(' · ')}.`);
    }
  }

  return sentences;
}

function buildTimelineEvent(
  filing: NormalizedFiling,
  analyzed: AnalyzedDataset,
  options: { isDuplicate: boolean; isSuperseded: boolean },
): TimelineEvent {
  const badges: TimelineBadge[] = [];
  const issueIds: string[] = [];
  const details: string[] = [];

  if (options.isDuplicate) {
    const dupIssueId = analyzed.duplicateIssueByFilingId.get(filing.id);
    badges.push({ label: 'Duplicate removed', tone: 'warning', issueId: dupIssueId });
    if (dupIssueId) issueIds.push(dupIssueId);
  }

  if (filing.filed?.normalizedFormat) {
    const key = `${filing.id}|${filing.filed.originalRaw}`;
    const fmtIssueId = analyzed.dateFormatIssueByKey.get(key);
    badges.push({ label: 'Date standardized', tone: 'info', issueId: fmtIssueId });
    if (fmtIssueId) issueIds.push(fmtIssueId);
    details.push(`Raw date: "${filing.filed.originalRaw}" → normalized to ${filing.filed.iso}`);
  }

  let title = filing.form;
  let summary = filing.note ? `Note: ${filing.note}` : 'Corporate filing recorded.';

  switch (filing.kind) {
    case 'incorporation': {
      title = 'Company incorporated';
      const cap =
        filing.capitalInr !== null
          ? formatInrCompact(filing.capitalInr)
          : 'unspecified capital';
      const dirs = filing.directors.length > 0 ? filing.directors.join(', ') : 'none listed';
      summary = `Incorporated with ${cap} initial capital. Founding directors: ${dirs}.`;
      break;
    }

    case 'accounts': {
      const fyLabel = filing.financialYear?.label ?? 'Unknown FY';
      title = `Accounts — FY ${fyLabel}`;
      const rev = formatInrCompact(filing.revenueInr);
      const prof = formatInrCompact(filing.profitInr);
      const marginPart =
        filing.marginPct !== null ? ` (${filing.marginPct.toFixed(1)}% margin)` : '';
      summary = `Revenue ${rev} · Net ${filing.profitInr !== null && filing.profitInr < 0 ? 'loss' : 'profit'} ${prof}${marginPart}.`;

      if (filing.originalUnit && filing.originalRevenue !== null) {
        details.push(
          `As filed: ${filing.originalRevenue} ${filing.originalUnit} rev, ${filing.originalProfit ?? 'N/A'} ${filing.originalUnit} profit`,
        );
      }

      const fyPoint = analyzed.financialSeries.find((p) => p.financialYear === fyLabel);

      if (options.isSuperseded) {
        const revIssueId = `revised-${fyLabel}`;
        badges.push({ label: 'Superseded', tone: 'neutral', issueId: revIssueId });
        issueIds.push(revIssueId);
      } else if (fyPoint?.revisionDelta) {
        const revIssueId = `revised-${fyLabel}`;
        badges.push({ label: 'Revised', tone: 'warning', issueId: revIssueId });
        issueIds.push(revIssueId);
        details.push(
          `vs. original: Revenue ${formatSignedInrCompact(fyPoint.revisionDelta.revenueDeltaInr)}, Profit ${formatSignedInrCompact(fyPoint.revisionDelta.profitDeltaInr)}`,
        );
      }

      if (!options.isSuperseded && fyPoint?.unitMismatchHint) {
        const unitIssueId = `unit-typo-${fyLabel}`;
        badges.push({ label: 'Possible unit typo', tone: 'danger', issueId: unitIssueId });
        issueIds.push(unitIssueId);
        details.push(
          `If actually ${fyPoint.unitMismatchHint.suggestedUnit}: ${formatInrCompact(fyPoint.unitMismatchHint.adjustedRevenueInr)} rev`,
        );
      }

      if (!options.isSuperseded && filing.profitInr !== null && filing.profitInr < 0) {
        badges.push({ label: 'Loss year', tone: 'danger', issueId: `loss-${fyLabel}` });
      }
      break;
    }

    case 'annual_return': {
      const fyLabel = filing.financialYear?.label ?? 'Unknown FY';
      title = `Annual return — FY ${fyLabel}`;
      summary =
        filing.shareholders !== null
          ? `Reported ${filing.shareholders} shareholder${filing.shareholders === 1 ? '' : 's'}.`
          : 'Annual return filed (shareholder count not provided).';
      break;
    }

    case 'share_allotment': {
      title = 'Shares allotted';
      const raised = formatInrCompact(filing.raisedInr);
      const sharesTxt =
        filing.shares !== null ? `${filing.shares.toLocaleString('en-IN')} shares` : 'shares';
      const priceTxt =
        filing.impliedPricePerShareInr !== null
          ? ` (~₹${filing.impliedPricePerShareInr.toLocaleString('en-IN')}/share)`
          : '';
      summary = `Allotted ${sharesTxt}, raising ${raised}${priceTxt}.`;
      break;
    }

    case 'loan_registered': {
      title = `Loan registered — ${filing.lender}`;
      summary = `Registered charge of ${formatInrCompact(filing.amountInr)} with ${filing.lender}.`;
      const linked = analyzed.loans.find((l) => l.registered?.id === filing.id);
      if (linked?.status === 'date_conflict') {
        const cid = linked.issueIds[0];
        badges.push({ label: 'Date conflict', tone: 'danger', issueId: cid });
        if (cid) issueIds.push(cid);
      }
      break;
    }

    case 'loan_repaid': {
      title = `Loan repaid — ${filing.lender}`;
      summary = `Recorded repayment of ${formatInrCompact(filing.amountInr)} to ${filing.lender}.`;
      const linked = analyzed.loans.find((l) => l.repaid?.id === filing.id);
      if (linked?.status === 'date_conflict') {
        const cid = linked.issueIds[0];
        badges.push({ label: 'Date conflict', tone: 'danger', issueId: cid });
        if (cid) issueIds.push(cid);
        details.push(
          `Dated ${linked.chronologyConflictDays} days before loan registration (${linked.registered?.filed?.display ?? ''})`,
        );
      }
      break;
    }

    case 'director_left': {
      title = `Director left — ${filing.name}`;
      summary = `${filing.name} stepped down from the board.`;
      break;
    }

    case 'director_joined': {
      title = `Director joined — ${filing.name}`;
      summary = `${filing.name} joined the board of directors.`;
      break;
    }

    default: {
      badges.push({ label: 'Unrecognized form', tone: 'info' });
      break;
    }
  }

  return {
    eventKey: `${filing.id}-${filing.rawIndex}-${options.isDuplicate ? 'dup' : options.isSuperseded ? 'sup' : 'act'}`,
    filingId: filing.id,
    kind: filing.kind,
    title,
    summary,
    details,
    filed: filing.filed,
    sortDateIso: filing.filed?.iso ?? '9999-12-31',
    financialYear: filing.financialYear?.label ?? null,
    badges,
    isDuplicate: options.isDuplicate,
    isSuperseded: options.isSuperseded,
    raw: filing.raw,
    issueIds: [...new Set(issueIds)],
  };
}

function buildTimelineYears(analyzed: AnalyzedDataset): TimelineYearGroup[] {
  const supersededSet = new Set(analyzed.supersededAccounts);
  const events: TimelineEvent[] = [];

  for (const filing of analyzed.uniqueFilings) {
    events.push(
      buildTimelineEvent(filing, analyzed, {
        isDuplicate: false,
        isSuperseded: filing.kind === 'accounts' && supersededSet.has(filing),
      }),
    );
  }

  for (const dup of analyzed.duplicateFilings) {
    events.push(
      buildTimelineEvent(dup, analyzed, {
        isDuplicate: true,
        isSuperseded: false,
      }),
    );
  }

  // Insert explicit gap markers for missing FY accounts around expected Oct filing window.
  for (const point of analyzed.financialSeries) {
    if (!point.isMissing) continue;
    const expectedFilingYear = point.startYear + 1;
    const issueId = `missing-fy-${point.financialYear}`;
    events.push({
      eventKey: `missing-fy-${point.financialYear}`,
      filingId: '—',
      kind: 'missing_accounts',
      title: `Missing Accounts — FY ${point.financialYear}`,
      summary: `No financial statements were filed for FY ${point.financialYear} in this dataset.`,
      details: [`Expected around Oct ${expectedFilingYear}`],
      filed: null,
      sortDateIso: `${expectedFilingYear}-10-31`,
      financialYear: point.financialYear,
      badges: [{ label: 'Missing filing', tone: 'danger', issueId }],
      isDuplicate: false,
      isSuperseded: false,
      issueIds: [issueId],
    });
  }

  events.sort((a, b) => {
    if (a.sortDateIso !== b.sortDateIso) return a.sortDateIso.localeCompare(b.sortDateIso);
    if (a.isDuplicate !== b.isDuplicate) return a.isDuplicate ? 1 : -1;
    if (a.isSuperseded !== b.isSuperseded) return a.isSuperseded ? 1 : -1;
    return a.filingId.localeCompare(b.filingId);
  });

  const groups = new Map<string, TimelineYearGroup>();
  for (const ev of events) {
    const isUndated = ev.filed === null && ev.kind !== 'missing_accounts';
    const sortYear = isUndated
      ? 9999
      : Number(ev.sortDateIso.slice(0, 4));
    const yearLabel = isUndated ? 'Undated' : String(sortYear);

    const group = groups.get(yearLabel);
    if (group) {
      group.events.push(ev);
    } else {
      groups.set(yearLabel, { yearLabel, sortYear, events: [ev] });
    }
  }

  return [...groups.values()].sort((a, b) => a.sortYear - b.sortYear);
}

function finalizeStory(parsed: ParsedDatasetResult): CompanyStory {
  if (parsed.status === 'error') {
    return {
      status: 'error',
      companyName: 'Unable to load company',
      sourceNote: null,
      errorMessage: parsed.errorMessage,
      parseWarnings: parsed.warnings,
      stats: {
        rawFilingCount: 0,
        uniqueFilingCount: 0,
        duplicatesRemoved: 0,
        supersededCount: 0,
        missingFinancialYearsCount: 0,
        accountsYearsReported: 0,
      },
      issueCounts: { high: 0, medium: 0, info: 0, total: 0 },
      hasSuspectedUnitError: false,
      executiveSummary: [],
      financialSeries: [],
      governance: buildEmptyGovernance(),
      loans: [],
      timelineYears: [],
      issues: [],
    };
  }

  if (parsed.status === 'empty') {
    return {
      status: 'empty',
      companyName: parsed.companyName,
      sourceNote: parsed.sourceNote,
      errorMessage: null,
      parseWarnings: parsed.warnings,
      stats: {
        rawFilingCount: 0,
        uniqueFilingCount: 0,
        duplicatesRemoved: 0,
        supersededCount: 0,
        missingFinancialYearsCount: 0,
        accountsYearsReported: 0,
      },
      issueCounts: { high: 0, medium: 0, info: 0, total: 0 },
      hasSuspectedUnitError: false,
      executiveSummary: [],
      financialSeries: [],
      governance: buildEmptyGovernance(),
      loans: [],
      timelineYears: [],
      issues: [],
    };
  }

  const analyzed = analyzeParsedFilings(parsed.filings, parsed.rawFilingCount);
  const executiveSummary = buildExecutiveSummary(parsed.companyName, analyzed);
  const timelineYears = buildTimelineYears(analyzed);

  return {
    status: 'ok',
    companyName: parsed.companyName,
    sourceNote: parsed.sourceNote,
    errorMessage: null,
    parseWarnings: parsed.warnings,
    stats: analyzed.stats,
    issueCounts: analyzed.issueCounts,
    hasSuspectedUnitError: analyzed.hasSuspectedUnitError,
    executiveSummary,
    financialSeries: analyzed.financialSeries,
    governance: analyzed.governance,
    loans: analyzed.loans,
    timelineYears,
    issues: analyzed.issues,
  };
}

/** Main entry point for raw JSON text (pasted or uploaded by a user). */
export function buildCompanyStoryFromText(rawText: string): CompanyStory {
  return finalizeStory(parseDatasetText(rawText));
}

/** Main entry point for already-parsed JSON objects (bundled sample dataset). */
export function buildCompanyStoryFromObject(input: unknown): CompanyStory {
  return finalizeStory(parseDatasetObject(input));
}
