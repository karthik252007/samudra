package `in`.samudrasaathi.offline.contract

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * 1:1 Kotlin mirror of `contracts/advisory-schema.json` (Draft 2020-12).
 * Unknown keys are rejected by [AdvisoryJson] to keep web and Android contracts strictly locked.
 */
@Serializable
data class AdvisoryContract(
    val verdict: SafetyVerdict,
    val harbor: String,
    val validWindow: String,
    val zone: AdvisoryZone,
    val oceanState: AdvisoryOceanState,
    val fuel: AdvisoryFuel,
    val summary: String,
    val language: AdvisoryLanguage,
    val dataSource: AdvisoryDataSource,
    val generatedAt: String
)

@Serializable
enum class SafetyVerdict {
    GO,
    CAUTION,
    STAY
}

@Serializable
enum class CompassDirection {
    N, NNE, NE, ENE, E, ESE, SE, SSE,
    S, SSW, SW, WSW, W, WNW, NW, NNW
}

@Serializable
enum class FuelLabelType {
    @SerialName("fuelEstimate")
    FUEL_ESTIMATE,

    @SerialName("fuelSaved")
    FUEL_SAVED
}

@Serializable
enum class AdvisoryLanguage {
    @SerialName("en")
    EN,

    @SerialName("te")
    TE,

    @SerialName("ta")
    TA,

    @SerialName("ml")
    ML,

    @SerialName("hi")
    HI
}

@Serializable
enum class AdvisoryDataSource {
    @SerialName("live")
    LIVE,

    @SerialName("cached")
    CACHED,

    @SerialName("mock")
    MOCK
}

@Serializable
data class AdvisoryZone(
    val name: String,
    val lat: Double,
    val lon: Double,
    val bearingDeg: Double,
    val direction: CompassDirection,
    val distanceKm: Double,
    val distanceNm: Double,
    val species: List<String>
)

@Serializable
data class AdvisoryOceanState(
    val waveHeightM: Double,
    val windSpeedMs: Double,
    val swellHeightM: Double,
    val sstC: Double
)

@Serializable
data class AdvisoryFuel(
    val liters: Double,
    val costInr: Double,
    val ratePerLiterInr: Double,
    val labelType: FuelLabelType
)

/** Strict JSON serializer matching `additionalProperties: false` in `advisory-schema.json`. */
val AdvisoryJson: Json = Json {
    ignoreUnknownKeys = false
    encodeDefaults = true
    explicitNulls = false
}

/**
 * Sample cached advisories grounded in the Andhra Pradesh pilot scenarios
 * (₹104.11/L diesel) for zero-signal startup and offline Q&A testing.
 */
object SampleCachedAdvisories {
    val vizagGo = AdvisoryContract(
        verdict = SafetyVerdict.GO,
        harbor = "Visakhapatnam Fishing Harbour",
        validWindow = "Tomorrow 04:00 – 16:00 IST",
        zone = AdvisoryZone(
            name = "Bheemili Offshore Shelf",
            lat = 17.8521,
            lon = 83.5248,
            bearingDeg = 54.0,
            direction = CompassDirection.NE,
            distanceKm = 29.2,
            distanceNm = 15.8,
            species = listOf("Mackerel (Bangada)", "Sardine", "Seer Fish")
        ),
        oceanState = AdvisoryOceanState(
            waveHeightM = 0.9,
            windSpeedMs = 3.3,
            swellHeightM = 0.6,
            sstC = 28.4
        ),
        fuel = AdvisoryFuel(
            liters = 31.5,
            costInr = 3279.0,
            ratePerLiterInr = 104.11,
            labelType = FuelLabelType.FUEL_ESTIMATE
        ),
        summary = "Safe to go from Visakhapatnam Fishing Harbour. Head NE 29.2 km to Bheemili Offshore Shelf; estimated round-trip fuel is 31.5 L (₹3,279).",
        language = AdvisoryLanguage.EN,
        dataSource = AdvisoryDataSource.CACHED,
        generatedAt = "2026-12-28T05:30:00.000Z"
    )

    val machilipatnamStay = AdvisoryContract(
        verdict = SafetyVerdict.STAY,
        harbor = "Gilakaladindi Fishing Harbour",
        validWindow = "Tomorrow 00:00 – 23:59 IST",
        zone = AdvisoryZone(
            name = "Nizampatnam Edge (Suspended)",
            lat = 15.8621,
            lon = 81.3219,
            bearingDeg = 152.0,
            direction = CompassDirection.SSE,
            distanceKm = 35.3,
            distanceNm = 19.1,
            species = listOf("Advisory suspended due to storm")
        ),
        oceanState = AdvisoryOceanState(
            waveHeightM = 3.8,
            windSpeedMs = 17.2,
            swellHeightM = 2.7,
            sstC = 29.8
        ),
        fuel = AdvisoryFuel(
            liters = 58.9,
            costInr = 6132.0,
            ratePerLiterInr = 104.11,
            labelType = FuelLabelType.FUEL_SAVED
        ),
        summary = "Stay ashore at Gilakaladindi Fishing Harbour. Deep depression warning suspends Nizampatnam Edge; estimated fuel saved is 58.9 L (₹6,132).",
        language = AdvisoryLanguage.EN,
        dataSource = AdvisoryDataSource.CACHED,
        generatedAt = "2026-12-28T06:00:00.000Z"
    )
}
