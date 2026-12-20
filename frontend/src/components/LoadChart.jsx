import { useState } from "react";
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
import { formatTime12h } from "../utils/formatters";
import { getText } from "../utils/i18n";
import ApplianceIcon from "./ApplianceIcon";

const TIER_STYLE = {
  off_peak: "bg-emerald-100 text-emerald-800 border-emerald-200",
  normal: "bg-amber-100 text-amber-800 border-amber-200",
  peak: "bg-rose-100 text-rose-800 border-rose-200",
};

function LoadTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const point = payload[0].payload;
  const activeApps = point.active_appliances || [];

  return (
    <div className="rounded-2xl border border-[#E6DDD0] bg-white px-3.5 py-2.5 text-xs shadow-lg">
      <div className="font-bold text-[#231F1B]">{formatTime12h(point.time)}</div>
      <div className="mt-1 text-emerald-700 tabular-nums">
        Power: <strong>{point.total_watts.toLocaleString()} W</strong>
      </div>
      <div className="text-rose-600 tabular-nums">
        MCB Limit: <strong>{point.breaker_limit_watts.toLocaleString()} W</strong>
      </div>
      <div className="mt-1.5 text-[#5C534A]">
        {activeApps.length > 0 ? activeApps.join(", ") : "Idle"}
      </div>
    </div>
  );
}

export default function LoadChart({
  compact = false,
  t = getText("en"),
  result,
  onEditAppliances,
  onSendAlert,
  onPreviewNotification,
  alertResult,
  alertError,
  sendingAlert,
}) {
  const [contact, setContact] = useState("");
  if (!result || result.status !== "ok") return null;

  const { summary, schedule = [], timeline = [], breaker_limit_watts: breakerLimit } = result;
  const maxChartY = Math.max(breakerLimit + 500, (summary?.peak_scheduled_watts || 0) + 500);

  return (
    <div className="space-y-4 animate-enter">
      {/* Celebration Safety Hero Card */}
      <section className="overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 p-4.5 sm:p-6 shadow-[0_8px_28px_-10px_rgba(22,163,74,0.16)]">
        <div className={`flex flex-col gap-3 ${compact ? "" : "sm:flex-row sm:items-center sm:justify-between"}`}>
          <div className="flex items-center gap-3.5">
            <img
              src="/images/mcb-safe.jpg"
              alt="Safe home electrical shield"
              className="h-20 w-20 shrink-0 rounded-2xl object-cover bg-[#FAF6F0] border border-emerald-100"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
            <div>
              <span className="inline-block rounded-full bg-emerald-600 px-3 py-0.5 text-[11px] font-extrabold text-white">
                {t.safePlanBadge}
              </span>
              <h2 className="mt-1.5 text-lg sm:text-2xl font-black text-[#231F1B] leading-snug">
                {t.wontTripTitle}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-[#4A423A] tabular-nums">
                {t.followSteps} <strong>{formatTime12h(result.window?.start)}</strong> {t.andWord}{" "}
                <strong>{formatTime12h(result.window?.end)}</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onEditAppliances}
            className="rounded-xl border border-[#DDD2C2] bg-white px-4 py-2 text-xs font-extrabold text-[#231F1B] hover:bg-[#FAF6F0] transition cursor-pointer shrink-0"
          >
            {t.editAppliances}
          </button>
        </div>

        <div className={`mt-4 grid grid-cols-1 gap-2.5 ${compact ? "" : "sm:grid-cols-3"}`}>
          <div className="rounded-2xl bg-white/90 border border-emerald-100 p-3.5 tabular-nums">
            <div className="text-xs font-semibold text-[#6E6459]">{t.maxPowerUsed}</div>
            <div className="mt-0.5 text-lg font-black text-emerald-700">
              {summary.peak_scheduled_watts.toLocaleString()} W{" "}
              <span className="text-xs font-semibold text-[#6E6459]">
                / {breakerLimit.toLocaleString()} W
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-white/90 border border-emerald-100 p-3.5 tabular-nums">
            <div className="text-xs font-semibold text-[#6E6459]">{t.morningCost}</div>
            <div className="mt-0.5 text-lg font-black text-[#231F1B]">
              ₹{Number(summary.estimated_cost_inr).toFixed(2)}{" "}
              <span className="text-xs font-semibold text-[#6E6459]">
                ({Number(summary.total_energy_kwh).toFixed(1)} {t.unitsWord})
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-white/90 border border-emerald-100 p-3.5 tabular-nums">
            <div className="text-xs font-semibold text-[#6E6459]">{t.savedVsBusy}</div>
            <div className="mt-0.5 text-lg font-black text-[#EA580C]">
              ₹{Number(summary.tariff_savings_inr).toFixed(2)} {t.savedWord}
            </div>
          </div>
        </div>
      </section>

      {/* Step-by-Step Routine Checklist */}
      <section className="rounded-3xl border border-[#EDE5D8] bg-white p-4.5 sm:p-6 shadow-xs space-y-3">
        <h3 className="text-lg font-black text-[#231F1B]">{t.routineTitle}</h3>
        <p className="text-xs text-[#6E6459]">{t.routineSub}</p>

        <div className="space-y-3 pt-1">
          {schedule.map((slot, index) => {
            const tierStyle = TIER_STYLE[slot.tariff_tier] || TIER_STYLE.normal;
            const tierLabel = (t.tier[slot.tariff_tier] || t.tier.normal).label;
            return (
              <div
                key={slot.id}
                className={`flex flex-col gap-2.5 rounded-2xl border border-[#E6DDD0] bg-[#FAF6F0]/75 p-4 ${compact ? "" : "sm:flex-row sm:items-center sm:justify-between"}`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EA580C] text-sm font-black text-white">
                    {index + 1}
                  </div>
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white border border-[#EDE5D8]">
                    <ApplianceIcon name={slot.name} className="h-7 w-7" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-[#EA580C] tabular-nums">
                      {formatTime12h(slot.start_time)} → {formatTime12h(slot.end_time)}
                    </div>
                    <div className="text-base font-extrabold text-[#231F1B]">
                      {t.turnOn} {slot.name}
                    </div>
                    <div className="text-xs text-[#6E6459] tabular-nums">
                      {t.runFor} <strong>{slot.duration_mins} {t.minsWord}</strong> • {t.readyBefore}{" "}
                      <strong>{formatTime12h(slot.ready_by)}</strong>
                    </div>
                  </div>
                </div>

                <div className={`flex items-center justify-between gap-1.5 border-t border-[#E6DDD0] pt-2.5 ${compact ? "" : "sm:flex-col sm:items-end sm:border-t-0 sm:pt-0"}`}>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${tierStyle}`}>
                    {tierLabel}
                  </span>
                  <span className="text-xs font-extrabold text-[#231F1B] tabular-nums">
                    {t.costLabel}: ₹{Number(slot.estimated_cost_inr).toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Power Safety Graph */}
      <section className="rounded-3xl border border-[#EDE5D8] bg-white p-4.5 sm:p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#231F1B]">{t.powerGraphTitle}</h3>
            <p className="text-xs text-[#6E6459]">{t.powerGraphSub}</p>
          </div>
          <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 tabular-nums">
            {t.mcbLimitTag}: {breakerLimit.toLocaleString()} W
          </span>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={timeline} margin={{ top: 14, right: 12, left: -8, bottom: 0 }}>
              <defs>
                <linearGradient id="warmSafeFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#16a34a" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#16a34a" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" vertical={false} />
              <XAxis
                dataKey="time"
                tickFormatter={formatTime12h}
                tick={{ fill: "#5C534A", fontSize: 10 }}
                axisLine={{ stroke: "#D8CEC0" }}
                tickLine={false}
              />
              <YAxis
                domain={[0, maxChartY]}
                tick={{ fill: "#5C534A", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => `${val}W`}
              />
              <Tooltip content={<LoadTooltip />} />
              <ReferenceLine
                y={breakerLimit}
                stroke="#e11d48"
                strokeWidth={2}
                strokeDasharray="6 4"
                label={{
                  value: `${t.mcbLimitTag} (${breakerLimit} W)`,
                  position: "insideTopRight",
                  fill: "#be123c",
                  fontSize: 11,
                  fontWeight: 700,
                }}
              />
              <Area
                type="stepAfter"
                dataKey="total_watts"
                stroke="#15803d"
                strokeWidth={2.5}
                fill="url(#warmSafeFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Morning Reminder Alerts (Amazon SNS + EventBridge + Live Popup) */}
      {onSendAlert && (
        <section className="rounded-3xl border border-[#EDE5D8] bg-white p-4.5 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-[#231F1B]">{t.alertsTitle}</h3>
              <p className="text-xs text-[#6E6459]">{t.alertsSub}</p>
            </div>
            {onPreviewNotification && (
              <button
                type="button"
                onClick={onPreviewNotification}
                className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-1.5 text-[11px] font-extrabold text-orange-800 hover:bg-orange-100 transition cursor-pointer"
              >
                🔔 {t.notifTestPopup}
              </button>
            )}
          </div>

          <div className={`flex flex-col gap-2.5 ${compact ? "" : "sm:flex-row"}`}>
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={t.alertsPlaceholder}
              className="flex-1 rounded-xl border border-[#DDD2C2] bg-[#FAF6F0]/70 px-3.5 py-2.5 text-sm font-medium text-[#231F1B] placeholder:text-[#8B7F72] focus:border-[#EA580C] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={sendingAlert}
              onClick={() => onSendAlert(contact)}
              className="rounded-xl bg-[#231F1B] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#3A342F] disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              {sendingAlert ? t.alertsSending : t.alertsBtn}
            </button>
          </div>

          {alertError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
              {alertError}
            </div>
          )}

          {alertResult && alertResult.status === "ok" && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-900">{t.alertsSentTitle}</span>
                <span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                  {alertResult.delivery_mode === "aws_sns" ? t.alertsAwsBadge : t.alertsLocalBadge}
                </span>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-emerald-950 leading-relaxed">
                {alertResult.preview_message}
              </pre>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
