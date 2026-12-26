package com.luofu125.frameglean

import android.app.Application
import android.net.Uri
import android.provider.OpenableColumns
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.security.MessageDigest

class LoadedMedia(val file: File, val details: MediaDetails) {
    val probe: Probe get() = details.toProbe()
    val name: String get() = file.name
    val size: Long get() = file.length()
}

class MainViewModel(app: Application) : AndroidViewModel(app) {
    var media by mutableStateOf<LoadedMedia?>(null)
        private set
    var second by mutableStateOf<LoadedMedia?>(null)
        private set
    var loading by mutableStateOf(false)
        private set
    var loadError by mutableStateOf<String?>(null)
    var homeTab by mutableIntStateOf(0)
    var tick by mutableIntStateOf(0)
        private set

    val wb = Workbench(File(app.filesDir, "workbench"))

    init {
        wb.load()
    }

    fun bump() {
        tick++
    }

    fun load(uri: Uri, asSecond: Boolean = false) {
        viewModelScope.launch {
            loading = true
            loadError = null
            try {
                val m = withContext(Dispatchers.IO) { copyAndProbe(uri) }
                if (asSecond) second = m else media = m
            } catch (e: Exception) {
                loadError = e.message ?: e.javaClass.simpleName
            } finally {
                loading = false
            }
        }
    }

    fun clear(asSecond: Boolean = false) {
        if (asSecond) second = null else media = null
    }

    private fun displayName(uri: Uri): String? {
        val ctx = getApplication<Application>()
        return runCatching {
            ctx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        }.getOrNull()
    }

    private fun copyAndProbe(uri: Uri): LoadedMedia {
        val ctx = getApplication<Application>()
        val raw = displayName(uri) ?: ("input-" + System.currentTimeMillis())
        val name = raw.replace(Regex("[\\\\/:*?\"<>|\\s]"), "_").ifBlank { "input" }
        val dir = File(ctx.cacheDir, "inbox").also { it.mkdirs() }
        val dst = File(dir, name)
        ctx.contentResolver.openInputStream(uri)?.use { input -> dst.outputStream().use { input.copyTo(it) } }
            ?: throw IOException("cannot open file")
        val details = Engine.probe(dst) ?: throw IOException("ffprobe failed: not a media file?")
        return LoadedMedia(dst, details)
    }

    fun addViral(v: Viral) { wb.addViral(v); bump() }
    fun updateViral(v: Viral) { wb.updateViral(v); bump() }
    fun deleteViral(id: String) { wb.deleteViral(id); bump() }
    fun addMaterial(m: Material) { wb.addMaterial(m); bump() }
    fun updateMaterial(m: Material) { wb.updateMaterial(m); bump() }
    fun deleteMaterial(id: String) { wb.deleteMaterial(id); bump() }
    fun moveMaterial(id: String, delta: Int) { wb.moveMaterial(id, delta); bump() }
    fun addAccount(a: Account) { wb.addAccount(a); bump() }
    fun updateAccount(a: Account) { wb.updateAccount(a); bump() }
    fun deleteAccount(id: String) { wb.deleteAccount(id); bump() }

    /** Copy the workbench (state.json + Markdown mirror) to the app external folder for sharing. */
    fun exportWorkbench(): String {
        val ctx = getApplication<Application>()
        val base = ctx.getExternalFilesDir(null) ?: ctx.filesDir
        val dst = File(base, "workbench-export")
        if (dst.exists()) dst.deleteRecursively()
        dst.mkdirs()
        wb.dir.copyRecursively(dst, overwrite = true)
        return dst.absolutePath
    }
}

fun md5Of(file: File): String {
    val md = MessageDigest.getInstance("MD5")
    file.inputStream().use { input ->
        val buf = ByteArray(1 shl 16)
        while (true) {
            val n = input.read(buf)
            if (n <= 0) break
            md.update(buf, 0, n)
        }
    }
    return md.digest().joinToString("") { "%02x".format(it) }
}
