const officialLinks = {
  railway: "https://www.railway.gov.tw/",
  highSpeedRail: "https://www.thsrc.com.tw/",
  coach: "https://www.taiwanbus.tw/",
  flight: "https://www.caa.gov.tw/",
  metro: "https://www.metro.taipei/",
  cityBus: "https://ebus.gov.taipei/",
};

const segment = (mode, operator, minutes, fare, extra = {}) => ({
  mode,
  operator,
  minutes,
  fare,
  fareBasis: "person",
  waitMinutes: 0,
  walkMeters: 0,
  ...extra,
});

const longDistance = (mode, operator, minutes, fare, extra = {}) =>
  segment(mode, operator, minutes, fare, {
    waitMinutes: 10,
    walkMeters: 80,
    seatAvailability: "示範：尚有座位",
    serviceNumber: "示範班次 081",
    studentDiscountPercent: 5,
    ...extra,
  });

const routeSets = {
  "台北|高雄": [
    {
      id: "high-speed",
      name: "高鐵接捷運",
      modeLabel: "高鐵・捷運",
      offsetMinutes: 0,
      transfers: 1,
      officialUrl: officialLinks.highSpeedRail,
      segments: [
        longDistance("高鐵", "台灣高鐵", 105, 1490, { serviceNumber: "示範班次 081" }),
        segment("捷運", "高雄捷運", 24, 35, { waitMinutes: 5, walkMeters: 420 }),
      ],
    },
    {
      id: "rail",
      name: "台鐵直達接公車",
      modeLabel: "台鐵・市區公車",
      offsetMinutes: 14,
      transfers: 1,
      officialUrl: officialLinks.railway,
      segments: [
        longDistance("台鐵", "台灣鐵路", 305, 843, { serviceNumber: "示範班次 117" }),
        segment("市區公車", "市區公車", 22, 18, { waitMinutes: 7, walkMeters: 350 }),
      ],
    },
    {
      id: "coach",
      name: "國道客運",
      modeLabel: "國道客運・市區公車",
      offsetMinutes: 27,
      transfers: 1,
      officialUrl: officialLinks.coach,
      segments: [
        longDistance("國道客運", "國道客運（示範）", 300, 590, { serviceNumber: "示範班次 1860", seatAvailability: "示範：剩餘座位 7" }),
        segment("市區公車", "市區公車", 22, 18, { waitMinutes: 8, walkMeters: 500 }),
      ],
    },
    {
      id: "flight",
      name: "國內線航班接網約車",
      modeLabel: "計程車・國內線・網約車",
      offsetMinutes: 42,
      transfers: 2,
      officialUrl: officialLinks.flight,
      segments: [
        segment("計程車", "市區計程車（估算示範）", 24, 310, { fareBasis: "vehicle", waitMinutes: 4, walkMeters: 0 }),
        longDistance("國內線", "國內航空（示範）", 65, 1750, { waitMinutes: 35, walkMeters: 900, serviceNumber: "示範航班 AE 201", seatAvailability: "示範：剩餘座位 12" }),
        segment("網約車", "網約車（估價示範）", 20, 260, { fareBasis: "vehicle", waitMinutes: 6, walkMeters: 0 }),
      ],
    },
  ],
  "台北|台中": [
    {
      id: "high-speed",
      name: "高鐵接市區公車",
      modeLabel: "高鐵・市區公車",
      offsetMinutes: 0,
      transfers: 1,
      officialUrl: officialLinks.highSpeedRail,
      segments: [longDistance("高鐵", "台灣高鐵", 52, 700, { serviceNumber: "示範班次 061" }), segment("市區公車", "台中市區公車", 28, 20, { waitMinutes: 8, walkMeters: 420 })],
    },
    {
      id: "rail",
      name: "台鐵接市區公車",
      modeLabel: "台鐵・市區公車",
      offsetMinutes: 12,
      transfers: 1,
      officialUrl: officialLinks.railway,
      segments: [longDistance("台鐵", "台灣鐵路", 135, 375, { serviceNumber: "示範班次 113" }), segment("市區公車", "台中市區公車", 25, 20, { waitMinutes: 7, walkMeters: 310 })],
    },
    {
      id: "coach",
      name: "國道客運直達",
      modeLabel: "國道客運・步行接駁",
      offsetMinutes: 25,
      transfers: 0,
      officialUrl: officialLinks.coach,
      segments: [longDistance("國道客運", "國道客運（示範）", 150, 300, { serviceNumber: "示範班次 9010", seatAvailability: "示範：剩餘座位 15", walkMeters: 680 })],
    },
  ],
  "台中|台南": [
    {
      id: "high-speed",
      name: "高鐵接市區公車",
      modeLabel: "高鐵・市區公車",
      offsetMinutes: 0,
      transfers: 1,
      officialUrl: officialLinks.highSpeedRail,
      segments: [longDistance("高鐵", "台灣高鐵", 48, 650, { serviceNumber: "示範班次 063" }), segment("市區公車", "台南市區公車", 24, 18, { waitMinutes: 7, walkMeters: 350 })],
    },
    {
      id: "rail",
      name: "台鐵直達",
      modeLabel: "台鐵・步行接駁",
      offsetMinutes: 15,
      transfers: 0,
      officialUrl: officialLinks.railway,
      segments: [longDistance("台鐵", "台灣鐵路", 120, 280, { serviceNumber: "示範班次 117", walkMeters: 520 })],
    },
    {
      id: "coach",
      name: "國道客運接駁",
      modeLabel: "國道客運・市區公車",
      offsetMinutes: 29,
      transfers: 1,
      officialUrl: officialLinks.coach,
      segments: [longDistance("國道客運", "國道客運（示範）", 145, 260, { serviceNumber: "示範班次 7500", seatAvailability: "示範：剩餘座位 9" }), segment("市區公車", "台南市區公車", 23, 18, { waitMinutes: 7, walkMeters: 380 })],
    },
    {
      id: "rail-bike",
      name: "台鐵接公共自行車",
      modeLabel: "台鐵・公共自行車",
      offsetMinutes: 31,
      transfers: 1,
      officialUrl: officialLinks.railway,
      segments: [longDistance("台鐵", "台灣鐵路", 120, 280, { serviceNumber: "示範班次 121" }), segment("公共自行車", "公共自行車（示範）", 20, 15, { waitMinutes: 3, walkMeters: 80 })],
    },
  ],
};

export const modeNames = ["台鐵", "高鐵", "國道客運", "國內線", "市區公車", "捷運", "公共自行車", "計程車", "網約車"];

function reverseTemplate(template) {
  return { ...template, segments: template.segments.map((part) => ({ ...part })) };
}

export function findDemoRoutes(origin, destination) {
  const directKey = `${origin}|${destination}`;
  if (routeSets[directKey]) return routeSets[directKey].map(reverseTemplate);

  const reverseKey = `${destination}|${origin}`;
  if (routeSets[reverseKey]) return routeSets[reverseKey].map(reverseTemplate);
  return [];
}

export function demoModeStatus(templates) {
  const available = new Set(templates.flatMap((route) => route.segments.map((part) => part.mode)));
  return modeNames.map((mode) => ({
    mode,
    status: available.has(mode) ? "demo" : "unavailable",
    label: available.has(mode) ? "模擬資料" : "此示範路線無資料",
  }));
}
