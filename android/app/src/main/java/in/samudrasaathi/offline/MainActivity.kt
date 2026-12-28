package `in`.samudrasaathi.offline

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.viewmodel.compose.viewModel
import `in`.samudrasaathi.offline.ui.OfflineCompanionScreen
import `in`.samudrasaathi.offline.ui.OfflineCompanionViewModel
import `in`.samudrasaathi.offline.ui.theme.SamudraSaathiOfflineTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            SamudraSaathiOfflineTheme {
                val vm: OfflineCompanionViewModel = viewModel()
                OfflineCompanionScreen(viewModel = vm)
            }
        }
    }
}
