package `in`.samudrasaathi.offline.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import `in`.samudrasaathi.offline.contract.AdvisoryContract
import `in`.samudrasaathi.offline.contract.SampleCachedAdvisories
import `in`.samudrasaathi.offline.engine.EngineStatus
import `in`.samudrasaathi.offline.engine.GemmaOfflineEngine
import `in`.samudrasaathi.offline.geofence.BoundaryCheckResult
import `in`.samudrasaathi.offline.geofence.HarborInfo
import `in`.samudrasaathi.offline.geofence.MaritimeBoundaryChecker
import `in`.samudrasaathi.offline.geofence.NearestHarborResult
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ChatMessage(
    val isUser: Boolean,
    val text: String
)

data class OfflineUiState(
    val engineStatus: EngineStatus = EngineStatus.Idle,
    val cachedAdvisory: AdvisoryContract = SampleCachedAdvisories.vizagGo,
    val activeHarbor: HarborInfo = MaritimeBoundaryChecker.AP_PILOT_HARBORS.first(),
    val driftProgress: Int = 18,
    val boatLat: Double = MaritimeBoundaryChecker.AP_PILOT_HARBORS.first().lat,
    val boatLon: Double = MaritimeBoundaryChecker.AP_PILOT_HARBORS.first().lon,
    val boundary: BoundaryCheckResult = MaritimeBoundaryChecker.checkBoundaryStatus(
        MaritimeBoundaryChecker.AP_PILOT_HARBORS.first().lat,
        MaritimeBoundaryChecker.AP_PILOT_HARBORS.first().lon
    ),
    val nearestHarbor: NearestHarborResult = MaritimeBoundaryChecker.findNearestHarbor(
        MaritimeBoundaryChecker.AP_PILOT_HARBORS.first().lat,
        MaritimeBoundaryChecker.AP_PILOT_HARBORS.first().lon
    ),
    val questionInput: String = "Is it safe to go out, and where is the nearest fish zone?",
    val messages: List<ChatMessage> = emptyList(),
    val isGenerating: Boolean = false,
    val sosDialogOpen: Boolean = false
)

class OfflineCompanionViewModel(application: Application) : AndroidViewModel(application) {
    private val engine = GemmaOfflineEngine(application)
    private var generationJob: Job? = null

    private val _uiState = MutableStateFlow(OfflineUiState())
    val uiState: StateFlow<OfflineUiState> = _uiState.asStateFlow()

    init {
        updateDriftPosition(18)
        initializeModel()
    }

    fun initializeModel() {
        viewModelScope.launch {
            _uiState.update { it.copy(engineStatus = EngineStatus.Initializing) }
            val status = engine.initialize()
            _uiState.update { it.copy(engineStatus = status) }
        }
    }

    fun onQuestionChange(text: String) {
        _uiState.update { it.copy(questionInput = text) }
    }

    fun toggleSampleScenario() {
        _uiState.update { current ->
            val useStay = current.cachedAdvisory.harbor == SampleCachedAdvisories.vizagGo.harbor
            val nextAdvisory = if (useStay) {
                SampleCachedAdvisories.machilipatnamStay
            } else {
                SampleCachedAdvisories.vizagGo
            }
            val nextHarbor = if (useStay) {
                MaritimeBoundaryChecker.AP_PILOT_HARBORS[2]
            } else {
                MaritimeBoundaryChecker.AP_PILOT_HARBORS[0]
            }
            val (lat, lon) = MaritimeBoundaryChecker.simulateDriftPosition(nextHarbor, current.driftProgress)
            current.copy(
                cachedAdvisory = nextAdvisory,
                activeHarbor = nextHarbor,
                boatLat = lat,
                boatLon = lon,
                boundary = MaritimeBoundaryChecker.checkBoundaryStatus(lat, lon),
                nearestHarbor = MaritimeBoundaryChecker.findNearestHarbor(lat, lon)
            )
        }
    }

    fun updateDriftPosition(progressPercent: Int) {
        _uiState.update { current ->
            val (lat, lon) = MaritimeBoundaryChecker.simulateDriftPosition(
                current.activeHarbor,
                progressPercent
            )
            current.copy(
                driftProgress = progressPercent,
                boatLat = lat,
                boatLon = lon,
                boundary = MaritimeBoundaryChecker.checkBoundaryStatus(lat, lon),
                nearestHarbor = MaritimeBoundaryChecker.findNearestHarbor(lat, lon)
            )
        }
    }

    fun setSosDialogOpen(open: Boolean) {
        _uiState.update { it.copy(sosDialogOpen = open) }
    }

    fun sendQuestion(customQuestion: String? = null) {
        val snapshot = _uiState.value
        val prompt = (customQuestion ?: snapshot.questionInput).trim()
        if (prompt.isEmpty() || snapshot.isGenerating) return

        val isReady = snapshot.engineStatus is EngineStatus.Ready
        if (!isReady) {
            _uiState.update {
                it.copy(
                    messages = it.messages +
                        ChatMessage(isUser = true, text = prompt) +
                        ChatMessage(
                            isUser = false,
                            text = "On-device Gemma 4 E2B model is not loaded yet. Push gemma-4-E2B-it.litertlm to device storage and tap Retry. Meanwhile, the local boundary alert and SOS 1554 button remain active."
                        )
                )
            }
            return
        }

        generationJob = viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isGenerating = true,
                    messages = it.messages +
                        ChatMessage(isUser = true, text = prompt) +
                        ChatMessage(isUser = false, text = "")
                )
            }

            try {
                val builder = StringBuilder()
                engine.askOffline(
                    userQuestion = prompt,
                    cachedAdvisory = snapshot.cachedAdvisory,
                    boundary = snapshot.boundary,
                    boatLat = snapshot.boatLat,
                    boatLon = snapshot.boatLon
                ).collect { chunk ->
                    builder.append(chunk)
                    val partial = builder.toString()
                    _uiState.update { state ->
                        if (state.messages.isEmpty()) return@update state
                        val updated = state.messages.toMutableList()
                        updated[updated.lastIndex] = ChatMessage(isUser = false, text = partial)
                        state.copy(messages = updated)
                    }
                }
            } catch (_: CancellationException) {
                // User stopped generation cleanly
            } catch (t: Throwable) {
                val errText = "Offline generation error: ${t.localizedMessage ?: "unknown error"}"
                _uiState.update { state ->
                    val updated = state.messages.toMutableList()
                    if (updated.isNotEmpty() && !updated.last().isUser) {
                        updated[updated.lastIndex] = ChatMessage(isUser = false, text = errText)
                    } else {
                        updated.add(ChatMessage(isUser = false, text = errText))
                    }
                    state.copy(messages = updated)
                }
            } finally {
                _uiState.update { it.copy(isGenerating = false) }
            }
        }
    }

    fun stopGeneration() {
        engine.cancelActiveGeneration()
        generationJob?.cancel()
        generationJob = null
        _uiState.update { it.copy(isGenerating = false) }
    }

    /**
     * IMPORTANT: Do NOT launch shutdown inside `viewModelScope` — it is already cancelled
     * when `onCleared()` runs. `engine.shutdownAsync()` executes directly on the engine's
     * own dedicated background executor.
     */
    override fun onCleared() {
        generationJob?.cancel()
        generationJob = null
        engine.shutdownAsync()
        super.onCleared()
    }
}
