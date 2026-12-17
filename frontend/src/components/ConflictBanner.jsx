export default function ConflictBanner({ result, onApplySuggestion, applying }) {
  if (!result || result.status !== "conflict") return null;

  const suggestions = result.suggestions || [];

  return (
    <section className="rounded-2xl border border-amber-500/40 bg-amber-950/20 p-5 sm:p-6 shadow-xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
            Schedule Conflict Detected
          </span>
          <h2 className="mt-2 text-lg font-bold text-amber-100">
            Impossible Under Current Breaker Limit &amp; Deadlines
          </h2>
          <p className="mt-1 text-sm text-amber-200/90">{result.message}</p>
        </div>

        <span className="rounded-lg border border-amber-500/30 bg-slate-950/70 px-3 py-1.5 text-xs font-medium text-amber-300">
          Limit: {Number(result.breaker_limit_watts).toLocaleString()} W
        </span>
      </div>

      {suggestions.length > 0 ? (
        <div className="mt-5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Recommended One-Click Trade-Offs
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {suggestions.map((suggestion) => (
              <div
                key={suggestion.id}
                className="flex flex-col justify-between rounded-xl border border-amber-500/30 bg-slate-950/80 p-4"
              >
                <div>
                  <div className="text-sm font-bold text-white">{suggestion.title}</div>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                    {suggestion.description}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={applying}
                  onClick={() => onApplySuggestion(suggestion)}
                  className="mt-4 w-full rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 transition cursor-pointer"
                >
                  {applying ? "Re-optimizing..." : "Apply Trade-Off & Re-Optimize"}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-4 text-xs text-amber-200/80">
          Try widening the morning window, reducing appliance wattage, or relaxing a deadline.
        </p>
      )}
    </section>
  );
}
