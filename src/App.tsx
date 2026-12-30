import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, FileQuestion, RotateCcw, Upload } from 'lucide-react';
import { CustomInputModal } from './components/CustomInputModal';
import { DataHealthPanel, type FilterOption } from './components/DataHealthPanel';
import { FinancialChart } from './components/FinancialChart';
import { GovernanceStrip } from './components/GovernanceStrip';
import { Header } from './components/Header';
import { IssueDetailModal } from './components/IssueDetailModal';
import { StorySummary } from './components/StorySummary';
import { YearByYearTimeline } from './components/YearByYearTimeline';
import { SAMPLE_DATASET } from './data/sampleData';
import {
  buildCompanyStoryFromObject,
  buildCompanyStoryFromText,
} from './pipeline/summarize';
import type { DisplayUnit } from './pipeline/types';

const THEME_STORAGE_KEY = 'filesure-story-theme';

function readInitialDarkPreference(): boolean {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage access errors in restricted/incognito environments.
  }
  return false;
}

function App() {
  const [customJsonText, setCustomJsonText] = useState<string | null>(null);
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>('lakhs');
  const [isDark, setIsDark] = useState<boolean>(readInitialDarkPreference);
  const [useEstimatedUnitFix, setUseEstimatedUnitFix] = useState(false);
  const [highlightedIssueId, setHighlightedIssueId] = useState<string | null>(null);
  const [issueFilter, setIssueFilter] = useState<FilterOption>('all');
  const [isInputModalOpen, setIsInputModalOpen] = useState(false);
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  // Apply .dark class on <html> so Tailwind dark: utilities update globally
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage write errors.
    }
  }, [isDark]);

  // Clean up highlight timeout if unmounted
  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const isSampleData = customJsonText === null;

  const story = useMemo(() => {
    if (customJsonText !== null) {
      return buildCompanyStoryFromText(customJsonText);
    }
    return buildCompanyStoryFromObject(SAMPLE_DATASET);
  }, [customJsonText]);

  const resetViewState = () => {
    setUseEstimatedUnitFix(false);
    setActiveIssueId(null);
    setHighlightedIssueId(null);
    setIssueFilter('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoadCustomText = (jsonText: string) => {
    setCustomJsonText(jsonText);
    resetViewState();
  };

  const handleResetToSample = () => {
    setCustomJsonText(null);
    resetViewState();
  };

  // Option 1 UX: Clicking an inline badge opens the issue detail popup right where you are.
  const handleOpenIssuePopup = (issueId: string) => {
    setActiveIssueId(issueId);
  };

  // Optional button inside popup jumps to the matching card inside the full audit log.
  const handleJumpToAuditLog = (issueId: string) => {
    setActiveIssueId(null);
    setIssueFilter('all');
    setHighlightedIssueId(issueId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    window.setTimeout(() => {
      const target =
        document.getElementById(`issue-${issueId}`) ??
        document.getElementById('data-checks');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedIssueId(null);
    }, 3200);
  };

  const activeIssue = useMemo(
    () =>
      activeIssueId
        ? (story.issues.find((i) => i.id === activeIssueId) ?? null)
        : null,
    [activeIssueId, story.issues],
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Header
        story={story}
        displayUnit={displayUnit}
        isDark={isDark}
        isSampleData={isSampleData}
        onChangeDisplayUnit={setDisplayUnit}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onOpenInputModal={() => setIsInputModalOpen(true)}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {story.status === 'error' && (
          <section className="rounded-2xl border border-rose-200 bg-white p-6 shadow-xs sm:p-8 dark:border-rose-900/70 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Could not read this filings JSON
                </h2>
                <p className="wrap-anywhere mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {story.errorMessage}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setIsInputModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToSample}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Load sample company
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {story.status === 'empty' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-10 dark:border-slate-800 dark:bg-slate-900">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <FileQuestion className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
              No filings found
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-300">
              This dataset does not contain any company filings yet. Upload or paste a
              filings JSON file, or return to the sample company.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setIsInputModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Load another JSON
              </button>
              <button
                type="button"
                onClick={handleResetToSample}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Load sample company
              </button>
            </div>
          </section>
        )}

        {story.status === 'ok' && (
          <>
            <StorySummary
              story={story}
              displayUnit={displayUnit}
              useEstimatedUnitFix={useEstimatedUnitFix}
            />

            <FinancialChart
              story={story}
              displayUnit={displayUnit}
              isDark={isDark}
              useEstimatedUnitFix={useEstimatedUnitFix}
              onToggleEstimatedUnitFix={setUseEstimatedUnitFix}
            />

            <GovernanceStrip
              story={story}
              displayUnit={displayUnit}
              onSelectIssue={handleOpenIssuePopup}
            />

            <YearByYearTimeline
              key={`${story.companyName}-${story.stats.rawFilingCount}`}
              story={story}
              onSelectIssue={handleOpenIssuePopup}
            />

            <DataHealthPanel
              story={story}
              highlightedIssueId={highlightedIssueId}
              filter={issueFilter}
              onChangeFilter={setIssueFilter}
            />
          </>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 pt-2 text-xs text-slate-500 sm:px-6 dark:text-slate-400">
        Built for FileSure take-home assessment · Illustrative filings data only · Zero
        silent data edits.
      </footer>

      <IssueDetailModal
        issue={activeIssue}
        onClose={() => setActiveIssueId(null)}
        onJumpToAuditLog={handleJumpToAuditLog}
      />

      <CustomInputModal
        isOpen={isInputModalOpen}
        isSampleData={isSampleData}
        currentCustomText={customJsonText}
        onClose={() => setIsInputModalOpen(false)}
        onLoadCustomText={handleLoadCustomText}
        onResetToSample={handleResetToSample}
      />
    </div>
  );
}

export default App;
