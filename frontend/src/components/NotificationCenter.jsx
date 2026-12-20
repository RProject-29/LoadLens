import ApplianceIcon from "./ApplianceIcon";

export function NotificationToast({ toast, t, onDismiss, onChime, onOpenPlan }) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto mx-3 mt-2 rounded-2xl border border-[#E6DDD0] bg-[#231F1B]/95 p-3.5 text-white shadow-[0_18px_40px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md animate-notif-drop"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#EA580C] to-[#F59E0B] text-white shadow-xs">
          <span className="text-base" aria-hidden="true">
            🔔
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-orange-300">
              {toast.badge || t.notifBadgeNow}
            </span>
            <span className="text-[10px] font-semibold text-stone-300 tabular-nums">
              {toast.timeLabel}
            </span>
          </div>
          <div className="mt-0.5 text-sm font-extrabold leading-snug text-white">
            {toast.title}
          </div>
          <p className="mt-0.5 text-xs text-stone-200 leading-relaxed">{toast.body}</p>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {onChime && (
              <button
                type="button"
                onClick={onChime}
                className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/25 transition cursor-pointer"
              >
                🔊 {t.notifChime}
              </button>
            )}
            {onOpenPlan && (
              <button
                type="button"
                onClick={onOpenPlan}
                className="rounded-lg bg-[#EA580C] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#DC4E06] transition cursor-pointer"
              >
                {t.notifViewPlan}
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="ml-auto rounded-lg px-2 py-1 text-[11px] font-bold text-stone-300 hover:text-white transition cursor-pointer"
            >
              {t.notifGotIt}
            </button>
          </div>
        </div>
      </div>

      {/* Animated auto-dismiss progress bar */}
      <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div key={toast.key} className="h-full bg-gradient-to-r from-[#EA580C] to-[#F59E0B] animate-notif-progress" />
      </div>
    </div>
  );
}

export function NotificationDrawer({
  open,
  onClose,
  notifications = [],
  browserPermission,
  onEnableBrowser,
  onPreviewPopup,
  t,
}) {
  if (!open) return null;

  return (
    <div className="fixed sm:absolute inset-0 z-40 flex flex-col bg-black/35 backdrop-blur-[2px] animate-enter">
      <div className="mx-3 mt-14 max-h-[78%] overflow-y-auto rounded-3xl border border-[#E6DDD0] bg-[#FAF6F0] p-4 shadow-2xl space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-[#231F1B]">{t.notifCenterTitle}</h2>
            <p className="text-[11px] font-semibold text-[#6E6459]">
              {notifications.length > 0
                ? `${notifications.length} ${t.notifScheduledCount}`
                : t.notifEmptyDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#DDD2C2] bg-white px-3 py-1.5 text-xs font-extrabold text-[#231F1B] hover:bg-[#F3ECE1] cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Browser Push & Chime Controls */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onPreviewPopup}
            className="flex-1 rounded-xl bg-[#EA580C] px-3 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#DC4E06] transition cursor-pointer"
          >
            🔔 {t.notifTestPopup}
          </button>

          {browserPermission !== "unsupported" && (
            <button
              type="button"
              onClick={onEnableBrowser}
              disabled={browserPermission === "granted"}
              className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                browserPermission === "granted"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 cursor-default"
                  : "border-[#DDD2C2] bg-white text-[#231F1B] hover:bg-[#F3ECE1]"
              }`}
            >
              {browserPermission === "granted" ? `✅ ${t.notifBrowserOn}` : t.notifEnableBrowser}
            </button>
          )}
        </div>

        {/* Reminder Timeline List */}
        {notifications.length > 0 ? (
          <div className="space-y-2">
            {notifications.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-2xl border border-[#E6DDD0] bg-white p-3"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FAF6F0] border border-[#EDE5D8]">
                  {item.type === "done" ? (
                    <span className="text-lg" aria-hidden="true">
                      ✅
                    </span>
                  ) : (
                    <ApplianceIcon name={item.applianceName} className="h-6 w-6" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-black text-[#EA580C] tabular-nums">{item.time}</div>
                  <div className="text-xs font-extrabold text-[#231F1B] truncate">{item.title}</div>
                  <div className="text-[11px] text-[#6E6459]">{item.body}</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#DDD2C2] bg-white/70 p-4 text-center text-xs text-[#6E6459]">
            {t.notifEmptyHint}
          </div>
        )}
      </div>

      {/* Tap backdrop to close */}
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
    </div>
  );
}
