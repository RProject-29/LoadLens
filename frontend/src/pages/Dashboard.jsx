import { useCallback, useEffect, useRef, useState } from "react";
import ApplianceForm from "../components/ApplianceForm";
import AssistantDrawer, { generateAssistantReply } from "../components/AssistantDrawer";
import CityAdvisor from "../components/CityAdvisor";
import ConflictBanner from "../components/ConflictBanner";
import LoadChart from "../components/LoadChart";
import { NotificationDrawer, NotificationToast } from "../components/NotificationCenter";
import { fetchCityAdvisor, optimizeSchedule, sendScheduleAlert } from "../services/api";
import { formatTime12h } from "../utils/formatters";
import { getText, LANGUAGES } from "../utils/i18n";
import {
  buildScheduleNotifications,
  fireBrowserNotification,
  getBrowserNotificationPermission,
  playNotificationChime,
  requestBrowserNotifications,
} from "../utils/notifications";

const DEMO_CONFLICT_SCENARIO = {
  breaker_limit_watts: 3000,
  window: { start: "06:00", end: "07:00" },
  appliances: [
    {
      id: "demo_geyser",
      name: "Storage Geyser (15L)",
      watts: 2000,
      duration_mins: 35,
      ready_by: "07:00",
      priority: "high",
      flexible: false,
    },
    {
      id: "demo_heater",
      name: "Room Heater",
      watts: 2000,
      duration_mins: 35,
      ready_by: "07:00",
      priority: "medium",
      flexible: true,
    },
  ],
};

function applyTradeoffPatch(suggestion, currentState) {
  const { action_type: actionType, patch = {} } = suggestion;
  const nextBreaker = currentState.breakerLimitWatts;
  const nextWindow = { ...currentState.windowRange };
  let nextAppliances = currentState.appliances.map((item) => ({ ...item }));

  if (actionType === "shift_ready_by") {
    nextAppliances = nextAppliances.map((app) =>
      app.id === patch.appliance_id ? { ...app, ready_by: patch.new_ready_by } : app
    );
    if (patch.new_window_end) {
      nextWindow.end = patch.new_window_end;
    }
  } else if (actionType === "extend_window_start" && patch.new_window_start) {
    nextWindow.start = patch.new_window_start;
  } else if (actionType === "trim_duration") {
    nextAppliances = nextAppliances.map((app) =>
      app.id === patch.appliance_id ? { ...app, duration_mins: patch.new_duration_mins } : app
    );
  } else if (actionType === "reduce_appliance_watts") {
    nextAppliances = nextAppliances.map((app) =>
      app.id === patch.appliance_id ? { ...app, watts: patch.new_watts } : app
    );
  }

  return { breakerLimitWatts: nextBreaker, windowRange: nextWindow, appliances: nextAppliances };
}

export default function Dashboard() {
  const [phoneFrame, setPhoneFrame] = useState(true);
  const [lang, setLang] = useState("en");
  const [activeTab, setActiveTab] = useState("now");
  const [selectedCityId, setSelectedCityId] = useState("mumbai");
  const [demoHour, setDemoHour] = useState(null);
  const [advisor, setAdvisor] = useState(null);
  const [availableCities, setAvailableCities] = useState([]);
  const [presets, setPresets] = useState([]);
  const [dataSource, setDataSource] = useState("");
  const [advisorLoading, setAdvisorLoading] = useState(true);
  const [advisorError, setAdvisorError] = useState("");

  const [activePresetId, setActivePresetId] = useState("");
  const [breakerLimitWatts, setBreakerLimitWatts] = useState(3000);
  const [windowRange, setWindowRange] = useState({ start: "06:00", end: "09:00" });
  const [appliances, setAppliances] = useState([]);
  const [optimizeResult, setOptimizeResult] = useState(null);
  const [optimizeError, setOptimizeError] = useState("");
  const [optimizing, setOptimizing] = useState(false);
  const [alertResult, setAlertResult] = useState(null);
  const [alertError, setAlertError] = useState("");
  const [sendingAlert, setSendingAlert] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [notifToast, setNotifToast] = useState(null);
  const [browserPermission, setBrowserPermission] = useState(() => getBrowserNotificationPermission());
  const [autoDemoRunning, setAutoDemoRunning] = useState(false);
  const [autoDemoLabel, setAutoDemoLabel] = useState("");
  const [autoDemoDetail, setAutoDemoDetail] = useState("");
  const [demoPointer, setDemoPointer] = useState({ visible: false, x: 50, y: 50, tapKey: 0 });
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiTyping, setAiTyping] = useState(false);
  const [aiMessages, setAiMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      text: getText("en").aiWelcome,
    },
  ]);

  const initializedPresetRef = useRef(false);
  const scrollContainerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const demoTimersRef = useRef([]);
  const t = getText(lang);

  const scheduledNotifications =
    optimizeResult?.status === "ok" ? buildScheduleNotifications(optimizeResult.schedule, t) : [];

  const showFancyNotification = useCallback(
    (scheduleList, { chime = true } = {}) => {
      if (!Array.isArray(scheduleList) || scheduleList.length === 0) return;
      const first = scheduleList[0];
      const title = `${t.turnOn} ${first.name}`;
      const body = `${formatTime12h(first.start_time)} – ${formatTime12h(first.end_time)} • ${scheduleList.length} ${t.notifScheduledCount}`;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);

      setNotifToast({
        key: Date.now(),
        badge: t.notifBadgeNow,
        timeLabel: formatTime12h(first.start_time),
        title,
        body,
      });

      if (chime) playNotificationChime();
      fireBrowserNotification(`LoadLens • ${title}`, body);

      toastTimerRef.current = setTimeout(() => {
        setNotifToast(null);
      }, 6500);
    },
    [t]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const tabs = [
    { id: "now", label: t.tabs.now, icon: "☀️" },
    { id: "appliances", label: t.tabs.appliances, icon: "🔌" },
    { id: "plan", label: t.tabs.plan, icon: "⏰" },
    { id: "hours", label: t.tabs.hours, icon: "📊" },
  ];

  const switchTab = (tabId) => {
    setActiveTab(tabId);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const runOptimization = useCallback(
    async (cityId, breakerWatts, winRange, appList, openPlanTab = false, announceToast = true) => {
      if (!appList || appList.length === 0) return;
      setOptimizing(true);
      setOptimizeError("");
      setAlertResult(null);
      setAlertError("");
      try {
        const data = await optimizeSchedule({
          city_id: cityId,
          breaker_limit_watts: breakerWatts,
          window: winRange,
          appliances: appList,
        });
        setOptimizeResult(data);
        if (openPlanTab) {
          switchTab("plan");
        }
        if (announceToast && data?.status === "ok" && data.schedule?.length > 0) {
          showFancyNotification(data.schedule, { chime: openPlanTab });
        }
      } catch (err) {
        setOptimizeError(err.message || "Optimization failed.");
      } finally {
        setOptimizing(false);
      }
    },
    [showFancyNotification]
  );

  const loadCityAdvisor = useCallback(
    async (cityId, hourOverride) => {
      setAdvisorLoading(true);
      setAdvisorError("");
      try {
        const data = await fetchCityAdvisor({
          cityId,
          includePresets: true,
          hour: hourOverride,
        });
        setAdvisor(data.advisor);
        setAvailableCities(data.available_cities || []);
        setDataSource(data.data_source || "");

        const loadedPresets = data.presets || [];
        if (loadedPresets.length > 0) {
          setPresets(loadedPresets);
          if (!initializedPresetRef.current) {
            initializedPresetRef.current = true;
            const first = loadedPresets[0];
            setActivePresetId(first.preset_id);
            setBreakerLimitWatts(first.breaker_limit_watts);
            setWindowRange(first.default_window);
            setAppliances(first.appliances);
            runOptimization(cityId, first.breaker_limit_watts, first.default_window, first.appliances, false, false);
          }
        }
      } catch (err) {
        setAdvisorError(err.message || "Failed to fetch city advisor data.");
      } finally {
        setAdvisorLoading(false);
      }
    },
    [runOptimization]
  );

  useEffect(() => {
    loadCityAdvisor(selectedCityId, demoHour);
  }, [selectedCityId, demoHour, loadCityAdvisor]);

  const handleSelectCity = (cityId) => {
    setSelectedCityId(cityId);
    if (appliances.length > 0) {
      runOptimization(cityId, breakerLimitWatts, windowRange, appliances, false);
    }
  };

  const handleSelectPreset = (preset) => {
    setActivePresetId(preset.preset_id);
    setBreakerLimitWatts(preset.breaker_limit_watts);
    setWindowRange(preset.default_window);
    setAppliances(preset.appliances);
    runOptimization(selectedCityId, preset.breaker_limit_watts, preset.default_window, preset.appliances, false);
  };

  const handleTriggerDemoConflict = () => {
    setActivePresetId("");
    setBreakerLimitWatts(DEMO_CONFLICT_SCENARIO.breaker_limit_watts);
    setWindowRange(DEMO_CONFLICT_SCENARIO.window);
    setAppliances(DEMO_CONFLICT_SCENARIO.appliances);
    runOptimization(
      selectedCityId,
      DEMO_CONFLICT_SCENARIO.breaker_limit_watts,
      DEMO_CONFLICT_SCENARIO.window,
      DEMO_CONFLICT_SCENARIO.appliances,
      true
    );
  };

  const handleApplySuggestion = (suggestion) => {
    const next = applyTradeoffPatch(suggestion, {
      breakerLimitWatts,
      windowRange,
      appliances,
    });
    setActivePresetId("");
    setBreakerLimitWatts(next.breakerLimitWatts);
    setWindowRange(next.windowRange);
    setAppliances(next.appliances);
    runOptimization(selectedCityId, next.breakerLimitWatts, next.windowRange, next.appliances, true);
  };

  const handleSendAlert = async (contact) => {
    if (!optimizeResult?.schedule?.length) return;
    setSendingAlert(true);
    setAlertError("");
    try {
      const data = await sendScheduleAlert({
        city_id: selectedCityId,
        contact,
        schedule: optimizeResult.schedule,
      });
      setAlertResult(data);
      showFancyNotification(optimizeResult.schedule, { chime: true });
    } catch (err) {
      setAlertError(err.message || "Failed to send reminder.");
    } finally {
      setSendingAlert(false);
    }
  };

  const handleEnableBrowserAlerts = async () => {
    const perm = await requestBrowserNotifications();
    setBrowserPermission(perm);
    if (perm === "granted" && optimizeResult?.schedule?.length > 0) {
      showFancyNotification(optimizeResult.schedule, { chime: true });
    }
  };

  const handleSendAiMessage = useCallback(
    (questionText, overrideLang = null) => {
      const clean = (questionText || "").trim();
      if (!clean) return;
      const activeLang = overrideLang || lang;
      const userMsg = { id: `u_${Date.now()}`, role: "user", text: clean };
      setAiMessages((prev) => [...prev, userMsg]);
      setAiInput("");
      setAiTyping(true);

      setTimeout(() => {
        const reply = generateAssistantReply(clean, {
          advisor,
          optimizeResult,
          breakerLimitWatts,
          lang: activeLang,
        });
        setAiMessages((prev) => [...prev, { id: `a_${Date.now()}`, role: "assistant", text: reply }]);
        setAiTyping(false);
      }, 450);
    },
    [advisor, breakerLimitWatts, lang, optimizeResult]
  );

  const stopAutoDemo = useCallback(() => {
    demoTimersRef.current.forEach((id) => clearTimeout(id));
    demoTimersRef.current = [];
    setAutoDemoRunning(false);
    setAutoDemoLabel("");
    setAutoDemoDetail("");
    setDemoPointer({ visible: false, x: 50, y: 50, tapKey: 0 });
    setAiOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      demoTimersRef.current.forEach((id) => clearTimeout(id));
      demoTimersRef.current = [];
    };
  }, []);

  const startAutoDemo = () => {
    stopAutoDemo();
    setAutoDemoRunning(true);
    setNotifDrawerOpen(false);
    setNotifToast(null);
    setAiOpen(false);
    setAiMessages([{ id: "welcome", role: "assistant", text: getText("en").aiWelcome }]);
    setDemoPointer({ visible: true, x: 50, y: 45, tapKey: 0 });

    const scrollPhone = (topPx) => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({ top: topPx, behavior: "smooth" });
      }
    };

    const scheduleStep = (delayMs, label, detail, ptr, fn) => {
      const id = setTimeout(() => {
        setAutoDemoLabel(label);
        setAutoDemoDetail(detail);
        if (ptr) {
          setDemoPointer((prev) => ({ visible: true, x: ptr.x, y: ptr.y, tapKey: prev.tapKey }));
          const tapTimer = setTimeout(() => {
            setDemoPointer((prev) => ({ ...prev, tapKey: prev.tapKey + 1 }));
            fn();
          }, 550);
          demoTimersRef.current.push(tapTimer);
        } else {
          fn();
        }
      }, delayMs);
      demoTimersRef.current.push(id);
    };

    const hostelPreset = presets.find((p) => p.preset_id === "hostel_3kw") || presets[0];
    const homePreset = presets.find((p) => p.preset_id === "home_5kw") || presets[1] || hostelPreset;
    const familyPreset = presets.find((p) => p.preset_id === "family_7kw") || presets[2] || hostelPreset;

    const customImmersion = {
      id: "demo_immersion",
      name: "Immersion Rod",
      watts: 1000,
      duration_mins: 15,
      ready_by: "08:30",
      priority: "medium",
      flexible: true,
    };

    scheduleStep(
      0,
      "0:00 • Instant Grid Advisor",
      "Opens straight to plain-English winter advice for Mumbai—zero forms required.",
      { x: 50, y: 45 },
      () => {
        setLang("en");
        setSelectedCityId("mumbai");
        setDemoHour(null);
        switchTab("now");
      }
    );

    scheduleStep(
      3500,
      "0:03 • Scrolling Now Screen",
      "Scrolling down to view live traffic-light grid advice & winter tip.",
      null,
      () => {
        scrollPhone(340);
      }
    );

    scheduleStep(
      7000,
      "0:07 • Cheapest Off-Peak Hours (5 AM)",
      "Taps '5 AM (Cheap)'—green card + piggy-bank cartoon shows cheapest hours.",
      { x: 40, y: 78 },
      () => {
        setDemoHour(5);
      }
    );

    scheduleStep(
      13000,
      "0:13 • Busy Morning Peak (7 AM)",
      "Taps '7 AM (Busy)'—switches to red alert + crowded appliances cartoon.",
      { x: 68, y: 78 },
      () => {
        setDemoHour(7);
      }
    );

    scheduleStep(
      19000,
      "0:19 • Multi-City Support (Shirpur → Pune)",
      "Taps City selector and switches across 5 Indian cities.",
      { x: 82, y: 9 },
      () => {
        scrollPhone(0);
        setSelectedCityId("shirpur");
      }
    );

    scheduleStep(
      24500,
      "0:24 • Switching to Pune Rates",
      "Updates to Pune's MSEDCL winter tariff & next cheap window.",
      { x: 82, y: 9 },
      () => {
        setSelectedCityId("pune");
      }
    );

    scheduleStep(
      29500,
      "0:29 • Hindi Mode (हिन्दी)",
      "Taps हिं in the top bar for Hindi-speaking parents & grandparents.",
      { x: 81, y: 14 },
      () => {
        setLang("hi");
        scrollPhone(240);
      }
    );

    scheduleStep(
      35000,
      "0:35 • Marathi Mode (मराठी)",
      "Taps मर for full Marathi translation across every screen.",
      { x: 89, y: 14 },
      () => {
        setLang("mr");
      }
    );

    scheduleStep(
      40500,
      "0:40 • 24-Hour City Busy Chart",
      "Taps City Hours tab and scrolls down to show the 24-hour chart.",
      { x: 87, y: 93 },
      () => {
        setLang("en");
        switchTab("hours");
        setTimeout(() => scrollPhone(260), 500);
      }
    );

    scheduleStep(
      47500,
      "0:47 • Home Presets (7 kW → 5 kW)",
      "Taps Appliances tab and selects Joint Family (7 kW).",
      { x: 37, y: 93 },
      () => {
        if (familyPreset) {
          setActivePresetId(familyPreset.preset_id);
          setBreakerLimitWatts(familyPreset.breaker_limit_watts);
          setWindowRange(familyPreset.default_window);
          setAppliances(familyPreset.appliances);
        }
        switchTab("appliances");
      }
    );

    scheduleStep(
      52500,
      "0:52 • Family Home (5 kW)",
      "Taps Family Home (5 kW) preset card.",
      { x: 50, y: 39 },
      () => {
        if (homePreset) {
          setActivePresetId(homePreset.preset_id);
          setBreakerLimitWatts(homePreset.breaker_limit_watts);
          setWindowRange(homePreset.default_window);
          setAppliances(homePreset.appliances);
        }
      }
    );

    scheduleStep(
      57500,
      "0:57 • Hostel (3 kW) + Immersion Rod Overload",
      "Loads 3 kW Hostel, adds Immersion Rod (+1,000 W), and scrolls to safety bar.",
      { x: 50, y: 29 },
      () => {
        if (hostelPreset) {
          const withRod = [...hostelPreset.appliances, customImmersion];
          setActivePresetId(hostelPreset.preset_id);
          setBreakerLimitWatts(hostelPreset.breaker_limit_watts);
          setWindowRange(hostelPreset.default_window);
          setAppliances(withRod);
          setTimeout(() => scrollPhone(760), 500);
        }
      }
    );

    scheduleStep(
      64500,
      "1:04 • Make Safe Morning Plan + Push Alert",
      "Taps primary orange CTA—creates safe plan & triggers push toast + chime!",
      { x: 50, y: 80 },
      () => {
        if (hostelPreset) {
          const withRod = [...hostelPreset.appliances, customImmersion];
          runOptimization("pune", hostelPreset.breaker_limit_watts, hostelPreset.default_window, withRod, true, true);
        }
      }
    );

    scheduleStep(
      71500,
      "1:11 • Notification Drawer (🔔)",
      "Taps the top bell icon to inspect all scheduled ON/OFF reminders.",
      { x: 63, y: 9 },
      () => {
        setNotifDrawerOpen(true);
      }
    );

    scheduleStep(
      77500,
      "1:17 • Scrolling Routine & Power Safety Graph",
      "Closes drawer and scrolls smoothly down to routine steps & safety chart.",
      { x: 87, y: 20 },
      () => {
        setNotifDrawerOpen(false);
        scrollPhone(520);
      }
    );

    scheduleStep(
      83500,
      "1:23 • AWS SNS + EventBridge Reminder",
      "Scrolls to reminder card and dispatches alert to POST /alerts.",
      { x: 50, y: 74 },
      () => {
        scrollPhone(1020);
        if (hostelPreset) {
          sendScheduleAlert({
            city_id: "pune",
            contact: "family@loadlens.app",
            schedule: [...hostelPreset.appliances, customImmersion].map((a, idx) => ({
              name: a.name,
              start_time: `06:${String(idx * 20).padStart(2, "0")}`,
              end_time: `06:${String(idx * 20 + a.duration_mins).padStart(2, "0")}`,
            })),
          })
            .then((res) => setAlertResult(res))
            .catch(() => { });
        }
      }
    );

    scheduleStep(
      90000,
      "1:30 • Smart Conflict Detection",
      "Triggers Rush-Hour Conflict—shows friendly MCB stop-sign cartoon.",
      { x: 37, y: 93 },
      () => {
        setActivePresetId("");
        setBreakerLimitWatts(DEMO_CONFLICT_SCENARIO.breaker_limit_watts);
        setWindowRange(DEMO_CONFLICT_SCENARIO.window);
        setAppliances(DEMO_CONFLICT_SCENARIO.appliances);
        runOptimization(
          "pune",
          DEMO_CONFLICT_SCENARIO.breaker_limit_watts,
          DEMO_CONFLICT_SCENARIO.window,
          DEMO_CONFLICT_SCENARIO.appliances,
          true,
          false
        );
      }
    );

    scheduleStep(
      95500,
      "1:35 • Verified 1-Tap Fix",
      "Taps 'Tap to Fix & Update Plan'—instantly resolves to 100% MCB safe!",
      { x: 50, y: 58 },
      () => {
        const fixedApps = DEMO_CONFLICT_SCENARIO.appliances.map((app) =>
          app.id === "demo_heater" ? { ...app, ready_by: "07:30" } : app
        );
        const fixedWin = { start: "06:00", end: "07:30" };
        setWindowRange(fixedWin);
        setAppliances(fixedApps);
        runOptimization("pune", DEMO_CONFLICT_SCENARIO.breaker_limit_watts, fixedWin, fixedApps, true, true);
      }
    );

    scheduleStep(
      102000,
      "1:42 • Opening AI Helper",
      "Taps the floating AI icon to open the family-friendly assistant.",
      { x: 88, y: 84 },
      () => {
        setAiOpen(true);
      }
    );

    scheduleStep(
      105500,
      "1:45 • AI Chat: Explaining Today's Plan",
      "Taps 'Explain today's morning plan' for a clear step-by-step reply.",
      { x: 55, y: 79 },
      () => {
        const q1 = "Explain today's morning plan";
        setAiMessages((prev) => [...prev, { id: "demo_u1", role: "user", text: q1 }]);
        setAiTyping(true);
        const t1 = setTimeout(() => {
          setAiMessages((prev) => [
            ...prev,
            {
              id: "demo_a1",
              role: "assistant",
              text: "Here is your safe 3,000 W plan:\n1. 6:00 AM → Storage Geyser (15L) (35 mins)\n2. 6:35 AM → Room Heater (35 mins)\nPeak load stays at 2,000 W (MCB safe!) and saves ₹3.22 vs. busy hours.",
            },
          ]);
          setAiTyping(false);
        }, 650);
        demoTimersRef.current.push(t1);
      }
    );

    scheduleStep(
      112000,
      "1:52 • AI Chat: Live Geyser Advice",
      "Taps 'Can I run my geyser right now?'—AI replies with Pune's live rate.",
      { x: 26, y: 79 },
      () => {
        const q2 = "Can I run my geyser right now?";
        setAiMessages((prev) => [...prev, { id: "demo_u2", role: "user", text: q2 }]);
        setAiTyping(true);
        const t2 = setTimeout(() => {
          setAiMessages((prev) => [
            ...prev,
            {
              id: "demo_a2",
              role: "assistant",
              text: "Pune is in busy peak hours right now (₹9.20/unit). Run only one heavy appliance at a time—or wait until 11:00 AM for the cheapest rate!",
            },
          ]);
          setAiTyping(false);
        }, 650);
        demoTimersRef.current.push(t2);
      }
    );

    scheduleStep(120000, "2:00 • Demo Complete!", "All features + AI Assistant showcased in 2:00.", null, () => {
      stopAutoDemo();
    });
  };

  const hasConflict = optimizeResult?.status === "conflict";
  const statusTime = advisor?.current_time_ist || "07:00";

  return (
    <div
      className={
        phoneFrame
          ? "min-h-screen sm:flex sm:flex-col sm:items-center sm:justify-center sm:py-5 sm:px-4"
          : "min-h-screen"
      }
    >
      {/* Desktop Controls Outside Phone Frame (Hidden inside phone crop during recording) */}
      <div className="hidden sm:flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 mb-3 px-1">
        <div className="flex items-center gap-2.5">
          <div className="text-xs font-bold text-[#6E6459]">
            {phoneFrame ? t.phoneViewLabel : t.wideViewLabel}
          </div>
          {autoDemoRunning && autoDemoLabel && (
            <span className="rounded-full bg-orange-100 border border-orange-200 px-2.5 py-0.5 text-[11px] font-bold text-orange-800">
              {autoDemoLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={autoDemoRunning ? stopAutoDemo : startAutoDemo}
            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold shadow-2xs transition cursor-pointer ${autoDemoRunning
                ? "bg-rose-600 text-white hover:bg-rose-500"
                : "bg-[#EA580C] text-white hover:bg-[#DC4E06]"
              }`}
          >
            {autoDemoRunning ? "⏹ Stop Demo" : "▶ Auto-Demo"}
          </button>

          <div className="inline-flex rounded-full border border-[#DDD2C2] bg-white p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setPhoneFrame(true)}
              className={`rounded-full px-3 py-1 text-xs font-extrabold transition cursor-pointer ${phoneFrame ? "bg-[#231F1B] text-white" : "text-[#5C534A] hover:text-[#231F1B]"
                }`}
            >
              {t.phoneViewBtn}
            </button>
            <button
              type="button"
              onClick={() => setPhoneFrame(false)}
              className={`rounded-full px-3 py-1 text-xs font-extrabold transition cursor-pointer ${!phoneFrame ? "bg-[#231F1B] text-white" : "text-[#5C534A] hover:text-[#231F1B]"
                }`}
            >
              {t.wideViewBtn}
            </button>
          </div>
        </div>
      </div>

      {/* Live Feature Explainer Card Outside Phone Frame (Only visible while Auto-Demo runs) */}
      {autoDemoRunning && autoDemoLabel && (
        <div className="hidden sm:block w-full max-w-xl mb-3 rounded-2xl border border-orange-200 bg-white/95 px-4 py-2.5 shadow-sm animate-enter">
          <div className="text-xs font-black text-[#EA580C]">{autoDemoLabel}</div>
          {autoDemoDetail && (
            <p className="mt-0.5 text-xs font-medium text-[#4A423A]">{autoDemoDetail}</p>
          )}
        </div>
      )}

      {/* Mobile Phone Shell */}
      <div
        className={
          phoneFrame
            ? "w-full min-h-screen sm:min-h-0 sm:w-[412px] sm:h-[810px] sm:max-h-[88vh] sm:rounded-[46px] sm:border-[10px] sm:border-[#1F1B18] sm:bg-[#FAF6F0] sm:shadow-[0_30px_70px_-15px_rgba(35,31,27,0.35)] sm:ring-1 sm:ring-black/10 sm:overflow-hidden flex flex-col relative"
            : "w-full min-h-screen flex flex-col pb-24 md:pb-10"
        }
      >
        {phoneFrame && (
          <div className="hidden sm:flex items-center justify-between px-6 pt-2.5 pb-1.5 bg-[#FAF6F0] shrink-0 select-none">
            <span className="text-[11px] font-extrabold text-[#231F1B] tabular-nums">
              {statusTime}
            </span>
            <div className="h-5 w-24 rounded-full bg-[#1F1B18] flex items-center justify-end pr-2">
              <span className="h-2 w-2 rounded-full bg-[#3A342F]" />
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#231F1B]">
              <span>5G</span>
              <span className="inline-flex h-2.5 w-4 items-center rounded-[3px] border border-[#231F1B] p-[1px]">
                <span className="h-full w-full rounded-[1px] bg-[#16A34A]" />
              </span>
            </div>
          </div>
        )}

        {/* Scrollable Inner App Area */}
        <div
          ref={scrollContainerRef}
          className={
            phoneFrame
              ? "flex-1 overflow-y-auto pb-20 sm:pb-4 text-[#231F1B]"
              : "flex-1 text-[#231F1B]"
          }
        >
          {/* App Top Bar */}
          <header className="sticky top-0 z-20 border-b border-[#E8DFD1] bg-[#FAF6F0]/95 backdrop-blur-md">
            <div
              className={`mx-auto px-3.5 pt-2.5 pb-2 space-y-2 ${phoneFrame ? "max-w-md" : "max-w-3xl"
                }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#EA580C] to-[#F59E0B] text-white shadow-xs">
                    <svg viewBox="0 0 24 24" fill="none" className="h-4.5 w-4.5" aria-hidden="true">
                      <path
                        d="M12 2.5C12 2.5 6 9.2 6 13.8A6 6 0 0 0 18 13.8C18 9.2 12 2.5 12 2.5Z"
                        fill="currentColor"
                        fillOpacity="0.95"
                      />
                    </svg>
                  </div>
                  <h1 className="text-base font-black tracking-tight text-[#231F1B] leading-none">
                    LoadLens
                  </h1>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Notification Bell with Live Badge */}
                  <button
                    type="button"
                    onClick={() => setNotifDrawerOpen((prev) => !prev)}
                    aria-label={t.notifCenterTitle}
                    className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#DDD2C2] bg-white text-xs shadow-2xs hover:bg-[#FAF6F0] transition cursor-pointer"
                  >
                    <span aria-hidden="true">🔔</span>
                    {scheduledNotifications.length > 0 && (
                      <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EA580C] px-1 text-[9px] font-black text-white">
                        {scheduledNotifications.length}
                      </span>
                    )}
                  </button>

                  {/* City Pill */}
                  <label className="flex items-center gap-1 rounded-full border border-[#DDD2C2] bg-white px-2.5 py-1 shadow-2xs">
                    <span className="text-xs" aria-hidden="true">
                      📍
                    </span>
                    <select
                      aria-label="Choose your city"
                      value={selectedCityId}
                      onChange={(e) => handleSelectCity(e.target.value)}
                      className="bg-transparent text-xs font-extrabold text-[#231F1B] focus:outline-none cursor-pointer"
                    >
                      {availableCities.length > 0 ? (
                        availableCities.map((city) => (
                          <option key={city.city_id} value={city.city_id}>
                            {city.city_name}
                          </option>
                        ))
                      ) : (
                        <option value="mumbai">Mumbai</option>
                      )}
                    </select>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-[#6E6459] truncate">
                  {t.appSubtitle}
                </p>

                {/* Language Switcher Pill: EN | हिं | मर */}
                <div
                  className="inline-flex rounded-full border border-[#DDD2C2] bg-white p-0.5 shadow-2xs shrink-0"
                  role="group"
                  aria-label="Choose language"
                >
                  {LANGUAGES.map((item) => {
                    const active = lang === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => setLang(item.code)}
                        title={item.name}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold transition cursor-pointer ${active
                            ? "bg-[#EA580C] text-white"
                            : "text-[#5C534A] hover:text-[#231F1B]"
                          }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {!phoneFrame && (
              <div className="hidden md:block border-t border-[#EFE7DA] bg-white/70">
                <nav className="mx-auto flex max-w-3xl gap-2 px-4 py-2" aria-label="App sections">
                  {tabs.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => switchTab(tab.id)}
                        className={`relative flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${active
                            ? "bg-[#231F1B] text-white shadow-xs"
                            : "text-[#5C534A] hover:bg-[#FAF6F0]"
                          }`}
                      >
                        <span>{tab.icon}</span>
                        <span>{tab.label}</span>
                        {tab.id === "plan" && hasConflict && (
                          <span className="h-2 w-2 rounded-full bg-rose-500" />
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>
            )}
          </header>

          {/* Main Tab Content */}
          <main
            className={`mx-auto px-3.5 py-4 space-y-4 ${phoneFrame ? "max-w-md" : "max-w-3xl px-4 py-5"
              }`}
          >
            {activeTab === "now" && (
              <CityAdvisor
                mode="now"
                compact={phoneFrame}
                t={t}
                advisor={advisor}
                demoHour={demoHour}
                onChangeDemoHour={setDemoHour}
                onGoToPlanner={() => switchTab("appliances")}
                loading={advisorLoading}
                error={advisorError}
                onRetry={() => loadCityAdvisor(selectedCityId, demoHour)}
              />
            )}

            {activeTab === "appliances" && (
              <ApplianceForm
                compact={phoneFrame}
                t={t}
                presets={presets}
                activePresetId={activePresetId}
                onSelectPreset={handleSelectPreset}
                breakerLimitWatts={breakerLimitWatts}
                onChangeBreakerLimitWatts={(val) => {
                  setActivePresetId("");
                  setBreakerLimitWatts(val);
                }}
                windowRange={windowRange}
                onChangeWindowRange={(val) => {
                  setActivePresetId("");
                  setWindowRange(val);
                }}
                appliances={appliances}
                onChangeAppliances={(val) => {
                  setActivePresetId("");
                  setAppliances(val);
                }}
                onOptimize={() =>
                  runOptimization(selectedCityId, breakerLimitWatts, windowRange, appliances, true)
                }
                onTriggerDemoConflict={handleTriggerDemoConflict}
                optimizing={optimizing}
              />
            )}

            {activeTab === "plan" && (
              <div className="space-y-4">
                {optimizeError && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
                    {optimizeError}
                  </div>
                )}

                <ConflictBanner
                  compact={phoneFrame}
                  t={t}
                  result={optimizeResult}
                  onApplySuggestion={handleApplySuggestion}
                  applying={optimizing}
                  onEditAppliances={() => switchTab("appliances")}
                />

                <LoadChart
                  compact={phoneFrame}
                  t={t}
                  result={optimizeResult}
                  onEditAppliances={() => switchTab("appliances")}
                  onSendAlert={handleSendAlert}
                  onPreviewNotification={() =>
                    showFancyNotification(optimizeResult?.schedule || [], { chime: true })
                  }
                  alertResult={alertResult}
                  alertError={alertError}
                  sendingAlert={sendingAlert}
                />

                {!optimizeResult && !optimizeError && (
                  <section className="rounded-3xl border border-[#EDE5D8] bg-white p-6 text-center">
                    <h2 className="text-lg font-black text-[#231F1B]">{t.noPlanTitle}</h2>
                    <p className="mt-1 text-sm text-[#6E6459]">{t.noPlanDesc}</p>
                    <button
                      type="button"
                      onClick={() => switchTab("appliances")}
                      className="mt-4 rounded-2xl bg-[#EA580C] px-5 py-2.5 text-sm font-extrabold text-white cursor-pointer"
                    >
                      {t.chooseAppliancesCta}
                    </button>
                  </section>
                )}
              </div>
            )}

            {activeTab === "hours" && (
              <CityAdvisor
                mode="hours"
                compact={phoneFrame}
                t={t}
                advisor={advisor}
                demoHour={demoHour}
                onChangeDemoHour={setDemoHour}
                loading={advisorLoading}
                error={advisorError}
                onRetry={() => loadCityAdvisor(selectedCityId, demoHour)}
              />
            )}

            <footer className="pt-1 pb-2 text-center text-[11px] font-medium text-[#8B7F72]">
              LoadLens • AWS Lambda &amp;{" "}
              {dataSource === "dynamodb" ? "Amazon DynamoDB" : "Local Seed Data"}
            </footer>
          </main>
        </div>

        {/* Mobile Bottom Tab Bar */}
        <nav
          className={
            phoneFrame
              ? "fixed bottom-0 inset-x-0 sm:static z-30 shrink-0 border-t border-[#E6DDD0] bg-white/95 backdrop-blur-md"
              : "fixed bottom-0 inset-x-0 z-30 border-t border-[#E6DDD0] bg-white/95 backdrop-blur-md md:hidden"
          }
          aria-label="Mobile navigation"
        >
          <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`relative flex flex-col items-center justify-center rounded-2xl py-1.5 text-[11px] font-extrabold transition cursor-pointer ${active ? "text-[#EA580C] bg-orange-50/90" : "text-[#6E6459] hover:text-[#231F1B]"
                    }`}
                >
                  <span className="text-lg leading-none" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span className="mt-1 truncate max-w-full px-1">{tab.label}</span>
                  {tab.id === "plan" && hasConflict && (
                    <span className="absolute top-1.5 right-4 h-2 w-2 rounded-full bg-rose-500" />
                  )}
                </button>
              );
            })}
          </div>
          {phoneFrame && (
            <div className="hidden sm:block mx-auto mb-1.5 h-1 w-28 rounded-full bg-[#D5CBBF]" />
          )}
        </nav>

        {/* Floating Smartphone Push Notification Overlay */}
        <div
          className={
            phoneFrame
              ? "pointer-events-none fixed sm:absolute top-2 sm:top-8 inset-x-0 z-50 mx-auto max-w-md"
              : "pointer-events-none fixed top-2 inset-x-0 z-50 mx-auto max-w-md"
          }
        >
          <NotificationToast
            toast={notifToast}
            t={t}
            onDismiss={() => setNotifToast(null)}
            onChime={() => playNotificationChime()}
            onOpenPlan={() => {
              setNotifToast(null);
              switchTab("plan");
            }}
          />
        </div>

        {/* Notification Center Drawer */}
        <NotificationDrawer
          open={notifDrawerOpen}
          onClose={() => setNotifDrawerOpen(false)}
          notifications={scheduledNotifications}
          browserPermission={browserPermission}
          onEnableBrowser={handleEnableBrowserAlerts}
          onPreviewPopup={() => {
            setNotifDrawerOpen(false);
            showFancyNotification(optimizeResult?.schedule || [], { chime: true });
          }}
          t={t}
        />

        {/* Simple Circular AI Assistant Icon Button (No text clutter) */}
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          aria-label={t.aiTitle}
          title={t.aiTitle}
          className={
            phoneFrame
              ? "fixed sm:absolute bottom-20 right-4 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#EA580C] to-[#F59E0B] text-white shadow-lg shadow-orange-600/30 hover:scale-105 active:scale-95 transition cursor-pointer"
              : "fixed bottom-20 md:bottom-6 right-5 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#EA580C] to-[#F59E0B] text-white shadow-lg shadow-orange-600/30 hover:scale-105 active:scale-95 transition cursor-pointer"
          }
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
            <path
              d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"
              fill="currentColor"
            />
            <circle cx="18.5" cy="17.5" r="1.5" fill="currentColor" />
          </svg>
        </button>

        {/* Animated Demo Tap Pointer (Visible inside phone frame during Auto-Demo) */}
        {demoPointer.visible && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed sm:absolute z-[60] transition-all duration-500 ease-out"
            style={{ left: `${demoPointer.x}%`, top: `${demoPointer.y}%` }}
          >
            {demoPointer.tapKey > 0 && (
              <span
                key={demoPointer.tapKey}
                className="absolute left-0 top-0 h-8 w-8 rounded-full border-2 border-[#EF1A1A] bg-red-500/25 animate-demo-tap"
              />
            )}
            <svg
              viewBox="0 0 36 36"
              className="h-7 w-7 -translate-x-1 -translate-y-1 drop-shadow-[0_3px_6px_rgba(0,0,0,0.3)]"
            >
              <path
                d="M7 3L11.5 32.5L18.2 21.5L31 19.5L7 3Z"
                fill="#D91414"
              />
              <path
                d="M7 3L18.2 21.5L31 19.5L7 3Z"
                fill="#EF1A1A"
              />
              <path
                d="M7 3L11.5 32.5L18.2 21.5L31 19.5L7 3Z"
                fill="none"
                stroke="#1E1B18"
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}

        {/* LoadLens AI Assistant Chat Sheet */}
        <AssistantDrawer
          open={aiOpen}
          onClose={() => setAiOpen(false)}
          messages={aiMessages}
          inputText={aiInput}
          onChangeInput={setAiInput}
          onSendMessage={handleSendAiMessage}
          typing={aiTyping}
          lang={lang}
          t={t}
        />
      </div>
    </div>
  );
}
