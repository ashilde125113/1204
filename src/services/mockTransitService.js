import { demoModeStatus, findDemoRoutes } from "../data/demoRoutes.js";
import { buildItineraries } from "../domain/itinerary.js";

const delay = (milliseconds) => new Promise((resolve) => globalThis.setTimeout(resolve, milliseconds));

/**
 * Frontend-only adapter. Its response shape is intentionally normalized so a
 * Firebase Functions adapter can replace it without changing the UI.
 */
export async function searchTransitOptions(query) {
  await delay(560);
  const templates = findDemoRoutes(query.origin, query.destination);
  if (!templates.length) {
    return {
      supported: false,
      routes: [],
      rejected: [],
      providerStatuses: demoModeStatus([]),
      message: "目前沒有這組起訖地的模擬路線資料。可改用台北－高雄、台北－台中或台中－台南示範路線。",
    };
  }

  return {
    supported: true,
    routes: buildItineraries(templates, query),
    providerStatuses: demoModeStatus(templates),
    message: "以下班次、票價、座位與優惠均為模擬資料，不代表業者即時資訊。",
  };
}

