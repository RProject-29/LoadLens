import { formatTime12h } from "./formatters";

/**
 * Play a gentle three-note smart-home chime using Web Audio API (no external audio files).
 */
export function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);

      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.11 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.38);
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Turn an optimized schedule into friendly On/Off notification items.
 */
export function buildScheduleNotifications(schedule = [], t) {
  if (!Array.isArray(schedule) || schedule.length === 0) return [];
  const items = [];

  schedule.forEach((slot, idx) => {
    items.push({
      id: `on_${slot.id}_${idx}`,
      type: "on",
      time: formatTime12h(slot.start_time),
      rawTime: slot.start_time,
      title: `${t?.turnOn || "Turn ON"} ${slot.name}`,
      body: `${formatTime12h(slot.start_time)} – ${formatTime12h(slot.end_time)} (${slot.duration_mins} ${t?.minsWord || "mins"})`,
      applianceName: slot.name,
    });
  });

  const lastSlot = schedule[schedule.length - 1];
  if (lastSlot) {
    items.push({
      id: `done_${lastSlot.id}`,
      type: "done",
      time: formatTime12h(lastSlot.end_time),
      rawTime: lastSlot.end_time,
      title: t?.notifAllDoneTitle || "All Morning Appliances Complete",
      body: `${t?.notifAllDoneBody || "Everything finished safely before"} ${formatTime12h(lastSlot.end_time)}`,
      applianceName: lastSlot.name,
    });
  }

  return items;
}

export function getBrowserNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestBrowserNotifications() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission || "denied";
  }
}

export function fireBrowserNotification(title, body) {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  try {
    new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}
