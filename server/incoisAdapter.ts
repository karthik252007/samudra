import {
  AP_COASTAL_SCENARIOS,
  calculateBearing,
  calculateDistanceKm,
  estimateFuel,
  evaluateSafety,
  getFuelLabelType,
  getNearestPfz,
  type AdvisoryDataSource,
  type CoastalScenario,
  type CycloneAlert,
  type FuelLabelType,
  type LanguageCode,
  type SafetyVerdict,
} from '../src/data/apCoastalData.ts';

export const COMPASS_16_POINTS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

export type CompassDirection16 = (typeof COMPASS_16_POINTS)[number];

const VALID_VERDICTS = new Set<string>(['GO', 'CAUTION', 'STAY']);
const VALID_DIRECTIONS = new Set<string>(COMPASS_16_POINTS);
const VALID_LANGUAGES = new Set<string>(['en', 'te', 'ta', 'ml', 'hi']);
const VALID_DATA_SOURCES = new Set<string>(['live', 'cached', 'mock']);
const VALID_FUEL_LABELS = new Set<string>(['fuelEstimate', 'fuelSaved']);

const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export interface AdvisoryContract {
  verdict: SafetyVerdict;
  harbor: string;
  validWindow: string;
  zone: {
    name: string;
    lat: number;
    lon: number;
    bearingDeg: number;
    direction: CompassDirection16;
    distanceKm: number;
    distanceNm: number;
    species: string[];
  };
  oceanState: {
    waveHeightM: number;
    windSpeedMs: number;
    swellHeightM: number;
    sstC: number;
  };
  fuel: {
    liters: number;
    costInr: number;
    ratePerLiterInr: number;
    labelType: FuelLabelType;
  };
  summary: string;
  language: LanguageCode;
  dataSource: AdvisoryDataSource;
  generatedAt: string;
}

export interface IncoisPfzRecord {
  applicable_date?: string;
  applicableDate?: string;
  landing_id?: string;
  landingId?: string;
  landing_centre?: string;
  harbor?: string;
  zone_name?: string;
  name?: string;
  latitude?: number | string;
  lat?: number | string;
  longitude?: number | string;
  lon?: number | string;
  lng?: number | string;
  direction?: string;
  compass_direction?: string;
  bearing_deg?: number | string;
  bearing?: number | string;
  bearingDeg?: number | string;
  distance_km?: number | string;
  distanceKm?: number | string;
  species?: string[] | string;
  likely_species?: string[] | string;
  depth_m?: number | string;
  depthMeters?: number | string;
}

export interface IncoisOsfRecord {
  significant_wave_height_m?: number | string;
  swh?: number | string;
  waveHeightM?: number | string;
  wind_speed_ms?: number | string;
  windSpeedMs?: number | string;
  wind_speed_kmh?: number | string;
  windSpeedKmh?: number | string;
  swell_height_m?: number | string;
  swellHeightM?: number | string;
  swell?: number | string;
  sst_c?: number | string;
  sstC?: number | string;
  sea_surface_temp_c?: number | string;
  cyclone_alert?: Partial<CycloneAlert> | boolean;
  cycloneAlert?: Partial<CycloneAlert> | boolean;
  valid_window?: string;
  validWindow?: string;
}

export interface IncoisFeedPayload {
  pfz: IncoisPfzRecord | IncoisPfzRecord[];
  osf: IncoisOsfRecord;
  harbor?: string;
  validWindow?: string;
}

export interface IncoisAdapterOptions {
  feedUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  language?: LanguageCode;
  summaryOverride?: string;
  now?: () => Date;
  useCacheOnError?: boolean;
}

export interface IncoisAdapter {
  fetchAdvisory(
    scenarioId: CoastalScenario['id'],
    options?: IncoisAdapterOptions
  ): Promise<AdvisoryContract>;
  clearCache(): void;
}

const SCENARIO_LANDING_ALIASES: Record<CoastalScenario['id'], string[]> = {
  'vizag-go': ['vizag-go', 'ap-vsk-01', 'vsk', 'visakhapatnam', 'vizag'],
  'kakinada-caution': ['kakinada-caution', 'ap-kak-01', 'kak', 'kakinada'],
  'machilipatnam-stay': [
    'machilipatnam-stay',
    'ap-mtm-01',
    'mtm',
    'machilipatnam',
    'gilakaladindi',
  ],
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function parseFiniteNumber(value: unknown, fieldName: string): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  throw new Error(`Invalid or missing numeric field: ${fieldName}`);
}

function parseOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeDirection(raw: string | undefined, bearingDeg: number): CompassDirection16 {
  if (raw) {
    const cleaned = raw.trim().toUpperCase();
    if (VALID_DIRECTIONS.has(cleaned)) {
      return cleaned as CompassDirection16;
    }
  }
  const idx = Math.round(((bearingDeg % 360) + 360) % 360 / 22.5) % 16;
  return COMPASS_16_POINTS[idx];
}

function parseSpeciesList(raw: string[] | string | undefined, fallback: string[]): string[] {
  if (Array.isArray(raw)) {
    const cleaned = raw.map((item) => String(item).trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : fallback;
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const cleaned = raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned : fallback;
  }
  return fallback;
}

function selectPfzRecord(
  pfzInput: IncoisPfzRecord | IncoisPfzRecord[],
  scenario: CoastalScenario
): IncoisPfzRecord {
  if (!Array.isArray(pfzInput)) {
    if (!pfzInput || typeof pfzInput !== 'object') {
      throw new Error('INCOIS PFZ record is missing or invalid.');
    }
    return pfzInput;
  }

  if (pfzInput.length === 0) {
    throw new Error('INCOIS PFZ record list is empty.');
  }

  const aliases = new Set(SCENARIO_LANDING_ALIASES[scenario.id]);
  const byId = pfzInput.find((rec) => {
    const id = (rec.landing_id ?? rec.landingId ?? '').trim().toLowerCase();
    return id !== '' && aliases.has(id);
  });
  if (byId) {
    return byId;
  }

  // Fallback to the nearest valid PFZ record relative to boat GPS
  let closest: IncoisPfzRecord | null = null;
  let closestDist = Number.POSITIVE_INFINITY;
  for (const rec of pfzInput) {
    const lat = parseOptionalNumber(rec.latitude ?? rec.lat);
    const lon = parseOptionalNumber(rec.longitude ?? rec.lon ?? rec.lng);
    if (lat === undefined || lon === undefined) continue;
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

function normalizeCycloneAlert(
  raw: IncoisOsfRecord['cyclone_alert'] | IncoisOsfRecord['cycloneAlert'],
  fallback: CycloneAlert
): CycloneAlert {
  if (typeof raw === 'boolean') {
    return raw
      ? {
          active: true,
          severity: 'WARNING',
          title: fallback.title,
          bulletin: fallback.bulletin,
        }
      : {
          active: false,
          severity: 'NONE',
          title: 'No cyclone or rough-sea warning',
          bulletin: 'Normal sea conditions expected.',
        };
  }
  if (raw && typeof raw === 'object') {
    const severity =
      raw.severity === 'NONE' || raw.severity === 'WATCH' || raw.severity === 'WARNING'
        ? raw.severity
        : fallback.severity;
    return {
      active: typeof raw.active === 'boolean' ? raw.active : severity === 'WARNING',
      severity,
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : fallback.title,
      bulletin:
        typeof raw.bulletin === 'string' && raw.bulletin.trim()
          ? raw.bulletin.trim()
          : fallback.bulletin,
    };
  }
  return fallback;
}

function buildDefaultSummary(
  verdict: SafetyVerdict,
  harbor: string,
  zoneName: string,
  direction: CompassDirection16,
  distanceKm: number,
  fuelLiters: number,
  fuelCostInr: number
): string {
  if (verdict === 'STAY') {
    return `Stay ashore at ${harbor}. Rough sea conditions suspended ${zoneName}; estimated fuel saved is ${fuelLiters.toFixed(1)} L (₹${fuelCostInr}).`;
  }
  if (verdict === 'CAUTION') {
    return `Go with caution from ${harbor} toward ${zoneName} (${direction}, ${distanceKm.toFixed(1)} km). Estimated round-trip fuel is ${fuelLiters.toFixed(1)} L (₹${fuelCostInr}).`;
  }
  return `Safe to go from ${harbor}. Head ${direction} ${distanceKm.toFixed(1)} km to ${zoneName}; estimated round-trip fuel is ${fuelLiters.toFixed(1)} L (₹${fuelCostInr}).`;
}

export function normalizeIncoisData(
  feed: IncoisFeedPayload,
  baseScenario: CoastalScenario,
  options: {
    language?: LanguageCode;
    dataSource?: AdvisoryDataSource;
    summary?: string;
    now?: Date;
  } = {}
): AdvisoryContract {
  if (!feed || typeof feed !== 'object' || !feed.osf || typeof feed.osf !== 'object') {
    throw new Error('INCOIS payload must contain both pfz and osf objects.');
  }

  const pfz = selectPfzRecord(feed.pfz, baseScenario);
  const osf = feed.osf;

  const lat = parseFiniteNumber(pfz.latitude ?? pfz.lat, 'pfz.latitude');
  const lon = parseFiniteNumber(pfz.longitude ?? pfz.lon ?? pfz.lng, 'pfz.longitude');
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new Error('INCOIS PFZ coordinates are out of range.');
  }

  const waveHeightM = round1(
    parseFiniteNumber(
      osf.significant_wave_height_m ?? osf.swh ?? osf.waveHeightM,
      'osf.significant_wave_height_m'
    )
  );
  const swellHeightM = round1(
    parseFiniteNumber(
      osf.swell_height_m ?? osf.swellHeightM ?? osf.swell,
      'osf.swell_height_m'
    )
  );
  const sstC = round1(
    parseFiniteNumber(
      osf.sst_c ?? osf.sstC ?? osf.sea_surface_temp_c,
      'osf.sst_c'
    )
  );

  const windMsOpt = parseOptionalNumber(osf.wind_speed_ms ?? osf.windSpeedMs);
  const windKmhOpt = parseOptionalNumber(osf.wind_speed_kmh ?? osf.windSpeedKmh);
  if (windMsOpt === undefined && windKmhOpt === undefined) {
    throw new Error('Invalid or missing numeric field: osf.wind_speed_ms');
  }
  const windSpeedMs = round1(windMsOpt !== undefined ? windMsOpt : (windKmhOpt as number) / 3.6);
  const windSpeedKmh = windKmhOpt !== undefined ? windKmhOpt : windSpeedMs * 3.6;

  const computedDistanceKm = calculateDistanceKm(
    baseScenario.boat.currentGps.lat,
    baseScenario.boat.currentGps.lon,
    lat,
    lon
  );
  const rawDistanceKm = parseOptionalNumber(pfz.distance_km ?? pfz.distanceKm);
  const distanceKm = round1(rawDistanceKm !== undefined && rawDistanceKm >= 0 ? rawDistanceKm : computedDistanceKm);
  const distanceNm = round1(distanceKm / 1.852);

  const computedBearing = calculateBearing(
    baseScenario.boat.currentGps.lat,
    baseScenario.boat.currentGps.lon,
    lat,
    lon
  );
  const rawBearing = parseOptionalNumber(pfz.bearing_deg ?? pfz.bearing ?? pfz.bearingDeg);
  const bearingDeg =
    rawBearing !== undefined && rawBearing >= 0 && rawBearing <= 360
      ? Math.round(rawBearing)
      : computedBearing.degrees;
  const direction = normalizeDirection(pfz.direction ?? pfz.compass_direction, bearingDeg);

  const fallbackZone = baseScenario.pfzZones[0];
  const harbor =
    (feed.harbor ?? pfz.landing_centre ?? pfz.harbor ?? baseScenario.harbor).trim() ||
    baseScenario.harbor;
  const zoneName =
    (pfz.zone_name ?? pfz.name ?? fallbackZone.name).trim() || fallbackZone.name;
  const validWindow =
    (
      feed.validWindow ??
      osf.valid_window ??
      osf.validWindow ??
      pfz.applicable_date ??
      pfz.applicableDate ??
      baseScenario.oceanState.forecastWindow
    ).trim() || baseScenario.oceanState.forecastWindow;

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
      sstC,
    },
    cycloneAlert
  );

  const fuelEstimate = estimateFuel(distanceKm, waveHeightM, baseScenario.boat);
  const labelType = getFuelLabelType(verdict);
  const species = parseSpeciesList(pfz.species ?? pfz.likely_species, fallbackZone.likelySpecies);

  const language: LanguageCode = options.language ?? 'en';
  const dataSource: AdvisoryDataSource = options.dataSource ?? 'live';
  const generatedAt = (options.now ?? new Date()).toISOString();
  const summary =
    options.summary?.trim() ||
    buildDefaultSummary(
      verdict,
      harbor,
      zoneName,
      direction,
      distanceKm,
      fuelEstimate.liters,
      fuelEstimate.estimatedCostInr
    );

  const contract: AdvisoryContract = {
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
      species,
    },
    oceanState: {
      waveHeightM,
      windSpeedMs,
      swellHeightM,
      sstC,
    },
    fuel: {
      liters: fuelEstimate.liters,
      costInr: fuelEstimate.estimatedCostInr,
      ratePerLiterInr: baseScenario.boat.dieselPriceInrPerLiter,
      labelType,
    },
    summary,
    language,
    dataSource,
    generatedAt,
  };

  const validation = validateAdvisoryContract(contract);
  if (!validation.valid) {
    throw new Error(`Normalized advisory failed contract validation: ${validation.errors.join('; ')}`);
  }

  return contract;
}

export function buildMockAdvisoryContract(
  scenario: CoastalScenario,
  options: {
    language?: LanguageCode;
    dataSource?: AdvisoryDataSource;
    summary?: string;
    now?: Date;
  } = {}
): AdvisoryContract {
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
  const summary =
    options.summary?.trim() ||
    buildDefaultSummary(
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
      species: [...nearest.zone.likelySpecies],
    },
    oceanState: {
      waveHeightM: round1(scenario.oceanState.waveHeightMeters),
      windSpeedMs,
      swellHeightM: round1(scenario.oceanState.swellMeters),
      sstC,
    },
    fuel: {
      liters: fuelEstimate.liters,
      costInr: fuelEstimate.estimatedCostInr,
      ratePerLiterInr: scenario.boat.dieselPriceInrPerLiter,
      labelType,
    },
    summary,
    language: options.language ?? 'en',
    dataSource: options.dataSource ?? 'mock',
    generatedAt: (options.now ?? new Date()).toISOString(),
  };
}

function assertExactKeys(
  obj: Record<string, unknown>,
  expectedKeys: readonly string[],
  prefix: string,
  errors: string[]
): void {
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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function validateAdvisoryContract(value: unknown): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { valid: false, errors: ['Root value must be a JSON object.'] };
  }

  const root = value as Record<string, unknown>;
  assertExactKeys(
    root,
    [
      'verdict',
      'harbor',
      'validWindow',
      'zone',
      'oceanState',
      'fuel',
      'summary',
      'language',
      'dataSource',
      'generatedAt',
    ],
    '',
    errors
  );

  if (typeof root.verdict !== 'string' || !VALID_VERDICTS.has(root.verdict)) {
    errors.push('verdict must be one of GO, CAUTION, STAY');
  }
  if (!isNonEmptyString(root.harbor)) {
    errors.push('harbor must be a non-empty string');
  }
  if (!isNonEmptyString(root.validWindow)) {
    errors.push('validWindow must be a non-empty string');
  }
  if (!isNonEmptyString(root.summary)) {
    errors.push('summary must be a non-empty string');
  }
  if (typeof root.language !== 'string' || !VALID_LANGUAGES.has(root.language)) {
    errors.push('language must be one of en, te, ta, ml, hi');
  }
  if (typeof root.dataSource !== 'string' || !VALID_DATA_SOURCES.has(root.dataSource)) {
    errors.push('dataSource must be one of live, cached, mock');
  }
  if (
    !isNonEmptyString(root.generatedAt) ||
    !ISO_DATETIME_RE.test(root.generatedAt) ||
    Number.isNaN(Date.parse(root.generatedAt))
  ) {
    errors.push('generatedAt must be a valid ISO 8601 date-time string');
  }

  if (!root.zone || typeof root.zone !== 'object' || Array.isArray(root.zone)) {
    errors.push('zone must be an object');
  } else {
    const zone = root.zone as Record<string, unknown>;
    assertExactKeys(
      zone,
      ['name', 'lat', 'lon', 'bearingDeg', 'direction', 'distanceKm', 'distanceNm', 'species'],
      'zone.',
      errors
    );
    if (!isNonEmptyString(zone.name)) errors.push('zone.name must be a non-empty string');
    if (!isFiniteNumber(zone.lat) || zone.lat < -90 || zone.lat > 90) {
      errors.push('zone.lat must be a number in [-90, 90]');
    }
    if (!isFiniteNumber(zone.lon) || zone.lon < -180 || zone.lon > 180) {
      errors.push('zone.lon must be a number in [-180, 180]');
    }
    if (!isFiniteNumber(zone.bearingDeg) || zone.bearingDeg < 0 || zone.bearingDeg > 360) {
      errors.push('zone.bearingDeg must be a number in [0, 360]');
    }
    if (typeof zone.direction !== 'string' || !VALID_DIRECTIONS.has(zone.direction)) {
      errors.push('zone.direction must be a valid 16-point compass direction');
    }
    if (!isFiniteNumber(zone.distanceKm) || zone.distanceKm < 0) {
      errors.push('zone.distanceKm must be a non-negative number');
    }
    if (!isFiniteNumber(zone.distanceNm) || zone.distanceNm < 0) {
      errors.push('zone.distanceNm must be a non-negative number');
    }
    if (!Array.isArray(zone.species) || !zone.species.every(isNonEmptyString)) {
      errors.push('zone.species must be an array of non-empty strings');
    }
  }

  if (!root.oceanState || typeof root.oceanState !== 'object' || Array.isArray(root.oceanState)) {
    errors.push('oceanState must be an object');
  } else {
    const ocean = root.oceanState as Record<string, unknown>;
    assertExactKeys(
      ocean,
      ['waveHeightM', 'windSpeedMs', 'swellHeightM', 'sstC'],
      'oceanState.',
      errors
    );
    if (!isFiniteNumber(ocean.waveHeightM) || ocean.waveHeightM < 0) {
      errors.push('oceanState.waveHeightM must be a non-negative number');
    }
    if (!isFiniteNumber(ocean.windSpeedMs) || ocean.windSpeedMs < 0) {
      errors.push('oceanState.windSpeedMs must be a non-negative number');
    }
    if (!isFiniteNumber(ocean.swellHeightM) || ocean.swellHeightM < 0) {
      errors.push('oceanState.swellHeightM must be a non-negative number');
    }
    if (!isFiniteNumber(ocean.sstC) || ocean.sstC < -5 || ocean.sstC > 45) {
      errors.push('oceanState.sstC must be a number in [-5, 45]');
    }
  }

  if (!root.fuel || typeof root.fuel !== 'object' || Array.isArray(root.fuel)) {
    errors.push('fuel must be an object');
  } else {
    const fuel = root.fuel as Record<string, unknown>;
    assertExactKeys(
      fuel,
      ['liters', 'costInr', 'ratePerLiterInr', 'labelType'],
      'fuel.',
      errors
    );
    if (!isFiniteNumber(fuel.liters) || fuel.liters < 0) {
      errors.push('fuel.liters must be a non-negative number');
    }
    if (!isFiniteNumber(fuel.costInr) || fuel.costInr < 0) {
      errors.push('fuel.costInr must be a non-negative number');
    }
    if (!isFiniteNumber(fuel.ratePerLiterInr) || fuel.ratePerLiterInr < 0) {
      errors.push('fuel.ratePerLiterInr must be a non-negative number');
    }
    if (typeof fuel.labelType !== 'string' || !VALID_FUEL_LABELS.has(fuel.labelType)) {
      errors.push('fuel.labelType must be fuelEstimate or fuelSaved');
    }
  }

  return { valid: errors.length === 0, errors };
}

export function createIncoisAdapter(
  defaults: Pick<IncoisAdapterOptions, 'feedUrl' | 'timeoutMs' | 'fetchImpl'> = {}
): IncoisAdapter {
  const cache = new Map<CoastalScenario['id'], AdvisoryContract>();

  return {
    async fetchAdvisory(
      scenarioId: CoastalScenario['id'],
      options: IncoisAdapterOptions = {}
    ): Promise<AdvisoryContract> {
      const scenario =
        AP_COASTAL_SCENARIOS.find((s) => s.id === scenarioId) ?? AP_COASTAL_SCENARIOS[0];
      const language: LanguageCode = options.language ?? 'en';
      const now = options.now ?? (() => new Date());
      const feedUrl = (
        options.feedUrl ??
        defaults.feedUrl ??
        process.env.INCOIS_FEED_URL ??
        ''
      ).trim();

      if (!feedUrl) {
        return buildMockAdvisoryContract(scenario, {
          language,
          dataSource: 'mock',
          summary: options.summaryOverride,
          now: now(),
        });
      }

      const timeoutMs = options.timeoutMs ?? defaults.timeoutMs ?? 4000;
      const fetchFn = options.fetchImpl ?? defaults.fetchImpl ?? globalThis.fetch;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetchFn(feedUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`INCOIS feed returned HTTP ${res.status}`);
        }

        const rawPayload = (await res.json()) as IncoisFeedPayload;
        const normalized = normalizeIncoisData(rawPayload, scenario, {
          language,
          dataSource: 'live',
          summary: options.summaryOverride,
          now: now(),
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
            dataSource: 'cached',
          };
        }

        return buildMockAdvisoryContract(scenario, {
          language,
          dataSource: 'mock',
          summary: options.summaryOverride,
          now: now(),
        });
      } finally {
        clearTimeout(timer);
      }
    },

    clearCache(): void {
      cache.clear();
    },
  };
}

export const defaultIncoisAdapter = createIncoisAdapter();
