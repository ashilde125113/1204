const WEIGHTS = [0.6, 0.3, 0.1];
const SORTS = new Set(["recommended", "price", "fastest"]);

function cloneDate(date) {
  return new Date(date.getTime());
}

function parseDateTime(dateText, timeText) {
  const [year, month, day] = dateText.split("-").map(Number);
  const [hour, minute] = timeText.split(":").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

function addMinutes(date, minutes) {
  const result = cloneDate(date);
  result.setMinutes(result.getMinutes() + minutes);
  return result;
}

function timeLabel(date) {
  return new Intl.DateTimeFormat("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}

function dateLabel(date) {
  return new Intl.DateTimeFormat("zh-TW", { month: "numeric", day: "numeric", weekday: "short" }).format(date);
}

function nextDeparture(dateText, timeText, period, offsetMinutes) {
  let requested = parseDateTime(dateText, timeText);
  const hour = requested.getHours();
  if (period === "morning" && hour >= 12) requested.setHours(8, 0, 0, 0);
  if (period === "afternoon" && hour < 12) requested.setHours(13, 0, 0, 0);
  if (period === "evening" && hour < 18) requested.setHours(18, 0, 0, 0);
  return addMinutes(requested, offsetMinutes);
}

function buildLeg(template, origin, destination, dateText, timeText, period, studentDiscount, legLabel, passengerCount) {
  const departure = nextDeparture(dateText, timeText, period, template.offsetMinutes);
  let cursor = cloneDate(departure);
  let totalFare = 0;
  let totalWalkMeters = 0;
  const segments = template.segments.map((part, index) => {
    const start = cloneDate(cursor);
    const arrival = addMinutes(start, part.minutes);
    const wait = index < template.segments.length - 1 ? part.waitMinutes : 0;
    const eligible = Boolean(part.studentDiscountPercent);
    const discount = studentDiscount && eligible ? Math.round(part.fare * part.studentDiscountPercent / 100) : 0;
    const perPassengerFare = part.fare - discount;
    const multiplier = part.fareBasis === "vehicle" ? 1 : passengerCount;
    const fare = perPassengerFare * multiplier;
    const totalDiscount = discount * multiplier;
    totalFare += fare;
    totalWalkMeters += part.walkMeters;
    cursor = addMinutes(arrival, wait);
    return {
      mode: part.mode,
      operator: part.operator,
      origin: index === 0 ? `${origin}市區` : `${origin}轉乘點`,
      destination: index === template.segments.length - 1 ? `${destination}市區` : `${destination}轉乘點`,
      departureAt: start,
      arrivalAt: arrival,
      durationMinutes: part.minutes,
      waitMinutes: wait,
      walkMeters: part.walkMeters,
      fare,
      fareBasis: part.fareBasis,
      farePerPassenger: perPassengerFare,
      passengerCount,
      originalFare: part.fare * multiplier,
      discount: totalDiscount,
      discountLabel: totalDiscount ? `示範學生優惠 ${part.studentDiscountPercent}%` : "",
      seatAvailability: part.seatAvailability || "不適用／示範資料未提供",
      serviceNumber: part.serviceNumber || "",
      sourceName: "交通總管前端模擬資料",
      status: "demo",
      transferAfter: wait > 0,
      legLabel,
    };
  });

  const arrival = segments.at(-1).arrivalAt;
  const durationMinutes = Math.max(0, Math.round((arrival - departure) / 60000));
  return {
    label: legLabel,
    origin,
    destination,
    date: dateLabel(departure),
    departureAt: departure,
    arrivalAt: arrival,
    durationMinutes,
    totalFare,
    transferCount: template.transfers,
    walkMeters: totalWalkMeters,
    segments,
  };
}

function toRoute(template, query) {
  const outbound = buildLeg(
    template,
    query.origin,
    query.destination,
    query.outbound.date,
    query.outbound.time,
    query.outbound.period,
    query.studentDiscount,
    "去程",
    query.passengerCount,
  );
  const legs = [outbound];
  if (query.returnTrip) {
    legs.push(buildLeg(
      template,
      query.returnTrip.origin,
      query.returnTrip.destination,
      query.returnTrip.date,
      query.returnTrip.time,
      query.returnTrip.period,
      query.studentDiscount,
      "回程",
      query.passengerCount,
    ));
  }
  const allSegments = legs.flatMap((leg) => leg.segments);
  return {
    id: template.id,
    name: template.name,
    modeLabel: template.modeLabel,
    officialUrl: template.officialUrl,
    legs,
    totalFare: legs.reduce((sum, leg) => sum + leg.totalFare, 0),
    totalDurationMinutes: legs.reduce((sum, leg) => sum + leg.durationMinutes, 0),
    transferCount: legs.reduce((sum, leg) => sum + leg.transferCount, 0),
    walkMeters: allSegments.reduce((sum, part) => sum + part.walkMeters, 0),
    waitMinutes: allSegments.reduce((sum, part) => sum + part.waitMinutes, 0),
    arrivalAt: outbound.arrivalAt,
    dataCompleteness: "示範資料",
    score: 0,
    scoreBreakdown: {},
    reasons: [],
  };
}

function latestArrivalIsAllowed(route, latestArrival) {
  if (!latestArrival) return true;
  const [limitHour, limitMinute] = latestArrival.split(":").map(Number);
  const limit = limitHour * 60 + limitMinute;
  return route.legs.every((leg) => leg.arrivalAt.getHours() * 60 + leg.arrivalAt.getMinutes() <= limit);
}

function findRejectedReason(route, query) {
  const limits = query.constraints;
  if (limits.maxBudget !== null && route.totalFare > limits.maxBudget) return "超出最高預算";
  if (limits.maxTransfers !== null && route.transferCount > limits.maxTransfers) return "超過最多轉乘次數";
  if (limits.maxWalkMeters !== null && route.walkMeters > limits.maxWalkMeters) return "超過最長步行距離";
  if (!latestArrivalIsAllowed(route, limits.latestArrival)) return "超過最晚抵達時間";
  return "未符合限制";
}

function inverseScore(value, values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return max === min ? 100 : Math.round(((max - value) / (max - min)) * 100);
}

function convenienceValue(route) {
  return route.transferCount * 20 + route.walkMeters / 100 + route.waitMinutes / 5;
}

function rankRoutes(routes, query, sortBy = "recommended") {
  const sorted = [...routes];
  if (sortBy === "price") return sorted.sort((a, b) => a.totalFare - b.totalFare || a.totalDurationMinutes - b.totalDurationMinutes);
  if (sortBy === "fastest") return sorted.sort((a, b) => a.totalDurationMinutes - b.totalDurationMinutes || a.totalFare - b.totalFare);

  if (!sorted.length) return sorted;
  const costs = sorted.map((route) => route.totalFare);
  const times = sorted.map((route) => route.totalDurationMinutes);
  const conveniences = sorted.map(convenienceValue);
  const dimensions = {
    cost: sorted.map((route) => inverseScore(route.totalFare, costs)),
    time: sorted.map((route) => inverseScore(route.totalDurationMinutes, times)),
    convenience: sorted.map((route) => inverseScore(convenienceValue(route), conveniences)),
  };
  const order = query.equalPreference
    ? ["cost", "time", "convenience"]
    : query.preferenceOrder;

  sorted.forEach((route, index) => {
    const breakdown = {
      cost: dimensions.cost[index],
      time: dimensions.time[index],
      convenience: dimensions.convenience[index],
    };
    const score = query.equalPreference
      ? (breakdown.cost + breakdown.time + breakdown.convenience) / 3
      : order.reduce((sum, key, rank) => sum + breakdown[key] * WEIGHTS[rank], 0);
    route.scoreBreakdown = breakdown;
    route.score = Math.round(score);
    route.reasons = [
      breakdown.cost >= 75 ? "費用較省" : "",
      breakdown.time >= 75 ? "旅程較快" : "",
      breakdown.convenience >= 75 ? "轉乘與步行較少" : "",
    ].filter(Boolean).slice(0, 2);
    if (!route.reasons.length) route.reasons = ["符合目前偏好排序"];
  });

  return sorted.sort((a, b) => b.score - a.score || a.totalFare - b.totalFare || a.totalDurationMinutes - b.totalDurationMinutes);
}

export function buildItineraries(templates, query) {
  return templates.map((template) => toRoute(template, query));
}

export function applyConstraintsAndRank(routes, query, sortBy = "recommended") {
  const rejected = [];
  const accepted = [];
  routes.forEach((route) => {
    const reason = findRejectedReason(route, query);
    if (reason === "未符合限制") accepted.push(route);
    else if (reason) rejected.push({ id: route.id, reason });
    else accepted.push(route);
  });

  const sort = SORTS.has(sortBy) ? sortBy : "recommended";
  return {
    routes: rankRoutes(accepted, query, sort),
    rejected,
    totalCandidates: routes.length,
  };
}

export function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours} 小時 ${remainder} 分` : `${remainder} 分`;
}

export function formatCurrency(amount) {
  return new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 }).format(amount);
}

export function formatClock(date) {
  return timeLabel(date);
}

export function formatLegDate(date) {
  return dateLabel(date);
}

export function createQuery(formData) {
  const returnTrip = formData.returnEnabled
    ? {
        origin: formData.returnOrigin.trim(),
        destination: formData.returnDestination.trim(),
        date: formData.returnDate,
        time: formData.returnTime,
        period: formData.returnPeriod,
      }
    : null;
  return {
    origin: formData.origin.trim(),
    destination: formData.destination.trim(),
    outbound: {
      date: formData.outboundDate,
      time: formData.outboundTime,
      period: formData.outboundPeriod,
    },
    returnTrip,
    studentDiscount: formData.studentDiscount,
    passengerCount: formData.passengerCount,
    equalPreference: formData.equalPreference,
    preferenceOrder: formData.preferenceOrder,
    constraints: formData.constraints,
  };
}

