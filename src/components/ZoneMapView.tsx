import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AlertTriangle, CheckCircle2, Navigation, OctagonX, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import {
  AP_COASTAL_SCENARIOS,
  AP_MARITIME_BOUNDARY,
  AP_RESTRICTED_POLYGON,
  checkBoundaryStatus,
  type CoastalScenario,
  type LanguageCode,
} from '../data/apCoastalData.ts';
import type { UIStrings } from '../lib/i18n.ts';

interface ZoneMapViewProps {
  activeScenario: CoastalScenario;
  onSelectScenario: (id: CoastalScenario['id']) => void;
  language: LanguageCode;
  speechLocale: string;
  labels: UIStrings;
  onSimulatedGpsChange?: (gps: { lat: number; lon: number }) => void;
}

const VERDICT_COLORS = {
  GO: { stroke: '#065F46', fill: '#10B981' },
  CAUTION: { stroke: '#92400E', fill: '#F59E0B' },
  STAY: { stroke: '#991B1B', fill: '#EF4444' },
} as const;

export function ZoneMapView({
  activeScenario,
  onSelectScenario,
  language,
  speechLocale,
  labels,
  onSimulatedGpsChange,
}: ZoneMapViewProps) {
  const [boatProgress, setBoatProgress] = useState<number>(18); // 0 = harbor, 100 = past boundary
  const [alarmMuted, setAlarmMuted] = useState<boolean>(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const boatMarkerRef = useRef<L.Marker | null>(null);
  const boundaryLineRef = useRef<L.Polyline | null>(null);
  const harborMarkersRef = useRef<Array<{ scenario: CoastalScenario; marker: L.CircleMarker }>>([]);
  const zoneCirclesRef = useRef<
    Array<{ scenario: CoastalScenario; zone: CoastalScenario['pfzZones'][number]; circle: L.Circle }>
  >([]);
  const prevStatusRef = useRef<'SAFE' | 'APPROACHING' | 'CROSSED'>('SAFE');
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Compute simulated boat position moving east-southeast from active harbor across boundary
  const simulatedPos = useMemo(() => {
    const startLat = activeScenario.boat.currentGps.lat;
    const startLon = activeScenario.boat.currentGps.lon;
    const targetInfo = checkBoundaryStatus(startLat, startLon);
    // At progress 75, boat crosses right onto the dashed maritime boundary line
    const spanLon = Math.max(0.28, (targetInfo.boundaryLonAtLat - startLon) / 0.75);
    const lon = startLon + (boatProgress / 100) * spanLon;
    // Slight natural offshore bearing drift
    const lat = startLat - (boatProgress / 100) * 0.04;
    return {
      lat: Math.round(lat * 10000) / 10000,
      lon: Math.round(lon * 10000) / 10000,
    };
  }, [activeScenario, boatProgress]);

  const boundaryStatus = useMemo(
    () => checkBoundaryStatus(simulatedPos.lat, simulatedPos.lon),
    [simulatedPos]
  );

  useEffect(() => {
    onSimulatedGpsChange?.(simulatedPos);
  }, [simulatedPos, onSimulatedGpsChange]);

  const playAlertAudio = useCallback(
    (status: 'APPROACHING' | 'CROSSED') => {
      if (alarmMuted || typeof window === 'undefined') return;

      // Subtle maritime beep tone via Web Audio API
      try {
        const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          if (!audioCtxRef.current) {
            audioCtxRef.current = new AudioCtor();
          }
          const ctx = audioCtxRef.current;
          if (ctx.state === 'suspended') {
            void ctx.resume();
          }
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = status === 'CROSSED' ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(status === 'CROSSED' ? 880 : 620, ctx.currentTime);
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.48);
        }
      } catch {
        // Ignore audio context autoplay errors
      }

      // Spoken warning in selected language
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const text =
          status === 'CROSSED'
            ? `${labels.boundaryCrossedTitle}. ${labels.boundaryCrossedMsg}`
            : `${labels.boundaryApproachingTitle}. ${labels.boundaryApproachingMsg}`;
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = speechLocale;
        utterance.rate = 0.96;
        const voices = window.speechSynthesis.getVoices();
        const matched = voices.find((v) => v.lang.toLowerCase().startsWith(language));
        if (matched) utterance.voice = matched;
        window.speechSynthesis.speak(utterance);
      }
    },
    [alarmMuted, labels, language, speechLocale]
  );

  // Trigger audio + speech automatically when crossing boundary threshold
  useEffect(() => {
    const prev = prevStatusRef.current;
    if (boundaryStatus.status !== prev) {
      if (boundaryStatus.status === 'CROSSED' || (boundaryStatus.status === 'APPROACHING' && prev === 'SAFE')) {
        playAlertAudio(boundaryStatus.status);
      } else if (boundaryStatus.status === 'SAFE' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      prevStatusRef.current = boundaryStatus.status;
    }
  }, [boundaryStatus.status, playAlertAudio]);

  // Clean up speech on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
      }
    };
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [16.95, 82.65],
      zoom: 7,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 14,
      minZoom: 5,
    }).addTo(map);

    // Restricted waters shaded polygon east of boundary
    L.polygon(AP_RESTRICTED_POLYGON, {
      color: '#991B1B',
      weight: 0,
      fillColor: '#DC2626',
      fillOpacity: 0.14,
      interactive: false,
    }).addTo(map);

    // Bold dashed maritime boundary line
    const boundaryLine = L.polyline(AP_MARITIME_BOUNDARY, {
      color: '#991B1B',
      weight: 4,
      dashArray: '10 8',
    })
      .bindTooltip(labels.legendBoundary, { sticky: true })
      .addTo(map);
    boundaryLineRef.current = boundaryLine;

    // Plot harbors and PFZ fishing zones color-coded by verdict
    const nextHarborMarkers: Array<{ scenario: CoastalScenario; marker: L.CircleMarker }> = [];
    const nextZoneCircles: Array<{
      scenario: CoastalScenario;
      zone: CoastalScenario['pfzZones'][number];
      circle: L.Circle;
    }> = [];

    AP_COASTAL_SCENARIOS.forEach((sc) => {
      const palette = VERDICT_COLORS[sc.expectedVerdict];

      // Harbor pin
      const harborMarker = L.circleMarker([sc.boat.currentGps.lat, sc.boat.currentGps.lon], {
        radius: 6,
        color: '#0F172A',
        weight: 2,
        fillColor: '#FFFFFF',
        fillOpacity: 1,
      })
        .bindPopup(
          `<strong>${labels.harborNames[sc.id]}</strong><br/>${labels.districtNames[sc.id]}`
        )
        .addTo(map);
      nextHarborMarkers.push({ scenario: sc, marker: harborMarker });

      // Fishing zones
      sc.pfzZones.forEach((zone) => {
        const localizedSpecies = zone.likelySpecies
          .map((sp) => labels.speciesNames[sp] ?? sp)
          .join(', ');
        const circle = L.circle([zone.lat, zone.lon], {
          radius: 9000,
          color: palette.stroke,
          weight: 2.5,
          fillColor: palette.fill,
          fillOpacity: 0.35,
        })
          .bindPopup(
            `<strong>${labels.zoneNames[zone.name] ?? zone.name}</strong><br/>${labels.verdictPopupLabel}: <b>${labels.verdictBadge[sc.expectedVerdict]}</b><br/>${labels.depthLabel}: ${zone.depthMeters} m<br/>${localizedSpecies}`
          )
          .addTo(map);
        nextZoneCircles.push({ scenario: sc, zone, circle });
      });
    });

    harborMarkersRef.current = nextHarborMarkers;
    zoneCirclesRef.current = nextZoneCircles;

    // Boat marker (custom crisp SVG icon)
    const boatIcon = L.divIcon({
      className: '',
      html: `<div style="width:30px;height:30px;border-radius:9999px;background:#0B3B66;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.5);display:flex;align-items:center;justify-content:center;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>
      </div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });

    const marker = L.marker([simulatedPos.lat, simulatedPos.lon], {
      icon: boatIcon,
      zIndexOffset: 1000,
    }).addTo(map);

    mapRef.current = map;
    boatMarkerRef.current = marker;

    // Ensure proper Leaflet sizing after mount
    setTimeout(() => map.invalidateSize(), 100);

    return () => {
      map.remove();
      mapRef.current = null;
      boatMarkerRef.current = null;
      boundaryLineRef.current = null;
      harborMarkersRef.current = [];
      zoneCirclesRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update localized Leaflet tooltips and popups when language changes
  useEffect(() => {
    boundaryLineRef.current?.setTooltipContent(labels.legendBoundary);
    harborMarkersRef.current.forEach(({ scenario: sc, marker }) => {
      marker.setPopupContent(
        `<strong>${labels.harborNames[sc.id]}</strong><br/>${labels.districtNames[sc.id]}`
      );
    });
    zoneCirclesRef.current.forEach(({ scenario: sc, zone, circle }) => {
      const localizedSpecies = zone.likelySpecies
        .map((sp) => labels.speciesNames[sp] ?? sp)
        .join(', ');
      circle.setPopupContent(
        `<strong>${labels.zoneNames[zone.name] ?? zone.name}</strong><br/>${labels.verdictPopupLabel}: <b>${labels.verdictBadge[sc.expectedVerdict]}</b><br/>${labels.depthLabel}: ${zone.depthMeters} m<br/>${localizedSpecies}`
      );
    });
  }, [labels]);

  // Pan map smoothly when user switches active harbor scenario
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const target = activeScenario.boat.currentGps;
    map.flyTo([target.lat, target.lon + 0.25], 8, { duration: 0.6 });
  }, [activeScenario]);

  // Move boat marker smoothly when slider changes
  useEffect(() => {
    const marker = boatMarkerRef.current;
    if (!marker) return;
    marker.setLatLng([simulatedPos.lat, simulatedPos.lon]);

    const color =
      boundaryStatus.status === 'CROSSED'
        ? '#991B1B'
        : boundaryStatus.status === 'APPROACHING'
          ? '#B45309'
          : '#0B3B66';

    const boatIcon = L.divIcon({
      className: '',
      html: `<div style="width:32px;height:32px;border-radius:9999px;background:${color};border:3px solid #FFFFFF;box-shadow:0 2px 10px rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>
      </div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
    marker.setIcon(boatIcon);
  }, [simulatedPos, boundaryStatus.status]);

  const bannerStyles =
    boundaryStatus.status === 'CROSSED'
      ? 'bg-red-800 border-red-950 text-white'
      : boundaryStatus.status === 'APPROACHING'
        ? 'bg-amber-500 border-amber-950 text-slate-950'
        : 'bg-emerald-50 border-emerald-900 text-emerald-950';

  const BannerIcon =
    boundaryStatus.status === 'CROSSED'
      ? OctagonX
      : boundaryStatus.status === 'APPROACHING'
        ? AlertTriangle
        : CheckCircle2;

  const bannerTitle =
    boundaryStatus.status === 'CROSSED'
      ? labels.boundaryCrossedTitle
      : boundaryStatus.status === 'APPROACHING'
        ? labels.boundaryApproachingTitle
        : labels.boundarySafeTitle;

  const bannerMsg =
    boundaryStatus.status === 'CROSSED'
      ? labels.boundaryCrossedMsg
      : boundaryStatus.status === 'APPROACHING'
        ? labels.boundaryApproachingMsg
        : labels.boundarySafeMsg;

  return (
    <div className="space-y-5">
      {/* Live high-contrast boundary status banner */}
      <div
        className={`rounded-2xl border-[3px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${bannerStyles}`}
        role="alert"
        aria-live="assertive"
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <BannerIcon className="w-8 h-8 shrink-0 mt-0.5 sm:mt-0" strokeWidth={2.5} aria-hidden="true" />
          <div className="min-w-0">
            <div className="font-display text-lg sm:text-xl font-extrabold leading-tight">
              {bannerTitle}
            </div>
            <p className="mt-1 text-sm sm:text-base font-medium leading-snug opacity-95">
              {bannerMsg}
            </p>
            <div className="mt-1.5 text-sm font-bold tabular-nums">
              {boundaryStatus.status === 'CROSSED' ? labels.pastBoundary : labels.distanceToBoundary}:{' '}
              {boundaryStatus.distanceKm.toFixed(1)} km ({boundaryStatus.distanceNm.toFixed(1)} NM)
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {boundaryStatus.status !== 'SAFE' && !alarmMuted && (
            <button
              type="button"
              onClick={() => playAlertAudio(boundaryStatus.status === 'CROSSED' ? 'CROSSED' : 'APPROACHING')}
              className="min-h-[44px] px-4 rounded-xl border-2 border-slate-950 bg-white text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>{labels.playAlarm}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !alarmMuted;
              setAlarmMuted(next);
              if (next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
            }}
            className="min-h-[44px] px-3.5 rounded-xl border-2 border-slate-950 bg-white text-slate-950 font-bold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            aria-pressed={alarmMuted}
          >
            {alarmMuted ? <VolumeX className="w-4 h-4" aria-hidden="true" /> : <Volume2 className="w-4 h-4" aria-hidden="true" />}
            <span>{labels.muteAlarm}</span>
          </button>
        </div>
      </div>

      {/* Controls + Map split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-4 space-y-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-950">{labels.mapTitle}</h1>
            <p className="mt-1 text-sm text-slate-700">{labels.mapSubtitle}</p>
          </div>

          {/* Harbor switcher */}
          <div className="flex flex-col gap-2">
            {AP_COASTAL_SCENARIOS.map((sc) => {
              const active = sc.id === activeScenario.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    onSelectScenario(sc.id);
                    setBoatProgress(18);
                  }}
                  className={`min-h-[48px] px-4 rounded-xl border-2 text-left flex items-center justify-between gap-2 font-bold text-sm cursor-pointer transition-colors ${
                    active
                      ? 'bg-slate-950 border-slate-950 text-white'
                      : 'bg-white border-slate-900 text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{labels.scenarioShort[sc.id]}</span>
                  <span className="shrink-0">{labels.verdictBadge[sc.expectedVerdict]}</span>
                </button>
              );
            })}
          </div>

          {/* Simulate Boat Position slider */}
          <div className="pt-4 border-t-2 border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="boat-sim-slider" className="font-bold text-base text-slate-950">
                {labels.simulateBoatLabel}
              </label>
              <span className="font-bold text-sm text-slate-700 tabular-nums">{boatProgress}%</span>
            </div>

            <input
              id="boat-sim-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={boatProgress}
              onChange={(e) => setBoatProgress(Number(e.target.value))}
              className="w-full h-3 accent-[#0B3B66] cursor-pointer"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setBoatProgress(12)}
                className="min-h-[48px] px-3 rounded-xl border-2 border-slate-900 bg-white text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100"
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{labels.returnHarborBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setBoatProgress(90)}
                className="min-h-[48px] px-3 rounded-xl border-2 border-red-950 bg-red-800 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer hover:bg-red-900"
              >
                <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{labels.testCrossingBtn}</span>
              </button>
            </div>

            <div className="text-xs font-semibold text-slate-600 tabular-nums">
              {labels.boatGpsLabel}: {simulatedPos.lat.toFixed(4)}°N, {simulatedPos.lon.toFixed(4)}°E
            </div>
          </div>

          {/* Quiet legend (zero pills) */}
          <div className="pt-3 border-t border-slate-200 text-xs font-semibold text-slate-700 flex flex-wrap gap-x-4 gap-y-2">
            <span><span className="inline-block w-3 h-3 rounded-full bg-emerald-500 border border-emerald-900 align-middle mr-1.5" />{labels.verdictBadge.GO}</span>
            <span><span className="inline-block w-3 h-3 rounded-full bg-amber-500 border border-amber-900 align-middle mr-1.5" />{labels.verdictBadge.CAUTION}</span>
            <span><span className="inline-block w-3 h-3 rounded-full bg-red-500 border border-red-900 align-middle mr-1.5" />{labels.verdictBadge.STAY}</span>
            <span><span className="inline-block w-4 border-t-[3px] border-dashed border-red-800 align-middle mr-1.5" />{labels.legendBoundary}</span>
          </div>
        </div>

        {/* Interactive Leaflet Map */}
        <div className="lg:col-span-8">
          <div
            ref={mapContainerRef}
            className="w-full h-[380px] sm:h-[460px] rounded-3xl border-[3px] border-slate-900 overflow-hidden bg-slate-200 z-0"
            aria-label={labels.mapTitle}
          />
        </div>
      </div>
    </div>
  );
}
