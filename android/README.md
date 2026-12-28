# Samudra Saathi Offline Companion (Android)

Standalone Kotlin + Jetpack Compose scaffold for offline, at-sea operation powered by **Gemma 4 E2B** via **LiteRT-LM (`0.20.0`)**.

- **Shared Contract:** Mirrors [`contracts/advisory-schema.json`](../contracts/advisory-schema.json) 1:1 in [`AdvisoryContract.kt`](app/src/main/java/in/samudrasaathi/offline/contract/AdvisoryContract.kt) with strict `ignoreUnknownKeys = false`.
- **Zero-Signal Ready:** Local Andhra Pradesh maritime boundary geofence ([`MaritimeBoundaryChecker.kt`](app/src/main/java/in/samudrasaathi/offline/geofence/MaritimeBoundaryChecker.kt)), cached advisory summary, and one-tap **SOS (Indian Coast Guard `1554`)** all work with no network connection.
- **No APK Model Bundling:** The `gemma-4-E2B-it.litertlm` file (~2.6 GB) is **never** placed in `assets/` or bundled inside the APK. It is loaded at runtime from device storage.

---

## 1. Download `gemma-4-E2B-it.litertlm` (~2.6 GB)

Download the quantized LiteRT-LM model from Hugging Face (`litert-community/gemma-4-E2B-it-litert-lm`) on your PC first. (If the repository requires accepting the Gemma license, log in first with `huggingface-cli login` or pass your HF token header.)

### Option A — Hugging Face CLI (Recommended)
```bash
pip install -U huggingface_hub
huggingface-cli download litert-community/gemma-4-E2B-it-litert-lm gemma-4-E2B-it.litertlm --local-dir .
```

### Option B — `curl`
```bash
curl -L -o gemma-4-E2B-it.litertlm \
  "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it.litertlm"
```

---

## 2. Build & Install the App

1. Open the `android/` directory in **Android Studio** (Ladybug or newer, JDK 17, Android SDK 35).
2. Let Gradle sync (`com.google.ai.edge.litertlm:litertlm-android:0.20.0`, `minSdk = 24`).
3. Connect a physical Android device with **USB Debugging** enabled (recommended: 6 GB+ RAM, ARM64) and run the `app` configuration.

---

## 3. Push the Model via `adb push`

`GemmaOfflineEngine` checks both paths below on device storage and loads the first readable file it finds.

### Option A — Direct External App Files Directory (Simplest)
```bash
adb shell mkdir -p /sdcard/Android/data/in.samudrasaathi.offline/files
adb push gemma-4-E2B-it.litertlm /sdcard/Android/data/in.samudrasaathi.offline/files/gemma-4-E2B-it.litertlm
```

### Option B — Internal App `files/` Directory (Debug builds via `run-as`)
```bash
adb push gemma-4-E2B-it.litertlm /data/local/tmp/gemma-4-E2B-it.litertlm
adb shell run-as in.samudrasaathi.offline mkdir -p files
adb shell run-as in.samudrasaathi.offline cp /data/local/tmp/gemma-4-E2B-it.litertlm files/gemma-4-E2B-it.litertlm
adb shell rm /data/local/tmp/gemma-4-E2B-it.litertlm
```

Verify the file size (~2.6 GB) on device:
```bash
adb shell ls -lh /sdcard/Android/data/in.samudrasaathi.offline/files/gemma-4-E2B-it.litertlm
```

---

## 4. Test Offline (Airplane Mode)

1. Turn on **Airplane Mode** on the device.
2. Launch **Samudra Saathi Offline** (or tap **Check Storage & Retry** if already open).
3. Wait for the status banner to show **On-Device Model Ready (GPU)** or **(CPU)** fallback.
4. Drag the drift slider or tap **Test Crossing** to trigger the local maritime-boundary warning card with zero signal.
5. Tap **Ask Offline** to stream a concise response from Gemma 4 E2B grounded in the cached advisory and geofence state.
6. Tap **SOS** to verify GPS coordinates, nearest AP harbor bearing/distance, **Call Indian Coast Guard 1554**, and **Copy Distress SMS**.

---

## 5. Architecture & Lifecycle Notes

- **GPU Native Libraries:** `AndroidManifest.xml` declares `libvndksupport.so`, `libOpenCL.so`, `libOpenCL-pixel.so`, `libOpenCL-car.so`, and `libcdsprpc.so` with `android:required="false"` so OpenCL GPU acceleration works on Android 12+ while falling back safely on devices missing vendor drivers.
- **Dedicated Thread & Safe Teardown (`GemmaOfflineEngine.kt`):**
  - Runs `Engine(config).initialize()`, `createConversation()`, `sendMessageAsync()`, `cancelProcess()`, and `close()` on a single dedicated background executor (`gemma-litertlm-engine`) — never on the main thread.
  - Tracks `isEngineInitialized` and never calls `engine.close()` if initialization failed.
  - Calls `conversation.cancelProcess()` before closing if a stream is active.
  - `OfflineCompanionViewModel.onCleared()` invokes `engine.shutdownAsync()` directly on the engine's executor (never inside `viewModelScope`, which is already cancelled during `onCleared()`).
- **Web App Isolation:** This scaffold is self-contained under `android/`; `src/`, `server/`, `tests/`, and `contracts/` are untouched.
