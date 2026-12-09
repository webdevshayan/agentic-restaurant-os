export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-sm text-stone-500 sm:flex-row sm:items-center">
        <p>Agentic Restaurant OS — demo build. All data is local (SQLite).</p>
        <p>
          Deterministic agents. Zero external services. No keys required.
        </p>
      </div>
    </footer>
  );
}
