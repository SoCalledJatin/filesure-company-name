import { useMemo, useState } from 'react';
import { AlertCircle, FileQuestion, RotateCcw } from 'lucide-react';
import { Header } from './components/Header';
import { SAMPLE_DATASET } from './data/sampleData';
import {
  buildCompanyStoryFromObject,
  buildCompanyStoryFromText,
} from './pipeline/summarize';
import type { DisplayUnit } from './pipeline/types';

function App() {
  const [customJsonText, setCustomJsonText] = useState<string | null>(null);
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>('lakhs');
  const [showInputNotice, setShowInputNotice] = useState(false);

  const isSampleData = customJsonText === null;

  const story = useMemo(() => {
    if (customJsonText !== null) {
      return buildCompanyStoryFromText(customJsonText);
    }
    return buildCompanyStoryFromObject(SAMPLE_DATASET);
  }, [customJsonText]);

  const handleResetToSample = () => {
    setCustomJsonText(null);
    setShowInputNotice(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        story={story}
        displayUnit={displayUnit}
        isSampleData={isSampleData}
        onChangeDisplayUnit={setDisplayUnit}
        onOpenInputModal={() => setShowInputNotice((open) => !open)}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {showInputNotice && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-800 sm:text-sm">
            Custom JSON paste/upload modal is wired in <strong>Step 8</strong>. Click{' '}
            <button
              type="button"
              onClick={() => setShowInputNotice(false)}
              className="font-semibold underline underline-offset-2"
            >
              dismiss
            </button>{' '}
            for now.
          </div>
        )}

        {story.status === 'error' && (
          <section className="rounded-2xl border border-rose-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-slate-900">
                  Could not read this filings JSON
                </h2>
                <p className="wrap-anywhere mt-1 text-sm text-slate-600">
                  {story.errorMessage}
                </p>
                <button
                  type="button"
                  onClick={handleResetToSample}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Load sample company
                </button>
              </div>
            </div>
          </section>
        )}

        {story.status === 'empty' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-10">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <FileQuestion className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              No filings found
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
              This dataset does not contain any company filings yet. Upload or paste a
              filings JSON file, or return to the sample company.
            </p>
            <button
              type="button"
              onClick={handleResetToSample}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Load sample company
            </button>
          </section>
        )}

        {story.status === 'ok' && (
          <>
            {/* Section shells wired to live pipeline data (filled in Steps 7–8) */}
            <section
              id="summary"
              className="section-anchor rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                1-minute story
              </p>
              <div className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
                {story.executiveSummary.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </section>

            <section
              id="financials"
              className="section-anchor rounded-2xl border border-dashed border-slate-300 bg-white/70 p-5 text-sm text-slate-500 sm:p-6"
            >
              Financial chart placeholder — {story.stats.accountsYearsReported} reported
              FYs + {story.stats.missingFinancialYearsCount} missing FY gap ready (display
              unit: <strong className="text-slate-800">{displayUnit}</strong>). Built in
              Step 7.
            </section>

            <section
              id="governance"
              className="section-anchor rounded-2xl border border-dashed border-slate-300 bg-white/70 p-5 text-sm text-slate-500 sm:p-6"
            >
              People, capital &amp; loans placeholder — {story.governance.directors.length}{' '}
              directors tracked, {story.loans.length} loan record(s). Built in Step 7.
            </section>

            <section
              id="timeline"
              className="section-anchor rounded-2xl border border-dashed border-slate-300 bg-white/70 p-5 text-sm text-slate-500 sm:p-6"
            >
              Year-by-year timeline placeholder — {story.timelineYears.length} year groups
              ready. Built in Step 7.
            </section>

            <section
              id="data-checks"
              className="section-anchor rounded-2xl border border-dashed border-slate-300 bg-white/70 p-5 text-sm text-slate-500 sm:p-6"
            >
              Data quality panel placeholder — {story.issueCounts.high} high,{' '}
              {story.issueCounts.medium} medium, {story.issueCounts.info} info findings
              ready. Built in Step 7.
            </section>
          </>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 pt-2 text-xs text-slate-500 sm:px-6">
        Built for FileSure take-home assessment · Illustrative filings data only · Zero
        silent data edits.
      </footer>
    </div>
  );
}

export default App;
