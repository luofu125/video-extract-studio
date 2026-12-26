package com.luofu125.frameglean

import kotlinx.coroutines.*
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.util.concurrent.atomic.AtomicLong
import kotlin.coroutines.coroutineContext

fun directLink(text: String): HttpUrl {
    val url = Regex("https://[^\\s<>\"，。！？、]+", RegexOption.IGNORE_CASE).find(text)?.value
        ?.trimEnd('.', ',', ')', '）', '】', ';')?.toHttpUrlOrNull()
    if (url == null || !url.isHttps || url.username.isNotEmpty() || url.password.isNotEmpty()) throw Problem(R.string.bad_link)
    return url
}

/** The caller owns a fresh cache file. Never append or publish a partial response. */
class Transfer(
    private val client: OkHttpClient = OkHttpClient.Builder().followSslRedirects(false).build(),
    private val headers: Map<String, String> = emptyMap(),
) {
    private fun request(url: HttpUrl, range: String? = null, tag: String? = null): Response {
        val req = Request.Builder().url(url).header("Accept-Encoding", "identity")
        if (range != null) req.header("Range", "bytes=$range")
        if (tag != null) req.header("If-Range", tag)
        for ((k, v) in headers) req.header(k, v)
        return client.newCall(req.build()).execute()
    }
    fun cancel() = client.dispatcher.cancelAll()

    suspend fun fetch(url: HttpUrl, dest: File, progress: (Float) -> Unit) = withContext(Dispatchers.IO) {
        val partial = request(url, "0-0").use { r ->
            val size = r.header("Content-Range")?.let { Regex("bytes 0-0/(\\d+)").matchEntire(it)?.groupValues?.get(1)?.toLongOrNull() }
            val tag = r.header("ETag")?.takeIf { it.startsWith('"') } ?: r.header("Last-Modified")
            if (r.code == 206 && size != null && size >= 3L * 1024 * 1024 && tag != null) size to tag else null
        }
        if (partial != null) {
            try {
                parallel(url, partial.first, partial.second, dest, progress)
                return@withContext
            } catch (_: IOException) { ensureActive() } // origin changed or ignored Range: restart cleanly
        }
        request(url).use { r ->
            val body = r.body ?: throw IOException()
            if (r.code != 200 || body.contentType()?.type == "text") throw Problem(R.string.bad_link)
            val size = body.contentLength()
            val room = dest.parentFile!!.usableSpace - 32L * 1024 * 1024
            if (size > room) throw Problem(R.string.space)
            val buf = ByteArray(65536)
            var total = 0L
            dest.outputStream().use { out ->
                val input = body.byteStream()
                while (true) {
                    ensureActive()
                    val n = input.read(buf); if (n == -1) break
                    total += n
                    if (total > room) throw Problem(R.string.space)
                    out.write(buf, 0, n)
                    if (size > 0) progress(total.toFloat() / size)
                }
            }
            if (total == 0L || (size >= 0 && total != size)) throw IOException()
        }
    }

    private suspend fun parallel(url: HttpUrl, size: Long, tag: String, dest: File, progress: (Float) -> Unit) = coroutineScope {
        if (size > dest.parentFile!!.usableSpace - 32L * 1024 * 1024) throw Problem(R.string.space)
        RandomAccessFile(dest, "rw").use { it.setLength(size) }
        val chunk = (size / 96).coerceIn(262144L, 4194304L)
        val cursor = AtomicLong(); val done = AtomicLong()
        suspend fun worker() {
            val buf = ByteArray(65536)
            RandomAccessFile(dest, "rw").use { out ->
                while (true) {
                    coroutineContext.ensureActive()
                    val first = cursor.getAndAdd(chunk); if (first >= size) return
                    val last = minOf(first + chunk, size) - 1
                    request(url, "$first-$last", tag).use { r ->
                        if (r.code != 206 || r.header("Content-Range") != "bytes $first-$last/$size") throw IOException()
                        val input = r.body?.byteStream() ?: throw IOException()
                        out.seek(first)
                        var left = last - first + 1
                        while (left > 0) {
                            coroutineContext.ensureActive()
                            val n = input.read(buf, 0, minOf(left, buf.size.toLong()).toInt())
                            if (n <= 0) throw IOException()
                            out.write(buf, 0, n); left -= n
                            progress(done.addAndGet(n.toLong()).toFloat() / size)
                        }
                        if (input.read() != -1) throw IOException()
                    }
                }
            }
        }
        val workers = List(6) { launch { worker() } }
        if (withTimeoutOrNull(1500) { workers.joinAll() } == null && done.get() < 1.5 * 1024 * 1024 * 1.5 && cursor.get() < size) {
            repeat(18) { launch { worker() } }
        }
    }
}
