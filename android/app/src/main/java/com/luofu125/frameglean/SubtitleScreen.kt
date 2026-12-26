package com.luofu125.frameglean

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SubtitleScreen(vm: MainViewModel) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var tick by remember { mutableIntStateOf(0) }
    var lang by remember { mutableStateOf("auto") }
    var modelName by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var progress by remember { mutableStateOf(0f) }
    var stage by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var segments by remember { mutableStateOf<List<Speech.Seg>>(emptyList()) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) vm.load(uri)
    }

    LaunchedEffect(Unit) {
        withContext(Dispatchers.IO) { Models.ensureBundled() }
        tick++
    }

    tick
    val installed = Models.SPECS.filter { Models.installed(it) }
    val model = installed.firstOrNull { it.name == modelName } ?: installed.firstOrNull { it.bundled } ?: installed.firstOrNull()

    fun copyText(text: String) {
        val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("transcript", text))
        message = ctx.getString(R.string.copied)
    }

    fun export(name: String, body: String) {
        val f = File(ctx.cacheDir, name)
        f.writeText(body)
        val s = Saver.export(ctx, f)
        message = ctx.getString(R.string.subtitle_saved, s.display)
    }

    fun start() {
        val m = vm.media
        if (m == null) {
            error = ctx.getString(R.string.pick_media)
            return
        }
        val mp = model?.let { Models.path(it).absolutePath }
        if (mp == null) {
            error = ctx.getString(R.string.no_model)
            return
        }
        scope.launch {
            busy = true
            error = null
            message = null
            segments = emptyList()
            val dir = File(ctx.cacheDir, "out/${System.currentTimeMillis()}").also { it.mkdirs() }
            val p = try {
                plan(Tool.Subtitle, m.file, null, dir, m.probe, mapOf("lang" to lang))
            } catch (e: Problem) {
                error = ctx.getString(e.label)
                busy = false
                return@launch
            }
            stage = 1
            progress = 0f
            val out = Engine.run(p, m.details.duration) { prog -> progress = prog }
            if (!out.ok) {
                error = out.message ?: ctx.getString(R.string.ffmpeg_failed)
                busy = false
                stage = 0
                return@launch
            }
            stage = 2
            val threads = Runtime.getRuntime().availableProcessors().coerceAtMost(4)
            val bytes = withContext(Dispatchers.IO) {
                Speech.setCancelled(false)
                Speech.decode(mp, p.file.absolutePath, lang, threads)
            }
            busy = false
            stage = 0
            if (bytes == null) {
                error = ctx.getString(R.string.transcribe_failed)
                return@launch
            }
            val list = Speech.parse(bytes)
            segments = list
            if (list.isEmpty()) error = ctx.getString(R.string.transcribe_failed)
        }
    }

    LazyColumn(
        Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Text(
                stringResource(R.string.desc_subtitle),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        item {
            FileCard(
                title = stringResource(R.string.input),
                media = vm.media,
                loading = vm.loading,
                error = vm.loadError,
                pickLabel = R.string.pick_media,
                onPick = { picker.launch(arrayOf("video/*", "audio/*")) },
                onClear = { vm.clear() },
            )
        }
        item {
            SectionCard {
                Text(
                    stringResource(R.string.language),
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for ((code, res) in listOf("auto" to R.string.auto, "zh" to R.string.chinese, "en" to R.string.english)) {
                        FilterChip(selected = lang == code, onClick = { lang = code }, label = { Text(stringResource(res)) })
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    stringResource(R.string.model),
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (installed.isEmpty()) {
                    Text(stringResource(R.string.no_model), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                } else {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (spec in installed) {
                            FilterChip(
                                selected = model?.name == spec.name,
                                onClick = { modelName = spec.name },
                                label = { Text(spec.name) },
                            )
                        }
                    }
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    stringResource(R.string.subtitle_hint),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        item {
            Button(
                onClick = { start() },
                enabled = !busy && vm.media != null,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(stringResource(if (busy) R.string.transcribing else R.string.transcribe))
            }
        }
        if (busy) {
            item {
                SectionCard {
                    if (stage == 1) {
                        LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth())
                    } else {
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                    }
                    Spacer(Modifier.height(6.dp))
                    Row {
                        Text(
                            stringResource(if (stage == 1) R.string.processing else R.string.transcribing),
                            modifier = Modifier.weight(1f),
                            style = MaterialTheme.typography.bodySmall,
                        )
                        TextButton(onClick = {
                            if (stage == 1) Engine.cancelAll() else Speech.setCancelled(true)
                        }) { Text(stringResource(R.string.cancel)) }
                    }
                }
            }
        }
        error?.let { e ->
            item {
                Text(e, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
        }
        if (segments.isNotEmpty()) {
            item {
                SectionCard {
                    Text(
                        stringResource(R.string.segments_count, segments.size) + " · " +
                            stringResource(R.string.chars_count, Speech.plain(segments).length),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Spacer(Modifier.height(4.dp))
                    Row {
                        TextButton(onClick = { copyText(Speech.plain(segments)) }) { Text(stringResource(R.string.copy)) }
                        TextButton(onClick = { export("subtitle.srt", Speech.srt(segments)) }) { Text(stringResource(R.string.export_srt)) }
                        TextButton(onClick = { export("subtitle.txt", Speech.plain(segments)) }) { Text(stringResource(R.string.export_txt)) }
                    }
                    message?.let {
                        Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
            itemsIndexed(segments) { _, seg ->
                SectionCard {
                    Text(
                        fmtClock(seg.start) + " → " + fmtClock(seg.end),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Text(seg.text, style = MaterialTheme.typography.bodyMedium)
                }
            }
        } else if (!busy) {
            item {
                Text(
                    stringResource(R.string.transcript_empty),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}
