package com.luofu125.frameglean

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File

data class Saved(val name: String, val display: String, val uri: Uri?, val mime: String)

/** Publish output files to shared storage: MediaStore on API 29+, app external dir below that. */
object Saver {
    fun mimeOf(name: String): String = when (name.substringAfterLast('.', "").lowercase()) {
        "mp4", "m4v" -> "video/mp4"
        "mkv" -> "video/x-matroska"
        "mov" -> "video/quicktime"
        "webm" -> "video/webm"
        "avi" -> "video/x-msvideo"
        "gif" -> "image/gif"
        "jpg", "jpeg" -> "image/jpeg"
        "png" -> "image/png"
        "mp3" -> "audio/mpeg"
        "m4a" -> "audio/mp4"
        "wav" -> "audio/wav"
        "flac" -> "audio/flac"
        "mka" -> "audio/x-matroska"
        "srt", "txt", "md", "json" -> "text/plain"
        else -> "application/octet-stream"
    }

    fun export(ctx: Context, file: File): Saved {
        val mime = mimeOf(file.name)
        val name = file.name
        if (Build.VERSION.SDK_INT >= 29) {
            val rel: String
            val collection: Uri
            when {
                mime.startsWith("video/") -> {
                    rel = Environment.DIRECTORY_MOVIES
                    collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                }
                mime.startsWith("image/") -> {
                    rel = Environment.DIRECTORY_PICTURES
                    collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                }
                mime.startsWith("audio/") -> {
                    rel = Environment.DIRECTORY_MUSIC
                    collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
                }
                else -> {
                    rel = Environment.DIRECTORY_DOWNLOADS
                    collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI
                }
            }
            val resolver = ctx.contentResolver
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                put(MediaStore.MediaColumns.MIME_TYPE, mime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, "$rel/FrameGlean")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = resolver.insert(collection, values)
            if (uri != null) {
                resolver.openOutputStream(uri)?.use { out -> file.inputStream().use { it.copyTo(out) } }
                val done = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
                resolver.update(uri, done, null, null)
                return Saved(name, "$rel/FrameGlean/$name", uri, mime)
            }
        }
        val base = ctx.getExternalFilesDir(Environment.DIRECTORY_MOVIES) ?: ctx.filesDir
        val dir = File(base, "FrameGlean").also { it.mkdirs() }
        val dst = File(dir, name)
        file.copyTo(dst, overwrite = true)
        return Saved(name, dst.absolutePath, null, mime)
    }

    fun share(ctx: Context, s: Saved) {
        val uri = s.uri ?: return
        val i = Intent(Intent.ACTION_SEND).apply {
            type = s.mime
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        runCatching { ctx.startActivity(Intent.createChooser(i, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }

    fun openUrl(ctx: Context, url: String) {
        runCatching {
            ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
