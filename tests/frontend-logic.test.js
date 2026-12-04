import test from "node:test";
import assert from "node:assert/strict";
import { applyConstraintsAndRank, buildItineraries, formatDuration } from "../src/domain/itinerary.js";
import { demoModeStatus, findDemoRoutes } from "../src/data/demoRoutes.js";
import { searchTransitOptions } from "../src/services/mockTransitService.js";

function makeQuery(overrides = {}) {
  return {
    origin: "台北",
    destination: "高雄",
    outbound: { date: "2027-01-10", time: "08:00", period: "any" },
    returnTrip: null,
    studentDiscount: false,
    passengerCount: 1,
    equalPreference: false,
    preferenceOrder: ["cost", "time", "convenience"],
    constraints: { maxBudget: null, maxTransfers: null, maxWalkMeters: null, latestArrival: "" },
    ...overrides,
  };
}

test("sample routes expose the configured long-distance and local transit choices", () => {
  const templates = findDemoRoutes("台北", "高雄");
  assert.equal(templates.length, 4);
  const modes = new Set(templates.flatMap((route) => route.segments.map((segment) => segment.mode)));
  assert.ok(modes.has("高鐵"));
  assert.ok(modes.has("台鐵"));
  assert.ok(modes.has("國道客運"));
  assert.ok(modes.has("國內線"));
  assert.ok(modes.has("捷運"));
  assert.ok(modes.has("網約車"));
});

test("reverse direction is available and unsupported pairs return no fabricated routes", async () => {
  assert.equal(findDemoRoutes("高雄", "台北").length, 4);
  const response = await searchTransitOptions(makeQuery({ origin: "花蓮", destination: "台北" }));
  assert.equal(response.supported, false);
  assert.deepEqual(response.routes, []);
  assert.ok(response.providerStatuses.every((item) => item.status === "unavailable"));
});

test("sample fare totals and student discount are calculated from the same itinerary segments", () => {
  const templates = findDemoRoutes("台北", "高雄");
  const standard = buildItineraries(templates, makeQuery());
  const student = buildItineraries(templates, makeQuery({ studentDiscount: true }));
  assert.equal(standard[0].totalFare, standard[0].legs[0].segments.reduce((sum, segment) => sum + segment.fare, 0));
  assert.ok(student[0].totalFare < standard[0].totalFare);
  assert.ok(student[0].legs[0].segments.some((segment) => segment.discount > 0));
});

test("passenger count scales per-person fares while ride fares remain per vehicle", () => {
  const templates = findDemoRoutes("台北", "高雄");
  const one = buildItineraries(templates, makeQuery())[0];
  const three = buildItineraries(templates, makeQuery({ passengerCount: 3 }))[0];
  assert.equal(three.totalFare, one.totalFare * 3);
  const flightOne = buildItineraries(templates, makeQuery())[3];
  const flightThree = buildItineraries(templates, makeQuery({ passengerCount: 3 }))[3];
  assert.equal(flightThree.totalFare, flightOne.totalFare + 2 * 1750);
});

test("return fare and travel duration are summed independently from the outbound leg", () => {
  const query = makeQuery({ returnTrip: { origin: "高雄", destination: "台北", date: "2027-01-14", time: "17:00", period: "evening" } });
  const routes = buildItineraries(findDemoRoutes("台北", "高雄"), query);
  assert.equal(routes[0].legs.length, 2);
  assert.equal(routes[0].totalFare, routes[0].legs[0].totalFare + routes[0].legs[1].totalFare);
  assert.equal(routes[0].totalDurationMinutes, routes[0].legs[0].durationMinutes + routes[0].legs[1].durationMinutes);
  assert.notEqual(routes[0].legs[0].departureAt.toDateString(), routes[0].legs[1].departureAt.toDateString());
});

test("hard constraints are applied before price and speed sorting", () => {
  const query = makeQuery({ constraints: { maxBudget: 700, maxTransfers: 0, maxWalkMeters: null, latestArrival: "23:59" } });
  const routes = buildItineraries(findDemoRoutes("台北", "台中"), query);
  const result = applyConstraintsAndRank(routes, query, "price");
  assert.deepEqual(result.routes.map((route) => route.id), ["coach"]);
  assert.equal(result.rejected.length, 2);
  assert.equal(applyConstraintsAndRank(routes, query, "fastest").routes.length, 1);
});

test("latest-arrival limit rejects routes after the specified time", () => {
  const query = makeQuery({ constraints: { maxBudget: null, maxTransfers: null, maxWalkMeters: null, latestArrival: "10:00" } });
  const routes = buildItineraries(findDemoRoutes("台北", "高雄"), query);
  const result = applyConstraintsAndRank(routes, query);
  assert.ok(result.rejected.length > 0);
  assert.ok(result.rejected.every((item) => item.reason === "超過最晚抵達時間"));
});

test("all preference dimensions and quick-sort modes produce stable orderings", () => {
  const templates = findDemoRoutes("台北", "高雄");
  const query = makeQuery();
  const routes = buildItineraries(templates, query);
  const recommended = applyConstraintsAndRank(routes, query, "recommended").routes;
  const price = applyConstraintsAndRank(routes, query, "price").routes;
  const fastest = applyConstraintsAndRank(routes, query, "fastest").routes;
  assert.equal(price[0].totalFare, Math.min(...routes.map((route) => route.totalFare)));
  assert.equal(fastest[0].totalDurationMinutes, Math.min(...routes.map((route) => route.totalDurationMinutes)));
  assert.ok(recommended.every((route) => route.score >= 0 && route.score <= 100));
  assert.equal(formatDuration(125), "2 小時 5 分");
});

test("provider statuses show which mock modes have route data", () => {
  const status = demoModeStatus(findDemoRoutes("台北", "台北"));
  assert.equal(status.length, 9);
  assert.ok(status.every((item) => item.status === "unavailable"));
});

