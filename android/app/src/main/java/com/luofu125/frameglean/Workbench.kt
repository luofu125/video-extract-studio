package com.luofu125.frameglean

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Calendar
import java.util.Locale

val STAGES = listOf("待拍摄", "待剪辑", "待发布", "已发布")
val PLATFORM_IDS = listOf("douyin", "xhs", "channels", "bilibili", "kuaishou", "other")

fun platformLabelRes(id: String): Int = when (id) {
    "douyin" -> R.string.platform_douyin
    "xhs" -> R.string.platform_xhs
    "channels" -> R.string.platform_channels
    "bilibili" -> R.string.platform_bilibili
    "kuaishou" -> R.string.platform_kuaishou
    else -> R.string.platform_other
}

fun stageLabelRes(stage: String): Int = when (stage) {
    "待剪辑" -> R.string.to_edit
    "待发布" -> R.string.to_publish
    "已发布" -> R.string.published
    else -> R.string.to_shoot
}

data class Viral(
    val id: String = "",
    val title: String = "",
    val author: String = "",
    val platform: String = "douyin",
    val like: Long = 0,
    val comment: Long = 0,
    val collect: Long = 0,
    val share: Long = 0,
    val url: String = "",
    val copyText: String = "",
    val status: String = "待拆解",
    val createdAt: Long = 0,
    val conclusion: String = "",
    val audience: String = "",
    val scene: String = "",
    val framework: String = "",
    val style: String = "",
)

data class Material(
    val id: String = "",
    val code: String = "",
    val title: String = "",
    val stage: String = "待拍摄",
    val shotDate: String = "",
    val source: String = "",
    val note: String = "",
    val text: String = "",
    val publishedAt: Long = 0,
)

data class Account(
    val id: String = "",
    val name: String = "",
    val platform: String = "douyin",
    val fans: String = "",
    val home: String = "",
    val status: String = "active",
    val why: String = "",
)

data class WbStats(
    val viralCount: Int,
    val decomposed: Int,
    val coverage: Int,
    val avgLike: Long,
    val top3: List<Viral>,
    val byStage: Map<String, Int>,
    val materialCount: Int,
    val published7: Int,
)

private fun Viral.toJson(): JSONObject = JSONObject().apply {
    put("id", id); put("title", title); put("author", author); put("platform", platform)
    put("like", like); put("comment", comment); put("collect", collect); put("share", share)
    put("url", url); put("copyText", copyText); put("status", status); put("createdAt", createdAt)
    put("decompose", JSONObject().apply {
        put("conclusion", conclusion); put("audience", audience); put("scene", scene)
        put("framework", framework); put("style", style)
    })
}

private fun viralFrom(j: JSONObject): Viral {
    val d = j.optJSONObject("decompose") ?: JSONObject()
    return Viral(
        id = j.optString("id"), title = j.optString("title"), author = j.optString("author"),
        platform = j.optString("platform", "douyin"), like = j.optLong("like"), comment = j.optLong("comment"),
        collect = j.optLong("collect"), share = j.optLong("share"), url = j.optString("url"),
        copyText = j.optString("copyText"), status = j.optString("status", "待拆解"),
        createdAt = j.optLong("createdAt"), conclusion = d.optString("conclusion"),
        audience = d.optString("audience"), scene = d.optString("scene"),
        framework = d.optString("framework"), style = d.optString("style"),
    )
}

private fun Material.toJson(): JSONObject = JSONObject().apply {
    put("id", id); put("code", code); put("title", title); put("stage", stage)
    put("shotDate", shotDate); put("source", source); put("note", note); put("text", text)
    put("publishedAt", publishedAt)
}

private fun materialFrom(j: JSONObject) = Material(
    id = j.optString("id"), code = j.optString("code"), title = j.optString("title"),
    stage = j.optString("stage", "待拍摄"), shotDate = j.optString("shotDate"),
    source = j.optString("source"), note = j.optString("note"), text = j.optString("text"),
    publishedAt = j.optLong("publishedAt"),
)

private fun Account.toJson(): JSONObject = JSONObject().apply {
    put("id", id); put("name", name); put("platform", platform); put("fans", fans)
    put("home", home); put("status", status); put("why", why)
}

private fun accountFrom(j: JSONObject) = Account(
    id = j.optString("id"), name = j.optString("name"), platform = j.optString("platform", "douyin"),
    fans = j.optString("fans"), home = j.optString("home"), status = j.optString("status", "active"),
    why = j.optString("why"),
)

private fun safeName(s: String, max: Int = 60): String {
    val t = s.ifBlank { "未命名" }.replace(Regex("[\\\\/:*?\"<>|\\r\\n\\t]"), " ")
        .replace(Regex("\\s+"), " ").trim()
    return t.ifBlank { "未命名" }.take(max)
}

private fun frontMatter(obj: JSONObject): String {
    val sb = StringBuilder("---\n")
    val keys = obj.keys()
    while (keys.hasNext()) {
        val k = keys.next()
        val v = obj.opt(k)
        if (v == null || v == JSONObject.NULL || v.toString().isEmpty()) continue
        sb.append(k).append(": ").append(v.toString().replace("\n", " ")).append('\n')
    }
    sb.append("---\n\n")
    return sb.toString()
}

/**
 * Content workbench data layer: state.json is the single source of truth; Markdown files
 * under the same folder are a one-way mirror (same layout as the Windows build).
 */
class Workbench(val dir: File) {
    val virals = ArrayList<Viral>()
    val materials = ArrayList<Material>()
    val accounts = ArrayList<Account>()
    private val seq = mutableMapOf("bm" to 0, "sm" to 0, "vt" to 0, "dr" to 0, "mt" to 0)
    private var loaded = false

    fun load() {
        if (loaded) return
        loaded = true
        dir.mkdirs()
        try {
            val j = JSONObject(File(dir, "state.json").readText())
            val s = j.optJSONObject("seq") ?: JSONObject()
            for (k in seq.keys) seq[k] = s.optInt(k, 0)
            j.optJSONArray("virals")?.let { a -> for (i in 0 until a.length()) virals.add(viralFrom(a.getJSONObject(i))) }
            j.optJSONArray("materials")?.let { a -> for (i in 0 until a.length()) materials.add(materialFrom(a.getJSONObject(i))) }
            j.optJSONArray("accounts")?.let { a -> for (i in 0 until a.length()) accounts.add(accountFrom(a.getJSONObject(i))) }
        } catch (_: Exception) {
            // first run: empty state
        }
    }

    private fun nextId(kind: String): String {
        val n = (seq[kind] ?: 0) + 1
        seq[kind] = n
        return "${kind}_$n"
    }

    private fun nextMaterialCode(): String {
        val c = Calendar.getInstance()
        val prefix = String.format(Locale.US, "%02d-%d-%d-", c.get(Calendar.YEAR) % 100, c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
        val used = materials.filter { it.code.startsWith(prefix) }
            .map { it.code.removePrefix(prefix).toIntOrNull() ?: 0 }
        return prefix + ((used.maxOrNull() ?: 0) + 1)
    }

    private fun today(): String {
        val c = Calendar.getInstance()
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    fun addViral(v: Viral): Viral {
        val item = v.copy(id = nextId("vt"), createdAt = if (v.createdAt == 0L) System.currentTimeMillis() else v.createdAt)
        virals.add(item)
        save()
        return item
    }

    fun updateViral(v: Viral) {
        val i = virals.indexOfFirst { it.id == v.id }
        if (i >= 0) {
            virals[i] = v
            save()
        }
    }

    fun deleteViral(id: String) {
        if (virals.removeAll { it.id == id }) save()
    }

    fun addMaterial(m: Material): Material {
        val item = m.copy(
            id = nextId("mt"),
            code = m.code.ifBlank { nextMaterialCode() },
            shotDate = m.shotDate.ifBlank { today() },
        )
        materials.add(item)
        save()
        return item
    }

    fun updateMaterial(m: Material) {
        val i = materials.indexOfFirst { it.id == m.id }
        if (i >= 0) {
            materials[i] = m
            save()
        }
    }

    fun deleteMaterial(id: String) {
        if (materials.removeAll { it.id == id }) save()
    }

    /** Stages only move one step forward or back. */
    fun moveMaterial(id: String, delta: Int) {
        val i = materials.indexOfFirst { it.id == id }
        if (i < 0) return
        val m = materials[i]
        val idx = STAGES.indexOf(m.stage).coerceAtLeast(0)
        val ni = (idx + delta).coerceIn(0, STAGES.size - 1)
        if (ni == idx) return
        val ns = STAGES[ni]
        materials[i] = m.copy(
            stage = ns,
            publishedAt = if (ns == "已发布" && m.publishedAt == 0L) System.currentTimeMillis() else m.publishedAt,
        )
        save()
    }

    fun addAccount(a: Account): Account {
        val item = a.copy(id = nextId("bm"))
        accounts.add(item)
        save()
        return item
    }

    fun updateAccount(a: Account) {
        val i = accounts.indexOfFirst { it.id == a.id }
        if (i >= 0) {
            accounts[i] = a
            save()
        }
    }

    fun deleteAccount(id: String) {
        if (accounts.removeAll { it.id == id }) save()
    }

    fun stats(): WbStats {
        val decomposed = virals.count { it.status == "已拆解" }
        val likes = virals.map { it.like }.filter { it > 0 }.sortedDescending()
        val avg = if (likes.isEmpty()) 0L else Math.round(likes.sum().toDouble() / likes.size)
        val top3 = virals.sortedByDescending { it.like }.take(3)
        val byStage = STAGES.associateWith { st -> materials.count { it.stage == st } }
        val weekAgo = System.currentTimeMillis() - 7L * 86400000
        val published7 = materials.count { it.stage == "已发布" && it.publishedAt >= weekAgo }
        return WbStats(
            viralCount = virals.size,
            decomposed = decomposed,
            coverage = if (virals.isEmpty()) 0 else Math.round(decomposed * 100.0 / virals.size).toInt(),
            avgLike = avg,
            top3 = top3,
            byStage = byStage,
            materialCount = materials.size,
            published7 = published7,
        )
    }

    fun promptDecompose(v: Viral): String = buildString {
        append("你是短视频内容结构分析师。下面是一条爆款口播文案（平台：").append(v.platform)
        append("，点赞：").append(v.like).append("）。\n\n")
        append("请严格输出以下五块，每块都用「子项：内容」的格式：\n")
        append("① 一句话结论：它本质在卖什么、靠什么机制拿互动（80 字内）。\n")
        append("② 人群洞察：目标人群 / 核心人群 / 泛化人群 / 表面诉求 / 原始欲望。\n")
        append("③ 触发场景：时空锚点（什么时间地点状态）/ 核心痛点 / 场景画面（具体一帧画面）。\n")
        append("④ 内容框架：开场钩子（原句+为什么抓人）/ 分段结构（1、2、3…每段说它在干什么）/ 收尾钩子 / 金句（原文摘）。\n")
        append("⑤ 表达特征与复刻要点：说话方式、节奏、人设、镜头与画面、可复用结构、禁止照搬、差异化建议。\n\n")
        append("要求：结论要具体到可执行，不要「很有共鸣」这种废话；所有判断都要引用原文细节作证据。\n")
        append("文案：\n<<<\n").append(v.copyText).append("\n>>>")
    }

    fun save() {
        dir.mkdirs()
        val j = JSONObject()
        j.put("version", 1)
        j.put("seq", JSONObject().apply { for ((k, v) in seq) put(k, v) })
        j.put("accounts", JSONArray().also { a -> accounts.forEach { a.put(it.toJson()) } })
        j.put("virals", JSONArray().also { a -> virals.forEach { a.put(it.toJson()) } })
        j.put("drafts", JSONArray())
        j.put("materials", JSONArray().also { a -> materials.forEach { a.put(it.toJson()) } })
        j.put("settings", JSONObject().apply { put("platform", "douyin"); put("author", "") })
        File(dir, "state.json").writeText(j.toString(2))
        runCatching { mirror() }
    }

    /** One-way Markdown mirror. Only removes files this program wrote earlier (see manifest). */
    private fun mirror() {
        val dirs = mapOf(
            "accounts" to File(dir, "对标账号"),
            "virals" to File(dir, "爆款库"),
            "materials" to File(dir, "素材管理"),
        )
        dirs.values.forEach { it.mkdirs() }
        val written = mapOf(
            "accounts" to LinkedHashSet<String>(),
            "virals" to LinkedHashSet<String>(),
            "materials" to LinkedHashSet<String>(),
        )

        for (a in accounts) {
            val file = "${a.id} ${safeName(a.name)}.md"
            written.getValue("accounts").add(file)
            val body = frontMatter(JSONObject().apply {
                put("id", a.id); put("name", a.name); put("platform", a.platform)
                put("fans", a.fans); put("status", a.status); put("home", a.home)
            }) + "# ${a.name.ifBlank { "未命名" }}\n\n" +
                "- 平台：${a.platform}\n- 粉丝：${a.fans.ifBlank { "—" }}\n- 主页：${a.home.ifBlank { "—" }}\n" +
                "- 状态：${if (a.status == "paused") "暂停" else "监控中"}\n- 为什么关注：${a.why.ifBlank { "—" }}\n"
            File(dirs.getValue("accounts"), file).writeText(body)
        }

        for (v in virals) {
            val file = "${v.id} ${safeName(v.title)}.md"
            written.getValue("virals").add(file)
            val dec = if (v.status == "已拆解") {
                "## 五段拆解\n\n### ① 一句话结论\n\n${v.conclusion.ifBlank { "_待补_" }}\n\n" +
                    "### ② 人群洞察\n\n${v.audience.ifBlank { "_待补_" }}\n\n" +
                    "### ③ 触发场景\n\n${v.scene.ifBlank { "_待补_" }}\n\n" +
                    "### ④ 内容框架\n\n${v.framework.ifBlank { "_待补_" }}\n\n" +
                    "### ⑤ 表达特征 + 复刻要点\n\n${v.style.ifBlank { "_待补_" }}\n"
            } else {
                "## 五段拆解\n\n_未拆解_\n"
            }
            val body = frontMatter(JSONObject().apply {
                put("id", v.id); put("title", v.title); put("author", v.author); put("platform", v.platform)
                put("like", v.like); put("comment", v.comment); put("collect", v.collect); put("share", v.share)
                put("url", v.url); put("status", v.status); put("created", v.createdAt)
            }) + "# ${v.title.ifBlank { "未命名" }}\n\n" +
                "- 作者：${v.author.ifBlank { "—" }}　平台：${v.platform}\n" +
                "- 互动：赞 ${v.like} / 评 ${v.comment} / 藏 ${v.collect} / 转 ${v.share}\n" +
                "- 原文：${v.url.ifBlank { "—" }}\n\n" +
                "## 口播原文\n\n${v.copyText.ifBlank { "_还没提取_" }}\n\n" + dec
            File(dirs.getValue("virals"), file).writeText(body)
        }

        for (m in materials) {
            val file = "${safeName("${m.code} ${m.title}")}.md"
            written.getValue("materials").add(file)
            val body = frontMatter(JSONObject().apply {
                put("id", m.id); put("code", m.code); put("stage", m.stage)
                put("shot", m.shotDate); put("source", m.source)
            }) + "# ${m.code}　${m.title.ifBlank { "未命名" }}\n\n" +
                "- 阶段：${m.stage}\n- 拍摄日期：${m.shotDate.ifBlank { "—" }}\n" +
                "- 来源：${m.source.ifBlank { "—" }}\n- 备注：${m.note.ifBlank { "—" }}\n\n" +
                "## 文案\n\n${m.text}\n"
            File(dirs.getValue("materials"), file).writeText(body)
        }

        val manifestFile = File(dir, ".mirror-manifest.json")
        val old = runCatching { JSONObject(manifestFile.readText()) }.getOrNull()
        if (old != null) {
            for ((key, d) in dirs) {
                val arr = old.optJSONArray(key) ?: continue
                for (i in 0 until arr.length()) {
                    val f = arr.optString(i)
                    if (f.isNotEmpty() && f !in written.getValue(key)) File(d, f).delete()
                }
            }
        }
        val manifest = JSONObject()
        for ((k, v) in written) manifest.put(k, JSONArray(v.toList()))
        manifest.put("drafts", JSONArray())
        manifestFile.writeText(manifest.toString())
    }
}
