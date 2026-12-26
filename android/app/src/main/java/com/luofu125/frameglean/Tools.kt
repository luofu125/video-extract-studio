package com.luofu125.frameglean

import androidx.annotation.StringRes

// IDs match the desktop TOOLS list. Labels are always resolved in the current locale.
enum class Tool(val id: String, @StringRes val title: Int, @StringRes val group: Int) {
    Link("url-extract", R.string.link, R.string.links),
    Online("online", R.string.online, R.string.analysis),
    Info("info", R.string.info, R.string.analysis),
    Md5("md5", R.string.md5, R.string.analysis),
    Subtitle("subtitle", R.string.subtitle, R.string.extract),
    Audio("extract-audio", R.string.audio, R.string.extract),
    Frames("extract-frames", R.string.frames, R.string.extract),
    Cover("extract-cover", R.string.cover, R.string.extract),
    Compress("compress", R.string.compress, R.string.convert_group),
    Convert("convert", R.string.convert, R.string.convert_group),
    Gif("gif", R.string.gif, R.string.convert_group),
    Crop("crop", R.string.crop, R.string.picture),
    Rotate("rotate", R.string.rotate, R.string.picture),
    Delogo("delogo", R.string.delogo, R.string.picture),
    Text("text", R.string.add_text, R.string.picture),
    Pip("pip", R.string.pip, R.string.picture),
    Trim("trim", R.string.trim, R.string.time),
    Speed("speed", R.string.speed, R.string.time),
    Mix("audio-mix", R.string.mix, R.string.time),
    Viral("wb-viral", R.string.viral, R.string.studio),
    Material("wb-material", R.string.material, R.string.studio),
    Accounts("wb-bench", R.string.accounts, R.string.studio),
    Review("wb-review", R.string.review, R.string.studio),
    About("about", R.string.about, R.string.about);

    val needsSecond get() = this == Pip || this == Mix
}

data class Field(val key: String, @StringRes val label: Int, val initial: String,
                 val choices: List<String> = emptyList(), val labels: List<Int> = emptyList())

private fun choice(key: String, label: Int, values: String, vararg labels: Int): Field {
    val choices = values.split(' ')
    return Field(key, label, choices.first(), choices, labels.toList())
}
private val position = choice("pos", R.string.position, "br bl tr tl center", R.string.br, R.string.bl, R.string.tr, R.string.tl, R.string.center)
private val image = choice("fmt", R.string.format, "JPG PNG")
private val start = Field("start", R.string.start, "0")
private val rect = listOf(Field("x", R.string.x, "10"), Field("y", R.string.y, "10"), Field("w", R.string.width, "96"), Field("h", R.string.height, "48"))
private val bitRate = choice("bitrate", R.string.bitrate, "192k 128k 256k 320k")
private val copy = choice("copy", R.string.encoding, "encode copy", R.string.reencode, R.string.copy_stream)
fun Tool.fields(v: Map<String, String>) = when (this) {
    Tool.Audio -> listOfNotNull(choice("fmt", R.string.format, "MP3 M4A WAV FLAC MKA", R.string.mp3, R.string.m4a, R.string.wav, R.string.flac, R.string.mka),
        bitRate.takeIf { (v["fmt"] ?: "MP3") in listOf("MP3", "M4A") })
    Tool.Cover -> listOf(start, image)
    Tool.Frames -> listOf(choice("mode", R.string.method, "interval count at", R.string.by_interval, R.string.by_count, R.string.at_time),
        when (v["mode"]) { "count" -> Field("count", R.string.count, "10"); "at" -> start; else -> Field("interval", R.string.interval, "1") }, image)
    Tool.Compress -> listOf(choice("codec", R.string.codec, "H.264 H.265"), Field("crf", R.string.quality, "23"),
        choice("height", R.string.resolution, "keep 1080p 720p 480p 360p", R.string.original), choice("ab", R.string.bitrate, "128k 96k 192k"))
    Tool.Convert -> listOfNotNull(choice("fmt", R.string.format, "MP4 MKV MOV WebM AVI MP3"), copy.takeIf { (v["fmt"] ?: "MP4") in listOf("MP4", "MOV", "MKV") })
    Tool.Gif -> listOf(start, Field("duration", R.string.duration, "3"), choice("fps", R.string.fps, "12 8 15 20"), choice("width", R.string.width, "480 320 640 720"))
    Tool.Crop -> listOf(choice("ratio", R.string.ratio, "1:1 16:9 9:16 4:3 3:4 custom", 0, 0, 0, 0, 0, R.string.custom)) + if (v["ratio"] == "custom") rect else emptyList()
    Tool.Rotate -> listOf(choice("rotation", R.string.rotation, "90° 180° 270° 0°"), choice("flip", R.string.flip, "off h v", R.string.off, R.string.horizontal, R.string.vertical))
    Tool.Delogo -> rect
    Tool.Text -> listOf(Field("text", R.string.caption, ""), Field("size", R.string.size, "36"), position)
    Tool.Pip -> listOf(position, Field("scale", R.string.scale, "30"))
    Tool.Trim -> listOf(start, Field("end", R.string.end, ""), copy)
    Tool.Speed -> listOf(choice("speed", R.string.speed, "1.5 0.25 0.5 0.75 1.25 2 3 4"))
    Tool.Mix -> listOf(choice("mode", R.string.method, "mix replace", R.string.mix_tracks, R.string.replace), Field("gain", R.string.gain, "60"))
    Tool.Subtitle -> listOf(choice("lang", R.string.language, "auto zh en", R.string.auto, R.string.chinese, R.string.english))
    else -> emptyList()
}
