/**
 * Human-friendly 12-hour formatting so children and grandparents can read times immediately.
 */
export function formatTime12h(hhmm) {
  if (!hhmm || typeof hhmm !== "string" || !hhmm.includes(":")) return hhmm || "";
  const [rawH, rawM] = hhmm.split(":");
  const h = Number(rawH);
  const m = Number(rawM);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 && h < 24 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

export function formatShortHour12h(hhmm) {
  if (!hhmm || typeof hhmm !== "string" || !hhmm.includes(":")) return hhmm || "";
  const h = Number(hhmm.split(":")[0]);
  if (Number.isNaN(h)) return hhmm;
  const period = h >= 12 && h < 24 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12} ${period}`;
}

export function powerLabel(watts, t) {
  const w = Number(watts) || 0;
  if (w >= 2000) {
    return {
      label: t?.heavyPower || "Heavy Power",
      tone: "bg-orange-100 text-orange-800 border-orange-200",
    };
  }
  if (w >= 1300) {
    return {
      label: t?.mediumPower || "Medium Power",
      tone: "bg-amber-100 text-amber-800 border-amber-200",
    };
  }
  return {
    label: t?.lightPower || "Light Power",
    tone: "bg-emerald-100 text-emerald-800 border-emerald-200",
  };
}
