import { ChangeEvent, useCallback, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  BookmarkPlus,
  Camera,
  CheckCircle2,
  Fish,
  Loader2,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import type { CatchAnalysisResponse, LanguageCode } from '../data/apCoastalData.ts';
import type { UIStrings } from '../lib/i18n.ts';

interface CatchIdViewProps {
  language: LanguageCode;
  labels: UIStrings;
  offlineMode: boolean;
  onSaveCatchToLog: (result: CatchAnalysisResponse) => void;
}

const SAMPLE_PHOTOS = [
  {
    id: 'mackerel',
    path: '/src/assets/images/sample_mackerel_catch_1798440721750.jpg',
    mimeType: 'image/jpeg',
  },
  {
    id: 'seer',
    path: '/src/assets/images/sample_seer_fish_catch_1798440723496.jpg',
    mimeType: 'image/jpeg',
  },
] as const;

const GRADE_STYLES: Record<'A' | 'B' | 'C', { banner: string; border: string; softBg: string }> = {
  A: {
    banner: 'bg-emerald-800 text-white',
    border: 'border-emerald-900',
    softBg: 'bg-emerald-50 text-emerald-950',
  },
  B: {
    banner: 'bg-amber-500 text-slate-950',
    border: 'border-amber-900',
    softBg: 'bg-amber-50 text-amber-950',
  },
  C: {
    banner: 'bg-red-800 text-white',
    border: 'border-red-950',
    softBg: 'bg-red-50 text-red-950',
  },
};

function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxEdge = 1280;
        let { width, height } = img;
        if (width > maxEdge || height > maxEdge) {
          const ratio = maxEdge / Math.max(width, height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ base64: dataUrl, mimeType: file.type || 'image/jpeg', previewUrl: dataUrl });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.85);
        resolve({ base64: compressedUrl, mimeType: 'image/jpeg', previewUrl: compressedUrl });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function fetchUrlAsBase64(url: string): Promise<{ base64: string; mimeType: string }> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load sample image.');
  const blob = await res.blob();
  const mimeType = blob.type || 'image/jpeg';
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not decode sample image.'));
    reader.onload = () => resolve({ base64: reader.result as string, mimeType });
    reader.readAsDataURL(blob);
  });
}

export function CatchIdView({
  language,
  labels,
  offlineMode,
  onSaveCatchToLog,
}: CatchIdViewProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [lastPayload, setLastPayload] = useState<{ base64: string; mimeType: string } | null>(null);
  const [result, setResult] = useState<CatchAnalysisResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [brokenSamples, setBrokenSamples] = useState<Record<string, boolean>>({});
  const [savedCurrent, setSavedCurrent] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const analyzeImage = useCallback(
    async (base64: string, mimeType: string, targetLang: LanguageCode) => {
      if (offlineMode) {
        setError(labels.offlineCatchNote);
        return;
      }
      setLoading(true);
      setError(null);
      setSavedCurrent(false);
      try {
        const res = await fetch('/api/analyze-catch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType,
            language: targetLang,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Could not analyze catch photo.');
        }
        setResult({
          ...(data as CatchAnalysisResponse),
          estimatedPricePerKgInr: String((data as CatchAnalysisResponse).estimatedPricePerKgInr || '')
            .replace(/\s*\((rough|approx|approx\.|est\.|estimate)\)\s*$/i, '')
            .trim(),
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unable to reach catch analysis service.';
        setError(message);
        setResult(null);
      } finally {
        setLoading(false);
      }
    },
    [offlineMode, labels.offlineCatchNote]
  );

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const { base64, mimeType, previewUrl: url } = await compressImageToBase64(file);
      setPreviewUrl(url);
      setLastPayload({ base64, mimeType });
      await analyzeImage(base64, mimeType, language);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not read image.');
    } finally {
      if (event.target) event.target.value = '';
    }
  };

  const handleSampleClick = async (sample: (typeof SAMPLE_PHOTOS)[number]) => {
    try {
      setPreviewUrl(sample.path);
      const { base64, mimeType } = await fetchUrlAsBase64(sample.path);
      setLastPayload({ base64, mimeType });
      await analyzeImage(base64, mimeType, language);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load sample catch photo.');
    }
  };

  const gradeStyle = result ? GRADE_STYLES[result.qualityGrade] : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Left column: Upload / Camera + Sample Catch Buttons */}
      <section className="lg:col-span-5 space-y-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-950">{labels.catchTitle}</h1>
          <p className="mt-1 text-sm text-slate-700 leading-relaxed">{labels.catchSubtitle}</p>
        </div>

        {offlineMode && (
          <div className="p-4 rounded-2xl border-2 border-amber-900 bg-amber-50 text-amber-950 flex items-start gap-2.5 text-sm font-semibold">
            <WifiOff className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{labels.offlineCatchNote}</span>
          </div>
        )}

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || offlineMode}
            className="w-full min-h-[58px] px-5 rounded-2xl bg-[#0B3B66] border-2 border-[#0B3B66] text-white font-bold text-base sm:text-lg flex items-center justify-center gap-2.5 cursor-pointer transition-transform active:scale-[0.98] hover:bg-[#082B4C] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{labels.uploadCatchBtn}</span>
          </button>
        </div>

        {/* Two clickable real sample AP catch photos */}
        <div className="pt-4 border-t-2 border-slate-200 space-y-3">
          <div className="text-sm font-bold text-slate-900">{labels.trySampleLabel}</div>
          <div className="grid grid-cols-2 gap-3">
            {SAMPLE_PHOTOS.map((sample) => {
              const title = sample.id === 'mackerel' ? labels.sampleMackerel : labels.sampleSeer;
              const isSelected = previewUrl === sample.path;
              return (
                <button
                  key={sample.id}
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSampleClick(sample)}
                  className={`rounded-2xl border-2 overflow-hidden bg-white text-left cursor-pointer transition-transform active:scale-[0.98] disabled:opacity-60 ${
                    isSelected ? 'border-[#0B3B66] ring-2 ring-[#0B3B66]/25' : 'border-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <div className="aspect-[4/3] w-full bg-slate-100 flex items-center justify-center overflow-hidden">
                    {brokenSamples[sample.id] ? (
                      <Fish className="w-8 h-8 text-slate-500" aria-hidden="true" />
                    ) : (
                      <img
                        src={sample.path}
                        alt={title}
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenSamples((prev) => ({ ...prev, [sample.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-950 leading-tight">
                    {title}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {previewUrl && (
          <div className="pt-4 border-t-2 border-slate-200">
            <div className="aspect-[4/3] w-full rounded-2xl border-2 border-slate-900 overflow-hidden bg-slate-100">
              <img
                src={previewUrl}
                alt={labels.selectedCatchAlt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            {lastPayload && !loading && (
              <button
                type="button"
                onClick={() => void analyzeImage(lastPayload.base64, lastPayload.mimeType, language)}
                className="mt-3 min-h-[44px] px-4 rounded-xl border-2 border-slate-900 bg-white text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer hover:bg-slate-100"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>{labels.reAnalyzeBtn}</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Right column: Analysis Result Card */}
      <section className="lg:col-span-7">
        {error && (
          <div
            className="mb-4 p-5 rounded-2xl border-2 border-red-900 bg-red-50 text-red-950 flex items-start gap-3"
            role="alert"
          >
            <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-bold text-base">{labels.catchErrorTitle}</div>
              <p className="mt-1 text-sm font-medium">{error}</p>
            </div>
          </div>
        )}

        {loading && (
          <div
            className="rounded-3xl border-[3px] border-slate-900 bg-white p-8 sm:p-10 min-h-[340px] flex flex-col items-center justify-center text-center"
            aria-busy="true"
          >
            <Loader2 className="w-12 h-12 text-[#0B3B66] animate-spin" aria-hidden="true" />
            <div className="mt-4 font-display text-2xl font-extrabold text-slate-950">
              {labels.analyzingCatch}
            </div>
          </div>
        )}

        {!loading && result && gradeStyle && (
          <article className={`rounded-3xl border-[3px] ${gradeStyle.border} bg-white overflow-hidden`} aria-live="polite">
            <div className={`${gradeStyle.banner} px-5 py-5 sm:px-7 sm:py-6 flex items-center justify-between gap-4`}>
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-white text-slate-950 border-2 border-slate-950 font-display text-3xl font-extrabold flex items-center justify-center shrink-0">
                  {result.qualityGrade}
                </div>
                <div className="min-w-0">
                  <div className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                    {result.speciesLocal}
                  </div>
                  {result.speciesCommon.trim().toLowerCase() !==
                    result.speciesLocal.trim().toLowerCase() && (
                    <div className="mt-1 text-base font-bold opacity-95">
                      {result.speciesCommon}
                    </div>
                  )}
                </div>
              </div>
              <CheckCircle2 className="w-8 h-8 shrink-0" aria-hidden="true" />
            </div>

            <div className={`px-5 py-4 sm:px-7 ${gradeStyle.softBg} border-b-2 border-slate-900/15 flex flex-wrap items-center justify-between gap-2`}>
              <span className="font-bold text-base sm:text-lg">
                {labels.gradeText[result.qualityGrade]}
              </span>
              <span className="font-bold text-sm sm:text-base tabular-nums">
                {labels.estimatedPriceLabel}: {result.estimatedPricePerKgInr}
              </span>
            </div>

            <div className="p-5 sm:p-7 space-y-4">
              <div>
                <div className="text-sm font-bold text-slate-700">{labels.gradeReasonLabel}</div>
                <p className="mt-1 text-base sm:text-lg font-medium text-slate-950 leading-relaxed">
                  {result.gradeReason}
                </p>
              </div>
              <div className="pt-4 border-t border-slate-200">
                <div className="text-sm font-bold text-slate-700">{labels.marketGuidanceLabel}</div>
                <p className="mt-1 text-base sm:text-lg font-medium text-slate-950 leading-relaxed">
                  {result.marketGuidance}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  disabled={savedCurrent}
                  onClick={() => {
                    onSaveCatchToLog(result);
                    setSavedCurrent(true);
                  }}
                  className={`min-h-[48px] px-5 rounded-xl border-2 font-bold text-sm sm:text-base flex items-center gap-2 cursor-pointer transition-colors ${
                    savedCurrent
                      ? 'bg-emerald-50 border-emerald-900 text-emerald-950 cursor-default'
                      : 'bg-white border-slate-900 text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  {savedCurrent ? (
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
            </div>
          </article>
        )}

        {!loading && !result && !error && (
          <div className="rounded-3xl border-[3px] border-dashed border-slate-400 bg-white p-8 sm:p-10 min-h-[340px] flex flex-col items-center justify-center text-center">
            <Fish className="w-12 h-12 text-[#0B3B66]" strokeWidth={2} aria-hidden="true" />
            <h2 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold text-slate-950 max-w-md text-balance">
              {labels.catchEmptyTitle}
            </h2>
            <p className="mt-3 text-base text-slate-700 max-w-md">
              {labels.catchEmptyHint}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
