package com.luofu125.frameglean

import com.arthenica.ffmpegkit.FFmpegKit
import com.arthenica.ffmpegkit.FFmpegSessionCompleteCallback
import com.arthenica.ffmpegkit.FFprobeKit
import com.arthenica.ffmpegkit.ReturnCode
import com.arthenica.ffmpegkit.StatisticsCallback
import kotlinx.coroutines.suspendCancellableCoroutine
import java.io.File
import kotlin.coroutines.resume

data class VideoInfo(
    val codec: String,
    val profile: String,
    val width: Int,
    val height: Int,
    val fps: Double,
    val bitrate: Long,
    val pixFmt: String,
    val frames: Long,
)

data class AudioInfo(
    val codec: String,
    val channels: Int,
    val sampleRate: Int,
    val bitrate: Long,
    val layout: String,
)

data class MediaDetails(
    val duration: Double,
    val size: Long,
    val bitrate: Long,
    val formatName: String,
    val video: VideoInfo?,
    val audio: AudioInfo?,
) {
    fun toProbe() = Probe(duration, video?.width ?: 0, video?.height ?: 0, audio != null)
}

data class RunOutcome(val ok: Boolean, val canceled: Boolean, val message: String?)

/** Thin wrapper over ffmpeg-kit (ffprobe + ffmpeg). All arguments are passed as an array, never a shell string. */
object Engine {
    private fun rate(s: String?): Double {
        val t = s?.trim().orEmpty()
        if (t.isEmpty() || t == "0/0") return 0.0
        val parts = t.split('/')
        val n = parts.getOrNull(0)?.toDoubleOrNull() ?: return 0.0
        val d = parts.getOrNull(1)?.toDoubleOrNull() ?: 1.0
        return if (d != 0.0) n / d else 0.0
    }

    fun probe(file: File): MediaDetails? {
        val session = FFprobeKit.getMediaInformation(file.absolutePath)
        val info = session.mediaInformation ?: return null
        val streams = info.streams ?: emptyList()
        val v = streams.firstOrNull { it.type == "video" }
        val a = streams.firstOrNull { it.type == "audio" }
        val duration = info.duration?.toDoubleOrNull() ?: 0.0
        val size = info.size?.toLongOrNull() ?: file.length()
        val bitrate = info.bitrate?.toLongOrNull() ?: 0L
        val format = info.longFormat?.takeIf { it.isNotBlank() } ?: info.format.orEmpty()
        val fps = rate(v?.averageFrameRate).let { if (it > 0) it else rate(v?.realFrameRate) }
        val video = v?.let {
            VideoInfo(
                codec = it.codec.orEmpty(),
                profile = it.getStringProperty("profile").orEmpty(),
                width = (it.width ?: 0L).toInt(),
                height = (it.height ?: 0L).toInt(),
                fps = fps,
                bitrate = it.bitrate?.toLongOrNull() ?: 0L,
                pixFmt = it.getStringProperty("pix_fmt").orEmpty(),
                frames = it.getStringProperty("nb_frames")?.toLongOrNull() ?: 0L,
            )
        }
        val audio = a?.let {
            AudioInfo(
                codec = it.codec.orEmpty(),
                channels = (it.getNumberProperty("channels") ?: 0L).toInt(),
                sampleRate = it.sampleRate?.toIntOrNull() ?: 0,
                bitrate = it.bitrate?.toLongOrNull() ?: 0L,
                layout = it.channelLayout.orEmpty(),
            )
        }
        return MediaDetails(duration, size, bitrate, format, video, audio)
    }

    private fun summarize(session: com.arthenica.ffmpegkit.FFmpegSession): String {
        val logs = session.allLogsAsString.orEmpty()
        val lines = logs.lines().map { it.trim() }.filter { it.isNotEmpty() }
        val hit = lines.filter {
            it.contains("error", true) || it.contains("invalid", true) || it.contains("failed", true)
        }.takeLast(3)
        val out = (hit.ifEmpty { lines.takeLast(4) }).joinToString("\n")
        return out.take(600).ifBlank { session.failStackTrace ?: "ffmpeg failed" }
    }

    suspend fun run(plan: Plan, duration: Double, onProgress: (Float) -> Unit): RunOutcome =
        suspendCancellableCoroutine { cont ->
            val complete = FFmpegSessionCompleteCallback { session ->
                val rc = session.returnCode
                val ok = ReturnCode.isSuccess(rc)
                val canceled = ReturnCode.isCancel(rc)
                val msg = if (ok) null else summarize(session)
                onMain { if (cont.isActive) cont.resume(RunOutcome(ok, canceled, msg)) }
            }
            val stats = StatisticsCallback { st ->
                if (duration > 0) {
                    val p = (st.time / duration).toFloat().coerceIn(0f, 1f)
                    onMain { onProgress(p) }
                }
            }
            val session = FFmpegKit.executeWithArgumentsAsync(plan.args.toTypedArray(), complete, null, stats)
            cont.invokeOnCancellation { runCatching { FFmpegKit.cancel(session.sessionId) } }
        }

    fun cancelAll() {
        runCatching { FFmpegKit.cancel() }
    }

    fun version(): String = runCatching { com.arthenica.ffmpegkit.FFmpegKitConfig.getFFmpegVersion() }.getOrNull().orEmpty()
}
