function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Step 1 complete
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          A Company’s Story
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Vite, React, TypeScript (strict), Tailwind CSS, Recharts, Lucide, and Vitest are
          ready. Next up: designing the pure TypeScript data pipeline in{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            src/pipeline/
          </code>
          .
        </p>
      </div>
    </main>
  );
}

export default App;
