import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatShortHour12h, formatTime12h } from "../utils/formatters";
import { getText } from "../utils/i18n";

const TIER_VISUAL = {
  off_peak: {
    card: "border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/70",
    pill: "bg-emerald-600 text-white",
    bar: "#16a34a",
    cartoon: "/images/status-cheap.jpg",
    cartoonAlt: "Happy geyser and piggy bank showing cheap electricity hours",
  },
  normal: {
    card: "border-amber-200 bg-gradient-to-br from-amber-50/80 to-orange-50/60",
    pill: "bg-amber-600 text-white",
    bar: "#f59e0b",
    cartoon: "/images/status-normal.jpg",
    cartoonAlt: "Calm home running one appliance steadily",
  },
  peak: {
    card: "border-rose-200 bg-gradient-to-br from-rose-50 to-orange-50/70",
    pill: "bg-rose-600 text-white",
    bar: "#e11d48",
    cartoon: "/images/status-busy.jpg",
    cartoonAlt: "Crowded appliances waiting in line during busy peak hours",
  },
};

function ChartTooltip({ active, payload, t }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  const tierVisual = TIER_VISUAL[item.tier] || TIER_VISUAL.normal;
  const tierCopy = t.tier[item.tier] || t.tier.normal;

  return (
    <div className="rounded-2xl border border-[#E6DDD0] bg-white px-3.5 py-2.5 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-3 font-bold text-[#231F1B]">
        <span>{formatTime12h(item.time)}</span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${tierVisual.pill}`}>
          {tierCopy.label}
        </span>
      </div>
      <div className="mt-1.5 space-y-0.5 text-[#5C534A] tabular-nums">
        <div>
          <strong className="text-[#231F1B]">₹{Number(item.rate_inr_per_kwh).toFixed(2)}</strong> {t.perUnit}
        </div>
        <div>
          {t.legendBusy}: <strong className="text-[#231F1B]">{item.load_index}%</strong>
        </div>
      </div>
    </div>
  );
}

export default function CityAdvisor({
  mode = "now",
  compact = false,
  t = getText("en"),
  advisor,
  demoHour,
  onChangeDemoHour,
  onGoToPlanner,
  loading,
  error,
  onRetry,
}) {
  if (loading && !advisor) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-44 rounded-3xl bg-[#EFE7DA]" />
        <div className="h-28 rounded-3xl bg-[#EFE7DA]" />
      </div>
    );
  }

  if (error && !advisor) {
    return (
      <section className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center shadow-sm">
        <h2 className="text-lg font-extrabold text-rose-900">{t.loadError}</h2>
        <p className="mt-1 text-sm text-rose-700">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-2xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-rose-500 transition cursor-pointer"
        >
          {t.tryAgain}
        </button>
      </section>
    );
  }

  if (!advisor) return null;

  const tierVisual = TIER_VISUAL[advisor.current_tier] || TIER_VISUAL.normal;
  const tierCopy = t.tier[advisor.current_tier] || t.tier.normal;
  const currentTimeSlot = `${String(advisor.current_hour).padStart(2, "0")}:00`;
  const tariffs = advisor.tariffs_inr_per_kwh || {};

  const demoTimePresets = [
    { label: t.previewPresets.now, value: null },
    { label: t.previewPresets.h5, value: 5 },
    { label: t.previewPresets.h7, value: 7 },
    { label: t.previewPresets.h13, value: 13 },
    { label: t.previewPresets.h19, value: 19 },
  ];

  if (mode === "now") {
    return (
      <div className="space-y-4 animate-enter">
        {/* Warm Illustrated Hero Banner */}
        <section className="overflow-hidden rounded-3xl border border-[#EDE5D8] bg-white shadow-[0_8px_28px_-10px_rgba(120,80,40,0.12)]">
          <div className={compact ? "flex flex-col-reverse" : "grid grid-cols-1 md:grid-cols-12 md:items-center"}>
            <div className={compact ? "p-4.5" : "p-5 sm:p-6 md:col-span-7"}>
              <div className="inline-flex items-center gap-2 rounded-full bg-orange-50 border border-orange-200 px-3 py-1 text-xs font-bold text-orange-700">
                <span className="h-2 w-2 rounded-full bg-orange-500 animate-pulse" />
                {advisor.city_name} • {formatTime12h(advisor.current_time_ist)}
              </div>
              <h2 className={`mt-2.5 font-black tracking-tight text-[#231F1B] leading-tight ${compact ? "text-xl" : "text-2xl sm:text-3xl"}`}>
                {t.heroTitle}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-[#5C534A] leading-relaxed">
                {t.heroDesc}
              </p>

              <button
                type="button"
                onClick={onGoToPlanner}
                className="mt-3.5 w-full rounded-2xl bg-[#EA580C] px-5 py-3 text-sm font-extrabold text-white shadow-md shadow-orange-600/20 hover:bg-[#DC4E06] active:scale-[0.99] transition cursor-pointer"
              >
                {t.heroCta}
              </button>
            </div>

            <div className={`bg-[#FAF3E8] p-3 flex items-center justify-center ${compact ? "" : "md:col-span-5"}`}>
              <img
                src="/images/hero-morning.jpg"
                alt="Cozy Indian winter morning geyser and warm tea"
                className={`${compact ? "h-36" : "h-44 sm:h-52"} w-full rounded-2xl object-cover animate-float-slow`}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>
          </div>
        </section>

        {/* Big Plain-English Traffic-Light Answer Card + Mood Cartoon */}
        <section className={`rounded-3xl border p-4.5 sm:p-6 shadow-xs ${tierVisual.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5C534A]">
              {t.canTurnOnNow}
            </span>
            <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${tierVisual.pill}`}>
              {tierCopy.label}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3.5">
            <img
              src={tierVisual.cartoon}
              alt={tierVisual.cartoonAlt}
              className="h-20 w-20 shrink-0 rounded-2xl object-cover bg-[#FAF6F0] border border-white shadow-xs"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
            <div>
              <h3 className="text-lg sm:text-xl font-black text-[#231F1B] leading-snug">
                {tierCopy.headline}
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-[#4A423A] leading-relaxed">
                {tierCopy.subtext}
              </p>
            </div>
          </div>

          <div className={`mt-4 grid grid-cols-1 gap-2.5 ${compact ? "" : "sm:grid-cols-2"}`}>
            <div className="rounded-2xl bg-white/85 border border-white p-3.5">
              <div className="text-xs font-semibold text-[#6E6459]">{t.currentRate}</div>
              <div className="mt-0.5 text-xl font-black text-[#231F1B] tabular-nums">
                ₹{Number(advisor.current_rate_inr_per_kwh ?? 0).toFixed(2)}{" "}
                <span className="text-xs font-semibold text-[#6E6459]">{t.perUnit}</span>
              </div>
              <div className="mt-1 text-xs text-[#6E6459] tabular-nums">
                {t.cheapRate}: ₹{Number(tariffs.off_peak ?? 0).toFixed(2)} • {t.busyRate}: ₹
                {Number(tariffs.peak ?? 0).toFixed(2)}
              </div>
            </div>

            <div className="rounded-2xl bg-white/85 border border-white p-3.5">
              <div className="text-xs font-semibold text-[#6E6459]">{t.nextCheapWindow}</div>
              <div className="mt-0.5 text-xl font-black text-emerald-700 tabular-nums">
                {advisor.next_off_peak_at ? formatTime12h(advisor.next_off_peak_at) : t.activeRightNow}
              </div>
              <div className="mt-1 text-xs text-[#6E6459]">
                {advisor.next_off_peak_at
                  ? t.bestTimeToSave
                  : `${t.cheapLastsUntil} ${formatTime12h(advisor.next_peak_at || "06:00")}`}
              </div>
            </div>
          </div>

          {advisor.winter_tip && (
            <div className="mt-3.5 rounded-2xl bg-white/90 border border-[#EDE5D8] px-4 py-3 text-xs sm:text-sm text-[#3B332C]">
              <strong className="text-[#EA580C]">
                {t.tipFor} {advisor.city_name}:{" "}
              </strong>
              {advisor.winter_tip}
            </div>
          )}
        </section>

        {/* Preview Time of Day */}
        <section className="rounded-3xl border border-[#EDE5D8] bg-white p-4 sm:p-5 shadow-xs">
          <div className="text-xs font-bold text-[#5C534A]">{t.previewTimeTitle}</div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {demoTimePresets.map((preset) => {
              const active = demoHour === preset.value;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onChangeDemoHour(preset.value)}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-[#231F1B] text-white shadow-xs"
                      : "bg-[#FAF6F0] text-[#5C534A] border border-[#E6DDD0] hover:bg-[#F3ECE1]"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // mode === "hours"
  return (
    <div className="space-y-4 animate-enter">
      <section className="rounded-3xl border border-[#EDE5D8] bg-white p-5 shadow-[0_8px_28px_-10px_rgba(120,80,40,0.1)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-black text-[#231F1B]">
              {advisor.city_name} — {t.bestAndBusyTitle}
            </h2>
            <p className="text-xs text-[#6E6459]">
              {t.utilityLabel}: {advisor.utility_provider}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${tierVisual.pill}`}>
            {t.nowLabel}: {tierCopy.label}
          </span>
        </div>

        <div className={`mt-4 grid grid-cols-1 gap-3 ${compact ? "" : "sm:grid-cols-2"}`}>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="text-xs font-extrabold uppercase tracking-wide text-emerald-800">
              {t.bestCheapBox}
            </div>
            <div className="mt-2 space-y-1.5">
              {(advisor.off_peak_windows || []).map((w, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs sm:text-sm font-bold text-emerald-950 tabular-nums">
                  <span>{w.label}</span>
                  <span>
                    {formatTime12h(w.start)} – {formatTime12h(w.end)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
            <div className="text-xs font-extrabold uppercase tracking-wide text-rose-800">
              {t.busyExpensiveBox}
            </div>
            <div className="mt-2 space-y-1.5">
              {(advisor.peak_windows || []).map((w, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs sm:text-sm font-bold text-rose-950 tabular-nums">
                  <span>{w.label}</span>
                  <span>
                    {formatTime12h(w.start)} – {formatTime12h(w.end)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-[#EDE5D8] bg-[#FAF6F0]/70 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#231F1B]">{t.chartTitle24h}</h3>
            <div className="flex items-center gap-3 text-xs font-semibold text-[#5C534A]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> {t.legendCheap}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> {t.legendNormal}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> {t.legendBusy}
              </span>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={advisor.hourly_profile} margin={{ top: 14, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" vertical={false} />
                <XAxis
                  dataKey="time"
                  tickFormatter={formatShortHour12h}
                  tick={{ fill: "#5C534A", fontSize: 11 }}
                  interval={3}
                  axisLine={{ stroke: "#D8CEC0" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: "#5C534A", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip t={t} />} cursor={{ fill: "rgba(234, 88, 12, 0.08)" }} />
                <ReferenceLine
                  x={currentTimeSlot}
                  stroke="#EA580C"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  label={{
                    value: t.nowLabel,
                    position: "top",
                    fill: "#EA580C",
                    fontSize: 11,
                    fontWeight: 800,
                  }}
                />
                <Bar dataKey="load_index" radius={[6, 6, 0, 0]}>
                  {advisor.hourly_profile.map((entry) => {
                    const color = (TIER_VISUAL[entry.tier] || TIER_VISUAL.normal).bar;
                    const isCurrent = entry.time === currentTimeSlot;
                    return (
                      <Cell
                        key={entry.hour}
                        fill={color}
                        fillOpacity={isCurrent ? 1 : 0.8}
                        stroke={isCurrent ? "#231F1B" : "none"}
                        strokeWidth={isCurrent ? 1.5 : 0}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
