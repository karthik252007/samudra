package `in`.samudrasaathi.offline.engine

import android.content.Context
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.SamplerConfig
import `in`.samudrasaathi.offline.contract.AdvisoryContract
import `in`.samudrasaathi.offline.contract.FuelLabelType
import `in`.samudrasaathi.offline.geofence.BoundaryCheckResult
import `in`.samudrasaathi.offline.geofence.BoundaryStatus
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.withContext
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

sealed interface EngineStatus {
    data object Idle : EngineStatus
    data object Initializing : EngineStatus
    data class MissingModel(val expectedPaths: List<String>) : EngineStatus
    data class Ready(val modelPath: String, val backendName: String) : EngineStatus
    data class Error(val message: String) : EngineStatus
}

/**
 * Thread-safe, lifecycle-guarded wrapper around LiteRT-LM `Engine` and `Conversation`.
 *
 * Design guarantees:
 * 1. Runs all native `initialize()`, inference, cancellation, and `close()` work on a
 *    single dedicated background thread (`gemma-litertlm-engine`) — never the main thread.
 * 2. Never bundles `.litertlm` weights inside `assets/` or the APK; loads only from an
 *    absolute file path on device storage (`files/gemma-4-E2B-it.litertlm`).
 * 3. Never calls `engine.close()` if initialization failed or already closed.
 * 4. Calls `conversation.cancelProcess()` before closing if a stream is active.
 * 5. `shutdownAsync()` runs on the dedicated executor itself, NOT inside `viewModelScope`.
 */
class GemmaOfflineEngine(context: Context) {
    private val appContext: Context = context.applicationContext

    private val engineExecutor = Executors.newSingleThreadExecutor { runnable ->
        Thread(runnable, "gemma-litertlm-engine").apply { isDaemon = true }
    }
    private val engineDispatcher = engineExecutor.asCoroutineDispatcher()

    private val isEngineInitialized = AtomicBoolean(false)
    private val isStreaming = AtomicBoolean(false)
    private val isShutdownRequested = AtomicBoolean(false)

    @Volatile
    private var engine: Engine? = null

    @Volatile
    private var activeConversation: Conversation? = null

    @Volatile
    private var currentBackendName: String = "UNINITIALIZED"

    fun candidateModelPaths(): List<File> {
        val list = mutableListOf<File>()
        // Primary app-internal path: /data/user/0/in.samudrasaathi.offline/files/gemma-4-E2B-it.litertlm
        list.add(File(appContext.filesDir, MODEL_FILE_NAME))
        // External app-specific path (easy target for `adb push` without `run-as`)
        appContext.getExternalFilesDir(null)?.let { extDir ->
            list.add(File(extDir, MODEL_FILE_NAME))
        }
        return list
    }

    private fun resolveExistingModelFile(): File? {
        return candidateModelPaths().firstOrNull { file ->
            file.exists() && file.isFile && file.canRead() && file.length() > 0L
        }
    }

    suspend fun initialize(): EngineStatus = withContext(engineDispatcher) {
        if (isShutdownRequested.get()) {
            return@withContext EngineStatus.Error("Engine has been shut down.")
        }

        if (isEngineInitialized.get() && engine != null) {
            val existing = resolveExistingModelFile()?.absolutePath ?: MODEL_FILE_NAME
            return@withContext EngineStatus.Ready(existing, currentBackendName)
        }

        val modelFile = resolveExistingModelFile()
        if (modelFile == null) {
            val expected = candidateModelPaths().map { it.absolutePath }
            return@withContext EngineStatus.MissingModel(expected)
        }

        // Try GPU first (requires <uses-native-library> entries in AndroidManifest.xml),
        // then fall back safely to CPU without calling close() on a failed Engine instance.
        val backends = listOf("GPU" to Backend.GPU(), "CPU" to Backend.CPU())
        var lastError: Throwable? = null

        for ((label, backend) in backends) {
            if (isShutdownRequested.get()) {
                return@withContext EngineStatus.Error("Initialization aborted due to shutdown.")
            }

            var candidateEngine: Engine? = null
            var initSucceeded = false
            try {
                val config = EngineConfig(
                    modelPath = modelFile.absolutePath,
                    backend = backend
                )
                candidateEngine = Engine(config)
                candidateEngine.initialize()
                initSucceeded = true

                engine = candidateEngine
                currentBackendName = label
                isEngineInitialized.set(true)
                return@withContext EngineStatus.Ready(modelFile.absolutePath, label)
            } catch (t: Throwable) {
                lastError = t
                // Explicitly do NOT call close() when initialize() did not succeed.
                if (initSucceeded && candidateEngine != null) {
                    runCatching { candidateEngine.close() }
                }
            }
        }

        val detail = lastError?.localizedMessage ?: "Unknown LiteRT-LM initialization error."
        EngineStatus.Error("Could not initialize Gemma 4 E2B: $detail")
    }

    /**
     * Streams tokens from Gemma 4 E2B grounded with the cached advisory contract
     * and the current local maritime-boundary geofence reading.
     */
    fun askOffline(
        userQuestion: String,
        cachedAdvisory: AdvisoryContract,
        boundary: BoundaryCheckResult,
        boatLat: Double,
        boatLon: Double
    ): Flow<String> = flow {
        if (isShutdownRequested.get()) {
            throw IllegalStateException("Engine is shut down.")
        }
        val initializedEngine = engine
        if (!isEngineInitialized.get() || initializedEngine == null) {
            throw IllegalStateException("Gemma 4 E2B model is not initialized.")
        }

        // Cancel any previous generation before opening a fresh conversation turn.
        if (isStreaming.get()) {
            runCatching { activeConversation?.cancelProcess() }
        }
        closeActiveConversationLocked()

        val conversationConfig = ConversationConfig(
            systemInstruction = Contents.of(FISHERMAN_SYSTEM_PROMPT),
            samplerConfig = SamplerConfig(
                topK = 20,
                topP = 0.9,
                temperature = 0.4
            )
        )

        val conversation = initializedEngine.createConversation(conversationConfig)
        activeConversation = conversation
        isStreaming.set(true)

        val groundedPrompt = buildGroundedPrompt(
            userQuestion = userQuestion,
            advisory = cachedAdvisory,
            boundary = boundary,
            boatLat = boatLat,
            boatLon = boatLon
        )

        try {
            conversation.sendMessageAsync(groundedPrompt).collect { chunk ->
                val text = chunk.toString()
                if (text.isNotEmpty()) {
                    emit(text)
                }
            }
        } catch (ce: CancellationException) {
            runCatching { conversation.cancelProcess() }
            throw ce
        } finally {
            isStreaming.set(false)
            // Keep conversation safe to close after stream completes or cancels.
            closeActiveConversationLocked()
        }
    }.flowOn(engineDispatcher)

    /**
     * Safely requests cancellation of an active streaming turn without blocking the main thread.
     */
    fun cancelActiveGeneration() {
        if (isShutdownRequested.get() || !isStreaming.get()) return
        val conv = activeConversation ?: return
        engineExecutor.execute {
            if (isStreaming.get()) {
                runCatching { conv.cancelProcess() }
            }
        }
    }

    /**
     * Schedules safe teardown directly on the dedicated engine thread.
     * Safe to invoke from `ViewModel.onCleared()` because it does NOT depend on `viewModelScope`.
     */
    fun shutdownAsync() {
        if (!isShutdownRequested.compareAndSet(false, true)) return

        engineExecutor.execute {
            try {
                // 1. Cancel any active stream first.
                val conv = activeConversation
                if (conv != null) {
                    if (isStreaming.get()) {
                        runCatching { conv.cancelProcess() }
                        isStreaming.set(false)
                    }
                    runCatching { conv.close() }
                    activeConversation = null
                }

                // 2. Only close the Engine if initialize() actually succeeded.
                if (isEngineInitialized.getAndSet(false)) {
                    val eng = engine
                    engine = null
                    if (eng != null) {
                        runCatching { eng.close() }
                    }
                } else {
                    engine = null
                }
            } finally {
                engineExecutor.shutdown()
            }
        }
    }

    private fun closeActiveConversationLocked() {
        val conv = activeConversation ?: return
        activeConversation = null
        runCatching { conv.close() }
    }

    private fun buildGroundedPrompt(
        userQuestion: String,
        advisory: AdvisoryContract,
        boundary: BoundaryCheckResult,
        boatLat: Double,
        boatLon: Double
    ): String {
        val fuelLabel = if (advisory.fuel.labelType == FuelLabelType.FUEL_SAVED) {
            "Fuel saved by staying ashore"
        } else {
            "Estimated round-trip fuel"
        }
        val boundaryNote = when (boundary.status) {
            BoundaryStatus.CROSSED -> "CRITICAL: Boundary CROSSED (${boundary.distanceKm} km past line). Turn WEST immediately!"
            BoundaryStatus.APPROACHING -> "WARNING: Approaching boundary (${boundary.distanceKm} km away). Steer WEST."
            BoundaryStatus.SAFE -> "SAFE: Inside permitted corridor (${boundary.distanceKm} km west of boundary)."
        }

        return """
            |CACHED ADVISORY CONTEXT:
            |- Verdict: ${advisory.verdict}
            |- Harbor: ${advisory.harbor}
            |- Window: ${advisory.validWindow}
            |- Nearest Zone: ${advisory.zone.name} (${advisory.zone.direction} ${advisory.zone.bearingDeg.toInt()}°, ${advisory.zone.distanceKm} km / ${advisory.zone.distanceNm} NM)
            |- Species: ${advisory.zone.species.joinToString(", ")}
            |- Ocean: Wave ${advisory.oceanState.waveHeightM} m, Wind ${advisory.oceanState.windSpeedMs} m/s, Swell ${advisory.oceanState.swellHeightM} m, SST ${advisory.oceanState.sstC}°C
            |- $fuelLabel: ${advisory.fuel.liters} L (₹${advisory.fuel.costInr.toInt()} at ₹${advisory.fuel.ratePerLiterInr}/L)
            |- Boat GPS: ${"%.4f".format(boatLat)}°N, ${"%.4f".format(boatLon)}°E
            |- Geofence: $boundaryNote
            |
            |FISHERMAN QUESTION: $userQuestion
        """.trimMargin()
    }

    companion object {
        const val MODEL_FILE_NAME = "gemma-4-E2B-it.litertlm"

        const val FISHERMAN_SYSTEM_PROMPT =
            "You are Samudra Saathi Offline, a calm, safety-first maritime co-pilot for Indian artisanal fishermen operating without mobile signal. " +
                "Reply in 2 to 4 short, clear sentences suitable for reading in bright sunlight. " +
                "Always state the exact safety verdict (GO, CAUTION, or STAY) first and never contradict it. " +
                "Include nearest fishing zone bearing and distance when safe, mention fuel estimate (or fuel saved ashore for STAY), " +
                "warn immediately to steer WEST toward shore if approaching or crossing the maritime boundary, " +
                "and remind fishermen in emergencies to call Indian Coast Guard 1554 or send their GPS coordinates via SOS."
    }
}
