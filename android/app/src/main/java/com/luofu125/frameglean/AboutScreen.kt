package com.luofu125.frameglean

import androidx.appcompat.app.AppCompatDelegate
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
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.os.LocaleListCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

object Updates {
    private const val REPO = "luofu125/frameglean"

    fun latestTag(): String {
        val client = OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(15, TimeUnit.SECONDS)
            .build()
        val req = Request.Builder()
            .url("https://api.github.com/repos/$REPO/releases/latest")
            .header("Accept", "application/vnd.github+json")
            .header("User-Agent", "FrameGlean-Android")
            .build()
        client.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw IOException("HTTP ${r.code}")
            val body = r.body?.string().orEmpty()
            return JSONObject(body).optString("tag_name").removePrefix("v")
        }
    }

    fun isNewer(latest: String, current: String): Boolean {
        fun parts(s: String) = s.removePrefix("v").substringBefore('-').split('.').map { it.toIntOrNull() ?: 0 }
        val a = parts(latest)
        val b = parts(current)
        for (i in 0 until maxOf(a.size, b.size)) {
            val x = a.getOrElse(i) { 0 }
            val y = b.getOrElse(i) { 0 }
            if (x != y) return x > y
        }
        return false
    }
}

@Composable
fun AboutScreen(vm: MainViewModel) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val isZh = LocalConfiguration.current.locales[0].language.startsWith("zh")
    var checking by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(null) }
    var newer by remember { mutableStateOf<String?>(null) }

    val disclaimer = remember(isZh) {
        runCatching {
            ctx.assets.open(if (isZh) "disclaimer_zh.txt" else "disclaimer_en.txt").bufferedReader().use { it.readText() }
        }.getOrDefault("")
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        SectionCard {
            Text(
                stringResource(R.string.app_name),
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
            )
            Spacer(Modifier.height(4.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                AssistChip(onClick = {}, label = { Text("v" + BuildConfig.VERSION_NAME) })
                AssistChip(onClick = {}, label = { Text("GPL-3.0") })
            }
            Text(
                stringResource(R.string.about_tagline),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(8.dp))
            Button(
                onClick = {
                    checking = true
                    msg = null
                    newer = null
                    scope.launch {
                        val r = runCatching { withContext(Dispatchers.IO) { Updates.latestTag() } }
                        checking = false
                        r.onSuccess { tag ->
                            if (Updates.isNewer(tag, BuildConfig.VERSION_NAME)) {
                                newer = tag
                                msg = ctx.getString(R.string.update_found, tag)
                            } else {
                                msg = ctx.getString(R.string.up_to_date, BuildConfig.VERSION_NAME)
                            }
                        }.onFailure { e ->
                            msg = ctx.getString(R.string.update_failed, e.message ?: "")
                        }
                    }
                },
                enabled = !checking,
            ) {
                Text(stringResource(if (checking) R.string.checking else R.string.check_update))
            }
            msg?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
            }
            newer?.let {
                TextButton(onClick = {
                    Saver.openUrl(ctx, "https://github.com/luofu125/frameglean/releases/latest")
                }) { Text(stringResource(R.string.open_release)) }
            }
        }

        SectionCard {
            Text(
                stringResource(R.string.language_label),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.primary,
            )
            Text(
                stringResource(R.string.language_sub),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = isZh,
                    onClick = { AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags("zh-CN")) },
                    label = { Text("中文") },
                )
                FilterChip(
                    selected = !isZh,
                    onClick = { AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags("en")) },
                    label = { Text("English") },
                )
            }
        }

        SectionCard {
            Text(
                stringResource(R.string.more),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.primary,
            )
            TextButton(onClick = { Saver.openUrl(ctx, "https://github.com/luofu125/frameglean") }) {
                Text("github.com/luofu125/frameglean")
            }
            TextButton(onClick = { Saver.openUrl(ctx, "https://ffmpeg.org/") }) {
                Text("ffmpeg / ffprobe (ffmpeg-kit)")
            }
            TextButton(onClick = { Saver.openUrl(ctx, "https://github.com/ggml-org/whisper.cpp") }) {
                Text("whisper.cpp")
            }
            Text(
                stringResource(R.string.src_hint),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                stringResource(R.string.gpl_line),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        SectionCard {
            Text(
                stringResource(R.string.disclaimer),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.primary,
            )
            for (line in disclaimer.lines()) {
                when {
                    line.startsWith("## ") -> Text(
                        line.removePrefix("## "),
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(top = 10.dp, bottom = 2.dp),
                    )
                    line.isNotBlank() -> Text(line, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
