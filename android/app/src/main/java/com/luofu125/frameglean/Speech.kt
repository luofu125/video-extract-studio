package com.luofu125.frameglean

/** JNI bridge to cpp/speech.cpp (whisper.cpp, 16 kHz mono PCM in, "startMs\tendMs\ttext" lines out). */
object Speech {
    private val libLoaded: Boolean = runCatching { System.loadLibrary("frameglean_asr") }.isSuccess

    external fun setCancelled(value: Boolean)
    external fun decode(model: String, pcm: String, lang: String, threads: Int): ByteArray?

    data class Seg(val start: Long, val end: Long, val text: String)

    fun parse(bytes: ByteArray?): List<Seg> {
        if (bytes == null) return emptyList()
        val out = ArrayList<Seg>()
        for (line in String(bytes, Charsets.UTF_8).lineSequence()) {
            if (line.isBlank()) continue
            val p = line.split('\t', limit = 3)
            if (p.size < 3) continue
            val text = p[2].trim()
            if (text.isEmpty()) continue
            out.add(Seg(p[0].toLongOrNull() ?: 0L, p[1].toLongOrNull() ?: 0L, text))
        }
        return out
    }

    fun plain(list: List<Seg>): String = list.joinToString("\n") { it.text.trim() }.trim()

    private fun ts(ms: Long): String {
        val m = ms.coerceAtLeast(0)
        val h = m / 3600000
        val mi = (m % 3600000) / 60000
        val s = (m % 60000) / 1000
        val x = m % 1000
        fun p(v: Long, w: Int) = v.toString().padStart(w, '0')
        return "${p(h, 2)}:${p(mi, 2)}:${p(s, 2)},${p(x, 3)}"
    }

    fun srt(list: List<Seg>): String = list.mapIndexed { i, s ->
        "${i + 1}\n${ts(s.start)} --> ${ts(s.end)}\n${s.text.trim()}\n"
    }.joinToString("\n")
}
