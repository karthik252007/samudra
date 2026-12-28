import { useMemo, useState } from 'react';
import { ClipboardList, Compass, Fish, Trash2 } from 'lucide-react';
import type { TripLogEntry } from '../lib/storage.ts';
import type { UIStrings } from '../lib/i18n.ts';

interface TripLogViewProps {
  entries: TripLogEntry[];
  onRemove: (id: string) => void;
  onClearAll: () => void;
  labels: UIStrings;
  locale: string;
}

export function TripLogView({ entries, onRemove, onClearAll, labels, locale }: TripLogViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  const summary = useMemo(() => {
    let advisoryCount = 0;
    let catchCount = 0;
    let fuelSavedLiters = 0;
    let fuelSavedInr = 0;

    for (const entry of entries) {
      if (entry.kind === 'advisory') {
        advisoryCount += 1;
        if (entry.verdict === 'STAY') {
          fuelSavedLiters += entry.fuelLiters;
          fuelSavedInr += entry.fuelCostInr;
        }
      } else {
        catchCount += 1;
      }
    }

    return {
      total: entries.length,
      advisoryCount,
      catchCount,
      fuelSavedLiters: Math.round(fuelSavedLiters * 10) / 10,
      fuelSavedInr: Math.round(fuelSavedInr),
    };
  }, [entries]);

  const formatTimestamp = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(locale, {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-950">{labels.logTitle}</h1>
          <p className="mt-1 text-sm text-slate-700">{labels.logSubtitle}</p>
        </div>

        {entries.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <span className="text-sm font-bold text-red-900">{labels.logConfirmClear}</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-red-800 border-2 border-red-950 text-white font-bold text-sm cursor-pointer"
                >
                  {labels.logClearBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[44px] px-3 rounded-xl bg-white border-2 border-slate-900 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  {labels.logCancelBtn}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[44px] px-4 rounded-xl bg-white border-2 border-slate-900 text-slate-950 font-bold text-sm flex items-center gap-1.5 cursor-pointer hover:bg-slate-100"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>{labels.logClearBtn}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Compact unboxed summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y-2 border-slate-900 bg-white px-4 sm:px-6 rounded-2xl border-2">
        <div>
          <div className="text-xs font-bold text-slate-600">{labels.logTotalLabel}</div>
          <div className="mt-1 font-display text-3xl font-extrabold text-slate-950 tabular-nums">
            {summary.total}
          </div>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-600">{labels.logTripsLabel}</div>
          <div className="mt-1 font-display text-3xl font-extrabold text-slate-950 tabular-nums">
            {summary.advisoryCount}
          </div>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-600">{labels.logCatchesLabel}</div>
          <div className="mt-1 font-display text-3xl font-extrabold text-slate-950 tabular-nums">
            {summary.catchCount}
          </div>
        </div>
        <div>
          <div className="text-xs font-bold text-emerald-900">{labels.logFuelSavedLabel}</div>
          <div className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-emerald-900 tabular-nums leading-tight">
            {summary.fuelSavedLiters.toFixed(1)} L
          </div>
          <div className="text-xs font-bold text-slate-600 tabular-nums">
            ≈ ₹{summary.fuelSavedInr.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Saved entries list */}
      {entries.length === 0 ? (
        <div className="rounded-3xl border-[3px] border-dashed border-slate-400 bg-white p-8 sm:p-10 min-h-[260px] flex flex-col items-center justify-center text-center">
          <ClipboardList className="w-12 h-12 text-[#0B3B66]" strokeWidth={2} aria-hidden="true" />
          <h2 className="mt-4 font-display text-2xl font-extrabold text-slate-950">
            {labels.logEmptyTitle}
          </h2>
          <p className="mt-2 text-base text-slate-700 max-w-md">{labels.logEmptyHint}</p>
        </div>
      ) : (
        <div className="rounded-3xl border-2 border-slate-900 bg-white divide-y-2 divide-slate-200 overflow-hidden">
          {entries.map((entry) => {
            const isAdvisory = entry.kind === 'advisory';
            const accentClass = isAdvisory
              ? entry.verdict === 'GO'
                ? 'text-emerald-900'
                : entry.verdict === 'CAUTION'
                  ? 'text-amber-900'
                  : 'text-red-900'
              : entry.qualityGrade === 'A'
                ? 'text-emerald-900'
                : entry.qualityGrade === 'B'
                  ? 'text-amber-900'
                  : 'text-red-900';

            return (
              <div
                key={entry.id}
                className="p-4 sm:p-5 flex items-start sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl border-2 border-slate-900 bg-slate-50 flex items-center justify-center shrink-0">
                    {isAdvisory ? (
                      <Compass className="w-5 h-5 text-[#0B3B66]" aria-hidden="true" />
                    ) : (
                      <Fish className="w-5 h-5 text-[#0B3B66]" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-slate-600 font-medium">
                      <span>{isAdvisory ? labels.logTypeAdvisory : labels.logTypeCatch}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatTimestamp(entry.savedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        {isAdvisory
                          ? labels.harborNames[entry.scenarioId]
                          : entry.scenarioId
                            ? labels.harborNames[entry.scenarioId]
                            : entry.harbor}
                      </span>
                    </div>

                    {isAdvisory ? (
                      <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                        <span className={`font-display text-xl font-extrabold ${accentClass}`}>
                          {labels.verdictBadge[entry.verdict]}
                        </span>
                        <span className="text-sm font-semibold text-slate-800">
                          {labels.zoneNames[entry.zoneName] ?? entry.zoneName}
                        </span>
                        <span className="text-sm font-bold text-slate-700 tabular-nums">
                          {entry.verdict === 'STAY' ? `${labels.fuelSavedAshore}: ` : ''}
                          {entry.fuelLiters.toFixed(1)} L (₹{entry.fuelCostInr.toLocaleString('en-IN')})
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                        <span className="font-display text-xl font-extrabold text-slate-950">
                          {entry.speciesLocal}
                        </span>
                        <span className="text-sm font-semibold text-slate-700">
                          {entry.speciesCommon}
                        </span>
                        <span className={`text-sm font-extrabold ${accentClass}`}>
                          {labels.gradeText[entry.qualityGrade]}
                        </span>
                        <span className="text-sm font-bold text-slate-700 tabular-nums">
                          {entry.estimatedPricePerKgInr}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onRemove(entry.id)}
                  className="min-h-[44px] min-w-[44px] rounded-xl border-2 border-slate-300 text-slate-700 hover:border-red-800 hover:text-red-900 flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label={labels.logRemoveAria}
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
