package `in`.samudrasaathi.offline.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object MaritimeColors {
    val DeepBlue = Color(0xFF0B3B66)
    val Slate950 = Color(0xFF020617)
    val Slate700 = Color(0xFF334155)
    val Slate200 = Color(0xFFE2E8F0)
    val CanvasBg = Color(0xFFF8FAFC)
    val White = Color(0xFFFFFFFF)

    val GoGreen = Color(0xFF065F46)
    val GoSoftBg = Color(0xFFECFDF5)

    val CautionAmber = Color(0xFFD97706)
    val CautionBorder = Color(0xFF78350F)
    val CautionSoftBg = Color(0xFFFFFBEB)

    val StayRed = Color(0xFF991B1B)
    val StayDarkBorder = Color(0xFF450A0A)
    val StaySoftBg = Color(0xFFFEF2F2)
}

private val MaritimeLightScheme = lightColorScheme(
    primary = MaritimeColors.DeepBlue,
    onPrimary = MaritimeColors.White,
    background = MaritimeColors.CanvasBg,
    onBackground = MaritimeColors.Slate950,
    surface = MaritimeColors.White,
    onSurface = MaritimeColors.Slate950,
    error = MaritimeColors.StayRed,
    onError = MaritimeColors.White
)

@Composable
fun SamudraSaathiOfflineTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = MaritimeLightScheme,
        content = content
    )
}
