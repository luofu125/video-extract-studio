package com.luofu125.frameglean

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

private val HOME_TABS = listOf(R.string.tab_viral, R.string.tab_material, R.string.tab_accounts, R.string.tab_review)

@Composable
fun HomeScreen(vm: MainViewModel) {
    val tab = vm.homeTab
    Column(Modifier.fillMaxSize()) {
        ScrollableTabRow(selectedTabIndex = tab, edgePadding = 0.dp) {
            for ((i, r) in HOME_TABS.withIndex()) {
                Tab(
                    selected = tab == i,
                    onClick = { vm.homeTab = i },
                    text = { Text(stringResource(r)) },
                )
            }
        }
        when (tab) {
            0 -> ViralTab(vm)
            1 -> MaterialTab(vm)
            2 -> AccountTab(vm)
            else -> ReviewTab(vm)
        }
    }
}

@Composable
private fun TF(
    label: Int,
    value: String,
    modifier: Modifier = Modifier,
    single: Boolean = true,
    numeric: Boolean = false,
    onChange: (String) -> Unit,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(stringResource(label)) },
        modifier = modifier.fillMaxWidth(),
        singleLine = single,
        keyboardOptions = KeyboardOptions(keyboardType = if (numeric) KeyboardType.Number else KeyboardType.Text),
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ChoiceRow(items: List<Pair<String, Int>>, current: String, onPick: (String) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for ((value, label) in items) {
            FilterChip(selected = current == value, onClick = { onPick(value) }, label = { Text(stringResource(label)) })
        }
    }
}

/* ------------------------------ Virals ------------------------------ */

@Composable
private fun ViralTab(vm: MainViewModel) {
    vm.tick
    var editing by remember { mutableStateOf<Viral?>(null) }
    Box(Modifier.fillMaxSize()) {
        if (vm.wb.virals.isEmpty()) {
            Text(
                stringResource(R.string.empty_viral),
                modifier = Modifier.align(Alignment.Center),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(vm.wb.virals, key = { it.id }) { v ->
                    ViralCard(v, onOpen = { editing = v }, onDelete = { vm.deleteViral(v.id) })
                }
            }
        }
        ExtendedFloatingActionButton(
            onClick = { editing = Viral() },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        ) { Text(stringResource(R.string.add_viral)) }
    }
    editing?.let { v ->
        ViralDialog(vm, v, onDismiss = { editing = null }, onSave = { nv ->
            if (nv.id.isBlank()) vm.addViral(nv) else vm.updateViral(nv)
            editing = null
        })
    }
}

@Composable
private fun ViralCard(v: Viral, onOpen: () -> Unit, onDelete: () -> Unit) {
    ElevatedCard(Modifier.fillMaxWidth().clickable(onClick = onOpen)) {
        Column(Modifier.padding(14.dp)) {
            Text(v.title.ifBlank { "—" }, style = MaterialTheme.typography.titleMedium)
            Text(
                v.author.ifBlank { "—" } + " · " + stringResource(platformLabelRes(v.platform)),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                stringResource(R.string.viral_counts, v.like, v.comment, v.collect, v.share),
                style = MaterialTheme.typography.bodySmall,
            )
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    stringResource(if (v.status == "已拆解") R.string.decomposed else R.string.pending),
                    color = MaterialTheme.colorScheme.primary,
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = onDelete) { Text(stringResource(R.string.delete)) }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ViralDialog(vm: MainViewModel, v: Viral, onDismiss: () -> Unit, onSave: (Viral) -> Unit) {
    val ctx = LocalContext.current
    var d by remember(v.id) { mutableStateOf(v) }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
            modifier = Modifier.fillMaxSize().padding(12.dp),
        ) {
            Column(Modifier.padding(16.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    stringResource(if (d.id.isBlank()) R.string.add_viral else R.string.edit),
                    style = MaterialTheme.typography.titleMedium,
                )
                TF(R.string.title, d.title) { d = d.copy(title = it) }
                TF(R.string.author, d.author) { d = d.copy(author = it) }
                ChoiceRow(PLATFORM_IDS.map { it to platformLabelRes(it) }, d.platform) { d = d.copy(platform = it) }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TF(R.string.likes, d.like.toString(), Modifier.weight(1f), numeric = true) { d = d.copy(like = it.toLongOrNull() ?: 0) }
                    TF(R.string.comments, d.comment.toString(), Modifier.weight(1f), numeric = true) { d = d.copy(comment = it.toLongOrNull() ?: 0) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TF(R.string.collects, d.collect.toString(), Modifier.weight(1f), numeric = true) { d = d.copy(collect = it.toLongOrNull() ?: 0) }
                    TF(R.string.shares, d.share.toString(), Modifier.weight(1f), numeric = true) { d = d.copy(share = it.toLongOrNull() ?: 0) }
                }
                TF(R.string.url, d.url) { d = d.copy(url = it) }
                TF(R.string.copy_text, d.copyText, single = false) { d = d.copy(copyText = it) }
                ChoiceRow(listOf("待拆解" to R.string.pending, "已拆解" to R.string.decomposed), d.status) { d = d.copy(status = it) }
                TF(R.string.conclusion, d.conclusion, single = false) { d = d.copy(conclusion = it) }
                TF(R.string.audience, d.audience, single = false) { d = d.copy(audience = it) }
                TF(R.string.scene, d.scene, single = false) { d = d.copy(scene = it) }
                TF(R.string.framework, d.framework, single = false) { d = d.copy(framework = it) }
                TF(R.string.style, d.style, single = false) { d = d.copy(style = it) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = {
                        val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        cm.setPrimaryClip(ClipData.newPlainText("prompt", vm.wb.promptDecompose(d)))
                    }) { Text(stringResource(R.string.copy_prompt)) }
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) }
                    Button(onClick = { onSave(d) }) { Text(stringResource(R.string.save)) }
                }
            }
        }
    }
}

/* ----------------------------- Materials ---------------------------- */

@Composable
private fun MaterialTab(vm: MainViewModel) {
    vm.tick
    var editing by remember { mutableStateOf<Material?>(null) }
    Box(Modifier.fillMaxSize()) {
        if (vm.wb.materials.isEmpty()) {
            Text(
                stringResource(R.string.empty_material),
                modifier = Modifier.align(Alignment.Center),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(vm.wb.materials, key = { it.id }) { m ->
                    MaterialCard(
                        m,
                        onPrev = { vm.moveMaterial(m.id, -1) },
                        onNext = { vm.moveMaterial(m.id, +1) },
                        onEdit = { editing = m },
                        onDelete = { vm.deleteMaterial(m.id) },
                    )
                }
            }
        }
        ExtendedFloatingActionButton(
            onClick = { editing = Material() },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        ) { Text(stringResource(R.string.add_material)) }
    }
    editing?.let { m ->
        MaterialDialog(m, onDismiss = { editing = null }, onSave = { nm ->
            if (nm.id.isBlank()) vm.addMaterial(nm) else vm.updateMaterial(nm)
            editing = null
        })
    }
}

@Composable
private fun MaterialCard(m: Material, onPrev: () -> Unit, onNext: () -> Unit, onEdit: () -> Unit, onDelete: () -> Unit) {
    val idx = STAGES.indexOf(m.stage)
    ElevatedCard(Modifier.fillMaxWidth().clickable(onClick = onEdit)) {
        Column(Modifier.padding(14.dp)) {
            Text(m.code + "  " + m.title.ifBlank { "—" }, style = MaterialTheme.typography.titleMedium)
            Text(
                stringResource(stageLabelRes(m.stage)) + " · " + m.shotDate,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.primary,
            )
            if (m.note.isNotBlank()) {
                Text(m.note, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = onPrev, enabled = idx > 0) { Text(stringResource(R.string.prev_stage)) }
                TextButton(onClick = onNext, enabled = idx in 0 until STAGES.size - 1) { Text(stringResource(R.string.next_stage)) }
                Spacer(Modifier.weight(1f))
                TextButton(onClick = onDelete) { Text(stringResource(R.string.delete)) }
            }
        }
    }
}

@Composable
private fun MaterialDialog(m: Material, onDismiss: () -> Unit, onSave: (Material) -> Unit) {
    var d by remember(m.id) { mutableStateOf(m) }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
            modifier = Modifier.fillMaxSize().padding(12.dp),
        ) {
            Column(Modifier.padding(16.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    stringResource(if (d.id.isBlank()) R.string.add_material else R.string.edit),
                    style = MaterialTheme.typography.titleMedium,
                )
                TF(R.string.title, d.title) { d = d.copy(title = it) }
                TF(R.string.note, d.note) { d = d.copy(note = it) }
                TF(R.string.source, d.source) { d = d.copy(source = it) }
                TF(R.string.shot_date, d.shotDate) { d = d.copy(shotDate = it) }
                TF(R.string.copy_text, d.text, single = false) { d = d.copy(text = it) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) }
                    Button(onClick = { onSave(d) }) { Text(stringResource(R.string.save)) }
                }
            }
        }
    }
}

/* ----------------------------- Accounts ----------------------------- */

@Composable
private fun AccountTab(vm: MainViewModel) {
    vm.tick
    var editing by remember { mutableStateOf<Account?>(null) }
    Box(Modifier.fillMaxSize()) {
        if (vm.wb.accounts.isEmpty()) {
            Text(
                stringResource(R.string.empty_accounts),
                modifier = Modifier.align(Alignment.Center),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(vm.wb.accounts, key = { it.id }) { a ->
                    AccountCard(
                        a,
                        onEdit = { editing = a },
                        onToggle = { vm.updateAccount(a.copy(status = if (a.status == "paused") "active" else "paused")) },
                        onDelete = { vm.deleteAccount(a.id) },
                    )
                }
            }
        }
        ExtendedFloatingActionButton(
            onClick = { editing = Account() },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        ) { Text(stringResource(R.string.add_account)) }
    }
    editing?.let { a ->
        AccountDialog(a, onDismiss = { editing = null }, onSave = { na ->
            if (na.id.isBlank()) vm.addAccount(na) else vm.updateAccount(na)
            editing = null
        })
    }
}

@Composable
private fun AccountCard(a: Account, onEdit: () -> Unit, onToggle: () -> Unit, onDelete: () -> Unit) {
    ElevatedCard(Modifier.fillMaxWidth().clickable(onClick = onEdit)) {
        Column(Modifier.padding(14.dp)) {
            Text(a.name.ifBlank { "—" }, style = MaterialTheme.typography.titleMedium)
            Text(
                stringResource(platformLabelRes(a.platform)) + " · " + stringResource(R.string.fans) + " " + a.fans.ifBlank { "—" },
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (a.why.isNotBlank()) {
                Text(a.why, style = MaterialTheme.typography.bodySmall)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    stringResource(if (a.status == "paused") R.string.paused else R.string.monitoring),
                    color = MaterialTheme.colorScheme.primary,
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = onToggle) {
                    Text(stringResource(if (a.status == "paused") R.string.monitoring else R.string.paused))
                }
                TextButton(onClick = onDelete) { Text(stringResource(R.string.delete)) }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AccountDialog(a: Account, onDismiss: () -> Unit, onSave: (Account) -> Unit) {
    var d by remember(a.id) { mutableStateOf(a) }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
            modifier = Modifier.fillMaxSize().padding(12.dp),
        ) {
            Column(Modifier.padding(16.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    stringResource(if (d.id.isBlank()) R.string.add_account else R.string.edit),
                    style = MaterialTheme.typography.titleMedium,
                )
                TF(R.string.name, d.name) { d = d.copy(name = it) }
                ChoiceRow(PLATFORM_IDS.map { it to platformLabelRes(it) }, d.platform) { d = d.copy(platform = it) }
                TF(R.string.fans, d.fans) { d = d.copy(fans = it) }
                TF(R.string.home_page, d.home) { d = d.copy(home = it) }
                TF(R.string.why, d.why, single = false) { d = d.copy(why = it) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) }
                    Button(onClick = { onSave(d) }) { Text(stringResource(R.string.save)) }
                }
            }
        }
    }
}

/* ------------------------------ Review ------------------------------ */

@Composable
private fun StatCard(label: String, value: String, modifier: Modifier = Modifier) {
    ElevatedCard(modifier) {
        Column(Modifier.padding(12.dp)) {
            Text(value, style = MaterialTheme.typography.headlineSmall, color = MaterialTheme.colorScheme.primary)
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun ReviewTab(vm: MainViewModel) {
    val ctx = LocalContext.current
    vm.tick
    val s = vm.wb.stats()
    var exportMsg by remember { mutableStateOf<String?>(null) }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatCard(stringResource(R.string.review_virals), s.viralCount.toString(), Modifier.weight(1f))
            StatCard(stringResource(R.string.review_decomposed), s.decomposed.toString(), Modifier.weight(1f))
            StatCard(stringResource(R.string.review_coverage), s.coverage.toString() + "%", Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatCard(stringResource(R.string.review_avg_like), s.avgLike.toString(), Modifier.weight(1f))
            StatCard(stringResource(R.string.review_published7), s.published7.toString(), Modifier.weight(1f))
            StatCard(stringResource(R.string.review_materials), s.materialCount.toString(), Modifier.weight(1f))
        }
        SectionCard {
            Text(
                stringResource(R.string.review_stage),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.primary,
            )
            for (st in STAGES) {
                Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                    Text(stringResource(stageLabelRes(st)), style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.weight(1f))
                    Text((s.byStage[st] ?: 0).toString(), style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        SectionCard {
            Text(
                stringResource(R.string.review_top3),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.primary,
            )
            if (s.top3.isEmpty()) {
                Text(stringResource(R.string.empty_viral), style = MaterialTheme.typography.bodySmall)
            }
            for (v in s.top3) {
                Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                    Text(v.title.ifBlank { "—" }, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                    Text("♥ " + v.like, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                }
            }
        }
        SectionCard {
            Text(
                stringResource(R.string.review_todo),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.primary,
            )
            Text("1. " + stringResource(R.string.review_q1), style = MaterialTheme.typography.bodySmall)
            Text("2. " + stringResource(R.string.review_q2), style = MaterialTheme.typography.bodySmall)
            Text("3. " + stringResource(R.string.review_q3), style = MaterialTheme.typography.bodySmall)
        }
        Button(onClick = { exportMsg = ctx.getString(R.string.export_ok, vm.exportWorkbench()) }) {
            Text(stringResource(R.string.export_md))
        }
        exportMsg?.let {
            Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
        }
    }
}
