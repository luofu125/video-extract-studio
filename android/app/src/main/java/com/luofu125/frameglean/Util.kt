package com.luofu125.frameglean

import android.os.Handler
import android.os.Looper
import java.util.Locale
import kotlin.math.floor

private val mainHandler by lazy { Handler(Looper.getMainLooper()) }

/** Run on the main thread (callbacks from ffmpeg-kit / OkHttp arrive on worker threads). */
fun onMain(block: () -> Unit) {
    if (Looper.myLooper() == Looper.getMainLooper()) block() else mainHandler.post(block)
}

fun fmtSize(n: Long): String {
    if (n <= 0) return "—"
    val units = arrayOf("B", "KB", "MB", "GB")
    var v = n.toDouble()
    var i = 0
    while (v >= 1024 && i < units.size - 1) { v /= 1024; i++ }
    return if (i == 0) "${v.toLong()} ${units[i]}" else String.format(Locale.US, "%.1f %s", v, units[i])
}

fun fmtDur(sec: Double): String {
    if (sec.isNaN() || sec <= 0 || !sec.isFinite()) return "—"
    val s = floor(sec % 60).toInt()
    val m = floor((sec / 60) % 60).toInt()
    val h = floor(sec / 3600).toInt()
    val p = { x: Int -> x.toString().padStart(2, '0') }
    return if (h > 0) "$h:${p(m)}:${p(s)}" else "$m:${p(s)}"
}

fun fmtBitrate(bps: Long): String {
    if (bps <= 0) return "—"
    return "${bps / 1000} kbps"
}

fun fmtClock(ms: Long): String {
    val total = (ms / 1000).coerceAtLeast(0)
    val h = total / 3600
    val m = (total % 3600) / 60
    val s = total % 60
    val p = { x: Long -> x.toString().padStart(2, '0') }
    return if (h > 0) "$h:${p(m)}:${p(s)}" else "${p(m)}:${p(s)}"
}
