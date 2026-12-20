const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";

export function getApiBaseUrl() {
  const configured = import.meta.env.VITE_API_BASE_URL;
  return (configured && configured.trim() ? configured.trim() : DEFAULT_API_BASE_URL).replace(/\/+$/, "");
}

async function requestJson(path, options = {}) {
  const url = `${getApiBaseUrl()}${path}`;
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = data?.message || `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.payload = data;
    throw error;
  }

  return data;
}

export function fetchCityAdvisor({ cityId = "mumbai", includePresets = true, hour = null, time = null } = {}) {
  const params = new URLSearchParams();
  if (cityId) params.set("city", cityId);
  params.set("include_presets", includePresets ? "true" : "false");
  if (hour !== null && hour !== undefined && hour !== "") params.set("hour", String(hour));
  if (time) params.set("time", String(time));
  return requestJson(`/city-advisor?${params.toString()}`, { method: "GET" });
}

export function optimizeSchedule(payload) {
  return requestJson("/optimize", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function sendScheduleAlert(payload) {
  return requestJson("/alerts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
