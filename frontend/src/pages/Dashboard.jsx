import { useCallback, useEffect, useRef, useState } from "react";
import ApplianceForm from "../components/ApplianceForm";
import CityAdvisor from "../components/CityAdvisor";
import ConflictBanner from "../components/ConflictBanner";
import LoadChart from "../components/LoadChart";
import { fetchCityAdvisor, getApiBaseUrl, optimizeSchedule } from "../services/api";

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
  let nextBreaker = currentState.breakerLimitWatts;
  let nextWindow = { ...currentState.windowRange };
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
  const [selectedCityId, setSelectedCityId] = useState("mumbai");
  const [demoHour, setDemoHour] = useState(null);
  const [advisor, setAdvisor] = useState(null);
  const [availableCities, setAvailableCities] = useState([]);
  const [presets, setPresets] = useState([]);
  const [dataSource, setDataSource] = useState("");
  const [advisorLoading, setAdvisorLoading] = useState(true);
  const [advisorError, setAdvisorError] = useState("");

  // Layer 2 Micro Scheduler state
  const [activePresetId, setActivePresetId] = useState("");
  const [breakerLimitWatts, setBreakerLimitWatts] = useState(3000);
  const [windowRange, setWindowRange] = useState({ start: "06:00", end: "09:00" });
  const [appliances, setAppliances] = useState([]);
  const [optimizeResult, setOptimizeResult] = useState(null);
  const [optimizeError, setOptimizeError] = useState("");
  const [optimizing, setOptimizing] = useState(false);

  const initializedPresetRef = useRef(false);

  const runOptimization = useCallback(async (cityId, breakerWatts, winRange, appList) => {
    if (!appList || appList.length === 0) return;
    setOptimizing(true);
    setOptimizeError("");
    try {
      const data = await optimizeSchedule({
        city_id: cityId,
        breaker_limit_watts: breakerWatts,
        window: winRange,
        appliances: appList,
      });
      setOptimizeResult(data);
    } catch (err) {
      setOptimizeError(err.message || "Optimization failed.");
    } finally {
      setOptimizing(false);
    }
  }, []);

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
            runOptimization(cityId, first.breaker_limit_watts, first.default_window, first.appliances);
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
      runOptimization(cityId, breakerLimitWatts, windowRange, appliances);
    }
  };

  const handleSelectPreset = (preset) => {
    setActivePresetId(preset.preset_id);
    setBreakerLimitWatts(preset.breaker_limit_watts);
    setWindowRange(preset.default_window);
    setAppliances(preset.appliances);
    runOptimization(selectedCityId, preset.breaker_limit_watts, preset.default_window, preset.appliances);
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
      DEMO_CONFLICT_SCENARIO.appliances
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
    runOptimization(selectedCityId, next.breakerLimitWatts, next.windowRange, next.appliances);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 font-black text-slate-950 shadow-lg shadow-cyan-500/20">
              GG
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">GeyserGuard</h1>
              <p className="text-xs text-slate-400">
                Zero-Hardware Winter Morning Load &amp; Peak Tariff Advisor
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1">
              API: <code className="text-cyan-300">{getApiBaseUrl()}</code>
            </span>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
              AWS Lambda + DynamoDB
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <CityAdvisor
          advisor={advisor}
          availableCities={availableCities}
          selectedCityId={selectedCityId}
          onSelectCity={handleSelectCity}
          demoHour={demoHour}
          onChangeDemoHour={setDemoHour}
          dataSource={dataSource}
          loading={advisorLoading}
          error={advisorError}
          onRetry={() => loadCityAdvisor(selectedCityId, demoHour)}
        />

        <ApplianceForm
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
          onOptimize={() => runOptimization(selectedCityId, breakerLimitWatts, windowRange, appliances)}
          onTriggerDemoConflict={handleTriggerDemoConflict}
          optimizing={optimizing}
        />

        {optimizeError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/25 px-4 py-3 text-sm text-rose-200">
            {optimizeError}
          </div>
        )}

        <ConflictBanner
          result={optimizeResult}
          onApplySuggestion={handleApplySuggestion}
          applying={optimizing}
        />

        <LoadChart result={optimizeResult} />
      </main>
    </div>
  );
}
