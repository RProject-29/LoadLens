import { getText } from "../utils/i18n";

export default function ConflictBanner({
  compact = false,
  t = getText("en"),
  result,
  onApplySuggestion,
  applying,
  onEditAppliances,
}) {
  if (!result || result.status !== "conflict") return null;

  const suggestions = result.suggestions || [];

  return (
    <section className="rounded-3xl border border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50/70 p-4.5 sm:p-6 shadow-sm space-y-4 animate-enter">
      <div className="flex items-start gap-3.5">
        <img
          src="/images/conflict-busy.jpg"
          alt="Friendly MCB breaker asking appliances to take turns"
          className="h-20 w-20 shrink-0 rounded-2xl object-cover bg-[#FAF6F0] border border-amber-200 shadow-2xs"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
        <div className="flex-1 min-w-0">
          <span className="inline-block rounded-full bg-rose-600 px-3 py-0.5 text-[11px] font-extrabold text-white">
            {t.needsAdjust}
          </span>
          <h2 className="mt-1.5 text-lg sm:text-xl font-black text-[#231F1B] leading-snug">
            {t.tooManyTitle}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#4A423A]">
            {t.tooManyDesc}{" "}
            <strong>{Number(result.breaker_limit_watts).toLocaleString()} W</strong>.
          </p>
        </div>
      </div>

      {suggestions.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
            {t.pickFix}
          </h3>
          <div className={`grid grid-cols-1 gap-3 ${compact ? "" : "sm:grid-cols-2"}`}>
            {suggestions.map((suggestion) => (
              <div
                key={suggestion.id}
                className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-white p-4 shadow-2xs"
              >
                <div>
                  <div className="text-sm sm:text-base font-extrabold text-[#231F1B]">
                    {suggestion.title}
                  </div>
                  <p className="mt-1 text-xs text-[#5C534A] leading-relaxed">
                    {suggestion.description}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={applying}
                  onClick={() => onApplySuggestion(suggestion)}
                  className="mt-3.5 w-full rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#DC4E06] disabled:opacity-50 transition cursor-pointer"
                >
                  {applying ? t.fixingPlan : t.tapToFix}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {onEditAppliances && (
        <button
          type="button"
          onClick={onEditAppliances}
          className="w-full rounded-xl border border-[#DDD2C2] bg-white px-3.5 py-2 text-xs font-extrabold text-[#231F1B] hover:bg-[#FAF6F0] cursor-pointer"
        >
          {t.changeManually}
        </button>
      )}
    </section>
  );
}
