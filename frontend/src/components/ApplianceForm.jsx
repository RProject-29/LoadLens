const QUICK_ADD_OPTIONS = [
  { name: "Immersion Rod", watts: 1000, duration_mins: 20, ready_by: "07:45", priority: "medium", flexible: true },
  { name: "Hair Dryer", watts: 1400, duration_mins: 10, ready_by: "08:15", priority: "low", flexible: true },
  { name: "Microwave / Toaster", watts: 1200, duration_mins: 10, ready_by: "08:30", priority: "medium", flexible: true },
];

export default function ApplianceForm({
  presets = [],
  activePresetId,
  onSelectPreset,
  breakerLimitWatts,
  onChangeBreakerLimitWatts,
  windowRange,
  onChangeWindowRange,
  appliances,
  onChangeAppliances,
  onOptimize,
  onTriggerDemoConflict,
  optimizing,
}) {
  const totalSimultaneousWatts = appliances.reduce((sum, app) => sum + (Number(app.watts) || 0), 0);
  const wouldTripMcb = totalSimultaneousWatts > breakerLimitWatts;

  const updateAppliance = (index, field, value) => {
    const next = appliances.map((item, idx) => (idx === index ? { ...item, [field]: value } : item));
    onChangeAppliances(next);
  };

  const removeAppliance = (index) => {
    onChangeAppliances(appliances.filter((_, idx) => idx !== index));
  };

  const addAppliance = (template = null) => {
    const base = template || {
      name: "New Appliance",
      watts: 1500,
      duration_mins: 15,
      ready_by: windowRange.end || "08:30",
      priority: "medium",
      flexible: true,
    };
    onChangeAppliances([
      ...appliances,
      {
        ...base,
        id: `custom_${Date.now()}_${appliances.length + 1}`,
      },
    ]);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onOptimize();
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 shadow-xl">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Layer 2 • Micro Morning Load Scheduler
          </span>
          <h2 className="mt-1 text-xl font-bold text-white">Configure Breaker &amp; Appliances</h2>
          <p className="text-xs text-slate-400">
            Pick a household preset or customize wattages, durations, and ready-by deadlines.
          </p>
        </div>

        {/* Preset Pills + Demo Conflict Shortcut */}
        <div className="flex flex-wrap items-center gap-2">
          {presets.map((preset) => {
            const active = activePresetId === preset.preset_id;
            return (
              <button
                key={preset.preset_id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                    : "border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-500 hover:text-white"
                }`}
              >
                {preset.name}
              </button>
            );
          })}
          {onTriggerDemoConflict && (
            <button
              type="button"
              onClick={onTriggerDemoConflict}
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition cursor-pointer"
              title="Load an impossible morning deadline scenario to preview Smart Conflict Detection"
            >
              Test Conflict Demo
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-5">
        {/* Breaker Limit & Morning Window Row */}
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-400">
              MCB / Breaker Limit (Watts)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={500}
                max={20000}
                step={100}
                value={breakerLimitWatts}
                onChange={(e) => onChangeBreakerLimitWatts(Number(e.target.value) || 0)}
                className="w-32 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white focus:border-cyan-400 focus:outline-none"
              />
              {[3000, 5000, 7000].map((limit) => (
                <button
                  key={limit}
                  type="button"
                  onClick={() => onChangeBreakerLimitWatts(limit)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    breakerLimitWatts === limit
                      ? "bg-slate-700 text-white"
                      : "bg-slate-900 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {limit / 1000} kW
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400">Morning Window Start</label>
            <input
              type="time"
              value={windowRange.start}
              onChange={(e) => onChangeWindowRange({ ...windowRange, start: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400">Morning Window End</label>
            <input
              type="time"
              value={windowRange.end}
              onChange={(e) => onChangeWindowRange({ ...windowRange, end: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Simultaneous Risk Meter */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
            wouldTripMcb
              ? "border-rose-500/35 bg-rose-500/10 text-rose-200"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          <span>
            Unscheduled simultaneous load:{" "}
            <strong className="font-bold">{totalSimultaneousWatts.toLocaleString()} W</strong> vs{" "}
            <strong>{breakerLimitWatts.toLocaleString()} W</strong> breaker limit
          </span>
          <span className="font-semibold">
            {wouldTripMcb ? "MCB Trip Risk if run together — staggering required" : "Within breaker capacity"}
          </span>
        </div>

        {/* Appliance Rows */}
        <div className="space-y-3">
          {appliances.map((app, index) => (
            <div
              key={app.id || index}
              className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 md:grid-cols-12 md:items-end"
            >
              <div className="md:col-span-3">
                <label className="block text-[11px] font-medium text-slate-400">Appliance</label>
                <input
                  type="text"
                  value={app.name}
                  onChange={(e) => updateAppliance(index, "name", e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-400">Watts (W)</label>
                <input
                  type="number"
                  min={50}
                  max={10000}
                  step={50}
                  value={app.watts}
                  onChange={(e) => updateAppliance(index, "watts", Number(e.target.value) || 0)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-400">Duration (mins)</label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  step={5}
                  value={app.duration_mins}
                  onChange={(e) => updateAppliance(index, "duration_mins", Number(e.target.value) || 0)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-400">Ready By</label>
                <input
                  type="time"
                  value={app.ready_by}
                  onChange={(e) => updateAppliance(index, "ready_by", e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-400">Priority</label>
                <select
                  value={app.priority}
                  onChange={(e) => updateAppliance(index, "priority", e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 md:col-span-1 md:justify-end">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer" title="Flexible timing">
                  <input
                    type="checkbox"
                    checked={Boolean(app.flexible)}
                    onChange={(e) => updateAppliance(index, "flexible", e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-cyan-400 focus:ring-0"
                  />
                  <span className="md:hidden">Flexible</span>
                </label>
                <button
                  type="button"
                  onClick={() => removeAppliance(index)}
                  disabled={appliances.length <= 1}
                  className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-400 hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-40 cursor-pointer"
                  aria-label={`Remove ${app.name}`}
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Add Appliance & Submit */}
        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => addAppliance()}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400 hover:text-cyan-200 transition cursor-pointer"
            >
              + Add Appliance
            </button>
            {QUICK_ADD_OPTIONS.map((opt) => (
              <button
                key={opt.name}
                type="button"
                onClick={() => addAppliance(opt)}
                className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-400 hover:text-slate-200 hover:border-slate-600 transition cursor-pointer"
              >
                + {opt.name} ({opt.watts} W)
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={optimizing || appliances.length === 0}
            className="rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:from-cyan-300 hover:to-blue-400 disabled:opacity-50 transition cursor-pointer"
          >
            {optimizing ? "Optimizing Schedule..." : "Optimize Morning Schedule"}
          </button>
        </div>
      </form>
    </section>
  );
}
