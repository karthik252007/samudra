import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  AP_COASTAL_SCENARIOS,
  SUPPORTED_LANGUAGES,
  estimateFuel,
  getNearestPfz,
  type AdvisoryResponse,
  type CatchAnalysisResponse,
  type LanguageCode,
} from './src/data/apCoastalData.ts';
import { defaultIncoisAdapter } from './server/incoisAdapter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  te: 'Telugu (తెలుగు)',
  ta: 'Tamil (தமிழ்)',
  ml: 'Malayalam (മലയാളം)',
  hi: 'Hindi (हिन्दी)',
  en: 'simple Indian English',
};

const app = express();
app.use(express.json({ limit: '6mb' }));

app.get('/api/scenarios', (_req: Request, res: Response) => {
  res.json({
    scenarios: AP_COASTAL_SCENARIOS,
    languages: SUPPORTED_LANGUAGES,
  });
});

app.post('/api/advise', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      scenarioId?: string;
      query?: string;
      language?: string;
    };

    const scenario = AP_COASTAL_SCENARIOS.find((s) => s.id === body.scenarioId);
    if (!scenario) {
      res.status(400).json({ error: 'Please select a valid Andhra Pradesh coastal scenario.' });
      return;
    }

    const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === body.language) ?? SUPPORTED_LANGUAGES[0];
    const language = langObj.code;
    const query = (body.query || '').trim() || langObj.defaultQuery;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
      return;
    }

    // Deterministic calculations via INCOIS adapter (live -> cached -> AP mock fallback)
    const contract = await defaultIncoisAdapter.fetchAdvisory(scenario.id, { language });
    const baseNearest = getNearestPfz(scenario);
    const nearestPfz = {
      zone: {
        ...baseNearest.zone,
        name: contract.zone.name,
        lat: contract.zone.lat,
        lon: contract.zone.lon,
        likelySpecies: contract.zone.species,
      },
      distanceKm: contract.zone.distanceKm,
      distanceNm: contract.zone.distanceNm,
      bearingDegrees: contract.zone.bearingDeg,
      compassDirection: contract.zone.direction,
    };
    const baseFuel = estimateFuel(contract.zone.distanceKm, contract.oceanState.waveHeightM, scenario.boat);
    const fuel = {
      ...baseFuel,
      liters: contract.fuel.liters,
      estimatedCostInr: contract.fuel.costInr,
    };
    const oceanState = {
      ...scenario.oceanState,
      waveHeightMeters: contract.oceanState.waveHeightM,
      swellMeters: contract.oceanState.swellHeightM,
      windSpeedKmh: Math.round(contract.oceanState.windSpeedMs * 3.6),
      forecastWindow: contract.validWindow,
      sstC: contract.oceanState.sstC,
    };
    const verdict = contract.verdict;

    const fusionPrompt = [
      `Fisherman question: "${query}"`,
      `Respond strictly in ${LANGUAGE_NAMES[language]} using natural, everyday coastal spoken phrasing (no technical jargon, no acronyms like PFZ or INCOIS in spoken sentences unless briefly clear).`,
      `Computed deterministic safety verdict (DO NOT change or contradict this verdict): ${verdict}`,
      `Harbor: ${contract.harbor} (${scenario.district})`,
      `Boat: ${scenario.boat.name}, GPS ${scenario.boat.currentGps.lat.toFixed(4)}N, ${scenario.boat.currentGps.lon.toFixed(4)}E`,
      `Ocean state (${oceanState.forecastWindow}): wave ${oceanState.waveHeightMeters} m, swell ${oceanState.swellMeters} m, wind ${oceanState.windSpeedKmh} km/h from ${oceanState.windDirection}, SST ${oceanState.sstC}°C, visibility ${oceanState.visibilityKm} km`,
      `Alert status: ${scenario.cycloneAlert.severity} — ${scenario.cycloneAlert.title}. ${scenario.cycloneAlert.bulletin}`,
      `Nearest fishing zone: ${nearestPfz.zone.name} (${nearestPfz.zone.landmark}), bearing ${nearestPfz.compassDirection} (${nearestPfz.bearingDegrees}°), distance ${nearestPfz.distanceKm} km (${nearestPfz.distanceNm} NM), depth ${nearestPfz.zone.depthMeters} m, likely catch: ${nearestPfz.zone.likelySpecies.join(', ')}`,
      `Round-trip fuel estimate: ${fuel.liters} liters diesel (~₹${fuel.estimatedCostInr}), ~${fuel.estimatedRoundTripHours} hrs round-trip travel (sea-state factor ${fuel.seaStateFactor}x).`,
      verdict === 'STAY'
        ? 'Because verdict is STAY, tell the fisherman clearly NOT to go out tomorrow, mention the cyclone/high-wave risk, and do NOT encourage sailing to the fish zone (just note distance only as reference).'
        : verdict === 'CAUTION'
          ? 'Because verdict is CAUTION, advise extra care, early return before winds strengthen, life jackets, and keeping mobile/radio charged.'
          : 'Because verdict is GO, clearly confirm fair weather, give bearing/distance to the zone, likely fish, and fuel needed.',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are Samudra Saathi, a calm, trustworthy voice-first fishing co-pilot for Indian artisanal fishermen along the Andhra Pradesh coast. Always prioritize human safety over catch yield. Keep spoken summaries concise (2 to 3 short sentences, easy to hear aloud over harbor noise) in the exact requested language script.',
      input: fusionPrompt,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summarySpoken: {
              type: 'string',
              description: '2-3 short, natural spoken-style sentences in the requested language answering safety, where to go (or stay ashore), and fuel.',
            },
            safetyReason: {
              type: 'string',
              description: 'One short plain-language sentence in the requested language explaining the wave, wind, or cyclone reason for the verdict.',
            },
            zoneTip: {
              type: 'string',
              description: 'One short sentence in the requested language naming the fish zone direction/likely fish (or stating advisory is suspended if STAY).',
            },
            cautionNote: {
              type: 'string',
              description: 'One short actionable safety precaution sentence in the requested language.',
            },
          },
          required: ['summarySpoken', 'safetyReason', 'zoneTip', 'cautionNote'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received an empty advisory response from Gemini. Please try again.' });
      return;
    }

    let parsed: {
      summarySpoken: string;
      safetyReason: string;
      zoneTip: string;
      cautionNote: string;
    };

    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: 'Gemini returned an unreadable format. Please try again.' });
      return;
    }

    const payload: AdvisoryResponse = {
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
      fuelLabelType: contract.fuel.labelType,
    };

    res.json({
      ...payload,
      contract: {
        ...contract,
        summary: parsed.summarySpoken,
      },
    });
  } catch (err: unknown) {
    const errorObj = err as { status?: number; message?: string };
    const status = typeof errorObj?.status === 'number' && errorObj.status >= 400 && errorObj.status < 600
      ? errorObj.status
      : 500;
    const message = errorObj?.message || 'Failed to generate fishing advisory.';

    if (status === 403 || message.includes('API_KEY_INVALID')) {
      res.status(status).json({
        error: 'Gemini API key was rejected. Please check your key in Settings > Secrets.',
      });
      return;
    }

    if (status === 429) {
      res.status(429).json({
        error: 'Gemini API quota reached. Please wait a moment or check your billing settings in Settings > Secrets.',
      });
      return;
    }

    res.status(status).json({ error: message });
  }
});

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

app.post('/api/analyze-catch', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      imageBase64?: string;
      mimeType?: string;
      language?: string;
    };

    const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === body.language) ?? SUPPORTED_LANGUAGES[0];
    const language = langObj.code;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
      return;
    }

    const mimeType = (body.mimeType || '').toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({ error: 'Please upload a JPEG, PNG, or WebP fish photo.' });
      return;
    }

    const cleanedBase64 = (body.imageBase64 || '').replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
    if (!cleanedBase64 || cleanedBase64.length < 100) {
      res.status(400).json({ error: 'Image data is empty or invalid. Please select a valid photo.' });
      return;
    }

    const promptText = [
      'Inspect this fishing catch photo from the Andhra Pradesh coast (Bay of Bengal, India).',
      `Respond in ${LANGUAGE_NAMES[language]} for speciesLocal, gradeReason, marketGuidance, and estimatedPricePerKgInr (keep speciesCommon in clear English).`,
      'Assess freshness carefully using visible indicators: eye clarity/bulge, gill redness if visible, skin sheen/scales, and firmness/ice storage.',
      'Be honest if the image does not clearly show a fish (note uncertainty in gradeReason and still follow the schema safely).',
      'Keep estimatedPricePerKgInr short and realistic as an AP harbor auction range without parenthetical labels like "(rough)" (e.g., "₹280 – ₹340 / kg").',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are Samudra Saathi, a coastal fisheries advisor helping Andhra Pradesh small-scale fishermen identify fish species and evaluate freshness honestly to negotiate fair harbor prices. Keep every explanation concise, practical, and easy to read on a phone in sunlight.',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: cleanedBase64,
        },
        {
          type: 'text',
          text: promptText,
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            speciesCommon: {
              type: 'string',
              description: 'Common English species name (e.g., Indian Mackerel, King Seer Fish).',
            },
            speciesLocal: {
              type: 'string',
              description: 'Local coastal name in the requested language script.',
            },
            qualityGrade: {
              type: 'string',
              enum: ['A', 'B', 'C'],
              description: 'Visual freshness grade: A (prime), B (standard), C (sell or process quickly).',
            },
            gradeReason: {
              type: 'string',
              description: '1-2 short sentences in the requested language describing visible eyes, gills, skin, or ice condition.',
            },
            marketGuidance: {
              type: 'string',
              description: '1-2 short practical sentences in the requested language on icing, sorting, or harbor selling strategy.',
            },
            estimatedPricePerKgInr: {
              type: 'string',
              description: 'Short rough AP harbor price range string in INR per kg.',
            },
          },
          required: [
            'speciesCommon',
            'speciesLocal',
            'qualityGrade',
            'gradeReason',
            'marketGuidance',
            'estimatedPricePerKgInr',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Received an empty analysis from Gemini. Please try again.' });
      return;
    }

    let parsed: Omit<CatchAnalysisResponse, 'language'>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: 'Gemini returned an unreadable format. Please try again.' });
      return;
    }

    const grade = parsed.qualityGrade === 'A' || parsed.qualityGrade === 'B' || parsed.qualityGrade === 'C'
      ? parsed.qualityGrade
      : 'B';

    const payload: CatchAnalysisResponse = {
      language,
      speciesCommon: parsed.speciesCommon,
      speciesLocal: parsed.speciesLocal,
      qualityGrade: grade,
      gradeReason: parsed.gradeReason,
      marketGuidance: parsed.marketGuidance,
      estimatedPricePerKgInr: parsed.estimatedPricePerKgInr,
    };

    res.json(payload);
  } catch (err: unknown) {
    const errorObj = err as { status?: number; message?: string };
    const status = typeof errorObj?.status === 'number' && errorObj.status >= 400 && errorObj.status < 600
      ? errorObj.status
      : 500;
    const message = errorObj?.message || 'Failed to analyze catch photo.';

    if (status === 403 || message.includes('API_KEY_INVALID')) {
      res.status(status).json({
        error: 'Gemini API key was rejected. Please check your key in Settings > Secrets.',
      });
      return;
    }

    if (status === 429) {
      res.status(429).json({
        error: 'Gemini API quota reached. Please wait a moment or check your billing settings in Settings > Secrets.',
      });
      return;
    }

    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Samudra Saathi server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
