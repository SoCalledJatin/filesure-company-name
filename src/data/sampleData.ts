/**
 * Bundled sample dataset (original filings.json kept untouched at repo root)
 * plus tiny demo presets so reviewers can test empty, broken, and very long
 * inputs directly from the "Load JSON" modal in Step 8.
 */

import rawSample from '../../filings.json';

export const SAMPLE_DATASET: unknown = rawSample;

export const EMPTY_DATASET_JSON = JSON.stringify(
  {
    company: 'Blank Horizon Private Limited',
    filings: [],
  },
  null,
  2,
);

export const BROKEN_DATASET_JSON = `{
  "company": "Broken Syntax Corp",
  "filings": [
    { "id": "B1", "form": "Accounts", "filed": "2024-10-30", "revenue": 120 }
  // missing closing brackets on purpose`;

/** Generates a 250-filing dataset with long text to verify layout & pagination. */
export function createLongDemoDatasetJson(): string {
  const longCompany =
    'Shree Dakshin Bharat Integrated Industrial Packaging & Logistics Solutions Private Limited';
  const filings: Record<string, unknown>[] = [
    {
      id: 'L1000',
      form: 'Incorporation',
      filed: '2017-04-12',
      financial_year: null,
      directors: [
        'Ananya Deshmukh-Kulkarni',
        'Raghavendra Subramanian Iyer',
      ],
      capital_inr: 500_000,
    },
  ];

  // Add annual accounts (2017-18 to 2024-25) plus many routine filings
  for (let i = 0; i < 8; i++) {
    const startYear = 2017 + i;
    const endShort = String((startYear + 1) % 100).padStart(2, '0');
    filings.push({
      id: `L${1010 + i * 20}`,
      form: 'Accounts',
      filed: `${startYear + 1}-10-25`,
      financial_year: `${startYear}-${endShort}`,
      unit: i % 2 === 0 ? 'lakhs' : 'crores',
      revenue:
        i % 2 === 0
          ? Number((120 + i * 85.4).toFixed(1))
          : Number(((120 + i * 85.4) / 100).toFixed(2)),
      profit:
        i % 2 === 0
          ? Number((12 + i * 9.1).toFixed(1))
          : Number(((12 + i * 9.1) / 100).toFixed(2)),
    });
  }

  for (let i = 1; i <= 241; i++) {
    const year = 2018 + (i % 7);
    const month = String(((i * 3) % 12) + 1).padStart(2, '0');
    const day = String((i % 27) + 1).padStart(2, '0');
    const fyStart = year - 1;
    const fyEnd = String(year % 100).padStart(2, '0');
    filings.push({
      id: `L${2000 + i}`,
      form: i % 15 === 0 ? 'Share allotment' : 'Annual return',
      filed: `${year}-${month}-${day}`,
      financial_year: i % 15 === 0 ? null : `${fyStart}-${fyEnd}`,
      ...(i % 15 === 0
        ? { shares: 1000 + i * 10, raised_inr: (1000 + i * 10) * 150 }
        : { shareholders: 2 + (i % 12) }),
    });
  }

  return JSON.stringify(
    {
      note: 'Generated 250-filing stress-test dataset for UI & pagination verification.',
      company: longCompany,
      filings,
    },
    null,
    2,
  );
}
