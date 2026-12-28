import { useMemo, useState } from 'react';
import { Check, Compass, Copy, PhoneCall, Share2, ShieldAlert, X } from 'lucide-react';
import {
  AP_COASTAL_SCENARIOS,
  calculateBearing,
  calculateDistanceKm,
  type CoastalScenario,
} from '../data/apCoastalData.ts';
import type { UIStrings } from '../lib/i18n.ts';

interface SosSheetProps {
  open: boolean;
  onClose: () => void;
  boatGps: { lat: number; lon: number };
  boatName: string;
  labels: UIStrings;
  locale: string;
}

export function SosSheet({ open, onClose, boatGps, boatName, labels, locale }: SosSheetProps) {
  const [copied, setCopied] = useState(false);

  const nearestHarbor = useMemo(() => {
    const candidates = AP_COASTAL_SCENARIOS.map((sc: CoastalScenario) => {
      const distKm = calculateDistanceKm(
        boatGps.lat,
        boatGps.lon,
        sc.boat.currentGps.lat,
        sc.boat.currentGps.lon
      );
      const bearing = calculateBearing(
        boatGps.lat,
        boatGps.lon,
        sc.boat.currentGps.lat,
        sc.boat.currentGps.lon
      );
      return {
        scenario: sc,
        distKm,
        distNm: Math.round((distKm / 1.852) * 10) / 10,
        bearing,
      };
    });
    candidates.sort((a, b) => a.distKm - b.distKm);
    return candidates[0];
  }, [boatGps]);

  if (!open) return null;

  const nearestHarborName = labels.harborNames[nearestHarbor.scenario.id];
  const nearestDirection =
    labels.compassDirections[nearestHarbor.bearing.compass] ?? nearestHarbor.bearing.compass;

  const smsMessage = [
    `${labels.sosSmsHeader} — ${boatName}`,
    `${labels.boatGpsLabel}: ${boatGps.lat.toFixed(4)}°N, ${boatGps.lon.toFixed(4)}°E`,
    `${labels.sosNearestHarbor}: ${nearestHarborName} (${nearestDirection} ${nearestHarbor.bearing.degrees}°, ${nearestHarbor.distKm.toFixed(1)} km)`,
    `${labels.sosSmsTimeLabel}: ${new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} IST`,
    labels.sosSmsFooter,
  ].join('\n');

  const handleCopyOrShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: labels.sosTitle,
          text: smsMessage,
        });
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
        return;
      } catch {
        // Fall through to clipboard copy if share cancelled or unsupported in iframe
      }
    }

    try {
      await navigator.clipboard.writeText(smsMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // Fallback textarea selection copy
      const el = document.createElement('textarea');
      el.value = smsMessage;
      el.setAttribute('readonly', '');
      el.style.position = 'absolute';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border-[3px] border-red-950 bg-white overflow-hidden shadow-2xl">
        {/* High-contrast emergency header */}
        <div className="bg-red-800 text-white px-5 py-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ShieldAlert className="w-8 h-8 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="sos-sheet-title" className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                {labels.sosTitle}
              </h2>
              <p className="text-xs sm:text-sm font-medium text-red-50 leading-snug">
                {labels.sosSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
            aria-label={labels.sosCloseBtn}
          >
            <X className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>

        {/* GPS + Nearest Harbor + SMS Preview */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-4 border-b-2 border-slate-200">
            <div>
              <div className="text-xs font-bold text-slate-600">{labels.boatGpsLabel}</div>
              <div className="mt-1 font-display text-xl font-extrabold text-slate-950 tabular-nums">
                {boatGps.lat.toFixed(4)}°N
              </div>
              <div className="font-display text-xl font-extrabold text-slate-950 tabular-nums leading-tight">
                {boatGps.lon.toFixed(4)}°E
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{labels.sosNearestHarbor}</span>
              </div>
              <div className="mt-1 text-base font-bold text-slate-950 leading-snug">
                {nearestHarborName}
              </div>
              <div className="mt-0.5 text-sm font-bold text-slate-700 tabular-nums">
                {nearestDirection} {nearestHarbor.bearing.degrees}° · {nearestHarbor.distKm.toFixed(1)} km ({nearestHarbor.distNm.toFixed(1)} NM)
              </div>
            </div>
          </div>

          {/* Emergency Coast Guard Contact */}
          <div className="flex items-center justify-between gap-3 py-3 border-b-2 border-slate-200">
            <div>
              <div className="text-xs font-bold text-slate-600">{labels.sosCoastGuardLabel}</div>
              <div className="font-display text-4xl font-extrabold text-red-900 tabular-nums leading-none mt-1">
                1554
              </div>
            </div>
            <a
              href="tel:1554"
              className="min-h-[52px] px-5 rounded-2xl bg-red-800 border-2 border-red-950 text-white font-bold text-base flex items-center gap-2 hover:bg-red-900 whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-5 h-5" aria-hidden="true" />
              <span>{labels.sosCallBtn}</span>
            </a>
          </div>

          {/* Distress SMS Copy / Share */}
          <pre className="p-3.5 rounded-2xl bg-slate-100 border-2 border-slate-300 text-xs sm:text-sm font-mono text-slate-950 whitespace-pre-wrap leading-relaxed">
            {smsMessage}
          </pre>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyOrShare()}
              className={`flex-1 min-h-[54px] px-5 rounded-2xl border-2 font-bold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                copied
                  ? 'bg-emerald-800 border-emerald-950 text-white'
                  : 'bg-[#0B3B66] border-[#0B3B66] text-white hover:bg-[#082B4C]'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-5 h-5" aria-hidden="true" />
                  <span>{labels.sosCopiedBtn}</span>
                </>
              ) : (
                <>
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                    <Share2 className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-5 h-5" aria-hidden="true" />
                  )}
                  <span>{labels.sosShareBtn}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[54px] px-5 rounded-2xl border-2 border-slate-900 bg-white text-slate-950 font-bold text-base cursor-pointer hover:bg-slate-100"
            >
              {labels.sosCloseBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
