package `in`.samudrasaathi.offline.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Anchor
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Dangerous
import androidx.compose.material.icons.filled.Navigation
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import `in`.samudrasaathi.offline.contract.AdvisoryContract
import `in`.samudrasaathi.offline.contract.FuelLabelType
import `in`.samudrasaathi.offline.contract.SafetyVerdict
import `in`.samudrasaathi.offline.engine.EngineStatus
import `in`.samudrasaathi.offline.geofence.BoundaryStatus
import `in`.samudrasaathi.offline.ui.theme.MaritimeColors

@Composable
fun OfflineCompanionScreen(viewModel: OfflineCompanionViewModel) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    Scaffold(
        containerColor = MaritimeColors.CanvasBg,
        topBar = {
            HeaderBar(
                onSosClick = { viewModel.setSosDialogOpen(true) }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            ModelStatusBanner(
                status = state.engineStatus,
                onRetry = { viewModel.initializeModel() }
            )

            MaritimeBoundaryCard(
                state = state,
                onDriftChange = { viewModel.updateDriftPosition(it) },
                onReturnHarbor = { viewModel.updateDriftPosition(12) },
                onTestCrossing = { viewModel.updateDriftPosition(90) }
            )

            CachedAdvisorySummaryCard(
                advisory = state.cachedAdvisory,
                onSwitchSample = { viewModel.toggleSampleScenario() }
            )

            OfflineQaSection(
                state = state,
                onQuestionChange = { viewModel.onQuestionChange(it) },
                onSend = { viewModel.sendQuestion() },
                onQuickAsk = { prompt -> viewModel.sendQuestion(prompt) },
                onStop = { viewModel.stopGeneration() }
            )

            Spacer(modifier = Modifier.height(12.dp))
        }
    }

    if (state.sosDialogOpen) {
        SosDialog(
            state = state,
            onDismiss = { viewModel.setSosDialogOpen(false) }
        )
    }
}

@Composable
private fun HeaderBar(onSosClick: () -> Unit) {
    Surface(
        color = MaritimeColors.White,
        border = BorderStroke(2.dp, MaritimeColors.Slate950)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    imageVector = Icons.Default.Anchor,
                    contentDescription = null,
                    tint = MaritimeColors.DeepBlue,
                    modifier = Modifier.size(28.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Column {
                    Text(
                        text = "Samudra Saathi",
                        fontSize = 20.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaritimeColors.Slate950
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.WifiOff,
                            contentDescription = null,
                            tint = MaritimeColors.CautionBorder,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = "Offline Companion · Gemma 4 E2B",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaritimeColors.Slate700
                        )
                    }
                }
            }

            Button(
                onClick = onSosClick,
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaritimeColors.StayRed,
                    contentColor = MaritimeColors.White
                ),
                border = BorderStroke(2.dp, MaritimeColors.StayDarkBorder),
                shape = RoundedCornerShape(12.dp)
            ) {
                Icon(
                    imageVector = Icons.Default.Dangerous,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(text = "SOS", fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
            }
        }
    }
}

@Composable
private fun ModelStatusBanner(
    status: EngineStatus,
    onRetry: () -> Unit
) {
    val bgColor = when (status) {
        is EngineStatus.Ready -> MaritimeColors.GoSoftBg
        is EngineStatus.MissingModel -> MaritimeColors.CautionSoftBg
        is EngineStatus.Error -> MaritimeColors.StaySoftBg
        else -> MaritimeColors.White
    }
    val borderColor = when (status) {
        is EngineStatus.Ready -> MaritimeColors.GoGreen
        is EngineStatus.MissingModel -> MaritimeColors.CautionBorder
        is EngineStatus.Error -> MaritimeColors.StayRed
        else -> MaritimeColors.Slate950
    }

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = bgColor),
        border = BorderStroke(2.dp, borderColor)
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            when (status) {
                is EngineStatus.Idle, is EngineStatus.Initializing -> {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.5.dp,
                            color = MaritimeColors.DeepBlue
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Text(
                            text = "Initializing Gemma 4 E2B on background thread…",
                            fontWeight = FontWeight.Bold,
                            color = MaritimeColors.Slate950
                        )
                    }
                }

                is EngineStatus.Ready -> {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.CheckCircle,
                            contentDescription = null,
                            tint = MaritimeColors.GoGreen
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Column {
                            Text(
                                text = "On-Device Model Ready (${status.backendName})",
                                fontWeight = FontWeight.ExtraBold,
                                color = MaritimeColors.GoGreen
                            )
                            Text(
                                text = status.modelPath,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace,
                                color = MaritimeColors.Slate700
                            )
                        }
                    }
                }

                is EngineStatus.MissingModel -> {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.Warning,
                            contentDescription = null,
                            tint = MaritimeColors.CautionBorder
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "Model file not found on device",
                            fontWeight = FontWeight.ExtraBold,
                            color = MaritimeColors.Slate950
                        )
                    }
                    Text(
                        text = "Do not bundle inside APK. Push gemma-4-E2B-it.litertlm (~2.6 GB) to either path:",
                        fontSize = 13.sp,
                        color = MaritimeColors.Slate700
                    )
                    status.expectedPaths.forEach { path ->
                        Text(
                            text = path,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            color = MaritimeColors.Slate950
                        )
                    }
                    OutlinedButton(
                        onClick = onRetry,
                        border = BorderStroke(2.dp, MaritimeColors.Slate950)
                    ) {
                        Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Check Storage & Retry", fontWeight = FontWeight.Bold)
                    }
                }

                is EngineStatus.Error -> {
                    Text(
                        text = "Model Error",
                        fontWeight = FontWeight.ExtraBold,
                        color = MaritimeColors.StayRed
                    )
                    Text(
                        text = status.message,
                        fontSize = 13.sp,
                        color = MaritimeColors.Slate950
                    )
                    OutlinedButton(
                        onClick = onRetry,
                        border = BorderStroke(2.dp, MaritimeColors.StayRed)
                    ) {
                        Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Retry", fontWeight = FontWeight.Bold, color = MaritimeColors.StayRed)
                    }
                }
            }
        }
    }
}

@Composable
private fun MaritimeBoundaryCard(
    state: OfflineUiState,
    onDriftChange: (Int) -> Unit,
    onReturnHarbor: () -> Unit,
    onTestCrossing: () -> Unit
) {
    val bgColor = when (state.boundary.status) {
        BoundaryStatus.CROSSED -> MaritimeColors.StayRed
        BoundaryStatus.APPROACHING -> MaritimeColors.CautionAmber
        BoundaryStatus.SAFE -> MaritimeColors.GoSoftBg
    }
    val fgColor = when (state.boundary.status) {
        BoundaryStatus.CROSSED -> MaritimeColors.White
        BoundaryStatus.APPROACHING -> MaritimeColors.Slate950
        BoundaryStatus.SAFE -> MaritimeColors.GoGreen
    }
    val borderColor = when (state.boundary.status) {
        BoundaryStatus.CROSSED -> MaritimeColors.StayDarkBorder
        BoundaryStatus.APPROACHING -> MaritimeColors.CautionBorder
        BoundaryStatus.SAFE -> MaritimeColors.GoGreen
    }
    val title = when (state.boundary.status) {
        BoundaryStatus.CROSSED -> "ALERT! Maritime Boundary Crossed"
        BoundaryStatus.APPROACHING -> "WARNING: Approaching Boundary"
        BoundaryStatus.SAFE -> "Inside Safe Coastal Waters"
    }
    val guidance = when (state.boundary.status) {
        BoundaryStatus.CROSSED -> "Turn WEST toward shore immediately! You have entered restricted waters."
        BoundaryStatus.APPROACHING -> "Nearing restricted boundary line. Steer WEST toward shore."
        BoundaryStatus.SAFE -> "Local offline geofence active. Boat is inside the permitted corridor."
    }

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = bgColor),
        border = BorderStroke(3.dp, borderColor)
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    imageVector = when (state.boundary.status) {
                        BoundaryStatus.CROSSED -> Icons.Default.Dangerous
                        BoundaryStatus.APPROACHING -> Icons.Default.Warning
                        BoundaryStatus.SAFE -> Icons.Default.CheckCircle
                    },
                    contentDescription = null,
                    tint = fgColor,
                    modifier = Modifier.size(28.dp)
                )
                Spacer(modifier = Modifier.width(10.dp))
                Text(
                    text = title,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = fgColor
                )
            }

            Text(text = guidance, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = fgColor)

            Text(
                text = "${if (state.boundary.status == BoundaryStatus.CROSSED) "Past boundary" else "Distance to boundary"}: " +
                    "${"%.1f".format(state.boundary.distanceKm)} km (${"%.1f".format(state.boundary.distanceNm)} NM) · " +
                    "GPS ${"%.4f".format(state.boatLat)}°N, ${"%.4f".format(state.boatLon)}°E",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = fgColor
            )

            Slider(
                value = state.driftProgress.toFloat(),
                onValueChange = { onDriftChange(it.toInt()) },
                valueRange = 0f..100f,
                colors = SliderDefaults.colors(
                    thumbColor = fgColor,
                    activeTrackColor = fgColor
                )
            )

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedButton(
                    onClick = onReturnHarbor,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = MaritimeColors.White,
                        contentColor = MaritimeColors.Slate950
                    ),
                    border = BorderStroke(2.dp, MaritimeColors.Slate950)
                ) {
                    Text("Harbor", fontWeight = FontWeight.Bold)
                }
                Button(
                    onClick = onTestCrossing,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaritimeColors.StayDarkBorder,
                        contentColor = MaritimeColors.White
                    )
                ) {
                    Icon(Icons.Default.Navigation, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Test Crossing", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun CachedAdvisorySummaryCard(
    advisory: AdvisoryContract,
    onSwitchSample: () -> Unit
) {
    val verdictColor = when (advisory.verdict) {
        SafetyVerdict.GO -> MaritimeColors.GoGreen
        SafetyVerdict.CAUTION -> MaritimeColors.CautionBorder
        SafetyVerdict.STAY -> MaritimeColors.StayRed
    }
    val fuelLabel = if (advisory.fuel.labelType == FuelLabelType.FUEL_SAVED) {
        "Fuel Saved Ashore"
    } else {
        "Estimated Fuel"
    }

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaritimeColors.White),
        border = BorderStroke(2.dp, MaritimeColors.Slate950)
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "CACHED: ${advisory.verdict}",
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 18.sp,
                    color = verdictColor
                )
                OutlinedButton(
                    onClick = onSwitchSample,
                    border = BorderStroke(1.5.dp, MaritimeColors.Slate950)
                ) {
                    Text("Switch GO/STAY", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
            Text(
                text = "${advisory.harbor} · ${advisory.validWindow}",
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                color = MaritimeColors.Slate700
            )
            HorizontalDivider(color = MaritimeColors.Slate200)
            Text(
                text = "Zone: ${advisory.zone.name} (${advisory.zone.direction} ${advisory.zone.bearingDeg.toInt()}°, ${advisory.zone.distanceKm} km / ${advisory.zone.distanceNm} NM)",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = MaritimeColors.Slate950
            )
            Text(
                text = "$fuelLabel: ${advisory.fuel.liters} L (₹${advisory.fuel.costInr.toInt()} @ ₹${advisory.fuel.ratePerLiterInr}/L)",
                fontSize = 13.sp,
                color = MaritimeColors.Slate700
            )
            Text(
                text = "Ocean: ${advisory.oceanState.waveHeightM} m wave · ${advisory.oceanState.windSpeedMs} m/s wind · ${advisory.oceanState.sstC}°C SST",
                fontSize = 12.sp,
                color = MaritimeColors.Slate700
            )
        }
    }
}

@Composable
private fun OfflineQaSection(
    state: OfflineUiState,
    onQuestionChange: (String) -> Unit,
    onSend: () -> Unit,
    onQuickAsk: (String) -> Unit,
    onStop: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaritimeColors.White),
        border = BorderStroke(2.dp, MaritimeColors.Slate950)
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                text = "Offline Q&A (Gemma 4 E2B)",
                fontSize = 17.sp,
                fontWeight = FontWeight.ExtraBold,
                color = MaritimeColors.Slate950
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = { onQuickAsk("Safe to sail? Give verdict, bearing, and fuel.") },
                    modifier = Modifier.weight(1f),
                    border = BorderStroke(1.5.dp, MaritimeColors.DeepBlue)
                ) {
                    Text("Safety & Fuel", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = { onQuickAsk("What if I cross the maritime boundary?") },
                    modifier = Modifier.weight(1f),
                    border = BorderStroke(1.5.dp, MaritimeColors.DeepBlue)
                ) {
                    Text("Boundary Help", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }

            OutlinedTextField(
                value = state.questionInput,
                onValueChange = onQuestionChange,
                modifier = Modifier.fillMaxWidth(),
                label = { Text("Ask offline without mobile signal") },
                singleLine = false,
                maxLines = 3
            )

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = onSend,
                    enabled = !state.isGenerating,
                    modifier = Modifier.weight(1f).height(48.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = MaritimeColors.DeepBlue)
                ) {
                    Icon(Icons.Default.Send, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Ask Offline", fontWeight = FontWeight.Bold)
                }

                if (state.isGenerating) {
                    Button(
                        onClick = onStop,
                        modifier = Modifier.height(48.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = MaritimeColors.StayRed)
                    ) {
                        Icon(Icons.Default.Stop, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Stop", fontWeight = FontWeight.Bold)
                    }
                }
            }

            if (state.messages.isNotEmpty()) {
                HorizontalDivider(color = MaritimeColors.Slate200)
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    state.messages.takeLast(4).forEach { msg ->
                        Surface(
                            color = if (msg.isUser) MaritimeColors.CanvasBg else MaritimeColors.GoSoftBg,
                            border = BorderStroke(
                                1.dp,
                                if (msg.isUser) MaritimeColors.Slate200 else MaritimeColors.GoGreen
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = (if (msg.isUser) "You: " else "Saathi: ") +
                                    msg.text.ifEmpty { "Thinking locally…" },
                                modifier = Modifier.padding(10.dp),
                                fontSize = 14.sp,
                                color = MaritimeColors.Slate950
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SosDialog(
    state: OfflineUiState,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var copied by remember { mutableStateOf(false) }

    val smsBody = remember(state.boatLat, state.boatLon, state.nearestHarbor) {
        buildString {
            appendLine("SOS EMERGENCY — Samudra Saathi Offline")
            appendLine("GPS: ${"%.4f".format(state.boatLat)}°N, ${"%.4f".format(state.boatLon)}°E")
            appendLine(
                "Nearest Harbor: ${state.nearestHarbor.harbor.name} " +
                    "(${state.nearestHarbor.compassDirection} ${state.nearestHarbor.bearingDeg}°, " +
                    "${"%.1f".format(state.nearestHarbor.distanceKm)} km)"
            )
            append("Requesting immediate Indian Coast Guard assistance (1554).")
        }
    }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = MaritimeColors.White),
            border = BorderStroke(3.dp, MaritimeColors.StayDarkBorder)
        ) {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(MaritimeColors.StayRed)
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Emergency Assistance (SOS)",
                        color = MaritimeColors.White,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 18.sp
                    )
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.Close, contentDescription = "Close", tint = MaritimeColors.White)
                    }
                }

                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = "Boat GPS: ${"%.4f".format(state.boatLat)}°N, ${"%.4f".format(state.boatLon)}°E",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaritimeColors.Slate950
                    )
                    Text(
                        text = "Nearest Harbor: ${state.nearestHarbor.harbor.name}\n" +
                            "${state.nearestHarbor.compassDirection} ${state.nearestHarbor.bearingDeg}° · " +
                            "${"%.1f".format(state.nearestHarbor.distanceKm)} km (${"%.1f".format(state.nearestHarbor.distanceNm)} NM)",
                        fontSize = 14.sp,
                        color = MaritimeColors.Slate700
                    )

                    Surface(
                        color = MaritimeColors.CanvasBg,
                        border = BorderStroke(1.5.dp, MaritimeColors.Slate200),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = smsBody,
                            modifier = Modifier.padding(10.dp),
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                            color = MaritimeColors.Slate950
                        )
                    }

                    Button(
                        onClick = {
                            val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:1554"))
                            context.startActivity(dialIntent)
                        },
                        modifier = Modifier.fillMaxWidth().height(52.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = MaritimeColors.StayRed)
                    ) {
                        Icon(Icons.Default.Phone, contentDescription = null)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Call Indian Coast Guard 1554", fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                    }

                    Button(
                        onClick = {
                            clipboard.setText(AnnotatedString(smsBody))
                            copied = true
                        },
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (copied) MaritimeColors.GoGreen else MaritimeColors.DeepBlue
                        )
                    ) {
                        Icon(Icons.Default.ContentCopy, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(if (copied) "Distress SMS Copied" else "Copy Distress SMS", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}
