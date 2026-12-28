# Research: Samudra Saathi (RPI Phase 1)

> **Context Engineering Workflow:** `/research_codebase` output  
> **Human Review Gate:** Verify data sources, technical assumptions, and offline constraints before proceeding to `/create_plan ./research.md`.  
> **Project:** Samudra Saathi — Voice-first AI co-pilot for Indian artisanal & small-scale fishers  
> **Author:** Devaraju Karthik Raju (Arborvitae.ai)  
> **Pilot Scope:** Andhra Pradesh Coastline (Sprint MVP)

---

## 1. Problem Space & User Context

* **Scale of Impact:** $\sim 7\text{ million}$ people along India's $8{,}100\text{ km}$ coastline depend on fishing for their daily livelihood.
* **Current Information Bottleneck:** The Indian National Centre for Ocean Information Services (**INCOIS**) publishes daily advisories for $14$ coastal sectors in complex formats:
  * Potential Fishing Zone (PFZ) maps and raw latitude/longitude coordinate tables
  * Ocean-state forecasts (wave height, swell, wind speed, currents)
  * SMS text alerts (often dense, jargon-heavy, or English/limited regional text)
* **Core Daily Risks (The 3 Problems):**
  1. **Wasted fuel:** Navigating without accurate bearing/distance to active PFZs or optimal routing.
  2. **Rough seas:** Unexpected weather, high swells, or cyclone conditions.
  3. **Maritime boundary crossings:** Accidental drift into restricted or international waters, compounded by zero cellular connectivity at sea.

---

## 2. Functional Requirements (from Explainer Deck)

### A. Shore / Pre-Trip (Online)
* **Voice-First Multilingual Q&A:** Fishers ask natural-language questions (e.g., *"Is it safe to go out tomorrow, and where should I fish?"*) in **Telugu, Tamil, Malayalam, Hindi**, and additional Indian languages.
* **Data Fusion Engine:** Reason jointly over:
  * INCOIS PFZ advisories
  * Ocean-state forecasts & cyclone alerts
  * Boat's current GPS coordinates
* **Actionable Single-Answer Output:**
  * Safety verdict: **Go**, **Caution**, or **Stay**
  * Nearest fish zone with **bearing** and **distance**
  * Estimated **fuel consumption**

### B. At Sea (Offline / Zero Signal)
* **On-Device Voice Q&A:** Local inference with no cellular signal required.
* **Maritime-Boundary Warning:** Local geofencing against stored maritime boundary polygons with audio/visual alerts.
* **One-Tap SOS:** Emergency trigger capturing last known GPS coordinates (queued for SMS/radio/opportunistic relay).

### C. On Shore (Post-Trip)
* **Catch Photo $\to$ Insight:** Image-based species identification and quality grading.
* **Trip Log:** Persistent catch and trip records to help fishers negotiate better prices at the harbor.

---

## 3. Target Technology Stack & Architecture

| Layer | Technology | Role in MVP |
| :--- | :--- | :--- |
| **Voice Interface** | Gemini Live API | Real-time, native-audio bidirectional conversation in Indian languages (Telugu primary for AP pilot). |
| **Reasoning & Agent** | Gemini 4 Argon + ADK (Agent Development Kit) | Orchestrates tool calls (INCOIS advisory parser, weather/ocean state, GPS/distance calculator) and synthesizes `Go / Caution / Stay`. |
| **Offline at Sea** | Gemma 4 ($E2B$ / $E4B$) on Android via AICore or LiteRT | On-device inference for voice/text Q&A, boundary warning explanations, and cached advisory lookup with zero connectivity. |
| **Maps & Geofencing** | Google Maps SDK | PFZ overlays, vessel position tracking, and maritime boundary geofence rendering. |
| **Backend & Data** | Firebase + Cloud Run | Fast hosting for the ADK agent, advisory ingestion/parsing microservices, auth, and trip-log persistence. |
| **Rapid Prototyping** | Google AI Studio + Antigravity | Prompt/tool validation and accelerated MVP scaffolding. |

---

## 4. Technical Unknowns & Subagent Research Targets

Before locking the implementation plan, the following constraints should be validated during this review gate:

1. **INCOIS Data Ingestion Format:** Confirm whether the AP pilot will parse live INCOIS endpoints/RSS/PDFs/SMS feeds or start with a curated mock/snapshot dataset + real parser interface.
2. **Fuel Estimate Formula:** Define a lightweight heuristic (e.g., $\text{Fuel} = \frac{2 \times d}{v_{\text{cruise}}} \times r_{\text{burn}}$, adjusted for sea-state factor) configurable by boat class (motorized vs. mechanized).
3. **Offline Sync Strategy:** Determine what must be cached on-device prior to departure (latest PFZ GeoJSON, AP maritime boundary polygon, 24–48 hr ocean-state summary, compressed audio prompts).
4. **On-Device Model Footprint:** Verify target Android RAM/storage budget for Gemma 4 $E2B$ vs. $E4B$ via LiteRT/AICore to ensure smooth offline performance on mid-tier phones used by fishers.
5. **Catch-Photo Grading Rubric:** Define the initial species list for the Andhra Pradesh pilot and simple visual quality criteria (e.g., eye clarity, gill/skin condition, size estimate) for the vision prompt.

---

## 5. Human Review Checklist

- [ ] Scope confirmed for **Andhra Pradesh pilot** (Telugu-first, English fallback).
- [ ] MVP demo pillars confirmed: **Voice Agent**, **Advisory Parser**, **Zone Map with Boundary Alert**, **Catch-Photo Species ID**.
- [ ] Ready to pass `./research.md` into `/create_plan ./research.md`.