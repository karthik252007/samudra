import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Anchor,
  Camera,
  ClipboardList,
  Compass,
  Loader2,
  Map as MapIcon,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  AP_COASTAL_SCENARIOS,
  SUPPORTED_LANGUAGES,
  type AdvisoryResponse,
  type CatchAnalysisResponse,
  type CoastalScenario,
  type LanguageCode,
} from './data/apCoastalData.ts';
import { UI_STRINGS } from './lib/i18n.ts';
import {
  getCachedAdvisory,
  loadTripLog,
  makeAdvisoryLogEntry,
  makeCatchLogEntry,
  saveCachedAdvisory,
  saveTripLog,
  type TripLogEntry,
} from './lib/storage.ts';
import { AdvisoryCard } from './components/AdvisoryCard.tsx';
import { ZoneMapView } from './components/ZoneMapView.tsx';
import { CatchIdView } from './components/CatchIdView.tsx';
import { TripLogView } from './components/TripLogView.tsx';
import { SosSheet } from './components/SosSheet.tsx';

type ActiveTab = 'advisory' | 'map' | 'catch' | 'log';

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('advisory');
  const [language, setLanguage] = useState<LanguageCode>('te');
  const [scenarioId, setScenarioId] = useState<CoastalScenario['id']>('vizag-go');
  const [query, setQuery] = useState<string>(SUPPORTED_LANGUAGES[0].defaultQuery);
  const [advisory, setAdvisory] = useState<AdvisoryResponse | null>(null);
  const [advisoryFromCache, setAdvisoryFromCache] = useState<boolean>(false);
  const [savedAdvisoryKey, setSavedAdvisoryKey] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);

  // Phase 3: Offline Mode simulation, SOS sheet, live simulated GPS, and local Trip/Catch Log
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [sosOpen, setSosOpen] = useState<boolean>(false);
  const [simulatedGps, setSimulatedGps] = useState<{ lat: number; lon: number }>({
    lat: AP_COASTAL_SCENARIOS[0].boat.currentGps.lat,
    lon: AP_COASTAL_SCENARIOS[0].boat.currentGps.lon,
  });
  const [logEntries, setLogEntries] = useState<TripLogEntry[]>(() => loadTripLog());

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const labels = UI_STRINGS[language];
  const currentLang = useMemo(
    () => SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0],
    [language]
  );
  const currentScenario = useMemo(
    () => AP_COASTAL_SCENARIOS.find((s) => s.id === scenarioId) ?? AP_COASTAL_SCENARIOS[0],
    [scenarioId]
  );

  // Persist log changes to localStorage
  useEffect(() => {
    saveTripLog(logEntries);
  }, [logEntries]);

  const stopSpeechSynthesis = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      stopSpeechSynthesis();
    };
  }, [stopSpeechSynthesis]);

  const fetchAdvisory = useCallback(
    async (
      targetScenarioId: CoastalScenario['id'],
      targetLang: LanguageCode,
      targetQuery: string,
      useOffline: boolean
    ) => {
      stopSpeechSynthesis();
      setError(null);
      setVoiceNotice(null);
      setSavedAdvisoryKey(null);

      if (useOffline) {
        const cached = getCachedAdvisory(targetScenarioId, targetLang);
        if (cached.advisory) {
          setAdvisory(cached.advisory);
          setAdvisoryFromCache(true);
        } else {
          setAdvisory(null);
          setAdvisoryFromCache(false);
          setError(UI_STRINGS[targetLang].offlineEmptyError);
        }
        return;
      }

      setLoading(true);
      setAdvisoryFromCache(false);

      try {
        const res = await fetch('/api/advise', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scenarioId: targetScenarioId,
            language: targetLang,
            query: targetQuery,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Could not retrieve fishing advisory.');
        }

        const parsed = data as AdvisoryResponse;
        setAdvisory(parsed);
        setAdvisoryFromCache(false);
        saveCachedAdvisory(parsed);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unable to reach the advisory server.';
        setError(message);
        setAdvisory(null);
      } finally {
        setLoading(false);
      }
    },
    [stopSpeechSynthesis]
  );

  const handleToggleOffline = () => {
    const next = !offlineMode;
    setOfflineMode(next);
    setError(null);
    if (next) {
      const cached = getCachedAdvisory(scenarioId, language);
      if (cached.advisory) {
        setAdvisory(cached.advisory);
        setAdvisoryFromCache(true);
      }
    } else {
      setAdvisoryFromCache(false);
    }
  };

  const handleLanguageChange = (nextLang: LanguageCode) => {
    if (nextLang === language) return;
    stopSpeechSynthesis();
    recognitionRef.current?.stop();
    setIsListening(false);
    setVoiceNotice(null);

    const prevDefault = currentLang.defaultQuery;
    const nextLangObj = SUPPORTED_LANGUAGES.find((l) => l.code === nextLang) ?? SUPPORTED_LANGUAGES[0];
    const shouldSwapQuery = !query.trim() || query.trim() === prevDefault;
    const nextQuery = shouldSwapQuery ? nextLangObj.defaultQuery : query;

    setLanguage(nextLang);
    setQuery(nextQuery);

    if (advisory && activeTab === 'advisory') {
      void fetchAdvisory(scenarioId, nextLang, nextQuery, offlineMode);
    }
  };

  const handleScenarioChange = (nextId: CoastalScenario['id']) => {
    setScenarioId(nextId);
    setError(null);
    const nextScenario = AP_COASTAL_SCENARIOS.find((s) => s.id === nextId);
    if (nextScenario) {
      setSimulatedGps({
        lat: nextScenario.boat.currentGps.lat,
        lon: nextScenario.boat.currentGps.lon,
      });
    }
    if (advisory && activeTab === 'advisory') {
      void fetchAdvisory(nextId, language, query, offlineMode);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void fetchAdvisory(scenarioId, language, query, offlineMode);
  };

  const handleVoiceToggle = () => {
    setVoiceNotice(null);

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNotice(labels.voiceUnsupported);
      return;
    }

    stopSpeechSynthesis();
    const recognition = new Ctor();
    recognition.lang = currentLang.speechLocale;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setQuery(transcript);
        void fetchAdvisory(scenarioId, language, transcript, offlineMode);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      setVoiceNotice(labels.voiceUnsupported);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const handleToggleSpeak = () => {
    if (!advisory || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    if (isSpeaking) {
      stopSpeechSynthesis();
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `${advisory.summarySpoken} ${advisory.cautionNote}`
    );
    utterance.lang = currentLang.speechLocale;
    utterance.rate = 0.92;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith(currentLang.code)
    );
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleSaveAdvisoryToLog = () => {
    if (!advisory) return;
    const entry = makeAdvisoryLogEntry(advisory);
    setLogEntries((prev) => [entry, ...prev]);
    setSavedAdvisoryKey(`${advisory.scenarioId}:${advisory.language}:${advisory.query}`);
  };

  const handleSaveCatchToLog = (result: CatchAnalysisResponse) => {
    const entry = makeCatchLogEntry(
      result,
      labels.harborNames[currentScenario.id],
      currentScenario.id
    );
    setLogEntries((prev) => [entry, ...prev]);
  };

  const currentAdvisoryKey = advisory
    ? `${advisory.scenarioId}:${advisory.language}:${advisory.query}`
    : null;

  const tabs: { id: ActiveTab; label: string; icon: typeof Compass }[] = [
    { id: 'advisory', label: labels.tabAdvisory, icon: Compass },
    { id: 'map', label: labels.tabMap, icon: MapIcon },
    { id: 'catch', label: labels.tabCatch, icon: Camera },
    { id: 'log', label: labels.tabLog, icon: ClipboardList },
  ];

  return (
    <div className="min-h-dvh bg-[#F8FAFC] text-slate-950 flex flex-col">
      {/* Compact single-row header with persistent high-contrast SOS button */}
      <header className="sticky top-0 z-30 bg-white border-b-2 border-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Anchor className="w-7 h-7 text-[#0B3B66] shrink-0" strokeWidth={2.5} aria-hidden="true" />
            <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 whitespace-nowrap shrink-0">
              Samudra Saathi
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSosOpen(true)}
            className="min-h-[44px] px-4 rounded-xl bg-red-800 border-2 border-red-950 text-white font-display font-extrabold text-sm sm:text-base tracking-wide flex items-center gap-1.5 cursor-pointer hover:bg-red-900 active:scale-[0.98] transition-transform whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-5 h-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            <span>{labels.sosBtn}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
        {/* Global Offline banner when active */}
        {offlineMode && (
          <div
            className="rounded-2xl border-2 border-amber-950 bg-amber-500 text-slate-950 px-4 py-3 flex items-center gap-3"
            role="status"
          >
            <WifiOff className="w-6 h-6 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            <div className="min-w-0">
              <div className="font-display font-extrabold text-base leading-tight">
                {labels.offlineBadgeTitle}
              </div>
              <p className="text-xs sm:text-sm font-semibold leading-snug">
                {labels.offlineBadgeHint}
              </p>
            </div>
          </div>
        )}

        {/* Horizontal language selector + Offline toggle */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={labels.selectLanguage}>
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = lang.code === language;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => handleLanguageChange(lang.code)}
                  className={`min-h-[44px] px-3.5 rounded-xl border-2 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0B3B66] border-[#0B3B66] text-white'
                      : 'bg-white border-slate-900 text-slate-950 hover:bg-slate-100'
                  }`}
                  aria-pressed={active}
                >
                  {lang.nativeLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleToggleOffline}
            aria-pressed={offlineMode}
            className={`min-h-[44px] px-4 rounded-xl border-2 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto ${
              offlineMode
                ? 'bg-amber-500 border-amber-950 text-slate-950'
                : 'bg-white border-slate-900 text-slate-950 hover:bg-slate-100'
            }`}
          >
            {offlineMode ? (
              <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Wifi className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{labels.offlineToggle}</span>
          </button>
        </div>

        {/* Clean 4-tab navigation bar */}
        <nav
          className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-200 border-2 border-slate-900"
          aria-label={labels.primaryNavAria}
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  stopSpeechSynthesis();
                  setActiveTab(tab.id);
                }}
                className={`min-h-[46px] px-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-950 text-white'
                    : 'bg-transparent text-slate-900 hover:bg-white/70'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Tab 1: Advisory */}
        {activeTab === 'advisory' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <section className="lg:col-span-5 space-y-5">
              <div>
                <div className="text-base font-bold text-slate-950">{labels.chooseScenario}</div>
                <p className="mt-0.5 text-sm text-slate-700">{labels.scenarioHint}</p>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5" role="radiogroup" aria-label={labels.chooseScenario}>
                  {AP_COASTAL_SCENARIOS.map((sc) => {
                    const active = sc.id === scenarioId;
                    const verdictTone =
                      sc.expectedVerdict === 'GO'
                        ? 'text-emerald-900'
                        : sc.expectedVerdict === 'CAUTION'
                          ? 'text-amber-900'
                          : 'text-red-900';

                    return (
                      <button
                        key={sc.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleScenarioChange(sc.id)}
                        className={`min-h-[52px] px-4 py-2.5 rounded-2xl border-2 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          active
                            ? 'bg-slate-950 border-slate-950 text-white'
                            : 'bg-white border-slate-900 text-slate-950 hover:bg-slate-100'
                        }`}
                      >
                        <span className="font-bold text-base truncate">
                          {labels.scenarioShort[sc.id]}
                        </span>
                        <span
                          className={`font-display text-sm font-extrabold shrink-0 ${
                            active ? 'text-white' : verdictTone
                          }`}
                        >
                          {labels.verdictBadge[sc.expectedVerdict]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleSubmit} className="pt-4 border-t-2 border-slate-200 space-y-3">
                <label htmlFor="fisherman-query" className="block text-base font-bold text-slate-950">
                  {labels.questionLabel}
                </label>
                <textarea
                  id="fisherman-query"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  rows={3}
                  placeholder={labels.questionPlaceholder}
                  className="w-full p-4 rounded-2xl border-2 border-slate-900 bg-white text-slate-950 text-base sm:text-lg font-medium leading-snug resize-none"
                />

                {voiceNotice && (
                  <p className="text-sm font-semibold text-amber-900" role="status">
                    {voiceNotice}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row items-stretch gap-3">
                  <button
                    type="button"
                    onClick={handleVoiceToggle}
                    className={`min-h-[56px] px-5 rounded-2xl border-2 font-bold text-base flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-transform active:scale-[0.98] whitespace-nowrap ${
                      isListening
                        ? 'bg-red-800 border-red-950 text-white'
                        : 'bg-white border-slate-900 text-slate-950 hover:bg-slate-100'
                    }`}
                    aria-pressed={isListening}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="w-5 h-5" aria-hidden="true" />
                        <span>{labels.listeningBtn}</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-5 h-5" aria-hidden="true" />
                        <span>{labels.speakBtn}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 min-h-[56px] px-5 rounded-2xl bg-[#0B3B66] border-2 border-[#0B3B66] text-white font-bold text-base sm:text-lg flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.98] hover:bg-[#082B4C] disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                        <span>{labels.checkingBtn}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5" aria-hidden="true" />
                        <span>{labels.askBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              <div className="pt-4 border-t-2 border-slate-200">
                <div className="text-sm font-bold text-slate-700">{labels.sourceInputsTitle}</div>
                <dl className="mt-2.5 divide-y divide-slate-200 text-sm">
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-700 font-medium">{labels.waveLabel}</dt>
                    <dd className="font-bold text-slate-950 tabular-nums">
                      {currentScenario.oceanState.waveHeightMeters.toFixed(1)} m
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-700 font-medium">{labels.windLabel}</dt>
                    <dd className="font-bold text-slate-950 tabular-nums">
                      {currentScenario.oceanState.windSpeedKmh} km/h{' '}
                      {labels.compassDirections[currentScenario.oceanState.windDirection] ??
                        currentScenario.oceanState.windDirection}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-700 font-medium">{labels.alertLabel}</dt>
                    <dd className="font-bold text-slate-950 text-right">
                      {labels.alertTitles[currentScenario.id]}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-700 font-medium">{labels.boatGpsLabel}</dt>
                    <dd className="font-bold text-slate-950 tabular-nums text-right">
                      {currentScenario.boat.currentGps.lat.toFixed(4)}°N, {currentScenario.boat.currentGps.lon.toFixed(4)}°E
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-xs text-slate-600 tabular-nums">
                  {currentScenario.incoisBulletinId} <span aria-hidden="true">·</span> ₹{currentScenario.boat.dieselPriceInrPerLiter.toFixed(2)}/L
                </p>
              </div>
            </section>

            <section className="lg:col-span-7">
              {error && (
                <div
                  className="mb-5 p-5 rounded-2xl border-2 border-red-900 bg-red-50 text-red-950 flex items-start gap-3"
                  role="alert"
                >
                  <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-bold text-base">{labels.advisoryErrorTitle}</div>
                    <p className="mt-1 text-sm font-medium">{error}</p>
                  </div>
                </div>
              )}

              {loading && (
                <div
                  className="rounded-3xl border-[3px] border-slate-900 bg-white p-8 sm:p-10 flex flex-col items-center justify-center text-center min-h-[340px]"
                  aria-busy="true"
                >
                  <Loader2 className="w-12 h-12 text-[#0B3B66] animate-spin" aria-hidden="true" />
                  <div className="mt-4 font-display text-2xl font-extrabold text-slate-950">
                    {labels.checkingBtn}
                  </div>
                  <p className="mt-2 text-base text-slate-700 max-w-md">
                    {labels.harborNames[currentScenario.id]} <span aria-hidden="true">·</span> {labels.forecastWindowText[currentScenario.id]}
                  </p>
                </div>
              )}

              {!loading && advisory && (
                <AdvisoryCard
                  advisory={advisory}
                  labels={labels}
                  isSpeaking={isSpeaking}
                  onToggleSpeak={handleToggleSpeak}
                  isOfflineCached={advisoryFromCache}
                  isSavedToLog={savedAdvisoryKey === currentAdvisoryKey}
                  onSaveToLog={handleSaveAdvisoryToLog}
                />
              )}

              {!loading && !advisory && !error && (
                <div className="rounded-3xl border-[3px] border-dashed border-slate-400 bg-white p-8 sm:p-10 text-center min-h-[340px] flex flex-col items-center justify-center">
                  <Anchor className="w-12 h-12 text-[#0B3B66]" strokeWidth={2} aria-hidden="true" />
                  <h1 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold text-slate-950 max-w-md text-balance">
                    {labels.readyPrompt}
                  </h1>
                  <p className="mt-3 text-base text-slate-700 max-w-md">
                    {labels.readyActionHint}
                  </p>
                  <p className="mt-4 text-sm font-semibold text-slate-600">
                    {labels.harborNames[currentScenario.id]} <span aria-hidden="true">·</span>{' '}
                    {labels.boatNames[currentScenario.id]}
                  </p>
                </div>
              )}
            </section>
          </div>
        )}

        {/* Tab 2: Zone Map & Boundary Alert */}
        {activeTab === 'map' && (
          <ZoneMapView
            activeScenario={currentScenario}
            onSelectScenario={handleScenarioChange}
            language={language}
            speechLocale={currentLang.speechLocale}
            labels={labels}
            onSimulatedGpsChange={setSimulatedGps}
          />
        )}

        {/* Tab 3: Catch-Photo Species & Quality ID */}
        {activeTab === 'catch' && (
          <CatchIdView
            language={language}
            labels={labels}
            offlineMode={offlineMode}
            onSaveCatchToLog={handleSaveCatchToLog}
          />
        )}

        {/* Tab 4: Trip & Catch Log */}
        {activeTab === 'log' && (
          <TripLogView
            entries={logEntries}
            onRemove={(id) => setLogEntries((prev) => prev.filter((e) => e.id !== id))}
            onClearAll={() => setLogEntries([])}
            labels={labels}
            locale={currentLang.speechLocale}
          />
        )}
      </main>

      {/* Persistent One-Tap SOS Emergency Sheet */}
      <SosSheet
        open={sosOpen}
        onClose={() => setSosOpen(false)}
        boatGps={simulatedGps}
        boatName={labels.boatNames[currentScenario.id]}
        labels={labels}
        locale={currentLang.speechLocale}
      />
    </div>
  );
}
