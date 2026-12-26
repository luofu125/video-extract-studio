package com.luofu125.frameglean

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MiscTest {
    @Test
    fun speech_parse_and_srt() {
        val bytes = "0\t1500\thello\n1500\t3000\tworld\n".toByteArray()
        val segs = Speech.parse(bytes)
        assertEquals(2, segs.size)
        assertEquals("hello", segs[0].text)
        assertEquals(1500L, segs[0].end)
        val srt = Speech.srt(segs)
        assertTrue(srt.contains("1\n00:00:00,000 --> 00:00:01,500\nhello"))
        assertTrue(srt.contains("2\n00:00:01,500 --> 00:00:03,000\nworld"))
        assertEquals("hello\nworld", Speech.plain(segs))
        assertTrue(Speech.parse(null).isEmpty())
    }

    @Test
    fun pick_url_variants() {
        assertEquals(
            "https://v.douyin.com/abc123/",
            LinkResolver.pickUrl("7.43 复制打开抖音，看看 https://v.douyin.com/abc123/ 的作品"),
        )
        assertEquals("https://v.douyin.com/xyz/", LinkResolver.pickUrl("v.douyin.com/xyz/"))
        assertEquals("https://example.com/video.mp4", LinkResolver.pickUrl("https://example.com/video.mp4"))
        assertNull(LinkResolver.pickUrl("no link here"))
    }

    @Test
    fun version_compare() {
        assertTrue(Updates.isNewer("2.4.0", "2.3.0"))
        assertFalse(Updates.isNewer("2.3.0", "2.3.0"))
        assertTrue(Updates.isNewer("2.10.0", "2.9.1"))
        assertFalse(Updates.isNewer("2.2.9", "2.3.0"))
        assertTrue(Updates.isNewer("v3.0.0", "2.3.0"))
    }

    @Test
    fun formatters() {
        assertEquals("—", fmtSize(0))
        assertEquals("1.0 KB", fmtSize(1024))
        assertEquals("1:05", fmtDur(65.0))
        assertEquals("1:01:01", fmtDur(3661.0))
        assertEquals("00:01", fmtClock(1000))
    }
}
