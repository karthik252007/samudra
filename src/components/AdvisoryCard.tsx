import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Compass,
  Fuel,
  OctagonX,
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
import { getFuelLabelType, type AdvisoryResponse, type SafetyVerdict } from '../data/apCoastalData.ts';
import type { UIStrings } from '../lib/i18n.ts';
import { CompassBadge } from './CompassBadge.tsx';

interface AdvisoryCardProps {
  advisory: AdvisoryResponse;
  labels: UIStrings;
  isSpeaking: boolean;
  onToggleSpeak: () => void;
  isOfflineCached?: boolean;
  isSavedToLog?: boolean;
  onSaveToLog?: () => void;
}

const VERDICT_STYLE: Record<
  SafetyVerdict,
  {
    border: string;
    bannerBg: string;
    bannerText: string;
    badgeBg: string;
    iconColor: string;
  }
> = {
  GO: {
    border: 'border-emerald-900',
    bannerBg: 'bg-emerald-800',
    bannerText: 'text-white',
    badgeBg: 'bg-emerald-50 text-emerald-950',
    iconColor: 'text-white',
  },
  CAUTION: {
    border: 'border-amber-900',
    bannerBg: 'bg-amber-600',
    bannerText: 'text-slate-950',
    badgeBg: 'bg-amber-50 text-amber-950',
    iconColor: 'text-slate-950',
  },
  STAY: {
    border: 'border-red-950',
    bannerBg: 'bg-red-800',
    bannerText: 'text-white',
    badgeBg: 'bg-red-50 text-red-950',
    iconColor: 'text-white',
  },
};

export function AdvisoryCard({
  advisory,
  labels,
  isSpeaking,
  onToggleSpeak,
  isOfflineCached = false,
  isSavedToLog = false,
  onSaveToLog,
}: AdvisoryCardProps) {
  const style = VERDICT_STYLE[advisory.verdict];
  const isStay = getFuelLabelType(advisory.verdict) === 'fuelSaved';
  const showEnglishSub = advisory.language !== 'en';

  const VerdictIcon =
    advisory.verdict === 'GO'
      ? CheckCircle2
      : advisory.verdict === 'CAUTION'
        ? AlertTriangle
        : OctagonX;

  const localizedHarbor = labels.harborNames[advisory.scenarioId] ?? advisory.harbor;
  const localizedWindow = labels.forecastWindowText[advisory.scenarioId] ?? advisory.oceanState.forecastWindow;
  const localizedZoneName = labels.zoneNames[advisory.nearestPfz.zone.name] ?? advisory.nearestPfz.zone.name;
  const localizedDirection =
    labels.compassDirections[advisory.nearestPfz.compassDirection] ?? advisory.nearestPfz.compassDirection;
  const localizedSpecies = advisory.nearestPfz.zone.likelySpecies
    .slice(0, 3)
    .map((s) => labels.speciesNames[s] ?? s);

  return (
    <article
      className={`rounded-3xl border-[3px] ${style.border} bg-white overflow-hidden`}
      aria-live="polite"
    >
      {/* Dominant Verdict Header with localized badge */}
      <div className={`${style.bannerBg} ${style.bannerText} px-5 py-5 sm:px-7 sm:py-6 flex items-center justify-between gap-4`}>
        <div className="flex items-center gap-4 min-w-0">
          <VerdictIcon className={`w-12 h-12 shrink-0 ${style.iconColor}`} strokeWidth={2.5} aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-none">
                {labels.verdictBadge[advisory.verdict]}
              </span>
              {showEnglishSub && (
                <span className="text-sm sm:text-base font-bold opacity-90 tracking-wide">
                  {advisory.verdict}
                </span>
              )}
            </div>
            <div className="mt-1.5 text-base sm:text-lg font-bold leading-tight">
              {labels.verdicts[advisory.verdict]}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleSpeak}
          className="min-h-[52px] px-4 sm:px-5 rounded-2xl bg-white text-slate-950 border-2 border-slate-950 font-bold text-base flex items-center gap-2 shrink-0 cursor-pointer transition-transform active:scale-[0.98] hover:bg-slate-100 whitespace-nowrap"
          aria-pressed={isSpeaking}
        >
          {isSpeaking ? (
            <>
              <Square className="w-5 h-5 fill-current" aria-hidden="true" />
              <span>{labels.stopAudio}</span>
            </>
          ) : (
            <>
              <Volume2 className="w-5 h-5" aria-hidden="true" />
              <span>{labels.listenSummary}</span>
            </>
          )}
        </button>
      </div>

      {/* Spoken-style summary + localized harbor timestamp */}
      <div className={`px-5 py-5 sm:px-7 sm:py-6 ${style.badgeBg} border-b-2 border-slate-900/15`}>
        <p className="text-xl sm:text-2xl font-bold leading-snug text-slate-950">
          {advisory.summarySpoken}
        </p>
        <p className="mt-2.5 text-sm font-medium text-slate-700">
          {localizedHarbor} <span aria-hidden="true">·</span> {localizedWindow}
          {isOfflineCached && (
            <>
              {' '}
              <span aria-hidden="true">·</span>{' '}
              <span className="font-bold text-amber-950">{labels.offlineBadgeTitle}</span>
            </>
          )}
        </p>
      </div>

      {/* Key Metrics: Nearest Zone + Fuel (or Fuel Saved Ashore on STAY) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y-2 sm:divide-y-0 sm:divide-x-2 divide-slate-200 border-b-2 border-slate-200">
        {/* Nearest Fish Zone */}
        <div className="p-5 sm:p-6 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
              <Compass className="w-4 h-4 text-slate-900 shrink-0" aria-hidden="true" />
              <span>{labels.nearestZone}</span>
            </div>
            <div className="mt-2 font-display text-2xl font-extrabold text-slate-950 tabular-nums">
              {advisory.nearestPfz.distanceKm.toFixed(1)} km
            </div>
            <div className="text-sm font-semibold text-slate-700 tabular-nums">
              {advisory.nearestPfz.distanceNm.toFixed(1)} NM <span aria-hidden="true">·</span>{' '}
              {labels.bearing}: {localizedDirection} ({advisory.nearestPfz.bearingDegrees}°)
            </div>
            <div className="mt-2 text-base font-bold text-slate-950 leading-snug">
              {localizedZoneName}
            </div>
            <div className="mt-0.5 text-sm text-slate-700">
              {isStay ? (
                <span className="font-semibold text-red-900">{labels.zoneSuspended}</span>
              ) : (
                <>{localizedSpecies.join(' · ')}</>
              )}
            </div>
          </div>

          <CompassBadge
            degrees={advisory.nearestPfz.bearingDegrees}
            cardinal={localizedDirection}
            suspended={isStay}
            ariaLabel={`${labels.bearing}: ${localizedDirection} ${advisory.nearestPfz.bearingDegrees}°`}
          />
        </div>

        {/* Fuel Estimate / Fuel Saved Ashore */}
        <div className={`p-5 sm:p-6 ${isStay ? 'bg-slate-50 text-slate-700' : 'bg-white'}`}>
          <div className={`flex items-center gap-2 text-sm font-bold ${isStay ? 'text-slate-600' : 'text-slate-700'}`}>
            {isStay ? (
              <ShieldCheck className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
            ) : (
              <Fuel className="w-4 h-4 text-slate-900 shrink-0" aria-hidden="true" />
            )}
            <span>{isStay ? labels.fuelSavedAshore : labels.fuelEstimate}</span>
          </div>
          <div
            className={`mt-2 font-display text-4xl font-extrabold tabular-nums leading-none ${
              isStay ? 'text-slate-700' : 'text-slate-950'
            }`}
          >
            {advisory.fuel.liters.toFixed(1)} L
          </div>
          <div className={`mt-2 text-lg font-bold tabular-nums ${isStay ? 'text-slate-600' : 'text-slate-900'}`}>
            ≈ ₹{advisory.fuel.estimatedCostInr.toLocaleString('en-IN')}
          </div>
          <div className="mt-2 text-sm text-slate-600 tabular-nums">
            {isStay ? (
              labels.fuelSavedNote
            ) : (
              <>
                {labels.roundTrip}: {advisory.fuel.roundTripKm.toFixed(1)} km{' '}
                <span aria-hidden="true">·</span> ~{advisory.fuel.estimatedRoundTripHours.toFixed(1)} {labels.hoursShort}
              </>
            )}
          </div>
          <div className="mt-1 text-sm text-slate-600 tabular-nums">
            {labels.waveLabel}: {advisory.oceanState.waveHeightMeters.toFixed(1)} m{' '}
            <span aria-hidden="true">·</span> {labels.windLabel}: {advisory.oceanState.windSpeedKmh} km/h
          </div>
        </div>
      </div>

      {/* Reason, Precaution & Save to Log */}
      <div className="p-5 sm:p-6 space-y-4 bg-white">
        <div className="space-y-3">
          <div>
            <div className="text-sm font-bold text-slate-700">{labels.safetyReason}</div>
            <p className="mt-0.5 text-base font-medium text-slate-950 leading-relaxed">
              {advisory.safetyReason}
            </p>
          </div>
          <div className="pt-3 border-t border-slate-200">
            <div className="text-sm font-bold text-slate-700">{labels.precaution}</div>
            <p className="mt-0.5 text-base font-medium text-slate-950 leading-relaxed">
              {advisory.cautionNote}
            </p>
          </div>
        </div>

        {onSaveToLog && (
          <div className="pt-3 border-t border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={onSaveToLog}
              disabled={isSavedToLog}
              className={`min-h-[48px] px-5 rounded-xl border-2 font-bold text-sm sm:text-base flex items-center gap-2 cursor-pointer transition-colors ${
                isSavedToLog
                  ? 'bg-emerald-50 border-emerald-900 text-emerald-950 cursor-default'
                  : 'bg-white border-slate-900 text-slate-950 hover:bg-slate-100'
              }`}
            >
              {isSavedToLog ? (
                <>
                  <BookmarkCheck className="w-5 h-5" aria-hidden="true" />
                  <span>{labels.savedToLogBtn}</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-5 h-5" aria-hidden="true" />
                  <span>{labels.saveToLogBtn}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
