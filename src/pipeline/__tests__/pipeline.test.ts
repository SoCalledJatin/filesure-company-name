import { describe, expect, it } from 'vitest';
import sampleData from '../../../filings.json';
import {
  normalizeMoneyToInr,
  parseDateStrict,
  parseFinancialYear,
} from '../parse';
import {
  buildCompanyStoryFromObject,
  buildCompanyStoryFromText,
} from '../summarize';

describe('parse primitives', () => {
  it('parses ISO and Indian DD/MM/YYYY dates strictly', () => {
    const iso = parseDateStrict('2019-10-29');
    expect(iso).toEqual({
      iso: '2019-10-29',
      display: '29 Oct 2019',
      year: 2019,
      originalRaw: '2019-10-29',
      normalizedFormat: false,
    });

    const dmy = parseDateStrict('29/10/2019');
    expect(dmy).toEqual({
      iso: '2019-10-29',
      display: '29 Oct 2019',
      year: 2019,
      originalRaw: '29/10/2019',
      normalizedFormat: true,
    });

    // Rejects impossible calendar dates and non-leap Feb 29
    expect(parseDateStrict('31/02/2020')).toBeNull();
    expect(parseDateStrict('29/02/2021')).toBeNull();
    expect(parseDateStrict('32/13/2020')).toBeNull();
    // Accepts leap day
    expect(parseDateStrict('29/02/2020')?.iso).toBe('2020-02-29');
  });

  it('converts rupees, lakhs, and crores to exact INR without float drift', () => {
    expect(normalizeMoneyToInr(1840000, 'rupees').valueInr).toBe(1_840_000);
    expect(normalizeMoneyToInr(96.4, 'lakhs').valueInr).toBe(9_640_000);
    expect(normalizeMoneyToInr(6.38, 'crores').valueInr).toBe(63_800_000);
    expect(normalizeMoneyToInr(-22.6, 'Lakhs').valueInr).toBe(-2_260_000);
    expect(normalizeMoneyToInr('18,40,000', 'INR').valueInr).toBe(1_840_000);
    expect(normalizeMoneyToInr(10, 'dollars').valueInr).toBeNull();
  });

  it('normalizes financial year labels and rejects mismatched spans', () => {
    expect(parseFinancialYear('2016-17')).toEqual({ label: '2016-17', startYear: 2016 });
    expect(parseFinancialYear('FY 2021-2022')).toEqual({ label: '2021-22', startYear: 2021 });
    expect(parseFinancialYear('2023–24')).toEqual({ label: '2023-24', startYear: 2023 });
    expect(parseFinancialYear('2016-19')).toBeNull();
  });
});

describe('Tarangini sample filings.json integration', () => {
  const story = buildCompanyStoryFromObject(sampleData);

  it('loads cleanly with exact raw vs unique counts', () => {
    expect(story.status).toBe('ok');
    expect(story.companyName).toBe('Tarangini Packaging Private Limited');
    expect(story.stats.rawFilingCount).toBe(19);
    expect(story.stats.uniqueFilingCount).toBe(18);
    expect(story.stats.duplicatesRemoved).toBe(1);
    expect(story.stats.supersededCount).toBe(1);
    expect(story.stats.missingFinancialYearsCount).toBe(1);
    expect(story.stats.accountsYearsReported).toBe(8);
  });

  it('deduplicates S1081 and still logs its DD/MM/YYYY normalization', () => {
    const dupIssue = story.issues.find((i) => i.category === 'duplicate');
    expect(dupIssue?.filingIds).toEqual(['S1081']);

    const fmtIssue = story.issues.find((i) => i.category === 'date_format');
    expect(fmtIssue?.rawValue).toBe('29/10/2019');
    expect(fmtIssue?.handledValue).toContain('2019-10-29');

    const allEvents = story.timelineYears.flatMap((g) => g.events);
    const s1081Active = allEvents.filter((e) => e.filingId === 'S1081' && !e.isDuplicate);
    const s1081Dups = allEvents.filter((e) => e.filingId === 'S1081' && e.isDuplicate);
    expect(s1081Active).toHaveLength(1);
    expect(s1081Dups).toHaveLength(1);
  });

  it('normalizes mixed units across FY 2016-17, 2017-18, and 2022-23', () => {
    const byFy = new Map(story.financialSeries.map((p) => [p.financialYear, p]));

    expect(byFy.get('2016-17')?.revenueInr).toBe(1_840_000);
    expect(byFy.get('2016-17')?.profitInr).toBe(-310_000);

    expect(byFy.get('2017-18')?.revenueInr).toBe(9_640_000);
    expect(byFy.get('2017-18')?.profitInr).toBe(410_000);

    expect(byFy.get('2022-23')?.revenueInr).toBe(63_800_000);
    expect(byFy.get('2022-23')?.profitInr).toBe(5_400_000);

    expect(story.issues.some((i) => i.category === 'unit_normalization')).toBe(true);
  });

  it('uses revised filing S1171 for FY 2021-22 and keeps delta vs S1166', () => {
    const fy2122 = story.financialSeries.find((p) => p.financialYear === '2021-22');
    expect(fy2122?.accounts?.id).toBe('S1171');
    expect(fy2122?.revenueInr).toBe(41_290_000);
    expect(fy2122?.profitInr).toBe(2_980_000);
    expect(fy2122?.supersededAccounts.map((a) => a.id)).toEqual(['S1166']);
    expect(fy2122?.revisionDelta?.revenueDeltaInr).toBe(1_000_000);
    expect(fy2122?.revisionDelta?.profitDeltaInr).toBe(-170_000);
  });

  it('inserts explicit missing-filing gap for FY 2020-21', () => {
    const fy2021 = story.financialSeries.find((p) => p.financialYear === '2020-21');
    expect(fy2021).toBeDefined();
    expect(fy2021?.isMissing).toBe(true);
    expect(fy2021?.revenueInr).toBeNull();
    expect(fy2021?.profitInr).toBeNull();

    const missingIssue = story.issues.find(
      (i) => i.category === 'missing_accounts' && i.financialYear === '2020-21',
    );
    expect(missingIssue?.severity).toBe('high');
  });

  it('flags S1190 loan repaid 204 days before S1102 registration without rewriting date', () => {
    expect(story.loans).toHaveLength(1);
    const loan = story.loans[0]!;
    expect(loan.status).toBe('date_conflict');
    expect(loan.chronologyConflictDays).toBe(204);
    expect(loan.registered?.filed?.iso).toBe('2020-01-20');
    expect(loan.repaid?.filed?.iso).toBe('2019-06-30');
  });

  it('detects suspected lakhs->crores unit typo in FY 2023-24 (S1239) without mutating raw value', () => {
    expect(story.hasSuspectedUnitError).toBe(true);
    const fy2324 = story.financialSeries.find((p) => p.financialYear === '2023-24');
    expect(fy2324?.revenueInr).toBe(891_000); // Raw filed value preserved!
    expect(fy2324?.marginPct).toBeCloseTo(8.64, 1);
    expect(fy2324?.unitMismatchHint?.suggestedUnit).toBe('crores');
    expect(fy2324?.unitMismatchHint?.suggestedMultiplier).toBe(100);
    expect(fy2324?.unitMismatchHint?.adjustedRevenueInr).toBe(89_100_000);
    expect(fy2324?.unitMismatchHint?.adjustedProfitInr).toBe(7_700_000);
    expect(fy2324?.unitMismatchHint?.confidence).toBe('high');
  });

  it('tracks director handoff, equity raise, and 6 missing annual returns', () => {
    expect(story.governance.activeDirectorNames).toEqual(['Meera Joshi', 'Farah Khan']);
    const arvind = story.governance.directors.find((d) => d.name === 'Arvind Rao');
    expect(arvind?.active).toBe(false);
    expect(arvind?.leftDate?.iso).toBe('2020-12-02');

    expect(story.governance.totalEquityRaisedInr).toBe(4_500_000);
    expect(story.governance.shareAllotments[0]?.impliedPricePerShareInr).toBe(300);
    expect(story.governance.missingAnnualReturnYears).toEqual([
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2023-24',
      '2024-25',
    ]);
  });

  it('generates readable executive summary sentences and sorts issues High->Medium->Info', () => {
    expect(story.executiveSummary.length).toBeGreaterThanOrEqual(3);
    const rank = { high: 0, medium: 1, info: 2 };
    for (let i = 1; i < story.issues.length; i++) {
      expect(rank[story.issues[i]!.severity]).toBeGreaterThanOrEqual(
        rank[story.issues[i - 1]!.severity],
      );
    }
  });

  it('ensures every clickable badge and governance issueId resolves to a real DataIssue', () => {
    const validIds = new Set(story.issues.map((i) => i.id));
    expect(validIds.has('missing-annual-returns')).toBe(true);
    for (const loan of story.loans) {
      for (const id of loan.issueIds) {
        expect(validIds.has(id)).toBe(true);
      }
    }
    for (const group of story.timelineYears) {
      for (const ev of group.events) {
        for (const badge of ev.badges) {
          if (badge.issueId) {
            expect(validIds.has(badge.issueId)).toBe(true);
          }
        }
      }
    }
  });
});

describe('generalization & edge cases (empty, invalid, conflicting, very long)', () => {
  it('handles empty inputs gracefully', () => {
    expect(buildCompanyStoryFromText('').status).toBe('empty');
    expect(buildCompanyStoryFromText('   ').status).toBe('empty');
    expect(buildCompanyStoryFromText('{}').status).toBe('empty');
    expect(buildCompanyStoryFromText('[]').status).toBe('empty');
    expect(buildCompanyStoryFromText('{"company":"Empty Co","filings":[]}').status).toBe(
      'empty',
    );
  });

  it('handles malformed JSON and wrong schemas without throwing', () => {
    expect(buildCompanyStoryFromText('{bad json').status).toBe('error');
    expect(buildCompanyStoryFromText('"just a string"').status).toBe('error');
    expect(buildCompanyStoryFromText('{"filings":"nope"}').status).toBe('error');
    expect(buildCompanyStoryFromText('{"company":"No array"}').status).toBe('error');
  });

  it('retains both records and raises high alert on conflicting duplicate IDs', () => {
    const story = buildCompanyStoryFromObject({
      company: 'Conflict Corp',
      filings: [
        { id: 'X1', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 100, profit: 10 },
        { id: 'X1', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 250, profit: 40 },
      ],
    });
    expect(story.status).toBe('ok');
    expect(story.stats.uniqueFilingCount).toBe(2);
    expect(story.issues.some((i) => i.category === 'conflicting_duplicate' && i.severity === 'high')).toBe(true);
  });

  it('catches reverse crores->lakhs unit typo on a completely different company', () => {
    const story = buildCompanyStoryFromObject({
      company: 'Generic Test Ltd',
      filings: [
        { id: 'G1', form: 'Accounts', filed: '2022-10-01', financial_year: '2021-22', unit: 'lakhs', revenue: 200, profit: 20 },
        { id: 'G2', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'crores', revenue: 260, profit: 26 },
        { id: 'G3', form: 'Accounts', filed: '2024-10-01', financial_year: '2023-24', unit: 'lakhs', revenue: 310, profit: 31 },
      ],
    });
    const fy2223 = story.financialSeries.find((p) => p.financialYear === '2022-23');
    expect(fy2223?.unitMismatchHint?.suggestedUnit).toBe('lakhs');
    expect(fy2223?.unitMismatchHint?.suggestedMultiplier).toBe(0.01);
    expect(fy2223?.unitMismatchHint?.adjustedRevenueInr).toBe(26_000_000);
  });

  it('handles invalid dates and unknown forms safely without crashing', () => {
    const story = buildCompanyStoryFromObject({
      company: 'Weird Co',
      filings: [
        { id: 'W1', form: 'Custom Form X', filed: '32/13/2020', financial_year: null },
        { id: 'W2', form: 'Accounts', filed: '2023-10-10', financial_year: '2022-23', unit: 'lakhs', revenue: 'abc', profit: -5 },
      ],
    });
    expect(story.status).toBe('ok');
    expect(story.issues.some((i) => i.category === 'invalid_date')).toBe(true);
    expect(story.issues.some((i) => i.category === 'unknown_form')).toBe(true);
    expect(story.timelineYears.some((g) => g.yearLabel === 'Undated')).toBe(true);
  });

  it('processes a very long 500-filing dataset quickly and cleanly', () => {
    const longName = 'Very Long Corporate Name '.repeat(12).trim();
    const filings = Array.from({ length: 500 }, (_, i) => ({
      id: `L${1000 + i}`,
      form: 'Annual return',
      filed: `2024-01-${String((i % 28) + 1).padStart(2, '0')}`,
      financial_year: '2023-24',
      shareholders: 2 + (i % 10),
    }));

    const start = performance.now();
    const story = buildCompanyStoryFromObject({ company: longName, filings });
    const elapsedMs = performance.now() - start;

    expect(story.status).toBe('ok');
    expect(story.companyName).toBe(longName);
    expect(story.stats.uniqueFilingCount).toBe(500);
    expect(elapsedMs).toBeLessThan(500);
  });
});
