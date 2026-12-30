import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  Database,
  FileJson2,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  BROKEN_DATASET_JSON,
  createLongDemoDatasetJson,
  EMPTY_DATASET_JSON,
} from '../data/sampleData';

interface CustomInputModalProps {
  isOpen: boolean;
  isSampleData: boolean;
  currentCustomText: string | null;
  onClose: () => void;
  onLoadCustomText: (jsonText: string) => void;
  onResetToSample: () => void;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB client-side guard

export function CustomInputModal({
  isOpen,
  isSampleData,
  currentCustomText,
  onClose,
  onLoadCustomText,
  onResetToSample,
}: CustomInputModalProps) {
  const [draftText, setDraftText] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync draft editor whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setDraftText(currentCustomText ?? '');
    setFileError(null);
    setLoadedFileName(null);
    setIsDragging(false);
  }, [isOpen, currentCustomText]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const readFile = (file: File) => {
    setFileError(null);
    if (file.size > MAX_FILE_BYTES) {
      setFileError('This file is larger than 5 MB. Please upload a smaller JSON file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setDraftText(content);
      setLoadedFileName(file.name);
    };
    reader.onerror = () => {
      setFileError('Could not read this file. Please try again or paste the JSON text.');
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readFile(file);
    // Allow re-uploading the same file
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readFile(file);
  };

  const handleApply = () => {
    onLoadCustomText(draftText);
    onClose();
  };

  const handlePreset = (jsonText: string, label: string) => {
    setDraftText(jsonText);
    setLoadedFileName(label);
    setFileError(null);
    onLoadCustomText(jsonText);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-json-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
              <FileJson2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="custom-json-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Load filings JSON
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload a file, paste JSON text, or test edge cases with one click.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Load JSON modal"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {/* Drag-and-drop file zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
              isDragging
                ? 'border-teal-500 bg-teal-50/70 dark:border-teal-400 dark:bg-teal-950/40'
                : 'border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-800/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain"
              onChange={handleFileChange}
              className="hidden"
            />
            <Upload
              className="mx-auto h-5 w-5 text-teal-700 dark:text-teal-400"
              aria-hidden="true"
            />
            <p className="mt-1.5 text-xs text-slate-700 sm:text-sm dark:text-slate-200">
              Drag &amp; drop a <strong>.json</strong> file here, or{' '}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
              >
                browse files
              </button>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Processed entirely inside your browser — nothing is uploaded to a server.
            </p>
          </div>

          {fileError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{fileError}</span>
            </div>
          )}

          {/* One-click test presets */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              Quick test presets
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetToSample();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-900 transition-colors hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Tarangini sample
              </button>
              <button
                type="button"
                onClick={() => handlePreset(EMPTY_DATASET_JSON, 'Empty preset')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Empty dataset
              </button>
              <button
                type="button"
                onClick={() => handlePreset(BROKEN_DATASET_JSON, 'Broken JSON preset')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Broken JSON
              </button>
              <button
                type="button"
                onClick={() =>
                  handlePreset(createLongDemoDatasetJson(), '250-filing stress test')
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                250-filing stress test
              </button>
            </div>
          </div>

          {/* Raw JSON textarea */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label
                htmlFor="custom-json-textarea"
                className="font-semibold text-slate-700 dark:text-slate-200"
              >
                Paste JSON text
              </label>
              {loadedFileName && (
                <span className="truncate font-mono text-[11px] text-teal-700 dark:text-teal-400">
                  Loaded: {loadedFileName}
                </span>
              )}
            </div>
            <textarea
              id="custom-json-textarea"
              value={draftText}
              onChange={(e) => {
                setDraftText(e.target.value);
                setLoadedFileName(null);
              }}
              rows={9}
              spellCheck={false}
              placeholder='{"company": "Example Private Limited", "filings": [...]}'
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-5 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-400 dark:focus:bg-slate-950"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Empty input, malformed syntax, unknown form names, and very long arrays are
              all handled safely.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3.5 sm:px-6 dark:border-slate-800">
          {!isSampleData ? (
            <button
              type="button"
              onClick={() => {
                onResetToSample();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to sample
            </button>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Currently viewing sample data
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              Analyze JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
