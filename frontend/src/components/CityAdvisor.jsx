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

const TIER_STYLES = {
  peak: {
    pill: "bg-rose-500/15 text-rose-300 border-rose-500/40",
    dot: "bg-rose-400",
    bar: "#f43f5e",
    label: "Peak",
  },
  normal: {
    pill: "bg-sky-500/15 text-sky-300 border-sky-500/40",
    dot: "bg-sky-400",
    bar: "#38bdf8",
    label: "Normal",
  },
  off_peak: {
    pill: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
    dot: "bg-emerald-400",
    bar: "#10b981",
    label: "Off-Peak",
  },
};

const DEMO_TIME_PRESETS = [
  { label: "Live IST", value: null },
  { label: "05:00 Off-Peak", value: 5 },
  { label: "07:00 Peak", value: 7 },
  { label: "13:00 Midday", value: 13 },
  { label: "19:00 Eve Peak", value: 19 },
];

function ChartTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  const tierInfo = TIER_STYLES[item.tier] || TIER_STYLES.normal;

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs shadow-xl">
      <div className="flex items-center justify-between gap-4 font-semibold text-slate-100">
        <span>{item.time} IST</span>
        <span className={`rounded-full border px-2 py-0.5 text-[10px] ${tierInfo.pill}`}>
          {tierInfo.label}
        </span>
      </div>
      <div className="mt-1.5 space-y-0.5 text-slate-300">
        <div>
          Grid Load Index: <span className="font-semibold text-white">{item.load_index}/100</span>
        </div>
        <div>
          Tariff Rate:{" "}
          <span className="font-semibold text-cyan-300">
            ₹{Number(item.rate_inr_per_kwh).toFixed(2)}/kWh
          </span>
        </div>
      </div>
    </div>
  );
}

export default function CityAdvisor({
  advisor,
  availableCities = [],
  selectedCityId,
  onSelectCity,
  demoHour,
  onChangeDemoHour,
  dataSource,
  loading,
  error,
  onRetry,
}) {
  if (loading && !advisor) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 animate-pulse">
        <div className="h-6 w-56 rounded bg-slate-800" />
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="h-24 rounded-xl bg-slate-800/80" />
          <div className="h-24 rounded-xl bg-slate-800/80" />
          <div className="h-24 rounded-xl bg-slate-800/80" />
        </div>
        <div className="mt-6 h-56 rounded-xl bg-slate-800/60" />
      </section>
    );
  }

  if (error && !advisor) {
    return (
      <section className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6">
        <h2 className="text-lg font-semibold text-rose-200">Unable to load City Peak-Load Advisor</h2>
        <p className="mt-1 text-sm text-rose-300/90">{error}</p>
        <p className="mt-2 text-xs text-slate-400">
          Make sure the API is running (<code className="text-cyan-300">python backend/local_server.py</code>) or{" "}
          <code className="text-cyan-300">VITE_API_BASE_URL</code> points to your AWS API Gateway stage.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-lg bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 transition cursor-pointer"
        >
          Retry Connection
        </button>
      </section>
    );
  }

  if (!advisor) return null;

  const tierStyle = TIER_STYLES[advisor.current_tier] || TIER_STYLES.normal;
  const currentTimeSlot = `${String(advisor.current_hour).padStart(2, "0")}:00`;
  const tariffs = advisor.tariffs_inr_per_kwh || {};

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 shadow-xl">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Layer 1 • Macro City Peak-Load Advisor
            </span>
            {dataSource && (
              <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[11px] text-slate-300">
                Source: {dataSource === "dynamodb" ? "AWS DynamoDB" : "Local Seed JSON"}
              </span>
            )}
          </div>
          <h2 className="mt-1 text-xl font-bold text-white">
            {advisor.city_name}, {advisor.state}
          </h2>
          <p className="text-xs text-slate-400">Utility: {advisor.utility_provider}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <span className="font-medium text-slate-400">City:</span>
            <select
              aria-label="Select Indian City"
              value={selectedCityId}
              onChange={(e) => onSelectCity(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {availableCities.map((city) => (
                <option key={city.city_id} value={city.city_id}>
                  {city.city_name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/80 p-1">
            {DEMO_TIME_PRESETS.map((preset) => {
              const active = demoHour === preset.value;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onChangeDemoHour(preset.value)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? "bg-cyan-500 text-slate-950 font-semibold"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/70"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Status KPI Cards */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Grid Status ({advisor.current_time_ist} IST)</span>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tierStyle.pill}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${tierStyle.dot}`} />
              {advisor.status_badge}
            </span>
          </div>
          <p className="mt-2.5 text-sm text-slate-200 leading-relaxed">{advisor.status_message}</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <span className="text-xs font-medium text-slate-400">Active Electricity Tariff</span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white">
              ₹{Number(advisor.current_rate_inr_per_kwh ?? 0).toFixed(2)}
            </span>
            <span className="text-xs text-slate-400">/ kWh</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-400">
            <span>
              Off-peak: <strong className="text-emerald-300">₹{Number(tariffs.off_peak ?? 0).toFixed(2)}</strong>
            </span>
            <span>
              Normal: <strong className="text-sky-300">₹{Number(tariffs.normal ?? 0).toFixed(2)}</strong>
            </span>
            <span>
              Peak: <strong className="text-rose-300">₹{Number(tariffs.peak ?? 0).toFixed(2)}</strong>
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>24h Grid Load Index</span>
            <span className="text-slate-200 font-semibold">{advisor.current_load_index} / 100</span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, advisor.current_load_index))}%`,
                backgroundColor: tierStyle.bar,
              }}
            />
          </div>
          <div className="mt-3 text-xs text-slate-300">
            {advisor.next_off_peak_at ? (
              <span>
                Next off-peak window starts at <strong className="text-emerald-300">{advisor.next_off_peak_at} IST</strong>
              </span>
            ) : (
              <span>
                Currently in off-peak; next peak starts at{" "}
                <strong className="text-rose-300">{advisor.next_peak_at || "06:00"} IST</strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Winter Action Tip */}
      {advisor.winter_tip && (
        <div className="mt-4 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100">
          <span className="font-semibold text-cyan-300">Winter Grid Tip: </span>
          {advisor.winter_tip}
        </div>
      )}

      {/* 24-Hour Tariff & Grid Load Chart */}
      <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-200">
            24-Hour Winter Grid Load &amp; Tariff Profile
          </h3>
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Off-Peak
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" /> Normal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Peak
            </span>
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={advisor.hourly_profile} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="time"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                interval={2}
                axisLine={{ stroke: "#334155" }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(148, 163, 184, 0.08)" }} />
              <ReferenceLine
                x={currentTimeSlot}
                stroke="#22d3ee"
                strokeWidth={2}
                strokeDasharray="4 4"
                label={{
                  value: "Now",
                  position: "top",
                  fill: "#22d3ee",
                  fontSize: 11,
                }}
              />
              <Bar dataKey="load_index" radius={[4, 4, 0, 0]}>
                {advisor.hourly_profile.map((entry) => {
                  const color = (TIER_STYLES[entry.tier] || TIER_STYLES.normal).bar;
                  const isCurrent = entry.time === currentTimeSlot;
                  return (
                    <Cell
                      key={entry.hour}
                      fill={color}
                      fillOpacity={isCurrent ? 1 : 0.78}
                      stroke={isCurrent ? "#ffffff" : "none"}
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
  );
}
