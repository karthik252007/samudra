// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

// src/data/apCoastalData.ts
function getFuelLabelType(verdict) {
  return verdict === "STAY" ? "fuelSaved" : "fuelEstimate";
}
var SUPPORTED_LANGUAGES = [
  {
    code: "te",
    nativeLabel: "\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41",
    englishLabel: "Telugu",
    speechLocale: "te-IN",
    defaultQuery: "\u0C30\u0C47\u0C2A\u0C41 \u0C35\u0C47\u0C1F\u0C15\u0C41 \u0C35\u0C46\u0C33\u0C4D\u0C32\u0C21\u0C02 \u0C38\u0C41\u0C30\u0C15\u0C4D\u0C37\u0C3F\u0C24\u0C2E\u0C47\u0C28\u0C3E? \u0C0E\u0C15\u0C4D\u0C15\u0C21 \u0C1A\u0C47\u0C2A\u0C32\u0C41 \u0C26\u0C4A\u0C30\u0C41\u0C15\u0C41\u0C24\u0C3E\u0C2F\u0C3F?"
  },
  {
    code: "ta",
    nativeLabel: "\u0BA4\u0BAE\u0BBF\u0BB4\u0BCD",
    englishLabel: "Tamil",
    speechLocale: "ta-IN",
    defaultQuery: "\u0BA8\u0BBE\u0BB3\u0BC8 \u0B95\u0B9F\u0BB2\u0BC1\u0B95\u0BCD\u0B95\u0BC1\u0B9A\u0BCD \u0B9A\u0BC6\u0BB2\u0BCD\u0BB2 \u0BAA\u0BBE\u0BA4\u0BC1\u0B95\u0BBE\u0BAA\u0BCD\u0BAA\u0BBE\u0BA9\u0BA4\u0BBE? \u0B8E\u0B99\u0BCD\u0B95\u0BC7 \u0BAE\u0BC0\u0BA9\u0BCD \u0B95\u0BBF\u0B9F\u0BC8\u0B95\u0BCD\u0B95\u0BC1\u0BAE\u0BCD?"
  },
  {
    code: "ml",
    nativeLabel: "\u0D2E\u0D32\u0D2F\u0D3E\u0D33\u0D02",
    englishLabel: "Malayalam",
    speechLocale: "ml-IN",
    defaultQuery: "\u0D28\u0D3E\u0D33\u0D46 \u0D15\u0D1F\u0D32\u0D3F\u0D7D \u0D2A\u0D4B\u0D15\u0D41\u0D28\u0D4D\u0D28\u0D24\u0D4D \u0D38\u0D41\u0D30\u0D15\u0D4D\u0D37\u0D3F\u0D24\u0D2E\u0D3E\u0D23\u0D4B? \u0D0E\u0D35\u0D3F\u0D1F\u0D46\u0D2F\u0D3E\u0D23\u0D4D \u0D2E\u0D40\u0D7B \u0D15\u0D3F\u0D1F\u0D4D\u0D1F\u0D41\u0D15?"
  },
  {
    code: "hi",
    nativeLabel: "\u0939\u093F\u0928\u094D\u0926\u0940",
    englishLabel: "Hindi",
    speechLocale: "hi-IN",
    defaultQuery: "\u0915\u094D\u092F\u093E \u0915\u0932 \u092E\u091B\u0932\u0940 \u092A\u0915\u0921\u093C\u0928\u0947 \u091C\u093E\u0928\u093E \u0938\u0941\u0930\u0915\u094D\u0937\u093F\u0924 \u0939\u0948 \u0914\u0930 \u092E\u0941\u091D\u0947 \u0915\u0939\u093E\u0901 \u091C\u093E\u0928\u093E \u091A\u093E\u0939\u093F\u090F?"
  },
  {
    code: "en",
    nativeLabel: "English",
    englishLabel: "English",
    speechLocale: "en-IN",
    defaultQuery: "Is it safe to go out tomorrow, and where should I fish?"
  }
];
var AP_COASTAL_SCENARIOS = [
  {
    id: "vizag-go",
    shortLabel: "Visakhapatnam",
    harbor: "Visakhapatnam Fishing Harbour",
    district: "Visakhapatnam, AP",
    expectedVerdict: "GO",
    incoisBulletinId: "INCOIS-PFZ-AP-N-1227",
    issuedAt: "27 Dec 2026, 05:30 IST",
    boat: {
      name: "Sri Kanaka Durga (8.5m FRP)",
      boatClass: "motorized_fiberglass",
      cruiseSpeedKmh: 16,
      fuelBurnLitersPerHour: 7.5,
      dieselPriceInrPerLiter: 104.11,
      currentGps: {
        lat: 17.6974,
        lon: 83.3016,
        label: "Visakhapatnam Harbour Jetty"
      }
    },
    oceanState: {
      waveHeightMeters: 0.9,
      swellMeters: 0.6,
      windSpeedKmh: 12,
      windDirection: "ENE",
      currentKnots: 0.8,
      visibilityKm: 12,
      forecastWindow: "Tomorrow 04:00 \u2013 16:00 IST",
      sstC: 28.4
    },
    cycloneAlert: {
      active: false,
      severity: "NONE",
      title: "No cyclone or rough-sea warning",
      bulletin: "Fair weather along North Andhra coast. Normal sea conditions expected."
    },
    pfzZones: [
      {
        id: "pfz-vsk-1",
        name: "Bheemili Offshore Shelf",
        landmark: "NE of Dolphin Nose",
        lat: 17.8521,
        lon: 83.5248,
        depthMeters: 42,
        likelySpecies: ["Mackerel (Bangada)", "Sardine", "Seer Fish"],
        advisoryValidUntil: "28 Dec 2026, 20:00 IST"
      },
      {
        id: "pfz-vsk-2",
        name: "Pudimadaka Deep Line",
        landmark: "SE of Pudimadaka",
        lat: 17.3912,
        lon: 83.2411,
        depthMeters: 68,
        likelySpecies: ["Tuna", "Kingfish"],
        advisoryValidUntil: "28 Dec 2026, 20:00 IST"
      }
    ]
  },
  {
    id: "kakinada-caution",
    shortLabel: "Kakinada",
    harbor: "Kakinada Fishing Harbour",
    district: "Kakinada, AP",
    expectedVerdict: "CAUTION",
    incoisBulletinId: "INCOIS-PFZ-AP-C-1227",
    issuedAt: "27 Dec 2026, 05:30 IST",
    boat: {
      name: "Annapurna Craft (9m FRP)",
      boatClass: "motorized_fiberglass",
      cruiseSpeedKmh: 15,
      fuelBurnLitersPerHour: 8,
      dieselPriceInrPerLiter: 104.11,
      currentGps: {
        lat: 16.9333,
        lon: 82.2564,
        label: "Kakinada Bay Channel"
      }
    },
    oceanState: {
      waveHeightMeters: 2.1,
      swellMeters: 1.5,
      windSpeedKmh: 28,
      windDirection: "NE",
      currentKnots: 1.6,
      visibilityKm: 6,
      forecastWindow: "Tomorrow 04:00 \u2013 16:00 IST",
      sstC: 29.1
    },
    cycloneAlert: {
      active: false,
      severity: "WATCH",
      title: "Rough-sea & squall watch",
      bulletin: "Fresh NE winds of 25\u201332 km/h expected after 11:00 IST. Small craft should stay near coast and return early."
    },
    pfzZones: [
      {
        id: "pfz-kak-1",
        name: "Hope Island Outer Bank",
        landmark: "E of Hope Island Tip",
        lat: 16.9718,
        lon: 82.4632,
        depthMeters: 28,
        likelySpecies: ["Ribbon Fish", "White Pomfret", "Prawns"],
        advisoryValidUntil: "28 Dec 2026, 18:00 IST"
      },
      {
        id: "pfz-kak-2",
        name: "Yanam Delta Drop",
        landmark: "SE of Godavari Mouth",
        lat: 16.6425,
        lon: 82.4912,
        depthMeters: 54,
        likelySpecies: ["Seer Fish", "Croaker"],
        advisoryValidUntil: "28 Dec 2026, 18:00 IST"
      }
    ]
  },
  {
    id: "machilipatnam-stay",
    shortLabel: "Machilipatnam",
    harbor: "Gilakaladindi Fishing Harbour",
    district: "Krishna, AP",
    expectedVerdict: "STAY",
    incoisBulletinId: "INCOIS-WARN-AP-S-1227",
    issuedAt: "27 Dec 2026, 06:00 IST",
    boat: {
      name: "Matsya Jyothi (8m Motorized)",
      boatClass: "motorized_fiberglass",
      cruiseSpeedKmh: 15,
      fuelBurnLitersPerHour: 7.5,
      dieselPriceInrPerLiter: 104.11,
      currentGps: {
        lat: 16.1436,
        lon: 81.1695,
        label: "Gilakaladindi Harbour"
      }
    },
    oceanState: {
      waveHeightMeters: 3.8,
      swellMeters: 2.7,
      windSpeedKmh: 62,
      windDirection: "ENE",
      currentKnots: 2.9,
      visibilityKm: 2,
      forecastWindow: "Tomorrow 00:00 \u2013 23:59 IST",
      sstC: 29.8
    },
    cycloneAlert: {
      active: true,
      severity: "WARNING",
      title: "Bay of Bengal Deep Depression Warning",
      bulletin: "Fishermen strictly advised NOT to venture into the sea for the next 36 hours. High surf (3.5\u20134.2 m) and gale winds near Krishna\u2013Guntur coast."
    },
    pfzZones: [
      {
        id: "pfz-mtm-1",
        name: "Nizampatnam Edge (Suspended)",
        landmark: "SSE of Gilakaladindi",
        lat: 15.8621,
        lon: 81.3219,
        depthMeters: 36,
        likelySpecies: ["Advisory suspended due to storm"],
        advisoryValidUntil: "Suspended until further notice"
      }
    ]
  }
];
var COMPASS_POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}
function calculateBearing(lat1, lon1, lat2, lon2) {
  const phi1 = lat1 * Math.PI / 180;
  const phi2 = lat2 * Math.PI / 180;
  const lambda1 = lon1 * Math.PI / 180;
  const lambda2 = lon2 * Math.PI / 180;
  const y = Math.sin(lambda2 - lambda1) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(lambda2 - lambda1);
  const degrees = Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
  const compass = COMPASS_POINTS[Math.round(degrees / 45) % 8];
  return { degrees, compass };
}
function getNearestPfz(scenario) {
  const { lat, lon } = scenario.boat.currentGps;
  const computed = scenario.pfzZones.map((zone) => {
    const distanceKm = calculateDistanceKm(lat, lon, zone.lat, zone.lon);
    const distanceNm = Math.round(distanceKm / 1.852 * 10) / 10;
    const bearing = calculateBearing(lat, lon, zone.lat, zone.lon);
    return {
      zone,
      distanceKm,
      distanceNm,
      bearingDegrees: bearing.degrees,
      compassDirection: bearing.compass
    };
  });
  computed.sort((a, b) => a.distanceKm - b.distanceKm);
  return computed[0];
}
function estimateFuel(distanceKm, waveHeightMeters, boat) {
  const roundTripKm = Math.round(distanceKm * 2 * 10) / 10;
  const seaStateFactor = waveHeightMeters >= 3 ? 1.45 : waveHeightMeters >= 1.8 ? 1.2 : 1;
  const effectiveHours = roundTripKm / boat.cruiseSpeedKmh * seaStateFactor;
  const liters = Math.round(effectiveHours * boat.fuelBurnLitersPerHour * 1.15 * 10) / 10;
  const estimatedCostInr = Math.round(liters * boat.dieselPriceInrPerLiter);
  return {
    roundTripKm,
    liters,
    estimatedCostInr,
    seaStateFactor,
    estimatedRoundTripHours: Math.round(effectiveHours * 10) / 10
  };
}
function evaluateSafety(ocean, cyclone) {
  if (cyclone.active || cyclone.severity === "WARNING" || ocean.waveHeightMeters >= 3 || ocean.windSpeedKmh >= 45) {
    return "STAY";
  }
  if (cyclone.severity === "WATCH" || ocean.waveHeightMeters >= 1.8 || ocean.windSpeedKmh >= 24) {
    return "CAUTION";
  }
  return "GO";
}
var AP_MARITIME_BOUNDARY = [
  [18.18, 84.18],
  [17.85, 83.86],
  [17.52, 83.62],
  [17.15, 83.02],
  [16.82, 82.68],
  [16.42, 82.34],
  [16.05, 81.62],
  [15.65, 81.46]
];
var AP_RESTRICTED_POLYGON = [
  ...AP_MARITIME_BOUNDARY,
  [15.65, 82.75],
  [18.18, 85.15]
];

// server/incoisAdapter.ts
var COMPASS_16_POINTS = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW"
];
var VALID_VERDICTS = /* @__PURE__ */ new Set(["GO", "CAUTION", "STAY"]);
var VALID_DIRECTIONS = new Set(COMPASS_16_POINTS);
var VALID_LANGUAGES = /* @__PURE__ */ new Set(["en", "te", "ta", "ml", "hi"]);
var VALID_DATA_SOURCES = /* @__PURE__ */ new Set(["live", "cached", "mock"]);
var VALID_FUEL_LABELS = /* @__PURE__ */ new Set(["fuelEstimate", "fuelSaved"]);
var ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
var SCENARIO_LANDING_ALIASES = {
  "vizag-go": ["vizag-go", "ap-vsk-01", "vsk", "visakhapatnam", "vizag"],
  "kakinada-caution": ["kakinada-caution", "ap-kak-01", "kak", "kakinada"],
  "machilipatnam-stay": [
    "machilipatnam-stay",
    "ap-mtm-01",
    "mtm",
    "machilipatnam",
    "gilakaladindi"
  ]
};
function round1(value) {
  return Math.round(value * 10) / 10;
}
function round4(value) {
  return Math.round(value * 1e4) / 1e4;
}
function parseFiniteNumber(value, fieldName) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  throw new Error(`Invalid or missing numeric field: ${fieldName}`);
}
function parseOptionalNumber(value) {
  if (value === void 0 || value === null || value === "") {
    return void 0;
  }
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : void 0;
}
function normalizeDirection(raw, bearingDeg) {
  if (raw) {
    const cleaned = raw.trim().toUpperCase();
    if (VALID_DIRECTIONS.has(cleaned)) {
      return cleaned;
    }
  }
  const idx = Math.round((bearingDeg % 360 + 360) % 360 / 22.5) % 16;
  return COMPASS_16_POINTS[idx];
}
function parseSpeciesList(raw, fallback) {
  if (Array.isArray(raw)) {
    const cleaned = raw.map((item) => String(item).trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : fallback;
  }
  if (typeof raw === "string" && raw.trim() !== "") {
    const cleaned = raw.split(",").map((item) => item.trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : fallback;
  }
  return fallback;
}
function selectPfzRecord(pfzInput, scenario) {
  if (!Array.isArray(pfzInput)) {
    if (!pfzInput || typeof pfzInput !== "object") {
      throw new Error("INCOIS PFZ record is missing or invalid.");
    }
    return pfzInput;
  }
  if (pfzInput.length === 0) {
    throw new Error("INCOIS PFZ record list is empty.");
  }
  const aliases = new Set(SCENARIO_LANDING_ALIASES[scenario.id]);
  const byId = pfzInput.find((rec) => {
    const id = (rec.landing_id ?? rec.landingId ?? "").trim().toLowerCase();
    return id !== "" && aliases.has(id);
  });
  if (byId) {
    return byId;
  }
  let closest = null;
  let closestDist = Number.POSITIVE_INFINITY;
  for (const rec of pfzInput) {
    const lat = parseOptionalNumber(rec.latitude ?? rec.lat);
    const lon = parseOptionalNumber(rec.longitude ?? rec.lon ?? rec.lng);
    if (lat === void 0 || lon === void 0) continue;
    const dist = calculateDistanceKm(
      scenario.boat.currentGps.lat,
      scenario.boat.currentGps.lon,
      lat,
      lon
    );
    if (dist < closestDist) {
      closestDist = dist;
      closest = rec;
    }
  }
  return closest ?? pfzInput[0];
}
function normalizeCycloneAlert(raw, fallback) {
  if (typeof raw === "boolean") {
    return raw ? {
      active: true,
      severity: "WARNING",
      title: fallback.title,
      bulletin: fallback.bulletin
    } : {
      active: false,
      severity: "NONE",
      title: "No cyclone or rough-sea warning",
      bulletin: "Normal sea conditions expected."
    };
  }
  if (raw && typeof raw === "object") {
    const severity = raw.severity === "NONE" || raw.severity === "WATCH" || raw.severity === "WARNING" ? raw.severity : fallback.severity;
    return {
      active: typeof raw.active === "boolean" ? raw.active : severity === "WARNING",
      severity,
      title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : fallback.title,
      bulletin: typeof raw.bulletin === "string" && raw.bulletin.trim() ? raw.bulletin.trim() : fallback.bulletin
    };
  }
  return fallback;
}
function buildDefaultSummary(verdict, harbor, zoneName, direction, distanceKm, fuelLiters, fuelCostInr) {
  if (verdict === "STAY") {
    return `Stay ashore at ${harbor}. Rough sea conditions suspended ${zoneName}; estimated fuel saved is ${fuelLiters.toFixed(1)} L (\u20B9${fuelCostInr}).`;
  }
  if (verdict === "CAUTION") {
    return `Go with caution from ${harbor} toward ${zoneName} (${direction}, ${distanceKm.toFixed(1)} km). Estimated round-trip fuel is ${fuelLiters.toFixed(1)} L (\u20B9${fuelCostInr}).`;
  }
  return `Safe to go from ${harbor}. Head ${direction} ${distanceKm.toFixed(1)} km to ${zoneName}; estimated round-trip fuel is ${fuelLiters.toFixed(1)} L (\u20B9${fuelCostInr}).`;
}
function normalizeIncoisData(feed, baseScenario, options = {}) {
  if (!feed || typeof feed !== "object" || !feed.osf || typeof feed.osf !== "object") {
    throw new Error("INCOIS payload must contain both pfz and osf objects.");
  }
  const pfz = selectPfzRecord(feed.pfz, baseScenario);
  const osf = feed.osf;
  const lat = parseFiniteNumber(pfz.latitude ?? pfz.lat, "pfz.latitude");
  const lon = parseFiniteNumber(pfz.longitude ?? pfz.lon ?? pfz.lng, "pfz.longitude");
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new Error("INCOIS PFZ coordinates are out of range.");
  }
  const waveHeightM = round1(
    parseFiniteNumber(
      osf.significant_wave_height_m ?? osf.swh ?? osf.waveHeightM,
      "osf.significant_wave_height_m"
    )
  );
  const swellHeightM = round1(
    parseFiniteNumber(
      osf.swell_height_m ?? osf.swellHeightM ?? osf.swell,
      "osf.swell_height_m"
    )
  );
  const sstC = round1(
    parseFiniteNumber(
      osf.sst_c ?? osf.sstC ?? osf.sea_surface_temp_c,
      "osf.sst_c"
    )
  );
  const windMsOpt = parseOptionalNumber(osf.wind_speed_ms ?? osf.windSpeedMs);
  const windKmhOpt = parseOptionalNumber(osf.wind_speed_kmh ?? osf.windSpeedKmh);
  if (windMsOpt === void 0 && windKmhOpt === void 0) {
    throw new Error("Invalid or missing numeric field: osf.wind_speed_ms");
  }
  const windSpeedMs = round1(windMsOpt !== void 0 ? windMsOpt : windKmhOpt / 3.6);
  const windSpeedKmh = windKmhOpt !== void 0 ? windKmhOpt : windSpeedMs * 3.6;
  const computedDistanceKm = calculateDistanceKm(
    baseScenario.boat.currentGps.lat,
    baseScenario.boat.currentGps.lon,
    lat,
    lon
  );
  const rawDistanceKm = parseOptionalNumber(pfz.distance_km ?? pfz.distanceKm);
  const distanceKm = round1(rawDistanceKm !== void 0 && rawDistanceKm >= 0 ? rawDistanceKm : computedDistanceKm);
  const distanceNm = round1(distanceKm / 1.852);
  const computedBearing = calculateBearing(
    baseScenario.boat.currentGps.lat,
    baseScenario.boat.currentGps.lon,
    lat,
    lon
  );
  const rawBearing = parseOptionalNumber(pfz.bearing_deg ?? pfz.bearing ?? pfz.bearingDeg);
  const bearingDeg = rawBearing !== void 0 && rawBearing >= 0 && rawBearing <= 360 ? Math.round(rawBearing) : computedBearing.degrees;
  const direction = normalizeDirection(pfz.direction ?? pfz.compass_direction, bearingDeg);
  const fallbackZone = baseScenario.pfzZones[0];
  const harbor = (feed.harbor ?? pfz.landing_centre ?? pfz.harbor ?? baseScenario.harbor).trim() || baseScenario.harbor;
  const zoneName = (pfz.zone_name ?? pfz.name ?? fallbackZone.name).trim() || fallbackZone.name;
  const validWindow = (feed.validWindow ?? osf.valid_window ?? osf.validWindow ?? pfz.applicable_date ?? pfz.applicableDate ?? baseScenario.oceanState.forecastWindow).trim() || baseScenario.oceanState.forecastWindow;
  const cycloneAlert = normalizeCycloneAlert(
    osf.cyclone_alert ?? osf.cycloneAlert,
    baseScenario.cycloneAlert
  );
  const verdict = evaluateSafety(
    {
      ...baseScenario.oceanState,
      waveHeightMeters: waveHeightM,
      swellMeters: swellHeightM,
      windSpeedKmh,
      forecastWindow: validWindow,
      sstC
    },
    cycloneAlert
  );
  const fuelEstimate = estimateFuel(distanceKm, waveHeightM, baseScenario.boat);
  const labelType = getFuelLabelType(verdict);
  const species = parseSpeciesList(pfz.species ?? pfz.likely_species, fallbackZone.likelySpecies);
  const language = options.language ?? "en";
  const dataSource = options.dataSource ?? "live";
  const generatedAt = (options.now ?? /* @__PURE__ */ new Date()).toISOString();
  const summary = options.summary?.trim() || buildDefaultSummary(
    verdict,
    harbor,
    zoneName,
    direction,
    distanceKm,
    fuelEstimate.liters,
    fuelEstimate.estimatedCostInr
  );
  const contract = {
    verdict,
    harbor,
    validWindow,
    zone: {
      name: zoneName,
      lat: round4(lat),
      lon: round4(lon),
      bearingDeg,
      direction,
      distanceKm,
      distanceNm,
      species
    },
    oceanState: {
      waveHeightM,
      windSpeedMs,
      swellHeightM,
      sstC
    },
    fuel: {
      liters: fuelEstimate.liters,
      costInr: fuelEstimate.estimatedCostInr,
      ratePerLiterInr: baseScenario.boat.dieselPriceInrPerLiter,
      labelType
    },
    summary,
    language,
    dataSource,
    generatedAt
  };
  const validation = validateAdvisoryContract(contract);
  if (!validation.valid) {
    throw new Error(`Normalized advisory failed contract validation: ${validation.errors.join("; ")}`);
  }
  return contract;
}
function buildMockAdvisoryContract(scenario, options = {}) {
  const nearest = getNearestPfz(scenario);
  const verdict = evaluateSafety(scenario.oceanState, scenario.cycloneAlert);
  const fuelEstimate = estimateFuel(
    nearest.distanceKm,
    scenario.oceanState.waveHeightMeters,
    scenario.boat
  );
  const direction = normalizeDirection(nearest.compassDirection, nearest.bearingDegrees);
  const windSpeedMs = round1(scenario.oceanState.windSpeedKmh / 3.6);
  const sstC = round1(scenario.oceanState.sstC ?? 28.5);
  const labelType = getFuelLabelType(verdict);
  const summary = options.summary?.trim() || buildDefaultSummary(
    verdict,
    scenario.harbor,
    nearest.zone.name,
    direction,
    nearest.distanceKm,
    fuelEstimate.liters,
    fuelEstimate.estimatedCostInr
  );
  return {
    verdict,
    harbor: scenario.harbor,
    validWindow: scenario.oceanState.forecastWindow,
    zone: {
      name: nearest.zone.name,
      lat: round4(nearest.zone.lat),
      lon: round4(nearest.zone.lon),
      bearingDeg: nearest.bearingDegrees,
      direction,
      distanceKm: nearest.distanceKm,
      distanceNm: nearest.distanceNm,
      species: [...nearest.zone.likelySpecies]
    },
    oceanState: {
      waveHeightM: round1(scenario.oceanState.waveHeightMeters),
      windSpeedMs,
      swellHeightM: round1(scenario.oceanState.swellMeters),
      sstC
    },
    fuel: {
      liters: fuelEstimate.liters,
      costInr: fuelEstimate.estimatedCostInr,
      ratePerLiterInr: scenario.boat.dieselPriceInrPerLiter,
      labelType
    },
    summary,
    language: options.language ?? "en",
    dataSource: options.dataSource ?? "mock",
    generatedAt: (options.now ?? /* @__PURE__ */ new Date()).toISOString()
  };
}
function assertExactKeys(obj, expectedKeys, prefix, errors) {
  const expected = new Set(expectedKeys);
  for (const key of expectedKeys) {
    if (!(key in obj)) {
      errors.push(`Missing required property: ${prefix}${key}`);
    }
  }
  for (const key of Object.keys(obj)) {
    if (!expected.has(key)) {
      errors.push(`Unexpected property: ${prefix}${key}`);
    }
  }
}
function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}
function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}
function validateAdvisoryContract(value) {
  const errors = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, errors: ["Root value must be a JSON object."] };
  }
  const root = value;
  assertExactKeys(
    root,
    [
      "verdict",
      "harbor",
      "validWindow",
      "zone",
      "oceanState",
      "fuel",
      "summary",
      "language",
      "dataSource",
      "generatedAt"
    ],
    "",
    errors
  );
  if (typeof root.verdict !== "string" || !VALID_VERDICTS.has(root.verdict)) {
    errors.push("verdict must be one of GO, CAUTION, STAY");
  }
  if (!isNonEmptyString(root.harbor)) {
    errors.push("harbor must be a non-empty string");
  }
  if (!isNonEmptyString(root.validWindow)) {
    errors.push("validWindow must be a non-empty string");
  }
  if (!isNonEmptyString(root.summary)) {
    errors.push("summary must be a non-empty string");
  }
  if (typeof root.language !== "string" || !VALID_LANGUAGES.has(root.language)) {
    errors.push("language must be one of en, te, ta, ml, hi");
  }
  if (typeof root.dataSource !== "string" || !VALID_DATA_SOURCES.has(root.dataSource)) {
    errors.push("dataSource must be one of live, cached, mock");
  }
  if (!isNonEmptyString(root.generatedAt) || !ISO_DATETIME_RE.test(root.generatedAt) || Number.isNaN(Date.parse(root.generatedAt))) {
    errors.push("generatedAt must be a valid ISO 8601 date-time string");
  }
  if (!root.zone || typeof root.zone !== "object" || Array.isArray(root.zone)) {
    errors.push("zone must be an object");
  } else {
    const zone = root.zone;
    assertExactKeys(
      zone,
      ["name", "lat", "lon", "bearingDeg", "direction", "distanceKm", "distanceNm", "species"],
      "zone.",
      errors
    );
    if (!isNonEmptyString(zone.name)) errors.push("zone.name must be a non-empty string");
    if (!isFiniteNumber(zone.lat) || zone.lat < -90 || zone.lat > 90) {
      errors.push("zone.lat must be a number in [-90, 90]");
    }
    if (!isFiniteNumber(zone.lon) || zone.lon < -180 || zone.lon > 180) {
      errors.push("zone.lon must be a number in [-180, 180]");
    }
    if (!isFiniteNumber(zone.bearingDeg) || zone.bearingDeg < 0 || zone.bearingDeg > 360) {
      errors.push("zone.bearingDeg must be a number in [0, 360]");
    }
    if (typeof zone.direction !== "string" || !VALID_DIRECTIONS.has(zone.direction)) {
      errors.push("zone.direction must be a valid 16-point compass direction");
    }
    if (!isFiniteNumber(zone.distanceKm) || zone.distanceKm < 0) {
      errors.push("zone.distanceKm must be a non-negative number");
    }
    if (!isFiniteNumber(zone.distanceNm) || zone.distanceNm < 0) {
      errors.push("zone.distanceNm must be a non-negative number");
    }
    if (!Array.isArray(zone.species) || !zone.species.every(isNonEmptyString)) {
      errors.push("zone.species must be an array of non-empty strings");
    }
  }
  if (!root.oceanState || typeof root.oceanState !== "object" || Array.isArray(root.oceanState)) {
    errors.push("oceanState must be an object");
  } else {
    const ocean = root.oceanState;
    assertExactKeys(
      ocean,
      ["waveHeightM", "windSpeedMs", "swellHeightM", "sstC"],
      "oceanState.",
      errors
    );
    if (!isFiniteNumber(ocean.waveHeightM) || ocean.waveHeightM < 0) {
      errors.push("oceanState.waveHeightM must be a non-negative number");
    }
    if (!isFiniteNumber(ocean.windSpeedMs) || ocean.windSpeedMs < 0) {
      errors.push("oceanState.windSpeedMs must be a non-negative number");
    }
    if (!isFiniteNumber(ocean.swellHeightM) || ocean.swellHeightM < 0) {
      errors.push("oceanState.swellHeightM must be a non-negative number");
    }
    if (!isFiniteNumber(ocean.sstC) || ocean.sstC < -5 || ocean.sstC > 45) {
      errors.push("oceanState.sstC must be a number in [-5, 45]");
    }
  }
  if (!root.fuel || typeof root.fuel !== "object" || Array.isArray(root.fuel)) {
    errors.push("fuel must be an object");
  } else {
    const fuel = root.fuel;
    assertExactKeys(
      fuel,
      ["liters", "costInr", "ratePerLiterInr", "labelType"],
      "fuel.",
      errors
    );
    if (!isFiniteNumber(fuel.liters) || fuel.liters < 0) {
      errors.push("fuel.liters must be a non-negative number");
    }
    if (!isFiniteNumber(fuel.costInr) || fuel.costInr < 0) {
      errors.push("fuel.costInr must be a non-negative number");
    }
    if (!isFiniteNumber(fuel.ratePerLiterInr) || fuel.ratePerLiterInr < 0) {
      errors.push("fuel.ratePerLiterInr must be a non-negative number");
    }
    if (typeof fuel.labelType !== "string" || !VALID_FUEL_LABELS.has(fuel.labelType)) {
      errors.push("fuel.labelType must be fuelEstimate or fuelSaved");
    }
  }
  return { valid: errors.length === 0, errors };
}
function createIncoisAdapter(defaults = {}) {
  const cache = /* @__PURE__ */ new Map();
  return {
    async fetchAdvisory(scenarioId, options = {}) {
      const scenario = AP_COASTAL_SCENARIOS.find((s) => s.id === scenarioId) ?? AP_COASTAL_SCENARIOS[0];
      const language = options.language ?? "en";
      const now = options.now ?? (() => /* @__PURE__ */ new Date());
      const feedUrl = (options.feedUrl ?? defaults.feedUrl ?? process.env.INCOIS_FEED_URL ?? "").trim();
      if (!feedUrl) {
        return buildMockAdvisoryContract(scenario, {
          language,
          dataSource: "mock",
          summary: options.summaryOverride,
          now: now()
        });
      }
      const timeoutMs = options.timeoutMs ?? defaults.timeoutMs ?? 4e3;
      const fetchFn = options.fetchImpl ?? defaults.fetchImpl ?? globalThis.fetch;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchFn(feedUrl, {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal
        });
        if (!res.ok) {
          throw new Error(`INCOIS feed returned HTTP ${res.status}`);
        }
        const rawPayload = await res.json();
        const normalized = normalizeIncoisData(rawPayload, scenario, {
          language,
          dataSource: "live",
          summary: options.summaryOverride,
          now: now()
        });
        cache.set(scenario.id, normalized);
        return normalized;
      } catch {
        const cached = cache.get(scenario.id);
        if (cached && options.useCacheOnError !== false) {
          return {
            ...cached,
            zone: { ...cached.zone, species: [...cached.zone.species] },
            oceanState: { ...cached.oceanState },
            fuel: { ...cached.fuel },
            language,
            summary: options.summaryOverride?.trim() || cached.summary,
            dataSource: "cached"
          };
        }
        return buildMockAdvisoryContract(scenario, {
          language,
          dataSource: "mock",
          summary: options.summaryOverride,
          now: now()
        });
      } finally {
        clearTimeout(timer);
      }
    },
    clearCache() {
      cache.clear();
    }
  };
}
var defaultIncoisAdapter = createIncoisAdapter();

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } }
});
var LANGUAGE_NAMES = {
  te: "Telugu (\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41)",
  ta: "Tamil (\u0BA4\u0BAE\u0BBF\u0BB4\u0BCD)",
  ml: "Malayalam (\u0D2E\u0D32\u0D2F\u0D3E\u0D33\u0D02)",
  hi: "Hindi (\u0939\u093F\u0928\u094D\u0926\u0940)",
  en: "simple Indian English"
};
var app = express();
app.use(express.json({ limit: "6mb" }));
app.get("/api/scenarios", (_req, res) => {
  res.json({
    scenarios: AP_COASTAL_SCENARIOS,
    languages: SUPPORTED_LANGUAGES
  });
});
app.post("/api/advise", async (req, res) => {
  try {
    const body = req.body;
    const scenario = AP_COASTAL_SCENARIOS.find((s) => s.id === body.scenarioId);
    if (!scenario) {
      res.status(400).json({ error: "Please select a valid Andhra Pradesh coastal scenario." });
      return;
    }
    const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === body.language) ?? SUPPORTED_LANGUAGES[0];
    const language = langObj.code;
    const query = (body.query || "").trim() || langObj.defaultQuery;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets."
      });
      return;
    }
    const contract = await defaultIncoisAdapter.fetchAdvisory(scenario.id, { language });
    const baseNearest = getNearestPfz(scenario);
    const nearestPfz = {
      zone: {
        ...baseNearest.zone,
        name: contract.zone.name,
        lat: contract.zone.lat,
        lon: contract.zone.lon,
        likelySpecies: contract.zone.species
      },
      distanceKm: contract.zone.distanceKm,
      distanceNm: contract.zone.distanceNm,
      bearingDegrees: contract.zone.bearingDeg,
      compassDirection: contract.zone.direction
    };
    const baseFuel = estimateFuel(contract.zone.distanceKm, contract.oceanState.waveHeightM, scenario.boat);
    const fuel = {
      ...baseFuel,
      liters: contract.fuel.liters,
      estimatedCostInr: contract.fuel.costInr
    };
    const oceanState = {
      ...scenario.oceanState,
      waveHeightMeters: contract.oceanState.waveHeightM,
      swellMeters: contract.oceanState.swellHeightM,
      windSpeedKmh: Math.round(contract.oceanState.windSpeedMs * 3.6),
      forecastWindow: contract.validWindow,
      sstC: contract.oceanState.sstC
    };
    const verdict = contract.verdict;
    const fusionPrompt = [
      `Fisherman question: "${query}"`,
      `Respond strictly in ${LANGUAGE_NAMES[language]} using natural, everyday coastal spoken phrasing (no technical jargon, no acronyms like PFZ or INCOIS in spoken sentences unless briefly clear).`,
      `Computed deterministic safety verdict (DO NOT change or contradict this verdict): ${verdict}`,
      `Harbor: ${contract.harbor} (${scenario.district})`,
      `Boat: ${scenario.boat.name}, GPS ${scenario.boat.currentGps.lat.toFixed(4)}N, ${scenario.boat.currentGps.lon.toFixed(4)}E`,
      `Ocean state (${oceanState.forecastWindow}): wave ${oceanState.waveHeightMeters} m, swell ${oceanState.swellMeters} m, wind ${oceanState.windSpeedKmh} km/h from ${oceanState.windDirection}, SST ${oceanState.sstC}\xB0C, visibility ${oceanState.visibilityKm} km`,
      `Alert status: ${scenario.cycloneAlert.severity} \u2014 ${scenario.cycloneAlert.title}. ${scenario.cycloneAlert.bulletin}`,
      `Nearest fishing zone: ${nearestPfz.zone.name} (${nearestPfz.zone.landmark}), bearing ${nearestPfz.compassDirection} (${nearestPfz.bearingDegrees}\xB0), distance ${nearestPfz.distanceKm} km (${nearestPfz.distanceNm} NM), depth ${nearestPfz.zone.depthMeters} m, likely catch: ${nearestPfz.zone.likelySpecies.join(", ")}`,
      `Round-trip fuel estimate: ${fuel.liters} liters diesel (~\u20B9${fuel.estimatedCostInr}), ~${fuel.estimatedRoundTripHours} hrs round-trip travel (sea-state factor ${fuel.seaStateFactor}x).`,
      verdict === "STAY" ? "Because verdict is STAY, tell the fisherman clearly NOT to go out tomorrow, mention the cyclone/high-wave risk, and do NOT encourage sailing to the fish zone (just note distance only as reference)." : verdict === "CAUTION" ? "Because verdict is CAUTION, advise extra care, early return before winds strengthen, life jackets, and keeping mobile/radio charged." : "Because verdict is GO, clearly confirm fair weather, give bearing/distance to the zone, likely fish, and fuel needed."
    ].join("\n");
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: "You are Samudra Saathi, a calm, trustworthy voice-first fishing co-pilot for Indian artisanal fishermen along the Andhra Pradesh coast. Always prioritize human safety over catch yield. Keep spoken summaries concise (2 to 3 short sentences, easy to hear aloud over harbor noise) in the exact requested language script.",
      input: fusionPrompt,
      generation_config: {
        thinking_level: "low"
      },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            summarySpoken: {
              type: "string",
              description: "2-3 short, natural spoken-style sentences in the requested language answering safety, where to go (or stay ashore), and fuel."
            },
            safetyReason: {
              type: "string",
              description: "One short plain-language sentence in the requested language explaining the wave, wind, or cyclone reason for the verdict."
            },
            zoneTip: {
              type: "string",
              description: "One short sentence in the requested language naming the fish zone direction/likely fish (or stating advisory is suspended if STAY)."
            },
            cautionNote: {
              type: "string",
              description: "One short actionable safety precaution sentence in the requested language."
            }
          },
          required: ["summarySpoken", "safetyReason", "zoneTip", "cautionNote"]
        }
      }
    });
    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: "Received an empty advisory response from Gemini. Please try again." });
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: "Gemini returned an unreadable format. Please try again." });
      return;
    }
    const payload = {
      verdict,
      language,
      scenarioId: scenario.id,
      harbor: contract.harbor,
      district: scenario.district,
      issuedAt: scenario.issuedAt,
      incoisBulletinId: scenario.incoisBulletinId,
      query,
      nearestPfz,
      fuel,
      oceanState,
      cycloneAlert: scenario.cycloneAlert,
      summarySpoken: parsed.summarySpoken,
      safetyReason: parsed.safetyReason,
      zoneTip: parsed.zoneTip,
      cautionNote: parsed.cautionNote,
      dataSource: contract.dataSource,
      fuelLabelType: contract.fuel.labelType
    };
    res.json({
      ...payload,
      contract: {
        ...contract,
        summary: parsed.summarySpoken
      }
    });
  } catch (err) {
    const errorObj = err;
    const status = typeof errorObj?.status === "number" && errorObj.status >= 400 && errorObj.status < 600 ? errorObj.status : 500;
    const message = errorObj?.message || "Failed to generate fishing advisory.";
    if (status === 403 || message.includes("API_KEY_INVALID")) {
      res.status(status).json({
        error: "Gemini API key was rejected. Please check your key in Settings > Secrets."
      });
      return;
    }
    if (status === 429) {
      res.status(429).json({
        error: "Gemini API quota reached. Please wait a moment or check your billing settings in Settings > Secrets."
      });
      return;
    }
    res.status(status).json({ error: message });
  }
});
var ALLOWED_IMAGE_MIMES = /* @__PURE__ */ new Set(["image/jpeg", "image/png", "image/webp"]);
app.post("/api/analyze-catch", async (req, res) => {
  try {
    const body = req.body;
    const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === body.language) ?? SUPPORTED_LANGUAGES[0];
    const language = langObj.code;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets."
      });
      return;
    }
    const mimeType = (body.mimeType || "").toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({ error: "Please upload a JPEG, PNG, or WebP fish photo." });
      return;
    }
    const cleanedBase64 = (body.imageBase64 || "").replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").trim();
    if (!cleanedBase64 || cleanedBase64.length < 100) {
      res.status(400).json({ error: "Image data is empty or invalid. Please select a valid photo." });
      return;
    }
    const promptText = [
      "Inspect this fishing catch photo from the Andhra Pradesh coast (Bay of Bengal, India).",
      `Respond in ${LANGUAGE_NAMES[language]} for speciesLocal, gradeReason, marketGuidance, and estimatedPricePerKgInr (keep speciesCommon in clear English).`,
      "Assess freshness carefully using visible indicators: eye clarity/bulge, gill redness if visible, skin sheen/scales, and firmness/ice storage.",
      "Be honest if the image does not clearly show a fish (note uncertainty in gradeReason and still follow the schema safely).",
      'Keep estimatedPricePerKgInr short and realistic as an AP harbor auction range without parenthetical labels like "(rough)" (e.g., "\u20B9280 \u2013 \u20B9340 / kg").'
    ].join("\n");
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: "You are Samudra Saathi, a coastal fisheries advisor helping Andhra Pradesh small-scale fishermen identify fish species and evaluate freshness honestly to negotiate fair harbor prices. Keep every explanation concise, practical, and easy to read on a phone in sunlight.",
      input: [
        {
          type: "image",
          mime_type: mimeType,
          data: cleanedBase64
        },
        {
          type: "text",
          text: promptText
        }
      ],
      generation_config: {
        thinking_level: "low"
      },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            speciesCommon: {
              type: "string",
              description: "Common English species name (e.g., Indian Mackerel, King Seer Fish)."
            },
            speciesLocal: {
              type: "string",
              description: "Local coastal name in the requested language script."
            },
            qualityGrade: {
              type: "string",
              enum: ["A", "B", "C"],
              description: "Visual freshness grade: A (prime), B (standard), C (sell or process quickly)."
            },
            gradeReason: {
              type: "string",
              description: "1-2 short sentences in the requested language describing visible eyes, gills, skin, or ice condition."
            },
            marketGuidance: {
              type: "string",
              description: "1-2 short practical sentences in the requested language on icing, sorting, or harbor selling strategy."
            },
            estimatedPricePerKgInr: {
              type: "string",
              description: "Short rough AP harbor price range string in INR per kg."
            }
          },
          required: [
            "speciesCommon",
            "speciesLocal",
            "qualityGrade",
            "gradeReason",
            "marketGuidance",
            "estimatedPricePerKgInr"
          ]
        }
      }
    });
    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: "Received an empty analysis from Gemini. Please try again." });
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: "Gemini returned an unreadable format. Please try again." });
      return;
    }
    const grade = parsed.qualityGrade === "A" || parsed.qualityGrade === "B" || parsed.qualityGrade === "C" ? parsed.qualityGrade : "B";
    const payload = {
      language,
      speciesCommon: parsed.speciesCommon,
      speciesLocal: parsed.speciesLocal,
      qualityGrade: grade,
      gradeReason: parsed.gradeReason,
      marketGuidance: parsed.marketGuidance,
      estimatedPricePerKgInr: parsed.estimatedPricePerKgInr
    };
    res.json(payload);
  } catch (err) {
    const errorObj = err;
    const status = typeof errorObj?.status === "number" && errorObj.status >= 400 && errorObj.status < 600 ? errorObj.status : 500;
    const message = errorObj?.message || "Failed to analyze catch photo.";
    if (status === 403 || message.includes("API_KEY_INVALID")) {
      res.status(status).json({
        error: "Gemini API key was rejected. Please check your key in Settings > Secrets."
      });
      return;
    }
    if (status === 429) {
      res.status(429).json({
        error: "Gemini API quota reached. Please wait a moment or check your billing settings in Settings > Secrets."
      });
      return;
    }
    res.status(status).json({ error: message });
  }
});
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Samudra Saathi server running on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
