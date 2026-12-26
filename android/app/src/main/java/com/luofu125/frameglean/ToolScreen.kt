package com.luofu125.frameglean

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.FilterChip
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import kotlin.math.ceil

sealed interface RunUi {
    data object Idle : RunUi
    data class Running(val progress: Float) : RunUi
    data class Done(val saved: List<Saved>) : RunUi
    data class Failed(val message: String) : RunUi
}

fun Tool.descRes(): Int = when (this) {
    Tool.Link -> R.string.desc_link
    Tool.Online -> R.string.desc_online
    Tool.Info -> R.string.desc_info
    Tool.Md5 -> R.string.desc_md5
    Tool.Subtitle -> R.string.desc_subtitle
    Tool.Audio -> R.string.desc_audio
    Tool.Frames -> R.string.desc_frames
    Tool.Cover -> R.string.desc_cover
    Tool.Compress -> R.string.desc_compress
    Tool.Convert -> R.string.desc_convert
    Tool.Gif -> R.string.desc_gif
    Tool.Crop -> R.string.desc_crop
    Tool.Rotate -> R.string.desc_rotate
    Tool.Delogo -> R.string.desc_delogo
    Tool.Text -> R.string.desc_add_text
    Tool.Pip -> R.string.desc_pip
    Tool.Trim -> R.string.desc_trim
    Tool.Speed -> R.string.desc_speed
    Tool.Mix -> R.string.desc_mix
    Tool.Viral -> R.string.desc_viral
    Tool.Material -> R.string.desc_material
    Tool.Accounts -> R.string.desc_accounts
    Tool.Review -> R.string.desc_review
    Tool.About -> R.string.desc_about
}

@Composable
fun SectionCard(content: @Composable ColumnScope.() -> Unit) {
    ElevatedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), content = content)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ToolScreen(vm: MainViewModel, tool: Tool) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var values by remember(tool) { mutableStateOf<Map<String, String>>(emptyMap()) }
    var run by remember(tool) { mutableStateOf<RunUi>(RunUi.Idle) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) vm.load(uri)
    }
    val pickSecond = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) vm.load(uri, true)
    }
    val mime = when (tool) {
        Tool.Pip -> arrayOf("video/*")
        Tool.Mix -> arrayOf("audio/*")
        else -> arrayOf("video/*", "audio/*")
    }

    fun start() {
        val m = vm.media
        if (m == null) {
            run = RunUi.Failed(ctx.getString(R.string.pick_media))
            return
        }
        val dir = File(ctx.cacheDir, "out/${System.currentTimeMillis()}").also { it.mkdirs() }
        val p = try {
            plan(tool, m.file, vm.second?.file, dir, m.probe, values)
        } catch (e: Problem) {
            run = RunUi.Failed(ctx.getString(e.label))
            return
        }
        if (tool == Tool.Text) {
            try {
                drawCaption(dir, values["text"].orEmpty(), (values["size"] ?: "36").toIntOrNull() ?: 36)
            } catch (e: Exception) {
                run = RunUi.Failed(e.message ?: "caption")
                return
            }
        }
        scope.launch {
            run = RunUi.Running(0f)
            val out = Engine.run(p, m.details.duration) { prog -> run = RunUi.Running(prog) }
            if (!out.ok) {
                run = if (out.canceled) RunUi.Idle else RunUi.Failed(out.message ?: ctx.getString(R.string.ffmpeg_failed))
                return@launch
            }
            val files = if (p.multiple) {
                val prefix = p.file.name.substringBefore('%')
                dir.listFiles()?.filter { it.name.startsWith(prefix) && it.length() > 0 }?.sortedBy { it.name } ?: emptyList()
            } else {
                listOf(p.file)
            }
            val saved = withContext(Dispatchers.IO) { files.map { Saver.export(ctx, it) } }
            run = RunUi.Done(saved)
        }
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            stringResource(tool.descRes()),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        FileCard(
            title = stringResource(R.string.input),
            media = vm.media,
            loading = vm.loading,
            error = vm.loadError,
            pickLabel = R.string.pick_media,
            onPick = { picker.launch(mime) },
            onClear = { vm.clear() },
        )

        if (tool.needsSecond) {
            FileCard(
                title = stringResource(R.string.second_file),
                media = vm.second,
                loading = vm.loading,
                error = null,
                pickLabel = if (tool == Tool.Pip) R.string.pick_overlay else R.string.pick_audio,
                onPick = { pickSecond.launch(mime) },
                onClear = { vm.clear(true) },
            )
        }

        when (tool) {
            Tool.Info -> InfoSection(vm.media?.details)
            Tool.Md5 -> Md5Section(vm)
            else -> {
                val fields = tool.fields(values)
                if (fields.isNotEmpty()) {
                    SectionCard {
                        for (f in fields) {
                            val cur = values[f.key] ?: f.initial
                            FieldView(f, cur) { nv -> values = values + (f.key to nv) }
                        }
                    }
                }
                Button(
                    onClick = { start() },
                    enabled = run !is RunUi.Running && vm.media != null,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(stringResource(R.string.run))
                }
                RunStatus(run, ctx) { Engine.cancelAll() }
            }
        }
    }
}

@Composable
fun FileCard(
    title: String,
    media: LoadedMedia?,
    loading: Boolean,
    error: String?,
    pickLabel: Int,
    onPick: () -> Unit,
    onClear: () -> Unit,
) {
    SectionCard {
        Text(title, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.height(6.dp))
        if (loading) {
            LinearProgressIndicator(Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            Text(stringResource(R.string.preparing), style = MaterialTheme.typography.bodySmall)
        } else if (media == null) {
            Text(
                stringResource(R.string.no_file),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(8.dp))
            Button(onClick = onPick) { Text(stringResource(pickLabel)) }
        } else {
            Text(media.name, style = MaterialTheme.typography.titleMedium)
            val v = media.details.video
            val meta = buildString {
                append(fmtDur(media.details.duration))
                append(" · ")
                append(fmtSize(media.size))
                if (v != null) {
                    append(" · ")
                    append("${v.width}×${v.height}")
                }
            }
            Text(meta, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TextButton(onClick = onPick) { Text(stringResource(R.string.change_file)) }
                TextButton(onClick = onClear) { Text(stringResource(R.string.clear)) }
            }
        }
        if (error != null) {
            Text(error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FieldView(field: Field, current: String, onChange: (String) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
        Text(
            stringResource(field.label),
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(6.dp))
        if (field.choices.isNotEmpty()) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                field.choices.forEachIndexed { i, c ->
                    val lbl = field.labels.getOrNull(i)?.takeIf { it != 0 }?.let { stringResource(it) } ?: c
                    FilterChip(
                        selected = current == c,
                        onClick = { onChange(c) },
                        label = { Text(lbl) },
                    )
                }
            }
        } else {
            OutlinedTextField(
                value = current,
                onValueChange = onChange,
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(
                    keyboardType = if (field.initial.toDoubleOrNull() != null) KeyboardType.Decimal else KeyboardType.Text,
                ),
            )
        }
    }
}

@Composable
private fun InfoRow(k: String, v: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
        Text(
            k,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            v.ifBlank { "—" },
            style = MaterialTheme.typography.bodySmall,
            textAlign = TextAlign.End,
            modifier = Modifier.weight(1f).padding(start = 12.dp),
        )
    }
}

@Composable
private fun InfoSection(d: MediaDetails?) {
    if (d == null) return
    SectionCard {
        InfoRow(stringResource(R.string.duration), fmtDur(d.duration))
        InfoRow(stringResource(R.string.size_label), fmtSize(d.size))
        InfoRow(stringResource(R.string.overall_bitrate), fmtBitrate(d.bitrate))
        InfoRow(stringResource(R.string.container), d.formatName)
        d.video?.let { v ->
            Spacer(Modifier.height(10.dp))
            Text(
                stringResource(R.string.video_stream),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary,
            )
            InfoRow(
                stringResource(R.string.codec),
                listOf(v.codec, v.profile).filter { it.isNotBlank() }.joinToString(" "),
            )
            InfoRow(stringResource(R.string.resolution), "${v.width}×${v.height}")
            InfoRow(stringResource(R.string.fps), if (v.fps > 0) String.format(Locale.US, "%.2f", v.fps) else "—")
            InfoRow(stringResource(R.string.bitrate), fmtBitrate(v.bitrate))
            InfoRow(stringResource(R.string.pixel_format), v.pixFmt)
            InfoRow(stringResource(R.string.frames_count), if (v.frames > 0) v.frames.toString() else "—")
        }
        Spacer(Modifier.height(10.dp))
        Text(
            stringResource(R.string.audio_stream),
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.primary,
        )
        val a = d.audio
        if (a != null) {
            InfoRow(stringResource(R.string.codec), a.codec)
            InfoRow(stringResource(R.string.channels), if (a.channels > 0) a.channels.toString() else a.layout)
            InfoRow(stringResource(R.string.sample_rate), if (a.sampleRate > 0) "${a.sampleRate} Hz" else "—")
            InfoRow(stringResource(R.string.bitrate), fmtBitrate(a.bitrate))
        } else {
            Text(stringResource(R.string.no), style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun Md5Section(vm: MainViewModel) {
    val scope = rememberCoroutineScope()
    val media = vm.media
    var md5 by remember(media?.file?.absolutePath) { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    SectionCard {
        Text(stringResource(R.string.file_md5), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.height(4.dp))
        Text(
            stringResource(R.string.md5_hint),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(8.dp))
        Button(
            onClick = {
                val f = media?.file ?: return@Button
                busy = true
                scope.launch {
                    md5 = withContext(Dispatchers.IO) { md5Of(f) }
                    busy = false
                }
            },
            enabled = media != null && !busy,
        ) {
            Text(stringResource(if (busy) R.string.processing else R.string.compute_md5))
        }
        md5?.let {
            Spacer(Modifier.height(8.dp))
            Text(it, style = MaterialTheme.typography.bodyMedium, fontFamily = FontFamily.Monospace)
        }
    }
}

@Composable
private fun RunStatus(run: RunUi, ctx: android.content.Context, onCancel: () -> Unit) {
    when (run) {
        RunUi.Idle -> Unit
        is RunUi.Running -> SectionCard {
            LinearProgressIndicator(progress = { run.progress }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    stringResource(R.string.processing) + " " + "${(run.progress * 100).toInt()}%",
                    modifier = Modifier.weight(1f),
                    style = MaterialTheme.typography.bodySmall,
                )
                TextButton(onClick = onCancel) { Text(stringResource(R.string.cancel)) }
            }
        }
        is RunUi.Failed -> SectionCard {
            Text(
                stringResource(R.string.failed),
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.titleSmall,
            )
            Text(
                run.message,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.error,
            )
        }
        is RunUi.Done -> SectionCard {
            Text(
                stringResource(R.string.done),
                color = MaterialTheme.colorScheme.primary,
                style = MaterialTheme.typography.titleSmall,
            )
            Spacer(Modifier.height(4.dp))
            for (s in run.saved) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        stringResource(R.string.output_saved, s.display),
                        modifier = Modifier.weight(1f),
                        style = MaterialTheme.typography.bodySmall,
                    )
                    TextButton(onClick = { Saver.share(ctx, s) }) { Text(stringResource(R.string.share)) }
                }
            }
        }
    }
}

/** Draw the watermark caption to caption.png with Android fonts (MediaPlan overlays it with ffmpeg). */
private fun drawCaption(dir: File, text: String, sizePx: Int) {
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = sizePx.toFloat()
        color = android.graphics.Color.WHITE
        typeface = Typeface.DEFAULT_BOLD
        setShadowLayer(4f, 1f, 1f, android.graphics.Color.argb(160, 0, 0, 0))
    }
    val fm = paint.fontMetrics
    val w = ceil(paint.measureText(text)).toInt() + 12
    val h = ceil(fm.descent - fm.ascent).toInt() + 12
    val bmp = Bitmap.createBitmap(maxOf(2, w), maxOf(2, h), Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    canvas.drawText(text, 6f, 6f - fm.ascent, paint)
    FileOutputStream(File(dir, "caption.png")).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    bmp.recycle()
}
