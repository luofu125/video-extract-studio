package com.luofu125.frameglean

import android.annotation.SuppressLint
import android.content.ClipboardManager
import android.content.Context
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.io.File

private fun sanitizeName(s: String): String =
    s.replace(Regex("[\\\\/:*?\"<>|\\s]+"), "_").take(60).ifBlank { "video" }

private fun guessExt(url: String): String {
    val path = url.substringBefore('?').lowercase()
    val ext = path.substringAfterLast('.', "")
    return if (ext in listOf("mp4", "m4v", "mov", "webm", "mkv", "ts")) ".$ext" else ".mp4"
}

private fun looksLikeMedia(u: String): Boolean {
    val path = u.substringBefore('?').lowercase()
    return path.endsWith(".mp4") || path.endsWith(".m3u8") || path.endsWith(".m4v") ||
        path.endsWith(".mov") || path.endsWith(".flv") || path.endsWith(".webm") ||
        u.contains("mime_type=video", true)
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun SniffWebView(url: String, onFound: (String) -> Unit) {
    AndroidView(
        modifier = Modifier.fillMaxWidth().height(380.dp),
        factory = { ctx ->
            WebView(ctx).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.userAgentString = LinkResolver.UA_MOBILE
                webViewClient = object : WebViewClient() {
                    override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                        val u = request?.url?.toString()
                        if (u != null && looksLikeMedia(u)) onFound(u)
                        return null
                    }
                }
                loadUrl(url)
            }
        },
    )
}

@Composable
fun LinkScreen(vm: MainViewModel) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var text by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var resolved by remember { mutableStateOf<Resolved?>(null) }
    var downloading by remember { mutableStateOf(false) }
    var progress by remember { mutableStateOf(0f) }
    var saved by remember { mutableStateOf<Saved?>(null) }
    var captureUrl by remember { mutableStateOf<String?>(null) }
    var captured by remember { mutableStateOf<List<String>>(emptyList()) }

    fun doResolve() {
        if (text.isBlank()) {
            error = ctx.getString(R.string.link_empty)
            return
        }
        scope.launch {
            busy = true
            error = null
            resolved = null
            saved = null
            try {
                resolved = LinkResolver.resolve(text)
            } catch (e: Exception) {
                error = e.message ?: e.javaClass.simpleName
            }
            busy = false
        }
    }

    fun download(r: Resolved) {
        scope.launch {
            downloading = true
            progress = 0f
            saved = null
            error = null
            try {
                val dest = File(ctx.cacheDir, "dl").also { it.mkdirs() }
                val out = File(dest, sanitizeName(r.title) + guessExt(r.videoUrl))
                val url = r.videoUrl.toHttpUrlOrNull() ?: throw ResolveError("bad url")
                Transfer(headers = r.headers).fetch(url, out) { p -> onMain { progress = p } }
                saved = withContext(Dispatchers.IO) { Saver.export(ctx, out) }
            } catch (e: Exception) {
                error = e.message ?: ctx.getString(R.string.download_failed)
            }
            downloading = false
        }
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            stringResource(R.string.desc_link),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        OutlinedTextField(
            value = text,
            onValueChange = { text = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text(stringResource(R.string.link_hint)) },
            minLines = 3,
            maxLines = 6,
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { doResolve() }, enabled = !busy) {
                Text(stringResource(if (busy) R.string.resolving else R.string.resolve))
            }
            TextButton(onClick = {
                val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                val clip = cm.primaryClip?.getItemAt(0)?.coerceToText(ctx)?.toString()
                if (!clip.isNullOrBlank()) text = clip
            }) { Text(stringResource(R.string.paste)) }
        }

        resolved?.let { r ->
            SectionCard {
                Text(r.title, style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(4.dp))
                Text(
                    stringResource(r.note),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(4.dp))
                Text(r.videoUrl, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.height(8.dp))
                Button(onClick = { download(r) }, enabled = !downloading) {
                    Text(stringResource(if (downloading) R.string.downloading else R.string.download, (progress * 100).toInt()))
                }
            }
        }

        if (downloading) {
            LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth())
        }

        saved?.let { s ->
            SectionCard {
                Text(stringResource(R.string.download_done, s.display), color = MaterialTheme.colorScheme.primary)
                TextButton(onClick = { Saver.share(ctx, s) }) { Text(stringResource(R.string.share)) }
            }
        }

        error?.let {
            Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }

        Text(
            stringResource(R.string.sniffer_hint),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        if (captureUrl == null) {
            TextButton(onClick = {
                val u = LinkResolver.pickUrl(text)
                if (u == null) {
                    error = ctx.getString(R.string.link_empty)
                } else {
                    captured = emptyList()
                    captureUrl = u
                }
            }) { Text(stringResource(R.string.capture_page)) }
        } else {
            SniffWebView(captureUrl!!) { u ->
                onMain { captured = (captured + u).distinct().take(30) }
            }
            if (captured.isEmpty()) {
                Text(stringResource(R.string.capturing), style = MaterialTheme.typography.bodySmall)
            } else {
                Text(
                    stringResource(R.string.capture_done, captured.size),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary,
                )
                for (u in captured) {
                    Row {
                        Text(u.take(72), modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                        TextButton(onClick = {
                            resolved = Resolved(
                                "captured", "video", u, R.string.link_generic_note,
                                mapOf("User-Agent" to LinkResolver.UA_MOBILE, "Referer" to captureUrl.orEmpty()),
                            )
                            captureUrl = null
                        }) { Text(stringResource(R.string.download)) }
                    }
                }
            }
            TextButton(onClick = { captureUrl = null }) { Text(stringResource(R.string.close)) }
        }
    }
}
