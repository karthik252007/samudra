# Samudra Saathi 🌊⚓

**AI co-pilot for Indian fishermen (Andhra Pradesh pilot)** — helping small-boat fishers make fast, clear go/no-go trip decisions with multilingual advisories, maritime-boundary geofencing, catch identification, offline caching, and one-tap SOS.

---

## Live Demo

- **Web App (Google Cloud Run):** https://samudra-saathi-93618629318.asia-south1.run.app
  

## Key Features

- **GO / CAUTION / STAY Advisory Card:** Single high-contrast decision card with nearest Potential Fishing Zone (PFZ) bearing, distance, wave/wind/swell state, and round-trip fuel estimate (₹104.11/L) plus fuel-saved tracking for `STAY` days.
- **5-Language Localization:** Full UI support in **English, తెలుగు (Telugu), தமிழ் (Tamil), മലയാളം (Malayalam), and हिन्दी (Hindi)**.
- **Maritime-Boundary Geofence (Zone Map):** Local boundary distance and crossing alerts (`safe`, `approaching`, `crossed`).
- **Catch ID:** Sample catch grading and quick logging.
- **Trip & Catch Log:** Device-local log storing saved advisories, graded catches, and cumulative fuel saved on `STAY` days.
- **Offline Cache Mode:** Toggleable offline mode that serves cached advisories and local boundary checks when signal drops.
- **One-Tap SOS:** Persistent high-contrast red SOS trigger displaying GPS coordinates and Indian Coast Guard helpline **1554**.
- **INCOIS Adapter (`server/`):** Normalizes INCOIS-style PFZ and Ocean State Forecast (OSF) fields against a shared contract (`contracts/advisory-schema.json`), with graceful fallback to Andhra Pradesh mock/cached scenarios when `INCOIS_FEED_URL` is unset or unreachable.
- **Android Offline Companion Scaffold (`/android`):** Kotlin + Jetpack Compose project scaffold wired to `contracts/advisory-schema.json` and LiteRT-LM for on-device **Gemma 4 E2B** (`.litertlm` model excluded from repo; see `android/README.md` for device setup).

---

## Project Structure

```text
├── contracts/
│   └── advisory-schema.json   # Shared JSON contract (Web + Android)
├── server/                    # INCOIS adapter & backend modules
├── src/                       # React + TypeScript + Vite frontend
├── tests/                     # Unit tests (geofence, fuel, INCOIS fallback)
├── android/                   # Kotlin + Jetpack Compose offline Gemma 4 E2B scaffold
├── public/                    # Static assets
├── server.ts                  # Express server entry point
└── .env.example               # Required environment variables template
```

---

## Run Locally

**Prerequisites:** Node.js (v18+) and a Gemini API key from Google AI Studio.

1. **Install dependencies:**
   ```bash
   npm install --legacy-peer-deps
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` and add your key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   # Optional: INCOIS_FEED_URL=https://...
   ```
3. **Run unit tests:**
   ```bash
   npm test
   ```
4. **Start the app:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## Verification & Testing

Automated unit tests (`tests/`) cover:
- Maritime-boundary geofence detection (`safe`, `approaching`, `crossed`, `clamped`)
- Round-trip fuel estimation at ₹104.11/L and `STAY` `fuelSaved` labeling
- `incoisAdapter` normalization, schema contract compliance, and fallback behavior (`live` → `cached` / `mock`)
- 5-language localization checks

---

## Architecture Notes

- **Web MVP:** React + TypeScript + Node.js/Express (`server.ts`), deployable to Google Cloud Run (`asia-south1`).
- **Offline Android Companion (Scaffold):** `/android` targets `minSdk = 24` using LiteRT-LM (`gemma-4-E2B-it.litertlm` stored locally on device, never bundled in the APK or Git).

> *Safety disclaimer: Samudra Saathi is a hackathon prototype using mock/fallback coastal scenarios when no live INCOIS feed is configured. Always follow official INCOIS/IMD and Indian Coast Guard advisories before going to sea.*
