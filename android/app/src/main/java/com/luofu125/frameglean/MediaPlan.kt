package com.luofu125.frameglean

import java.io.File
import kotlin.math.roundToInt

/** All arguments are passed as separate strings, never via a shell. */
data class Probe(val duration: Double, val width: Int, val height: Int, val audio: Boolean, val summary: String = "")
data class Plan(val args: List<String>, val file: File, val multiple: Boolean = false)
class Problem(val label: Int) : Exception()

fun plan(tool: Tool, input: File, second: File?, dir: File, probe: Probe, options: Map<String, String>): Plan {
    val values = tool.fields(options).associate { field ->
        val value = options[field.key] ?: field.initial
        if (field.choices.isNotEmpty() && value !in field.choices) throw Problem(R.string.invalid)
        field.key to value
    }
    fun v(key: String) = values.getValue(key)
    fun num(key: String, min: Double, max: Double) = v(key).replace(',', '.').toDoubleOrNull()?.takeIf { it in min..max } ?: throw Problem(R.string.invalid)
    fun int(key: String, min: Int, max: Int) = v(key).toIntOrNull()?.takeIf { it in min..max } ?: throw Problem(R.string.invalid)
    val duration = probe.duration.takeIf { it > 0 && it.isFinite() } ?: 86400.0
    val pre = mutableListOf("-hide_banner", "-nostdin", "-y")
    fun source(file: File) = listOf("-protocol_whitelist", "file,pipe", "-i", file.absolutePath)
    fun start(): Double {
        val s = num("start", 0.0, duration - 0.001)
        pre += listOf("-ss", s.toString()); return s
    }
    val args = mutableListOf<String>()
    fun add(vararg a: String) { args.addAll(a) }
    var ext = "mp4"
    var multiple = false
    fun encode(codec: String = "libx264", crf: Int = 21, ab: String = "128k") {
        add("-c:v", codec, "-preset", "veryfast", "-crf", "$crf", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", ab)
        if (ext == "mp4") add("-movflags", "+faststart")
    }
    fun rect(border: Int): String {
        val x = int("x", border, probe.width); val y = int("y", border, probe.height)
        val w = int("w", 2, probe.width - x - border) / 2 * 2
        val h = int("h", 2, probe.height - y - border) / 2 * 2
        return "x=$x:y=$y:w=$w:h=$h"
    }
    fun position(w: String, h: String) = when (v("pos")) {
        "tl" -> "16:16"; "tr" -> "W-$w-16:16"; "bl" -> "16:H-$h-16"
        "br" -> "W-$w-16:H-$h-16"; else -> "(W-$w)/2:(H-$h)/2"
    }
    if (tool !in listOf(Tool.Audio, Tool.Subtitle, Tool.Convert) && probe.width == 0) throw Problem(R.string.no_video)
    if (tool.needsSecond) args += source(second ?: throw Problem(R.string.second))
    when (tool) {
        Tool.Audio, Tool.Convert -> {
            ext = v("fmt").lowercase()
            if (tool == Tool.Audio || ext == "mp3") {
                if (!probe.audio) throw Problem(R.string.no_audio)
                val codec = mapOf("mp3" to "libmp3lame", "m4a" to "aac", "wav" to "pcm_s16le", "flac" to "flac", "mka" to "copy").getValue(ext)
                add("-vn", "-c:a", codec)
                if (ext == "mp3" || ext == "m4a") add("-b:a", values["bitrate"] ?: "192k")
            } else when {
                probe.width == 0 -> throw Problem(R.string.no_video)
                values["copy"] == "copy" -> add("-c", "copy")
                ext == "webm" -> add("-c:v", "libvpx-vp9", "-crf", "32", "-b:v", "0", "-c:a", "libopus")
                ext == "avi" -> add("-c:v", "mpeg4", "-q:v", "4", "-c:a", "libmp3lame")
                else -> encode()
            }
        }
        Tool.Cover, Tool.Frames -> {
            ext = v("fmt").lowercase()
            if (tool == Tool.Cover || v("mode") == "at") { start(); add("-frames:v", "1") }
            else {
                multiple = true
                val rate = if (v("mode") == "count") int("count", 1, 500) / duration else 1 / num("interval", 0.1, 86400.0)
                if (probe.duration <= 0 || rate * duration > 500.001) throw Problem(R.string.frame_limit)
                add("-vf", "fps=${maxOf(rate, 1 / duration)}", "-frames:v", "500")
            }
            if (ext == "jpg") add("-q:v", "2")
        }
        Tool.Compress -> {
            val limit = v("height").removeSuffix("p").toIntOrNull() ?: Int.MAX_VALUE
            add("-vf", "scale=-2:${minOf(limit, probe.height) / 2 * 2}")
            val hevc = v("codec") == "H.265"
            encode(if (hevc) "libx265" else "libx264", int("crf", 16, 34), v("ab"))
            if (hevc) add("-tag:v", "hvc1")
        }
        Tool.Gif -> {
            ext = "gif"; start()
            add("-t", num("duration", 0.1, 60.0).toString(), "-vf", "fps=${v("fps")},scale=${v("width")}:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse", "-loop", "0")
        }
        Tool.Crop -> {
            val area = if (v("ratio") == "custom") rect(0) else {
                val (a, b) = v("ratio").split(':').map(String::toInt)
                val unit = minOf(probe.width / a, probe.height / b) / 2 * 2
                if (unit < 2) throw Problem(R.string.invalid)
                "${a * unit}:${b * unit}"
            }
            add("-vf", "crop=$area"); encode()
        }
        Tool.Rotate -> {
            val filters = mutableListOf<String>()
            when (v("rotation")) { "90°" -> filters += "transpose=1"; "180°" -> filters += "hflip,vflip"; "270°" -> filters += "transpose=2" }
            if (v("flip") != "off") filters += v("flip") + "flip"
            if (filters.isEmpty()) throw Problem(R.string.invalid)
            add("-vf", filters.joinToString(",")); encode()
        }
        Tool.Delogo -> { add("-vf", "delogo=${rect(1)}"); encode() }
        Tool.Text -> {
            val caption = v("text").trim().takeIf(String::isNotEmpty) ?: throw Problem(R.string.invalid)
            // Render through Android fonts so fallback glyphs and punctuation are not filter syntax.
            val size = int("size", 8, 200)
            if (caption.length > 256) throw Problem(R.string.invalid)
            args += source(File(dir, "caption.png"))
            add("-filter_complex", "[0:v][1:v]overlay=${position("w", "h")}[v]", "-map", "[v]", "-map", "0:a?")
            encode()
        }
        Tool.Pip -> {
            val w = maxOf(2, (probe.width * int("scale", 10, 60) / 200.0).roundToInt() * 2)
            add("-filter_complex", "[1:v]scale=$w:-2[o];[0:v][o]overlay=${position("w", "h")}:eof_action=pass[v]", "-map", "[v]", "-map", "0:a?")
            encode()
        }
        Tool.Trim -> {
            val s = start()
            if (v("end").isNotBlank()) add("-t", (num("end", s + 0.001, duration) - s).toString())
            if (v("copy") == "copy") add("-c", "copy", "-avoid_negative_ts", "make_zero") else encode()
        }
        Tool.Speed -> {
            val speed = v("speed")
            add("-vf", "setpts=(PTS-STARTPTS)/$speed")
            if (probe.audio) add("-af", when (speed) { "0.25" -> "atempo=0.5,atempo=0.5"; "3" -> "atempo=2,atempo=1.5"; "4" -> "atempo=2,atempo=2"; else -> "atempo=$speed" })
            encode()
        }
        Tool.Mix -> {
            val gain = int("gain", 0, 200) / 100.0
            val fc = if (probe.audio && v("mode") == "mix") "[1:a]volume=$gain[b];[0:a][b]amix=inputs=2:duration=first:normalize=0[a]" else "[1:a]volume=$gain,apad[a]"
            add("-filter_complex", fc, "-map", "0:v:0", "-map", "[a]", "-shortest", "-c:v", "copy", "-c:a", "aac")
        }
        Tool.Subtitle -> {
            if (!probe.audio) throw Problem(R.string.no_audio)
            ext = "pcm"; add("-vn", "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", "-f", "s16le")
        }
        else -> throw Problem(R.string.invalid)
    }
    val name = tool.id + (if (multiple) "-%04d" else "") + ".$ext"
    val output = File(dir, name)
    return Plan(pre + source(input) + args + output.absolutePath, output, multiple)
}
