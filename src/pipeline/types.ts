/**
 * Pure TypeScript data contracts for the "A Company's Story" pipeline.
 *
 * Four layers keep the flow easy to trace from raw JSON to UI:
 *   1. Raw input       (untrusted JSON shape)
 *   2. Normalized      (validated dates, INR amounts, typed filing union)
 *   3. Data issues     (transparent audit log of every problem found)
 *   4. CompanyStory    (view model consumed by React components)
 *
 * No React, chart, or DOM types belong in this file.
 */

// ---------------------------------------------------------------------------
// 1. Raw input layer (untrusted)
// ---------------------------------------------------------------------------

/** Shape we expect at the top level of an input JSON document, treated defensively. */
export interface RawDataset {
  note?: unknown;
  company?: unknown;
  filings?: unknown;
  [key: string]: unknown;
}

/** A single filing object before validation. Every field may be missing or malformed. */
export type RawFiling = Record<string, unknown>;

// ---------------------------------------------------------------------------
// 2. Shared primitives & normalized domain layer
// ---------------------------------------------------------------------------

/** Monetary units supported by MCA/sample accounts filings. */
export type MoneyUnit = 'rupees' | 'lakhs' | 'crores';

/** Display unit toggled by the reader in the UI. */
export type DisplayUnit = 'lakhs' | 'crores';

/** Calendar date parsed strictly from ISO (YYYY-MM-DD) or Indian DD/MM/YYYY. */
export interface ParsedDate {
  /** Canonical sortable ISO date string (YYYY-MM-DD). */
  iso: string;
  /** Human-friendly display form, e.g. "29 Oct 2019". */
  display: string;
  /** 4-digit calendar year extracted from iso. */
  year: number;
  /** Exact string found in the raw JSON input. */
  originalRaw: string;
  /** True when input was non-ISO (e.g. DD/MM/YYYY) and normalized to ISO. */
  normalizedFormat: boolean;
}

/** Normalized Indian financial year, e.g. "2021-22" with startYear 2021. */
export interface FinancialYear {
  /** Canonical short label, e.g. "2021-22". */
  label: string;
  /** Starting calendar year (2021 for "2021-22"), used for chronological sorting. */
  startYear: number;
}

/** Discriminated kinds for every filing type we understand (plus safe fallback). */
export type FilingKind =
  | 'incorporation'
  | 'accounts'
  | 'annual_return'
  | 'share_allotment'
  | 'loan_registered'
  | 'loan_repaid'
  | 'director_left'
  | 'director_joined'
  | 'unknown';

interface NormalizedFilingBase {
  /** Filing identifier as reported (fallback generated only if missing). */
  id: string;
  /** True when the raw filing omitted an ID and we assigned a synthetic one. */
  idWasMissing: boolean;
  /** Original form name from raw JSON. */
  form: string;
  /** Parsed filing date, or null if missing/invalid. */
  filed: ParsedDate | null;
  /** Raw unparsed date value, kept for diagnostics if filed is null. */
  rawFiled: unknown;
  /** Parsed financial year when present (null for event filings like loans). */
  financialYear: FinancialYear | null;
  /** Original note string if supplied (e.g. "Revised"). */
  note: string | null;
  /** Original array index in the input JSON (0-based). */
  rawIndex: number;
  /** Unmodified raw filing object for auditing & tooltips. */
  raw: RawFiling;
}

export interface IncorporationFiling extends NormalizedFilingBase {
  kind: 'incorporation';
  directors: string[];
  capitalInr: number | null;
}

export interface AccountsFiling extends NormalizedFilingBase {
  kind: 'accounts';
  /** Original unit label reported in the JSON (lowercased if string). */
  originalUnit: string | null;
  /** Canonical recognized MoneyUnit, or null if unsupported/missing. */
  recognizedUnit: MoneyUnit | null;
  /** Unconverted revenue figure exactly as filed. */
  originalRevenue: number | null;
  /** Unconverted profit figure exactly as filed (may be negative). */
  originalProfit: number | null;
  /** Revenue converted to canonical INR (null if missing or unit unknown). */
  revenueInr: number | null;
  /** Profit converted to canonical INR (null if missing or unit unknown). */
  profitInr: number | null;
  /** Net profit margin percentage (profit / revenue * 100), null if undefined. */
  marginPct: number | null;
  /** True when note indicates this filing revises an earlier one. */
  isRevised: boolean;
}

export interface AnnualReturnFiling extends NormalizedFilingBase {
  kind: 'annual_return';
  shareholders: number | null;
}

export interface ShareAllotmentFiling extends NormalizedFilingBase {
  kind: 'share_allotment';
  shares: number | null;
  raisedInr: number | null;
  impliedPricePerShareInr: number | null;
}

export interface LoanFiling extends NormalizedFilingBase {
  kind: 'loan_registered' | 'loan_repaid';
  lender: string;
  amountInr: number | null;
}

export interface DirectorChangeFiling extends NormalizedFilingBase {
  kind: 'director_left' | 'director_joined';
  name: string;
}

export interface UnknownFiling extends NormalizedFilingBase {
  kind: 'unknown';
}

export type NormalizedFiling =
  | IncorporationFiling
  | AccountsFiling
  | AnnualReturnFiling
  | ShareAllotmentFiling
  | LoanFiling
  | DirectorChangeFiling
  | UnknownFiling;

// ---------------------------------------------------------------------------
// 3. Data quality & audit layer
// ---------------------------------------------------------------------------

export type IssueSeverity = 'high' | 'medium' | 'info';

export type IssueCategory =
  | 'input_error'
  | 'date_format'
  | 'invalid_date'
  | 'duplicate'
  | 'conflicting_duplicate'
  | 'unit_normalization'
  | 'suspected_unit_error'
  | 'revision'
  | 'missing_accounts'
  | 'missing_annual_return'
  | 'chronology_conflict'
  | 'filing_timing'
  | 'unknown_form'
  | 'loss_year'
  | 'share_context';

export interface DataIssue {
  /** Stable unique ID so UI badges can link directly to this audit card. */
  id: string;
  severity: IssueSeverity;
  category: IssueCategory;
  /** Short, plain-English headline for non-technical readers. */
  title: string;
  /** Clear description of what was found in the raw data. */
  explanation: string;
  /** Transparent statement of how this page handled the issue. */
  handling: string;
  /** Optional practical next step for a CA, lawyer, or reviewer. */
  recommendedCheck?: string;
  /** Related filing IDs (may be empty for missing-year or input-level issues). */
  filingIds: string[];
  /** Related financial year label, if applicable. */
  financialYear?: string;
  /** Raw value(s) formatted for inspection. */
  rawValue?: string;
  /** Normalized or handled value formatted for comparison. */
  handledValue?: string;
}

// ---------------------------------------------------------------------------
// 4. View-model layer (consumed by React UI)
// ---------------------------------------------------------------------------

export interface UnitMismatchHint {
  suggestedUnit: MoneyUnit;
  /** Factor needed to correct the filed unit (e.g. 100 for lakhs -> crores). */
  suggestedMultiplier: number;
  adjustedRevenueInr: number | null;
  adjustedProfitInr: number | null;
  /** Human-readable explanation of why this year looks mislabeled. */
  reason: string;
  confidence: 'high' | 'medium';
}

export interface RevisionDelta {
  revenueDeltaInr: number | null;
  profitDeltaInr: number | null;
}

export interface FinancialYearPoint {
  financialYear: string;
  startYear: number;
  /** True when no Accounts filing exists for this FY (explicit gap on charts). */
  isMissing: boolean;
  /** Active (authoritative) accounts filing for this FY; null if missing. */
  accounts: AccountsFiling | null;
  /** Earlier filings replaced by a revised/later filing for the same FY. */
  supersededAccounts: AccountsFiling[];
  /** Difference (active minus original) when a revision occurred. */
  revisionDelta: RevisionDelta | null;
  /** Canonical INR figures as filed (null when missing). */
  revenueInr: number | null;
  profitInr: number | null;
  /** Profit margin % (unchanged by uniform unit scaling). */
  marginPct: number | null;
  /** Present when revenue looks like a unit mislabel (e.g. lakhs instead of crores). */
  unitMismatchHint: UnitMismatchHint | null;
  /** Linked DataIssue IDs affecting this financial year. */
  issueIds: string[];
}

export type LoanStatus =
  | 'repaid'
  | 'active_or_unrepaid'
  | 'repaid_without_registration'
  | 'date_conflict';

export interface LoanRecord {
  key: string;
  lender: string;
  amountInr: number | null;
  registered: LoanFiling | null;
  repaid: LoanFiling | null;
  status: LoanStatus;
  /** Positive count of days repayment predates registration when conflicting. */
  chronologyConflictDays: number | null;
  issueIds: string[];
}

export interface DirectorTenure {
  name: string;
  source: 'incorporation' | 'appointment';
  joinedDate: ParsedDate | null;
  leftDate: ParsedDate | null;
  active: boolean;
  joinedFilingId: string;
  leftFilingId: string | null;
}

export interface ShareAllotmentSummary {
  filingId: string;
  date: ParsedDate | null;
  shares: number | null;
  raisedInr: number | null;
  impliedPricePerShareInr: number | null;
}

export interface ShareholderSnapshot {
  financialYear: string;
  filedDate: ParsedDate | null;
  count: number;
  filingId: string;
}

export interface GovernanceSummary {
  incorporationDate: ParsedDate | null;
  incorporationCapitalInr: number | null;
  directors: DirectorTenure[];
  activeDirectorNames: string[];
  shareAllotments: ShareAllotmentSummary[];
  totalEquityRaisedInr: number;
  shareholderSnapshots: ShareholderSnapshot[];
  missingAnnualReturnYears: string[];
}

export type TimelineBadgeTone = 'neutral' | 'info' | 'warning' | 'danger' | 'success';

export interface TimelineBadge {
  label: string;
  tone: TimelineBadgeTone;
  issueId?: string;
}

export interface TimelineEvent {
  /** Unique React key safe even for duplicate IDs. */
  eventKey: string;
  filingId: string;
  kind: FilingKind | 'missing_accounts';
  title: string;
  summary: string;
  /** Optional concise extra facts (e.g. unit conversion, delta vs original). */
  details: string[];
  filed: ParsedDate | null;
  sortDateIso: string;
  financialYear: string | null;
  badges: TimelineBadge[];
  /** Hidden by default in the story timeline unless "Show raw/superseded" is on. */
  isDuplicate: boolean;
  isSuperseded: boolean;
  raw?: RawFiling;
  issueIds: string[];
}

export interface TimelineYearGroup {
  /** Calendar year label (e.g. "2022") or "Undated" if filing date is invalid/missing. */
  yearLabel: string;
  sortYear: number;
  events: TimelineEvent[];
}

export interface IssueCounts {
  high: number;
  medium: number;
  info: number;
  total: number;
}

export interface PipelineStats {
  rawFilingCount: number;
  uniqueFilingCount: number;
  duplicatesRemoved: number;
  supersededCount: number;
  missingFinancialYearsCount: number;
  accountsYearsReported: number;
}

export type StoryStatus = 'ok' | 'empty' | 'error';

export interface CompanyStory {
  status: StoryStatus;
  companyName: string;
  /** Optional top-level note from JSON (e.g. "This company and every figure are made up."). */
  sourceNote: string | null;
  /** Human-readable error message when status === 'error'. */
  errorMessage: string | null;
  /** Non-fatal warnings encountered while parsing the input JSON. */
  parseWarnings: string[];
  stats: PipelineStats;
  issueCounts: IssueCounts;
  /** True when at least one FY accounts row has a suspected unit mislabel. */
  hasSuspectedUnitError: boolean;
  /** Concise 1-minute plain-English sentences describing the company's journey. */
  executiveSummary: string[];
  /** Chronological financial series including explicit missing-FY gap rows. */
  financialSeries: FinancialYearPoint[];
  /** Chronological governance, capital, and ownership overview. */
  governance: GovernanceSummary;
  /** Paired loan registrations and repayments with chronology checks. */
  loans: LoanRecord[];
  /** Year-grouped story timeline (includes flagged duplicates/superseded for toggle). */
  timelineYears: TimelineYearGroup[];
  /** Full transparent audit log sorted High -> Medium -> Info. */
  issues: DataIssue[];
}
