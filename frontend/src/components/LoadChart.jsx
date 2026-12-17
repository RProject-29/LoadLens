import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const TIER_BADGE = {
  off_peak: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  normal: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  peak: "border-rose-500/40 bg-rose-500/15 text-rose-300",
};

function LoadTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const point = payload[0].payload;
  const activeApps = point.active_appliances || [];

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs shadow-xl">
      <div className="font-semibold text-white">{point.time} IST</div>
      <div className="mt-1 text-cyan-300">
        Scheduled Load: <strong>{point.total_watts.toLocaleString()} W</strong>
      </div>
      <div className="text-rose-300">
        Breaker Limit: <strong>{point.breaker_limit_watts.toLocaleString()} W</strong>
      </div>
      <div className="mt-1.5 text-slate-300">
        {activeApps.length > 0 ? (
          <span>Running: {activeApps.join(", ")}</span>
        ) : (
          <span className="text-slate-500">Idle</span>
        )}
      </div>
    </div>
  );
}

export default function LoadChart({ result }) {
  if (!result || result.status !== "ok") return null;

  const { summary, schedule = [], timeline = [], breaker_limit_watts: breakerLimit } = result;
  const maxChartY = Math.max(breakerLimit + 500, (summary?.peak_scheduled_watts || 0) + 500);

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 shadow-xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Breaker-Safe Morning Schedule Ready
          </span>
          <h2 className="mt-1 text-xl font-bold text-white">
            Staggered Load Timeline ({result.window?.start} – {result.window?.end} IST)
          </h2>
        </div>

        {summary?.mcb_trip_prevented && (
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            MCB Trip Prevented ({summary.naive_simultaneous_watts.toLocaleString()} W →{" "}
            {summary.peak_scheduled_watts.toLocaleString()} W)
          </span>
        )}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <div className="text-xs text-slate-400">Peak Scheduled Load</div>
          <div className="mt-1 text-xl font-bold text-cyan-300">
            {summary.peak_scheduled_watts.toLocaleString()} W
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Limit: {breakerLimit.toLocaleString()} W
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <div className="text-xs text-slate-400">Safety Headroom</div>
          <div className="mt-1 text-xl font-bold text-emerald-300">
            {summary.headroom_watts.toLocaleString()} W
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Never crosses MCB threshold
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <div className="text-xs text-slate-400">Estimated Energy &amp; Cost</div>
          <div className="mt-1 text-xl font-bold text-white">
            ₹{Number(summary.estimated_cost_inr).toFixed(2)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {Number(summary.total_energy_kwh).toFixed(2)} kWh total
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <div className="text-xs text-slate-400">Tariff Savings vs Peak</div>
          <div className="mt-1 text-xl font-bold text-emerald-300">
            ₹{Number(summary.tariff_savings_inr).toFixed(2)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Peak-only cost: ₹{Number(summary.peak_only_cost_inr).toFixed(2)}
          </div>
        </div>
      </div>

      {/* Recharts Step-Load Chart */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-200">
            Concurrent Wattage vs. Breaker Limit
          </h3>
          <span className="text-xs text-rose-300">
            Dashed line = {breakerLimit.toLocaleString()} W MCB Limit
          </span>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={timeline} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="loadFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="time"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                axisLine={{ stroke: "#334155" }}
                tickLine={false}
              />
              <YAxis
                domain={[0, maxChartY]}
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => `${val}W`}
              />
              <Tooltip content={<LoadTooltip />} />
              <ReferenceLine
                y={breakerLimit}
                stroke="#f43f5e"
                strokeWidth={2}
                strokeDasharray="6 4"
                label={{
                  value: `Breaker Limit (${breakerLimit} W)`,
                  position: "insideTopRight",
                  fill: "#fda4af",
                  fontSize: 11,
                }}
              />
              <Area
                type="stepAfter"
                dataKey="total_watts"
                stroke="#22d3ee"
                strokeWidth={2.5}
                fill="url(#loadFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Staggered Schedule List */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold text-slate-200">Action Plan (Switch On / Off Times)</h3>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {schedule.map((slot) => {
            const tierBadge = TIER_BADGE[slot.tariff_tier] || TIER_BADGE.normal;
            return (
              <div
                key={slot.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-xs font-bold text-cyan-300">
                      {slot.start_time} – {slot.end_time}
                    </span>
                    <span className="text-sm font-semibold text-white">{slot.name}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {slot.watts.toLocaleString()} W • {slot.duration_mins} mins • Ready by{" "}
                    <span className="text-slate-200">{slot.ready_by}</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${tierBadge}`}>
                    {slot.tariff_tier.replace("_", "-")}
                  </span>
                  <div className="mt-1 text-xs font-semibold text-slate-200">
                    ₹{Number(slot.estimated_cost_inr).toFixed(2)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
