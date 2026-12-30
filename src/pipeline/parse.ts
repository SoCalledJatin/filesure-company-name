/**
 * Step 3: Parsing & Normalization (pure TypeScript, zero React imports).
 *
 * Converts untrusted JSON text or objects into validated, canonical domain records:
 *   - Strict calendar date parsing (ISO YYYY-MM-DD and Indian DD/MM/YYYY)
 *   - Financial year normalization ("2016-17", "FY 2016-2017", en-dash)
 *   - Monetary unit conversion to canonical INR (avoiding float drift)
 *   - Defensive handling for empty, broken, partial, or unknown records
 */

import type {
  AccountsFiling,
  AnnualReturnFiling,
  DirectorChangeFiling,
  FilingKind,
  FinancialYear,
  IncorporationFiling,
  LoanFiling,
  MoneyUnit,
  NormalizedFiling,
  ParsedDate,
  RawDataset,
  RawFiling,
  ShareAllotmentFiling,
  UnknownFiling,
} from './types';

export const UNIT_TO_INR: Record<MoneyUnit, number> = {
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_DATE_RE = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;
const FY_RE = /^(?:fy\s*)?(\d{4})\s*[-–/]\s*(\d{2}|\d{4})$/i;

// ---------------------------------------------------------------------------
// Primitive helpers
// ---------------------------------------------------------------------------

/** Returns a trimmed non-empty string, or null if missing/blank/wrong type. */
function toNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Safely parses a finite number. Accepts numbers and comma-formatted numeric
 * strings (e.g. "18,40,000"), rejecting NaN, Infinity, booleans, and blank strings.
 */
export function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (cleaned.length === 0) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Rounds to 2 decimal places (paise) to avoid JavaScript binary float artifacts
 * such as 6.38 * 10_000_000 === 63799999.99999999.
 */
function roundToPaise(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Checks that a (year, month, day) triple is a real calendar date (no Feb 31). */
function isRealCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (year < 1800 || year > 2200) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function buildParsedDate(
  year: number,
  month: number,
  day: number,
  originalRaw: string,
  normalizedFormat: boolean,
): ParsedDate {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const monthLabel = MONTH_NAMES[month - 1] ?? '';
  return {
    iso: `${year}-${mm}-${dd}`,
    display: `${day} ${monthLabel} ${year}`,
    year,
    originalRaw,
    normalizedFormat,
  };
}

/**
 * Strict date parser for Indian corporate filings.
 * Supports ISO YYYY-MM-DD and Indian DD/MM/YYYY (never guesses US MM/DD/YYYY).
 * Returns null if missing or not a real calendar date.
 */
export function parseDateStrict(input: unknown): ParsedDate | null {
  const raw = toNonEmptyString(input);
  if (!raw) return null;

  const isoMatch = ISO_DATE_RE.exec(raw);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isRealCalendarDate(year, month, day)) return null;
    return buildParsedDate(year, month, day, raw, false);
  }

  const dmyMatch = DMY_DATE_RE.exec(raw);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (!isRealCalendarDate(year, month, day)) return null;
    return buildParsedDate(year, month, day, raw, true);
  }

  return null;
}

/**
 * Normalizes unit strings like "Rupees", "lakh", "LAC", "Cr." to a canonical MoneyUnit.
 */
export function parseMoneyUnit(unit: unknown): MoneyUnit | null {
  const raw = toNonEmptyString(unit);
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/\./g, '');
  if (key === 'rupee' || key === 'rupees' || key === 'inr' || key === 'rs' || key === '₹') {
    return 'rupees';
  }
  if (key === 'lakh' || key === 'lakhs' || key === 'lac' || key === 'lacs') {
    return 'lakhs';
  }
  if (key === 'crore' || key === 'crores' || key === 'cr' || key === 'crs') {
    return 'crores';
  }
  return null;
}

/**
 * Converts a monetary value + unit into canonical INR without mutating the raw value.
 */
export function normalizeMoneyToInr(
  value: unknown,
  unit: unknown,
): {
  originalValue: number | null;
  originalUnit: string | null;
  recognizedUnit: MoneyUnit | null;
  valueInr: number | null;
} {
  const originalValue = toFiniteNumber(value);
  const rawUnit = toNonEmptyString(unit);
  const originalUnit = rawUnit ? rawUnit.toLowerCase() : null;
  const recognizedUnit = parseMoneyUnit(rawUnit);

  if (originalValue === null || recognizedUnit === null) {
    return { originalValue, originalUnit, recognizedUnit, valueInr: null };
  }

  return {
    originalValue,
    originalUnit,
    recognizedUnit,
    valueInr: roundToPaise(originalValue * UNIT_TO_INR[recognizedUnit]),
  };
}

/**
 * Parses Indian financial year labels such as "2016-17", "FY 2016-2017", or "2016–17".
 * Verifies the end year immediately follows the start year.
 */
export function parseFinancialYear(input: unknown): FinancialYear | null {
  const raw = toNonEmptyString(input);
  if (!raw) return null;

  const match = FY_RE.exec(raw);
  if (!match) return null;

  const startYear = Number(match[1]);
  const endPart = match[2];
  if (!endPart || !Number.isInteger(startYear) || startYear < 1900 || startYear > 2200) {
    return null;
  }

  const expectedEndTwoDigit = (startYear + 1) % 100;
  const endNumber = Number(endPart);
  const isValidEnd =
    endPart.length === 2 ? endNumber === expectedEndTwoDigit : endNumber === startYear + 1;

  if (!isValidEnd) return null;

  const endShort = String(expectedEndTwoDigit).padStart(2, '0');
  return {
    label: `${startYear}-${endShort}`,
    startYear,
  };
}

/** Maps a form label to our discriminated FilingKind union. */
export function classifyFormKind(form: string): FilingKind {
  const key = form.trim().toLowerCase().replace(/\s+/g, ' ');
  switch (key) {
    case 'incorporation':
      return 'incorporation';
    case 'accounts':
      return 'accounts';
    case 'annual return':
      return 'annual_return';
    case 'share allotment':
      return 'share_allotment';
    case 'loan registered':
      return 'loan_registered';
    case 'loan repaid':
      return 'loan_repaid';
    case 'director left':
      return 'director_left';
    case 'director joined':
      return 'director_joined';
    default:
      return 'unknown';
  }
}

/** Computes net profit margin percentage rounded to 2 decimal places. */
export function computeMarginPct(
  revenueInr: number | null,
  profitInr: number | null,
): number | null {
  if (revenueInr === null || profitInr === null || revenueInr === 0) return null;
  return Math.round((profitInr / revenueInr) * 10_000) / 100;
}

// ---------------------------------------------------------------------------
// Record-level normalization
// ---------------------------------------------------------------------------

function normalizeDirectorsList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const names: string[] = [];
  for (const item of value) {
    const clean = toNonEmptyString(item);
    if (clean) names.push(clean);
  }
  return names;
}

/** Normalizes a single untrusted filing entry without throwing on bad fields. */
export function normalizeFiling(
  entry: unknown,
  rawIndex: number,
): { filing: NormalizedFiling | null; warnings: string[] } {
  const warnings: string[] = [];

  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    warnings.push(`Skipped filing at index ${rawIndex}: expected a JSON object.`);
    return { filing: null, warnings };
  }

  const raw = entry as RawFiling;
  const rawId = toNonEmptyString(raw.id);
  const idWasMissing = rawId === null;
  const id = rawId ?? `MISSING-${rawIndex + 1}`;
  if (idWasMissing) {
    warnings.push(`Filing at index ${rawIndex} is missing an "id"; assigned "${id}".`);
  }

  const form = toNonEmptyString(raw.form) ?? 'Unknown form';
  const kind = classifyFormKind(form);
  const rawFiled = raw.filed;
  const filed = parseDateStrict(rawFiled);
  const financialYear = parseFinancialYear(raw.financial_year);
  const note = toNonEmptyString(raw.note);

  if (rawFiled !== null && rawFiled !== undefined && filed === null) {
    warnings.push(`Filing ${id} has an unrecognized or invalid date: ${String(rawFiled)}.`);
  }

  const base = {
    id,
    idWasMissing,
    form,
    filed,
    rawFiled,
    financialYear,
    note,
    rawIndex,
    raw,
  };

  switch (kind) {
    case 'incorporation': {
      const filing: IncorporationFiling = {
        ...base,
        kind: 'incorporation',
        directors: normalizeDirectorsList(raw.directors),
        capitalInr: toFiniteNumber(raw.capital_inr),
      };
      return { filing, warnings };
    }

    case 'accounts': {
      const rev = normalizeMoneyToInr(raw.revenue, raw.unit);
      const prof = normalizeMoneyToInr(raw.profit, raw.unit);
      const isRevised = note !== null && /\brevised\b/i.test(note);

      if (rev.originalUnit && !rev.recognizedUnit) {
        warnings.push(`Filing ${id} uses an unsupported unit "${rev.originalUnit}".`);
      }

      const filing: AccountsFiling = {
        ...base,
        kind: 'accounts',
        originalUnit: rev.originalUnit,
        recognizedUnit: rev.recognizedUnit,
        originalRevenue: rev.originalValue,
        originalProfit: prof.originalValue,
        revenueInr: rev.valueInr,
        profitInr: prof.valueInr,
        marginPct: computeMarginPct(rev.valueInr, prof.valueInr),
        isRevised,
      };
      return { filing, warnings };
    }

    case 'annual_return': {
      const rawCount = toFiniteNumber(raw.shareholders);
      const shareholders = rawCount !== null && rawCount >= 0 ? Math.round(rawCount) : null;
      const filing: AnnualReturnFiling = {
        ...base,
        kind: 'annual_return',
        shareholders,
      };
      return { filing, warnings };
    }

    case 'share_allotment': {
      const shares = toFiniteNumber(raw.shares);
      const raisedInr = toFiniteNumber(raw.raised_inr);
      const impliedPricePerShareInr =
        shares !== null && shares > 0 && raisedInr !== null
          ? roundToPaise(raisedInr / shares)
          : null;
      const filing: ShareAllotmentFiling = {
        ...base,
        kind: 'share_allotment',
        shares,
        raisedInr,
        impliedPricePerShareInr,
      };
      return { filing, warnings };
    }

    case 'loan_registered':
    case 'loan_repaid': {
      const filing: LoanFiling = {
        ...base,
        kind,
        lender: toNonEmptyString(raw.lender) ?? 'Unknown lender',
        amountInr: toFiniteNumber(raw.amount_inr),
      };
      return { filing, warnings };
    }

    case 'director_left':
    case 'director_joined': {
      const filing: DirectorChangeFiling = {
        ...base,
        kind,
        name: toNonEmptyString(raw.name) ?? 'Unknown director',
      };
      return { filing, warnings };
    }

    default: {
      const filing: UnknownFiling = {
        ...base,
        kind: 'unknown',
      };
      return { filing, warnings };
    }
  }
}

// ---------------------------------------------------------------------------
// Dataset-level entry points (text or already-parsed JSON object)
// ---------------------------------------------------------------------------

export type ParsedDatasetResult =
  | {
      status: 'ok';
      companyName: string;
      sourceNote: string | null;
      filings: NormalizedFiling[];
      rawFilingCount: number;
      warnings: string[];
    }
  | {
      status: 'empty';
      companyName: string;
      sourceNote: string | null;
      warnings: string[];
    }
  | {
      status: 'error';
      errorMessage: string;
      warnings: string[];
    };

/** Validates and normalizes an already-parsed JSON value (shared by sample & custom input). */
export function parseDatasetObject(input: unknown): ParsedDatasetResult {
  if (input === null || input === undefined) {
    return {
      status: 'empty',
      companyName: 'Unnamed Company',
      sourceNote: null,
      warnings: [],
    };
  }

  // Friendly empty state when a user pastes "[]"
  if (Array.isArray(input)) {
    if (input.length === 0) {
      return {
        status: 'empty',
        companyName: 'Unnamed Company',
        sourceNote: null,
        warnings: [],
      };
    }
    return {
      status: 'error',
      errorMessage:
        'Expected a JSON object shaped like { "company": "...", "filings": [...] }, not a bare array.',
      warnings: [],
    };
  }

  if (typeof input !== 'object') {
    return {
      status: 'error',
      errorMessage: `Expected a JSON object at the top level, received ${typeof input}.`,
      warnings: [],
    };
  }

  const dataset = input as RawDataset;
  const companyName = toNonEmptyString(dataset.company) ?? 'Unnamed Company';
  const sourceNote = toNonEmptyString(dataset.note);

  if (dataset.filings === undefined) {
    // Only a truly empty "{}" is treated as empty; non-empty objects missing
    // "filings" get a clear schema error so typos like "filing" aren't hidden.
    if (Object.keys(dataset).length === 0) {
      return {
        status: 'empty',
        companyName,
        sourceNote,
        warnings: [],
      };
    }
    return {
      status: 'error',
      errorMessage: 'The JSON object is missing a "filings" array.',
      warnings: [],
    };
  }

  if (!Array.isArray(dataset.filings)) {
    return {
      status: 'error',
      errorMessage: 'The "filings" field must be an array of filing objects.',
      warnings: [],
    };
  }

  if (dataset.filings.length === 0) {
    return {
      status: 'empty',
      companyName,
      sourceNote,
      warnings: [],
    };
  }

  const filings: NormalizedFiling[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < dataset.filings.length; i++) {
    const result = normalizeFiling(dataset.filings[i], i);
    warnings.push(...result.warnings);
    if (result.filing) {
      filings.push(result.filing);
    }
  }

  if (filings.length === 0) {
    return {
      status: 'error',
      errorMessage: 'No readable filing objects were found inside "filings".',
      warnings,
    };
  }

  return {
    status: 'ok',
    companyName,
    sourceNote,
    filings,
    rawFilingCount: dataset.filings.length,
    warnings,
  };
}

/** Parses raw JSON text safely without ever throwing an uncaught exception. */
export function parseDatasetText(rawText: string): ParsedDatasetResult {
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return {
      status: 'empty',
      companyName: 'Unnamed Company',
      sourceNote: null,
      warnings: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Invalid syntax';
    return {
      status: 'error',
      errorMessage: `Invalid JSON: ${detail}`,
      warnings: [],
    };
  }

  return parseDatasetObject(parsed);
}
