package com.luofu125.frameglean

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File

class MediaPlanTest {
    private val dir = File(System.getProperty("java.io.tmpdir"), "frameglean-plan-test").apply { mkdirs() }
    private val input = File(dir, "in.mp4").apply { writeText("x") }
    private val second = File(dir, "second.mp4").apply { writeText("x") }
    private val probe = Probe(duration = 60.0, width = 1920, height = 1080, audio = true)

    private fun args(tool: Tool, opts: Map<String, String> = emptyMap(), p: Probe = probe): List<String> =
        plan(tool, input, second, dir, p, opts).args

    private fun joined(a: List<String>) = a.joinToString(" ")

    @Test
    fun compress_default() {
        val p = plan(Tool.Compress, input, null, dir, probe, emptyMap())
        val s = joined(p.args)
        assertTrue(s.contains("-c:v libx264"))
        assertTrue(s.contains("-crf 23"))
        assertTrue(s.contains("-vf scale=-2:1080"))
        assertTrue(s.contains("-c:a aac -b:a 128k"))
        assertEquals("compress.mp4", p.file.name)
    }

    @Test
    fun compress_h265_smaller_height() {
        val a = args(Tool.Compress, mapOf("codec" to "H.265", "height" to "720p", "crf" to "28"))
        val s = joined(a)
        assertTrue(s.contains("-c:v libx265"))
        assertTrue(s.contains("-tag:v hvc1"))
        assertTrue(s.contains("-vf scale=-2:720"))
        assertTrue(s.contains("-crf 28"))
    }

    @Test
    fun audio_mp3_default() {
        val p = plan(Tool.Audio, input, null, dir, probe, emptyMap())
        val s = joined(p.args)
        assertTrue(s.contains("-vn -c:a libmp3lame -b:a 192k"))
        assertEquals("extract-audio.mp3", p.file.name)
    }

    @Test
    fun audio_copy_stream() {
        val p = plan(Tool.Audio, input, null, dir, probe, mapOf("fmt" to "MKA"))
        val s = joined(p.args)
        assertTrue(s.contains("-vn -c:a copy"))
        assertEquals("extract-audio.mka", p.file.name)
    }

    @Test
    fun frames_interval_and_count() {
        val p1 = plan(Tool.Frames, input, null, dir, probe, mapOf("mode" to "interval", "interval" to "2"))
        assertTrue(joined(p1.args).contains("-vf fps=0.5"))
        assertTrue(p1.multiple)
        assertEquals("extract-frames-%04d.jpg", p1.file.name)

        val p2 = plan(Tool.Frames, input, null, dir, probe, mapOf("mode" to "count", "count" to "6"))
        assertTrue(joined(p2.args).contains("fps=0.1"))
    }

    @Test
    fun frames_at_time_single() {
        val p = plan(Tool.Frames, input, null, dir, probe, mapOf("mode" to "at", "start" to "5"))
        val s = joined(p.args)
        assertTrue(s.contains("-ss 5"))
        assertTrue(s.contains("-frames:v 1"))
        assertTrue(!p.multiple)
    }

    @Test
    fun cover_and_gif() {
        val c = plan(Tool.Cover, input, null, dir, probe, mapOf("start" to "3"))
        assertTrue(joined(c.args).contains("-ss 3"))
        assertEquals("extract-cover.jpg", c.file.name)

        val g = plan(Tool.Gif, input, null, dir, probe, mapOf("duration" to "2", "fps" to "12", "width" to "480"))
        val gs = joined(g.args)
        assertTrue(gs.contains("-t 2"))
        assertTrue(gs.contains("palettegen"))
        assertTrue(g.file.name.endsWith(".gif"))
    }

    @Test
    fun crop_ratio_and_custom() {
        val r = plan(Tool.Crop, input, null, dir, probe, emptyMap())
        assertTrue(joined(r.args).contains("crop=1080:1080"))
        val m = plan(Tool.Crop, input, null, dir, probe, mapOf("ratio" to "custom", "x" to "0", "y" to "0", "w" to "640", "h" to "360"))
        assertTrue(joined(m.args).contains("crop=x=0:y=0:w=640:h=360"))
    }

    @Test
    fun rotate_and_delogo() {
        val r = plan(Tool.Rotate, input, null, dir, probe, mapOf("rotation" to "180°", "flip" to "h"))
        assertTrue(joined(r.args).contains("-vf hflip,vflip,hflip"))
        val d = plan(Tool.Delogo, input, null, dir, probe, emptyMap())
        assertTrue(joined(d.args).contains("delogo=x=10:y=10:w=96:h=48"))
    }

    @Test
    fun text_overlays_caption_png() {
        val p = plan(Tool.Text, input, null, dir, probe, mapOf("text" to "hello", "size" to "36", "pos" to "br"))
        val s = joined(p.args)
        assertTrue(s.contains("caption.png"))
        assertTrue(s.contains("[0:v][1:v]overlay=W-w-16:H-h-16[v]"))
    }

    @Test
    fun pip_and_mix_need_second() {
        val p = plan(Tool.Pip, input, second, dir, probe, emptyMap())
        assertTrue(joined(p.args).contains("[1:v]scale="))
        assertTrue(joined(p.args).contains("overlay="))

        val m = plan(Tool.Mix, input, second, dir, probe, emptyMap())
        val s = joined(m.args)
        assertTrue(s.contains("amix=inputs=2"))
        assertTrue(s.contains("volume=0.6"))

        try {
            plan(Tool.Pip, input, null, dir, probe, emptyMap())
            fail("expected Problem")
        } catch (e: Problem) {
            assertEquals(R.string.second, e.label)
        }
    }

    @Test
    fun trim_and_speed() {
        val t = plan(Tool.Trim, input, null, dir, probe, mapOf("start" to "2", "end" to "12", "copy" to "copy"))
        val ts = joined(t.args)
        assertTrue(ts.contains("-ss 2"))
        assertTrue(ts.contains("-t 10.0"))
        assertTrue(ts.contains("-c copy"))

        val sp = plan(Tool.Speed, input, null, dir, probe, mapOf("speed" to "2"))
        assertTrue(joined(sp.args).contains("setpts=(PTS-STARTPTS)/2"))
        assertTrue(joined(sp.args).contains("atempo=2"))
    }

    @Test
    fun convert_remux_and_mp3() {
        val r = plan(Tool.Convert, input, null, dir, probe, mapOf("fmt" to "MKV", "copy" to "copy"))
        assertTrue(joined(r.args).contains("-c copy"))
        assertEquals("convert.mkv", r.file.name)

        val mp3 = plan(Tool.Convert, input, null, dir, probe, mapOf("fmt" to "MP3"))
        assertTrue(joined(mp3.args).contains("-c:a libmp3lame"))
        assertEquals("convert.mp3", mp3.file.name)
    }

    @Test
    fun subtitle_pcm() {
        val p = plan(Tool.Subtitle, input, null, dir, probe, mapOf("lang" to "zh"))
        val s = joined(p.args)
        assertTrue(s.contains("-ar 16000 -ac 1 -c:a pcm_s16le -f s16le"))
        assertEquals("subtitle.pcm", p.file.name)
    }

    @Test
    fun invalid_and_missing_streams() {
        try {
            plan(Tool.Compress, input, null, dir, probe, mapOf("crf" to "99"))
            fail("expected Problem")
        } catch (e: Problem) {
            assertEquals(R.string.invalid, e.label)
        }
        try {
            plan(Tool.Compress, input, null, dir, Probe(10.0, 0, 0, false), emptyMap())
            fail("expected Problem")
        } catch (e: Problem) {
            assertEquals(R.string.no_video, e.label)
        }
        try {
            plan(Tool.Audio, input, null, dir, Probe(10.0, 0, 0, false), emptyMap())
            fail("expected Problem")
        } catch (e: Problem) {
            assertEquals(R.string.no_audio, e.label)
        }
    }

    @Test
    fun options_are_validated_against_choices() {
        try {
            plan(Tool.Audio, input, null, dir, probe, mapOf("fmt" to "OGG"))
            fail("expected Problem")
        } catch (e: Problem) {
            assertEquals(R.string.invalid, e.label)
        }
    }
}
