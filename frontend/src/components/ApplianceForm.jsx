import { formatTime12h, powerLabel } from "../utils/formatters";
import { getText } from "../utils/i18n";
import ApplianceIcon from "./ApplianceIcon";

const PRESET_EMOJIS = {
  hostel_3kw: "🛏️",
  home_5kw: "🏡",
  family_7kw: "👨‍👩‍👧‍👦",
};

const QUICK_ADD_OPTIONS = [
  { name: "Immersion Rod", watts: 1000, duration_mins: 20, ready_by: "07:45", priority: "medium", flexible: true },
  { name: "Hair Dryer", watts: 1400, duration_mins: 10, ready_by: "08:15", priority: "low", flexible: true },
  { name: "Toaster / Microwave", watts: 1200, duration_mins: 10, ready_by: "08:30", priority: "medium", flexible: true },
];

export default function ApplianceForm({
  compact = false,
  t = getText("en"),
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
  const fillPct = Math.min(100, Math.round((totalSimultaneousWatts / Math.max(1, breakerLimitWatts)) * 100));

  const updateAppliance = (index, field, value) => {
    const next = appliances.map((item, idx) => (idx === index ? { ...item, [field]: value } : item));
    onChangeAppliances(next);
  };

  const adjustDuration = (index, delta) => {
    const current = Number(appliances[index]?.duration_mins) || 15;
    const nextVal = Math.max(5, Math.min(180, current + delta));
    updateAppliance(index, "duration_mins", nextVal);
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
    <form onSubmit={handleSubmit} className="space-y-4 animate-enter">
      {/* Step 1: Choose Home Type */}
      <section className="rounded-3xl border border-[#EDE5D8] bg-white p-4.5 sm:p-5 shadow-[0_8px_28px_-10px_rgba(120,80,40,0.1)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#EA580C]">
              {t.step1}
            </span>
            <h2 className="text-lg font-black text-[#231F1B]">{t.chooseHomeSize}</h2>
          </div>
          {onTriggerDemoConflict && (
            <button
              type="button"
              onClick={onTriggerDemoConflict}
              className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 transition cursor-pointer"
            >
              {t.tryConflict}
            </button>
          )}
        </div>

        <div className={`mt-3 grid grid-cols-1 gap-2.5 ${compact ? "" : "sm:grid-cols-3"}`}>
          {presets.map((preset) => {
            const active = activePresetId === preset.preset_id;
            const emoji = PRESET_EMOJIS[preset.preset_id] || "🏠";
            const label = t.presets[preset.preset_id] || preset.name;
            return (
              <button
                key={preset.preset_id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                  active
                    ? "border-[#EA580C] bg-orange-50/90 shadow-xs"
                    : "border-[#E6DDD0] bg-[#FAF6F0]/70 hover:bg-[#FAF6F0]"
                }`}
              >
                <span className="text-2xl" aria-hidden="true">
                  {emoji}
                </span>
                <div>
                  <div className="text-sm font-extrabold text-[#231F1B]">{label}</div>
                  <div className="text-xs font-semibold text-[#6E6459]">
                    {preset.breaker_limit_kw} kW MCB • {preset.appliances?.length || 0} {t.itemsLabel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className={`mt-4 grid grid-cols-1 gap-2.5 rounded-2xl bg-[#FAF6F0] p-3.5 ${compact ? "" : "sm:grid-cols-3"}`}>
          <div>
            <label className="block text-xs font-bold text-[#5C534A]">{t.wakeStart}</label>
            <input
              type="time"
              value={windowRange.start}
              onChange={(e) => onChangeWindowRange({ ...windowRange, start: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#DDD2C2] bg-white px-3 py-2 text-sm font-bold text-[#231F1B] tabular-nums focus:border-[#EA580C] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C534A]">{t.leaveEnd}</label>
            <input
              type="time"
              value={windowRange.end}
              onChange={(e) => onChangeWindowRange({ ...windowRange, end: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#DDD2C2] bg-white px-3 py-2 text-sm font-bold text-[#231F1B] tabular-nums focus:border-[#EA580C] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C534A]">{t.mcbLimit}</label>
            <input
              type="number"
              min={500}
              max={20000}
              step={500}
              value={breakerLimitWatts}
              onChange={(e) => onChangeBreakerLimitWatts(Number(e.target.value) || 0)}
              className="mt-1 w-full rounded-xl border border-[#DDD2C2] bg-white px-3 py-2 text-sm font-bold text-[#231F1B] tabular-nums focus:border-[#EA580C] focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Step 2: Touch-Friendly Appliance Cards */}
      <section className="rounded-3xl border border-[#EDE5D8] bg-white p-4.5 sm:p-5 shadow-[0_8px_28px_-10px_rgba(120,80,40,0.1)] space-y-4">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#EA580C]">
            {t.step2}
          </span>
          <h2 className="text-lg font-black text-[#231F1B]">{t.whatNeedMorning}</h2>
          <p className="text-xs text-[#6E6459]">{t.adjustDesc}</p>
        </div>

        <div className="space-y-3">
          {appliances.map((app, index) => {
            const pBadge = powerLabel(app.watts, t);
            return (
              <div
                key={app.id || index}
                className="rounded-2xl border border-[#E6DDD0] bg-[#FAF6F0]/65 p-3.5 sm:p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white border border-[#EDE5D8] shadow-2xs">
                      <ApplianceIcon name={app.name} className="h-8 w-8" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={app.name}
                        onChange={(e) => updateAppliance(index, "name", e.target.value)}
                        required
                        aria-label="Appliance name"
                        className="w-full bg-transparent text-base font-extrabold text-[#231F1B] focus:outline-none focus:underline"
                      />
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${pBadge.tone}`}>
                          {pBadge.label}
                        </span>
                        <label className="inline-flex items-center gap-1 text-xs text-[#6E6459]">
                          <input
                            type="number"
                            min={50}
                            max={10000}
                            step={50}
                            value={app.watts}
                            onChange={(e) => updateAppliance(index, "watts", Number(e.target.value) || 0)}
                            className="w-16 rounded-lg border border-[#DDD2C2] bg-white px-1.5 py-0.5 text-xs font-bold text-[#231F1B] tabular-nums"
                          />
                          W
                        </label>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeAppliance(index)}
                    disabled={appliances.length <= 1}
                    aria-label={`Remove ${app.name}`}
                    className="rounded-xl border border-[#E6DDD0] bg-white px-2.5 py-1 text-xs font-bold text-[#6E6459] hover:border-rose-300 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                  >
                    {t.remove}
                  </button>
                </div>

                <div className={`grid grid-cols-1 gap-2 ${compact ? "" : "sm:grid-cols-3 sm:items-center"}`}>
                  <div className="flex items-center justify-between rounded-xl border border-[#E6DDD0] bg-white px-3 py-2">
                    <span className="text-xs font-bold text-[#5C534A]">{t.runTime}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => adjustDuration(index, -5)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FAF6F0] text-base font-black text-[#231F1B] hover:bg-orange-100 cursor-pointer"
                        aria-label="Decrease minutes"
                      >
                        −
                      </button>
                      <span className="w-16 text-center text-sm font-extrabold text-[#231F1B] tabular-nums">
                        {app.duration_mins} {t.minShort}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustDuration(index, 5)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FAF6F0] text-base font-black text-[#231F1B] hover:bg-orange-100 cursor-pointer"
                        aria-label="Increase minutes"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-[#E6DDD0] bg-white px-3 py-1.5">
                    <span className="text-xs font-bold text-[#5C534A]">{t.readyBy}</span>
                    <div className="text-right">
                      <input
                        type="time"
                        value={app.ready_by}
                        onChange={(e) => updateAppliance(index, "ready_by", e.target.value)}
                        required
                        className="text-sm font-extrabold text-[#231F1B] tabular-nums focus:outline-none"
                      />
                      <div className="text-[10px] font-semibold text-[#6E6459]">
                        {formatTime12h(app.ready_by)}
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center justify-between rounded-xl border border-[#E6DDD0] bg-white px-3 py-2.5 cursor-pointer">
                    <span className="text-xs font-bold text-[#5C534A]">{t.canShift}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(app.flexible)}
                      onChange={(e) => updateAppliance(index, "flexible", e.target.checked)}
                      className="h-4 w-4 rounded accent-[#EA580C]"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add More Appliances */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => addAppliance()}
            className="rounded-xl border border-[#231F1B] bg-white px-3.5 py-2 text-xs font-extrabold text-[#231F1B] hover:bg-[#FAF6F0] transition cursor-pointer"
          >
            {t.addCustom}
          </button>
          {QUICK_ADD_OPTIONS.map((opt) => (
            <button
              key={opt.name}
              type="button"
              onClick={() => addAppliance(opt)}
              className="rounded-xl border border-[#E6DDD0] bg-[#FAF6F0] px-3 py-2 text-xs font-bold text-[#5C534A] hover:bg-orange-50 hover:text-orange-800 transition cursor-pointer"
            >
              + {opt.name}
            </button>
          ))}
        </div>

        {/* Visual House Safety Check Meter */}
        <div
          className={`rounded-2xl border p-4 ${
            wouldTripMcb ? "border-rose-200 bg-rose-50" : "border-emerald-200 bg-emerald-50"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
            <span className={wouldTripMcb ? "text-rose-900" : "text-emerald-900"}>
              {wouldTripMcb ? t.mcbTripWarn : t.mcbSafeBoth}
            </span>
            <span className={wouldTripMcb ? "text-rose-700" : "text-emerald-700"}>
              {totalSimultaneousWatts.toLocaleString()} W / {breakerLimitWatts.toLocaleString()} W
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/90">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                wouldTripMcb ? "bg-rose-500" : "bg-emerald-500"
              }`}
              style={{ width: `${fillPct}%` }}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={optimizing || appliances.length === 0}
          className="w-full rounded-2xl bg-[#EA580C] px-6 py-4 text-base font-black text-white shadow-lg shadow-orange-600/20 hover:bg-[#DC4E06] active:scale-[0.99] disabled:opacity-50 transition cursor-pointer"
        >
          {optimizing ? t.makingPlan : t.makePlanBtn}
        </button>
      </section>
    </form>
  );
}
