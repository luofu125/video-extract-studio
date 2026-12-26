package com.luofu125.frameglean

import android.content.Context
import androidx.annotation.StringRes
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit

data class ModelSpec(
    val name: String,
    val file: String,
    val mb: Int,
    @StringRes val note: Int,
    val bundled: Boolean = false,
)

/** Speech models: the base model ships inside the APK; others are fetched from hf-mirror on demand. */
object Models {
    private const val UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    private const val BASE = "https://hf-mirror.com/ggerganov/whisper.cpp/resolve/main/"

    val SPECS = listOf(
        ModelSpec("tiny-q5_1", "ggml-tiny-q5_1.bin", 32, R.string.model_note_tiny),
        ModelSpec("base-q5_1", "ggml-base-q5_1.bin", 60, R.string.model_note_base, bundled = true),
        ModelSpec("small-q5_1", "ggml-small-q5_1.bin", 181, R.string.model_note_small),
        ModelSpec("medium-q5_0", "ggml-medium-q5_0.bin", 514, R.string.model_note_medium),
        ModelSpec("large-v3-turbo-q5_0", "ggml-large-v3-turbo-q5_0.bin", 547, R.string.model_note_turbo),
    )

    private lateinit var app: Context

    fun init(ctx: Context) {
        app = ctx.applicationContext
    }

    fun dir(): File = File(app.filesDir, "models").also { if (!it.exists()) it.mkdirs() }

    fun path(spec: ModelSpec): File = File(dir(), spec.file)

    fun size(spec: ModelSpec): Long = path(spec).let { if (it.exists()) it.length() else 0L }

    fun installed(spec: ModelSpec): Boolean = size(spec) > 0

    /** Copy the bundled base model out of assets into filesDir (once). */
    suspend fun ensureBundled(): File? = withContext(Dispatchers.IO) {
        val spec = SPECS.firstOrNull { it.bundled } ?: return@withContext null
        val dst = path(spec)
        if (dst.exists() && dst.length() > 0) return@withContext dst
        val tmp = File(dir(), spec.file + ".part")
        try {
            app.assets.open(spec.file).use { input -> tmp.outputStream().use { input.copyTo(it) } }
            if (!tmp.renameTo(dst)) {
                tmp.copyTo(dst, overwrite = true)
                tmp.delete()
            }
            dst
        } catch (e: Exception) {
            tmp.delete()
            null
        }
    }

    suspend fun download(spec: ModelSpec, onProgress: (Float) -> Unit): Result<File> = withContext(Dispatchers.IO) {
        val dst = path(spec)
        if (dst.exists() && dst.length() > 0) return@withContext Result.success(dst)
        val part = File(dir(), spec.file + ".part")
        try {
            val client = OkHttpClient.Builder()
                .connectTimeout(20, TimeUnit.SECONDS)
                .readTimeout(120, TimeUnit.SECONDS)
                .build()
            val req = Request.Builder()
                .url(BASE + spec.file)
                .header("User-Agent", UA)
                .header("Accept", "*/*")
                .build()
            client.newCall(req).execute().use { r ->
                if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
                val body = r.body ?: throw IOException("empty body")
                val total = body.contentLength()
                var got = 0L
                body.byteStream().use { input ->
                    part.outputStream().use { out ->
                        val buf = ByteArray(1 shl 16)
                        while (true) {
                            val n = input.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            got += n
                            if (total > 0) onProgress((got.toFloat() / total).coerceIn(0f, 1f))
                        }
                    }
                }
                if (total > 0 && got != total) throw IOException("incomplete download")
            }
            if (!part.renameTo(dst)) {
                part.copyTo(dst, overwrite = true)
                part.delete()
            }
            Result.success(dst)
        } catch (e: Exception) {
            part.delete()
            Result.failure(e)
        }
    }

    fun delete(spec: ModelSpec) {
        path(spec).delete()
        File(dir(), spec.file + ".part").delete()
    }
}
