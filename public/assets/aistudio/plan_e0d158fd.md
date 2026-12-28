# Implementation Plan: Samudra Saathi (RPI Phase 2)

> **Context Engineering Workflow:** `/create_plan ./research.md` output  
> **Human Review Gate:** Approve architecture, milestones, and acceptance criteria before running `/implement_plan ./plan.md`.  
> **Target Milestone:** Sprint MVP Demo — Andhra Pradesh Pilot

---

## 1. Architecture Overview

```text
[ Android App (Online + Offline) ]
   ├── Voice UI (Gemini Live API - Online / Gemma 4 E2B/E4B LiteRT - Offline)
   ├── Maps & Geofence Engine (Google Maps + Local Boundary Polygon Check)
   ├── Camera Capture (Catch Photo -> Species ID & Grading)
   └── Local Cache (SQLite / SharedPrefs: PFZ GeoJSON, Weather, Trip Logs, SOS Queue)
                │
                ▼ (HTTPS / WebSocket when online)
[ Cloud Run — ADK Agent Service (Gemini 4 Argon) ]
   ├── Tool: get_incois_advisory(sector="AP", lat, lon)
   ├── Tool: get_ocean_state_forecast(lat, lon)
   ├── Tool: compute_nearest_pfz_and_fuel(boat_gps, pfz_list, boat_profile)
   └── Tool: analyze_catch_photo(image_ref)
                │
                ▼
[ Firebase (Firestore + Storage + Auth) ]
   ├── /advisories/{date}_{sector}
   ├── /boundaries/ap_maritime_geojson
   └── /users/{uid}/trips/{tripId}
```

---

## 2. Phase-by-Phase Implementation Plan

### Phase 1: Data Layer & INCOIS Advisory Parser (Cloud Run + Firebase)
* **Tasks:**
  1. Define JSON schemas for `Advisory`, `PFZZone`, `OceanState`, `BoatProfile`, and `TripLog`.
  2. Build an advisory parser service on Cloud Run that converts INCOIS PFZ coordinates, wave/wind summaries, and cyclone alerts into structured GeoJSON stored in Firestore.
  3. Seed a representative Andhra Pradesh coastal dataset (including 1 valid PFZ, 1 rough-sea alert, and 1 maritime boundary polygon) for deterministic demo testing.
* **Acceptance Criteria:**
  * `GET /advisories/ap/latest` returns valid JSON with safety parameters and PFZ coordinates in $< 500\text{ ms}$.

### Phase 2: ADK Reasoning Agent (`Gemini 4 Argon`)
* **Tasks:**
  1. Implement deterministic Python/TS tools registered with ADK:
     * `get_nearest_pfz(lat, lon)` — Haversine distance and compass bearing.
     * `estimate_fuel(distance_km, sea_state)` — returns liters and cost estimate.
     * `evaluate_safety(wave_height, wind_speed, cyclone_alert)` — returns `GO`, `CAUTION`, or `STAY` with brief reasoning.
  2. Configure the Gemini 4 Argon system prompt to fuse all tool outputs into one concise, fisherman-friendly response (prioritizing safety over yield).
  3. Expose the agent via a Cloud Run endpoint and validate tool-calling traces in Google AI Studio.
* **Acceptance Criteria:**
  * Query *"Is it safe to go out tomorrow, and where should I fish?"* triggers all relevant tools and returns a clear verdict + bearing + distance + fuel estimate.

### Phase 3: Voice-First Interface (`Gemini Live API`)
* **Tasks:**
  1. Integrate Gemini Live API for real-time, bidirectional native-audio conversation.
  2. Wire Telugu (primary) and English/Hindi system instructions so spoken responses remain short, clear, and free of technical jargon.
  3. Bind Live API tool calls to the Phase 2 ADK reasoning endpoint.
* **Acceptance Criteria:**
  * End-to-end spoken Telugu query returns a natural spoken `Go / Caution / Stay` answer with bearing and distance.

### Phase 4: Zone Map & Maritime Boundary Alert (Google Maps + Offline Geofence)
* **Tasks:**
  1. Render coastal PFZ polygons/markers, current boat GPS, and the maritime boundary line on Google Maps.
  2. Implement a local point-in-polygon / distance-to-boundary checker (works 100% offline using cached GeoJSON).
  3. Add a simulated GPS toggle for the demo to trigger an immediate audio/visual **Boundary Warning** and test the **One-Tap SOS** queue.
* **Acceptance Criteria:**
  * Moving the simulated boat pin across the boundary threshold triggers an alert without requiring network access.

### Phase 5: Offline At-Sea Mode (`Gemma 4` On-Device)
* **Tasks:**
  1. Integrate Gemma 4 ($E2B$ or $E4B$) via AICore / LiteRT on Android.
  2. Pre-trip sync: cache the latest parsed advisory, ocean-state summary, and boundary coordinates on device.
  3. Implement connectivity detection to seamlessly fall back to on-device Q&A when out of mobile range.
* **Acceptance Criteria:**
  * With airplane mode enabled, the app answers basic questions using the cached advisory and still runs the boundary geofence.

### Phase 6: On-Shore Catch Photo $\to$ Insight & Trip Log
* **Tasks:**
  1. Build the camera capture screen and upload/inline image handler.
  2. Prompt Gemini vision to return: likely species (tailored to AP coast), freshness/quality grade, and a short justification.
  3. Save the result into Firebase `/trips` alongside date, zone, and fuel estimate.
* **Acceptance Criteria:**
  * Uploading a catch photo returns a structured species + grade card and appends a new entry to the trip log.

---

## 3. MVP Demo Script (4-Step Flow)
1. **Ask by Voice (Online):** Ask in Telugu if it is safe to go out tomorrow $\to$ hear **Go / Caution / Stay**, bearing, distance, and fuel estimate.
2. **Inspect Zone Map:** Show the parsed INCOIS PFZ overlay and vessel position on Google Maps.
3. **Go Offline & Cross Boundary:** Toggle airplane mode $\to$ query **Gemma 4** locally $\to$ move boat pin across the geofence to trigger the **Boundary Alert** and **SOS**.
4. **Return to Shore:** Snap/upload a **catch photo** $\to$ display **Species ID + Quality Grade** logged in the trip history.

---

## 4. Human Review Checklist (Gate to `/implement_plan ./plan.md`)

- [ ] Confirm Android client framework (native Kotlin/Compose vs. Flutter) before Phase 3/4 code generation.
- [ ] Confirm whether Phase 1 uses live INCOIS scraping or a seeded AP snapshot + parser interface for the sprint demo.
- [ ] Confirm approval to execute `/implement_plan ./plan.md`.