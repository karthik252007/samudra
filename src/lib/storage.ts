import type {
  AdvisoryResponse,
  CatchAnalysisResponse,
  CoastalScenario,
  LanguageCode,
  SafetyVerdict,
} from '../data/apCoastalData.ts';

const ADVISORY_CACHE_KEY = 'samudra_saathi_cached_advisories_v1';
const TRIP_LOG_KEY = 'samudra_saathi_trip_log_v1';

interface CachedAdvisoriesStore {
  byKey: Record<string, AdvisoryResponse>;
  last?: AdvisoryResponse;
}

export function saveCachedAdvisory(advisory: AdvisoryResponse): void {
  try {
    const store = readAdvisoryStore();
    const key = `${advisory.scenarioId}:${advisory.language}`;
    store.byKey[key] = advisory;
    store.byKey[`${advisory.scenarioId}:latest`] = advisory;
    store.last = advisory;
    localStorage.setItem(ADVISORY_CACHE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully
  }
}

function readAdvisoryStore(): CachedAdvisoriesStore {
  try {
    const raw = localStorage.getItem(ADVISORY_CACHE_KEY);
    if (!raw) return { byKey: {} };
    const parsed = JSON.parse(raw) as CachedAdvisoriesStore;
    if (parsed && typeof parsed === 'object' && parsed.byKey) {
      return parsed;
    }
  } catch {
    // Fallback to empty cache
  }
  return { byKey: {} };
}

export function getCachedAdvisory(
  scenarioId: CoastalScenario['id'],
  language: LanguageCode
): { advisory: AdvisoryResponse | null; exactMatch: boolean } {
  const store = readAdvisoryStore();
  const exact = store.byKey[`${scenarioId}:${language}`];
  if (exact) return { advisory: exact, exactMatch: true };
  const scenarioMatch = store.byKey[`${scenarioId}:latest`];
  if (scenarioMatch) return { advisory: scenarioMatch, exactMatch: false };
  if (store.last) return { advisory: store.last, exactMatch: false };
  return { advisory: null, exactMatch: false };
}

export function hasAnyCachedAdvisory(): boolean {
  const store = readAdvisoryStore();
  return Boolean(store.last);
}

export type TripLogEntry =
  | {
      id: string;
      kind: 'advisory';
      savedAt: string;
      scenarioId: CoastalScenario['id'];
      harbor: string;
      verdict: SafetyVerdict;
      fuelLiters: number;
      fuelCostInr: number;
      distanceKm: number;
      zoneName: string;
    }
  | {
      id: string;
      kind: 'catch';
      savedAt: string;
      scenarioId?: CoastalScenario['id'];
      harbor: string;
      speciesCommon: string;
      speciesLocal: string;
      qualityGrade: 'A' | 'B' | 'C';
      estimatedPricePerKgInr: string;
    };

export function loadTripLog(): TripLogEntry[] {
  try {
    const raw = localStorage.getItem(TRIP_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TripLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveTripLog(entries: TripLogEntry[]): void {
  try {
    localStorage.setItem(TRIP_LOG_KEY, JSON.stringify(entries.slice(0, 100)));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function makeAdvisoryLogEntry(advisory: AdvisoryResponse): TripLogEntry {
  return {
    id: `adv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'advisory',
    savedAt: new Date().toISOString(),
    scenarioId: advisory.scenarioId,
    harbor: advisory.harbor,
    verdict: advisory.verdict,
    fuelLiters: advisory.fuel.liters,
    fuelCostInr: advisory.fuel.estimatedCostInr,
    distanceKm: advisory.nearestPfz.distanceKm,
    zoneName: advisory.nearestPfz.zone.name,
  };
}

export function makeCatchLogEntry(
  analysis: CatchAnalysisResponse,
  harbor: string,
  scenarioId?: CoastalScenario['id']
): TripLogEntry {
  return {
    id: `catch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'catch',
    savedAt: new Date().toISOString(),
    scenarioId,
    harbor,
    speciesCommon: analysis.speciesCommon,
    speciesLocal: analysis.speciesLocal,
    qualityGrade: analysis.qualityGrade,
    estimatedPricePerKgInr: analysis.estimatedPricePerKgInr,
  };
}
