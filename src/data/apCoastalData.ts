export type LanguageCode = 'te' | 'ta' | 'ml' | 'hi' | 'en';

export type SafetyVerdict = 'GO' | 'CAUTION' | 'STAY';

export type FuelLabelType = 'fuelEstimate' | 'fuelSaved';

export type AdvisoryDataSource = 'live' | 'cached' | 'mock';

export function getFuelLabelType(verdict: SafetyVerdict): FuelLabelType {
  return verdict === 'STAY' ? 'fuelSaved' : 'fuelEstimate';
}

export interface LanguageOption {
  code: LanguageCode;
  nativeLabel: string;
  englishLabel: string;
  speechLocale: string;
  defaultQuery: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: 'te',
    nativeLabel: 'తెలుగు',
    englishLabel: 'Telugu',
    speechLocale: 'te-IN',
    defaultQuery: 'రేపు వేటకు వెళ్లడం సురక్షితమేనా? ఎక్కడ చేపలు దొరుకుతాయి?',
  },
  {
    code: 'ta',
    nativeLabel: 'தமிழ்',
    englishLabel: 'Tamil',
    speechLocale: 'ta-IN',
    defaultQuery: 'நாளை கடலுக்குச் செல்ல பாதுகாப்பானதா? எங்கே மீன் கிடைக்கும்?',
  },
  {
    code: 'ml',
    nativeLabel: 'മലയാളം',
    englishLabel: 'Malayalam',
    speechLocale: 'ml-IN',
    defaultQuery: 'നാളെ കടലിൽ പോകുന്നത് സുരക്ഷിതമാണോ? എവിടെയാണ് മീൻ കിട്ടുക?',
  },
  {
    code: 'hi',
    nativeLabel: 'हिन्दी',
    englishLabel: 'Hindi',
    speechLocale: 'hi-IN',
    defaultQuery: 'क्या कल मछली पकड़ने जाना सुरक्षित है और मुझे कहाँ जाना चाहिए?',
  },
  {
    code: 'en',
    nativeLabel: 'English',
    englishLabel: 'English',
    speechLocale: 'en-IN',
    defaultQuery: 'Is it safe to go out tomorrow, and where should I fish?',
  },
];

export interface BoatProfile {
  name: string;
  boatClass: 'motorized_fiberglass' | 'mechanized_trawler';
  cruiseSpeedKmh: number;
  fuelBurnLitersPerHour: number;
  dieselPriceInrPerLiter: number;
  currentGps: {
    lat: number;
    lon: number;
    label: string;
  };
}

export interface PFZZone {
  id: string;
  name: string;
  landmark: string;
  lat: number;
  lon: number;
  depthMeters: number;
  likelySpecies: string[];
  advisoryValidUntil: string;
}

export interface OceanState {
  waveHeightMeters: number;
  swellMeters: number;
  windSpeedKmh: number;
  windDirection: string;
  currentKnots: number;
  visibilityKm: number;
  forecastWindow: string;
  sstC?: number;
}

export interface CycloneAlert {
  active: boolean;
  severity: 'NONE' | 'WATCH' | 'WARNING';
  title: string;
  bulletin: string;
}

export interface CoastalScenario {
  id: 'vizag-go' | 'kakinada-caution' | 'machilipatnam-stay';
  shortLabel: string;
  harbor: string;
  district: string;
  expectedVerdict: SafetyVerdict;
  incoisBulletinId: string;
  issuedAt: string;
  boat: BoatProfile;
  oceanState: OceanState;
  cycloneAlert: CycloneAlert;
  pfzZones: PFZZone[];
}

export const AP_COASTAL_SCENARIOS: CoastalScenario[] = [
  {
    id: 'vizag-go',
    shortLabel: 'Visakhapatnam',
    harbor: 'Visakhapatnam Fishing Harbour',
    district: 'Visakhapatnam, AP',
    expectedVerdict: 'GO',
    incoisBulletinId: 'INCOIS-PFZ-AP-N-1227',
    issuedAt: '27 Dec 2026, 05:30 IST',
    boat: {
      name: 'Sri Kanaka Durga (8.5m FRP)',
      boatClass: 'motorized_fiberglass',
      cruiseSpeedKmh: 16,
      fuelBurnLitersPerHour: 7.5,
      dieselPriceInrPerLiter: 104.11,
      currentGps: {
        lat: 17.6974,
        lon: 83.3016,
        label: 'Visakhapatnam Harbour Jetty',
      },
    },
    oceanState: {
      waveHeightMeters: 0.9,
      swellMeters: 0.6,
      windSpeedKmh: 12,
      windDirection: 'ENE',
      currentKnots: 0.8,
      visibilityKm: 12,
      forecastWindow: 'Tomorrow 04:00 – 16:00 IST',
      sstC: 28.4,
    },
    cycloneAlert: {
      active: false,
      severity: 'NONE',
      title: 'No cyclone or rough-sea warning',
      bulletin: 'Fair weather along North Andhra coast. Normal sea conditions expected.',
    },
    pfzZones: [
      {
        id: 'pfz-vsk-1',
        name: 'Bheemili Offshore Shelf',
        landmark: 'NE of Dolphin Nose',
        lat: 17.8521,
        lon: 83.5248,
        depthMeters: 42,
        likelySpecies: ['Mackerel (Bangada)', 'Sardine', 'Seer Fish'],
        advisoryValidUntil: '28 Dec 2026, 20:00 IST',
      },
      {
        id: 'pfz-vsk-2',
        name: 'Pudimadaka Deep Line',
        landmark: 'SE of Pudimadaka',
        lat: 17.3912,
        lon: 83.2411,
        depthMeters: 68,
        likelySpecies: ['Tuna', 'Kingfish'],
        advisoryValidUntil: '28 Dec 2026, 20:00 IST',
      },
    ],
  },
  {
    id: 'kakinada-caution',
    shortLabel: 'Kakinada',
    harbor: 'Kakinada Fishing Harbour',
    district: 'Kakinada, AP',
    expectedVerdict: 'CAUTION',
    incoisBulletinId: 'INCOIS-PFZ-AP-C-1227',
    issuedAt: '27 Dec 2026, 05:30 IST',
    boat: {
      name: 'Annapurna Craft (9m FRP)',
      boatClass: 'motorized_fiberglass',
      cruiseSpeedKmh: 15,
      fuelBurnLitersPerHour: 8.0,
      dieselPriceInrPerLiter: 104.11,
      currentGps: {
        lat: 16.9333,
        lon: 82.2564,
        label: 'Kakinada Bay Channel',
      },
    },
    oceanState: {
      waveHeightMeters: 2.1,
      swellMeters: 1.5,
      windSpeedKmh: 28,
      windDirection: 'NE',
      currentKnots: 1.6,
      visibilityKm: 6,
      forecastWindow: 'Tomorrow 04:00 – 16:00 IST',
      sstC: 29.1,
    },
    cycloneAlert: {
      active: false,
      severity: 'WATCH',
      title: 'Rough-sea & squall watch',
      bulletin: 'Fresh NE winds of 25–32 km/h expected after 11:00 IST. Small craft should stay near coast and return early.',
    },
    pfzZones: [
      {
        id: 'pfz-kak-1',
        name: 'Hope Island Outer Bank',
        landmark: 'E of Hope Island Tip',
        lat: 16.9718,
        lon: 82.4632,
        depthMeters: 28,
        likelySpecies: ['Ribbon Fish', 'White Pomfret', 'Prawns'],
        advisoryValidUntil: '28 Dec 2026, 18:00 IST',
      },
      {
        id: 'pfz-kak-2',
        name: 'Yanam Delta Drop',
        landmark: 'SE of Godavari Mouth',
        lat: 16.6425,
        lon: 82.4912,
        depthMeters: 54,
        likelySpecies: ['Seer Fish', 'Croaker'],
        advisoryValidUntil: '28 Dec 2026, 18:00 IST',
      },
    ],
  },
  {
    id: 'machilipatnam-stay',
    shortLabel: 'Machilipatnam',
    harbor: 'Gilakaladindi Fishing Harbour',
    district: 'Krishna, AP',
    expectedVerdict: 'STAY',
    incoisBulletinId: 'INCOIS-WARN-AP-S-1227',
    issuedAt: '27 Dec 2026, 06:00 IST',
    boat: {
      name: 'Matsya Jyothi (8m Motorized)',
      boatClass: 'motorized_fiberglass',
      cruiseSpeedKmh: 15,
      fuelBurnLitersPerHour: 7.5,
      dieselPriceInrPerLiter: 104.11,
      currentGps: {
        lat: 16.1436,
        lon: 81.1695,
        label: 'Gilakaladindi Harbour',
      },
    },
    oceanState: {
      waveHeightMeters: 3.8,
      swellMeters: 2.7,
      windSpeedKmh: 62,
      windDirection: 'ENE',
      currentKnots: 2.9,
      visibilityKm: 2,
      forecastWindow: 'Tomorrow 00:00 – 23:59 IST',
      sstC: 29.8,
    },
    cycloneAlert: {
      active: true,
      severity: 'WARNING',
      title: 'Bay of Bengal Deep Depression Warning',
      bulletin: 'Fishermen strictly advised NOT to venture into the sea for the next 36 hours. High surf (3.5–4.2 m) and gale winds near Krishna–Guntur coast.',
    },
    pfzZones: [
      {
        id: 'pfz-mtm-1',
        name: 'Nizampatnam Edge (Suspended)',
        landmark: 'SSE of Gilakaladindi',
        lat: 15.8621,
        lon: 81.3219,
        depthMeters: 36,
        likelySpecies: ['Advisory suspended due to storm'],
        advisoryValidUntil: 'Suspended until further notice',
      },
    ],
  },
];

export interface ComputedPFZMetrics {
  zone: PFZZone;
  distanceKm: number;
  distanceNm: number;
  bearingDegrees: number;
  compassDirection: string;
}

export interface FuelEstimate {
  roundTripKm: number;
  liters: number;
  estimatedCostInr: number;
  seaStateFactor: number;
  estimatedRoundTripHours: number;
}

export interface AdvisoryResponse {
  verdict: SafetyVerdict;
  language: LanguageCode;
  scenarioId: CoastalScenario['id'];
  harbor: string;
  district: string;
  issuedAt: string;
  incoisBulletinId: string;
  query: string;
  nearestPfz: ComputedPFZMetrics;
  fuel: FuelEstimate;
  oceanState: OceanState;
  cycloneAlert: CycloneAlert;
  summarySpoken: string;
  safetyReason: string;
  zoneTip: string;
  cautionNote: string;
  dataSource?: AdvisoryDataSource;
  fuelLabelType?: FuelLabelType;
}

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function calculateBearing(lat1: number, lon1: number, lat2: number, lon2: number): {
  degrees: number;
  compass: string;
} {
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const lambda1 = (lon1 * Math.PI) / 180;
  const lambda2 = (lon2 * Math.PI) / 180;

  const y = Math.sin(lambda2 - lambda1) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(lambda2 - lambda1);

  const degrees = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
  const compass = COMPASS_POINTS[Math.round(degrees / 45) % 8];
  return { degrees, compass };
}

export function getNearestPfz(scenario: CoastalScenario): ComputedPFZMetrics {
  const { lat, lon } = scenario.boat.currentGps;
  const computed = scenario.pfzZones.map((zone) => {
    const distanceKm = calculateDistanceKm(lat, lon, zone.lat, zone.lon);
    const distanceNm = Math.round((distanceKm / 1.852) * 10) / 10;
    const bearing = calculateBearing(lat, lon, zone.lat, zone.lon);
    return {
      zone,
      distanceKm,
      distanceNm,
      bearingDegrees: bearing.degrees,
      compassDirection: bearing.compass,
    };
  });

  computed.sort((a, b) => a.distanceKm - b.distanceKm);
  return computed[0];
}

export function estimateFuel(distanceKm: number, waveHeightMeters: number, boat: BoatProfile): FuelEstimate {
  const roundTripKm = Math.round(distanceKm * 2 * 10) / 10;
  const seaStateFactor = waveHeightMeters >= 3.0 ? 1.45 : waveHeightMeters >= 1.8 ? 1.2 : 1.0;
  const effectiveHours = (roundTripKm / boat.cruiseSpeedKmh) * seaStateFactor;
  // Reserve 15% buffer for maneuvering around fishing grounds
  const liters = Math.round(effectiveHours * boat.fuelBurnLitersPerHour * 1.15 * 10) / 10;
  const estimatedCostInr = Math.round(liters * boat.dieselPriceInrPerLiter);

  return {
    roundTripKm,
    liters,
    estimatedCostInr,
    seaStateFactor,
    estimatedRoundTripHours: Math.round(effectiveHours * 10) / 10,
  };
}

export function evaluateSafety(ocean: OceanState, cyclone: CycloneAlert): SafetyVerdict {
  if (cyclone.active || cyclone.severity === 'WARNING' || ocean.waveHeightMeters >= 3.0 || ocean.windSpeedKmh >= 45) {
    return 'STAY';
  }
  if (cyclone.severity === 'WATCH' || ocean.waveHeightMeters >= 1.8 || ocean.windSpeedKmh >= 24) {
    return 'CAUTION';
  }
  return 'GO';
}

export interface CatchAnalysisResponse {
  language: LanguageCode;
  speciesCommon: string;
  speciesLocal: string;
  qualityGrade: 'A' | 'B' | 'C';
  gradeReason: string;
  marketGuidance: string;
  estimatedPricePerKgInr: string;
}

// Simulated offshore maritime boundary / restricted corridor along the Andhra Pradesh coast
// Pairs are [lat, lon] running north to south (~36-45 km offshore of the three pilot harbors).
export const AP_MARITIME_BOUNDARY: [number, number][] = [
  [18.18, 84.18],
  [17.85, 83.86],
  [17.52, 83.62],
  [17.15, 83.02],
  [16.82, 82.68],
  [16.42, 82.34],
  [16.05, 81.62],
  [15.65, 81.46],
];

// Shaded polygon east of the boundary line for clear visual warning
export const AP_RESTRICTED_POLYGON: [number, number][] = [
  ...AP_MARITIME_BOUNDARY,
  [15.65, 82.75],
  [18.18, 85.15],
];

export interface BoundaryCheckResult {
  status: 'SAFE' | 'APPROACHING' | 'CROSSED';
  boundaryLonAtLat: number;
  distanceKm: number;
  distanceNm: number;
}

/**
 * Interpolates the offshore boundary longitude at a given latitude
 * and computes approximate horizontal distance from the boat to the line.
 */
export function checkBoundaryStatus(lat: number, lon: number): BoundaryCheckResult {
  let boundaryLon = AP_MARITIME_BOUNDARY[AP_MARITIME_BOUNDARY.length - 1][1];

  if (lat >= AP_MARITIME_BOUNDARY[0][0]) {
    boundaryLon = AP_MARITIME_BOUNDARY[0][1];
  } else {
    for (let i = 0; i < AP_MARITIME_BOUNDARY.length - 1; i++) {
      const [latA, lonA] = AP_MARITIME_BOUNDARY[i];
      const [latB, lonB] = AP_MARITIME_BOUNDARY[i + 1];
      if (lat <= latA && lat >= latB) {
        const t = (latA - lat) / (latA - latB || 1);
        boundaryLon = lonA + t * (lonB - lonA);
        break;
      }
    }
  }

  const rawDistKm = calculateDistanceKm(lat, lon, lat, boundaryLon);
  const crossed = lon > boundaryLon;
  const distanceKm = Math.round(rawDistKm * 10) / 10;
  const distanceNm = Math.round((distanceKm / 1.852) * 10) / 10;

  let status: BoundaryCheckResult['status'] = 'SAFE';
  if (crossed) {
    status = 'CROSSED';
  } else if (distanceKm <= 6) {
    status = 'APPROACHING';
  }

  return {
    status,
    boundaryLonAtLat: Math.round(boundaryLon * 10000) / 10000,
    distanceKm,
    distanceNm,
  };
}

