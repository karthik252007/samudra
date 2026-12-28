package `in`.samudrasaathi.offline.geofence

import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

enum class BoundaryStatus {
    SAFE,
    APPROACHING,
    CROSSED
}

data class BoundaryCheckResult(
    val status: BoundaryStatus,
    val boundaryLonAtLat: Double,
    val distanceKm: Double,
    val distanceNm: Double
)

data class HarborInfo(
    val id: String,
    val name: String,
    val lat: Double,
    val lon: Double
)

data class NearestHarborResult(
    val harbor: HarborInfo,
    val distanceKm: Double,
    val distanceNm: Double,
    val bearingDeg: Int,
    val compassDirection: String
)

/**
 * Pure offline port of the Andhra Pradesh maritime boundary geofence
 * from the web app (`src/data/apCoastalData.ts`). Works with zero signal.
 */
object MaritimeBoundaryChecker {
    private const val EARTH_RADIUS_KM = 6371.0
    private const val APPROACHING_THRESHOLD_KM = 6.0
    private val COMPASS_8 = listOf("N", "NE", "E", "SE", "S", "SW", "W", "NW")

    // Pairs are (lat, lon) running north to south (~36-45 km offshore of AP pilot harbors).
    val AP_MARITIME_BOUNDARY: List<Pair<Double, Double>> = listOf(
        18.18 to 84.18,
        17.85 to 83.86,
        17.52 to 83.62,
        17.15 to 83.02,
        16.82 to 82.68,
        16.42 to 82.34,
        16.05 to 81.62,
        15.65 to 81.46
    )

    val AP_PILOT_HARBORS: List<HarborInfo> = listOf(
        HarborInfo("vizag-go", "Visakhapatnam Fishing Harbour", 17.6974, 83.3016),
        HarborInfo("kakinada-caution", "Kakinada Fishing Harbour", 16.9333, 82.2564),
        HarborInfo("machilipatnam-stay", "Gilakaladindi Fishing Harbour", 16.1436, 81.1695)
    )

    fun calculateDistanceKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val dLat = (lat2 - lat1) * PI / 180.0
        val dLon = (lon2 - lon1) * PI / 180.0
        val a = sin(dLat / 2) * sin(dLat / 2) +
            cos(lat1 * PI / 180.0) * cos(lat2 * PI / 180.0) *
            sin(dLon / 2) * sin(dLon / 2)
        val c = 2 * atan2(sqrt(a), sqrt(1 - a))
        return round1(EARTH_RADIUS_KM * c)
    }

    fun calculateBearing(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Pair<Int, String> {
        val phi1 = lat1 * PI / 180.0
        val phi2 = lat2 * PI / 180.0
        val lambda1 = lon1 * PI / 180.0
        val lambda2 = lon2 * PI / 180.0

        val y = sin(lambda2 - lambda1) * cos(phi2)
        val x = cos(phi1) * sin(phi2) - sin(phi1) * cos(phi2) * cos(lambda2 - lambda1)

        val deg = (((atan2(y, x) * 180.0) / PI) + 360.0) % 360.0
        val roundedDeg = deg.roundToInt() % 360
        val compass = COMPASS_8[((roundedDeg / 45.0).roundToInt()) % 8]
        return roundedDeg to compass
    }

    fun checkBoundaryStatus(lat: Double, lon: Double): BoundaryCheckResult {
        var boundaryLon = AP_MARITIME_BOUNDARY.last().second

        if (lat >= AP_MARITIME_BOUNDARY.first().first) {
            boundaryLon = AP_MARITIME_BOUNDARY.first().second
        } else {
            for (i in 0 until AP_MARITIME_BOUNDARY.size - 1) {
                val (latA, lonA) = AP_MARITIME_BOUNDARY[i]
                val (latB, lonB) = AP_MARITIME_BOUNDARY[i + 1]
                if (lat <= latA && lat >= latB) {
                    val denom = if (latA - latB == 0.0) 1.0 else (latA - latB)
                    val t = (latA - lat) / denom
                    boundaryLon = lonA + t * (lonB - lonA)
                    break
                }
            }
        }

        val distanceKm = calculateDistanceKm(lat, lon, lat, boundaryLon)
        val distanceNm = round1(distanceKm / 1.852)
        val status = when {
            lon > boundaryLon -> BoundaryStatus.CROSSED
            distanceKm <= APPROACHING_THRESHOLD_KM -> BoundaryStatus.APPROACHING
            else -> BoundaryStatus.SAFE
        }

        return BoundaryCheckResult(
            status = status,
            boundaryLonAtLat = round4(boundaryLon),
            distanceKm = distanceKm,
            distanceNm = distanceNm
        )
    }

    fun findNearestHarbor(lat: Double, lon: Double): NearestHarborResult {
        val nearest = AP_PILOT_HARBORS.minBy { harbor ->
            calculateDistanceKm(lat, lon, harbor.lat, harbor.lon)
        }
        val distKm = calculateDistanceKm(lat, lon, nearest.lat, nearest.lon)
        val (bearingDeg, compass) = calculateBearing(lat, lon, nearest.lat, nearest.lon)
        return NearestHarborResult(
            harbor = nearest,
            distanceKm = distKm,
            distanceNm = round1(distKm / 1.852),
            bearingDeg = bearingDeg,
            compassDirection = compass
        )
    }

    fun simulateDriftPosition(harbor: HarborInfo, progressPercent: Int): Pair<Double, Double> {
        val clamped = progressPercent.coerceIn(0, 100)
        val startCheck = checkBoundaryStatus(harbor.lat, harbor.lon)
        val spanLon = maxOf(0.28, (startCheck.boundaryLonAtLat - harbor.lon) / 0.75)
        val lon = harbor.lon + (clamped / 100.0) * spanLon
        val lat = harbor.lat - (clamped / 100.0) * 0.04
        return round4(lat) to round4(lon)
    }

    private fun round1(value: Double): Double = (value * 10.0).roundToInt() / 10.0
    private fun round4(value: Double): Double = (value * 10000.0).roundToInt() / 10000.0
}
