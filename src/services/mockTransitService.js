import { demoModeStatus, findDemoRoutes } from "../data/demoRoutes.js";
import { buildItineraries } from "../domain/itinerary.js";

const delay = (milliseconds) => new Promise((resolve) => globalThis.setTimeout(resolve, milliseconds));

export async function estimateGoogleTransit(origin, destination, departureAt) {
  const response = await fetch("/api/google-route-estimate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ origin, destination, departureTime: departureAt?.toISOString() }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Google Maps 估時暫時無法使用。");
  return result;
}

/**
 * Frontend-only adapter. Its response shape is intentionally normalized so a
 * Firebase Functions adapter can replace it without changing the UI.
 */
export async function searchTransitOptions(query) {
  await delay(560);
  const templates = findDemoRoutes(query.origin, query.destination);
  const queryDeparture = new Date(`${query.outbound.date}T${query.outbound.time}:00`);
  let googleEstimate = null;
  try {
    googleEstimate = await estimateGoogleTransit(query.origin, query.destination, queryDeparture);
  } catch {
    // Keep local searches available when Google Maps is not configured or unavailable.
  }
  if (!templates.length) {
    return {
      supported: false,
      routes: [],
      googleEstimate,
      rejected: [],
      providerStatuses: demoModeStatus([]),
      message: "目前沒有這組起訖地的模擬路線資料。可改用台北－高雄、台北－台中或台中－台南示範路線。",
    };
  }

  return {
    supported: true,
    routes: buildItineraries(templates, query),
    googleEstimate,
    providerStatuses: demoModeStatus(templates),
    message: "以下班次、票價、座位與優惠均為模擬資料，不代表業者即時資訊。",
  };
}

