package com.luofu125.frameglean

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.util.concurrent.TimeUnit

data class Resolved(
    val kind: String,
    val title: String,
    val videoUrl: String,
    val note: Int,
    val headers: Map<String, String>,
)

class ResolveError(message: String) : Exception(message)

/** Port of the Windows resolver.js chain: direct link, Douyin share page, Bilibili API, generic page scan. */
object LinkResolver {
    const val UA_PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
        "(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
    const val UA_MOBILE = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) " +
        "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1"

    private val MEDIA_EXT = Regex("\\.(mp4|m4v|mov|mkv|webm|flv|ts|m3u8|mp3|m4a|aac|wav)$", RegexOption.IGNORE_CASE)

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    fun pickUrl(text: String): String? {
        val s = text.trim()
        Regex("""https?://[^\s"'<>，。、；！？）】」》]+""", RegexOption.IGNORE_CASE).find(s)?.let {
            return it.value.trimEnd('.', ',', ';', ')', ']')
        }
        Regex("""(?:^|\s)((?:[\w-]+\.)+[a-z]{2,}(?::\d+)?/[^\s"'<>]*)""", RegexOption.IGNORE_CASE).find(s)?.let {
            return "https://" + it.groupValues[1]
        }
        return null
    }

    private fun baseName(url: String): String {
        val u = url.toHttpUrlOrNull() ?: return "video"
        return u.pathSegments.lastOrNull { it.isNotBlank() } ?: "video"
    }

    private fun get(url: String, headers: Map<String, String> = emptyMap()): String {
        val b = Request.Builder().url(url)
            .header("User-Agent", UA_PC)
            .header("Accept-Language", "zh-CN,zh;q=0.9")
        for ((k, v) in headers) b.header(k, v)
        client.newCall(b.build()).execute().use { r ->
            if (!r.isSuccessful) throw ResolveError("HTTP ${r.code}")
            return r.body?.string().orEmpty()
        }
    }

    private fun expand(url: String): String {
        val req = Request.Builder().url(url).header("User-Agent", UA_MOBILE).build()
        client.newCall(req).execute().use { r -> return r.request.url.toString() }
    }

    private fun deepFindVideoItem(root: Any?, depth: Int = 0): JSONObject? {
        if (root == null || depth > 8) return null
        when (root) {
            is JSONArray -> {
                for (i in 0 until root.length()) {
                    deepFindVideoItem(root.opt(i), depth + 1)?.let { return it }
                }
            }
            is JSONObject -> {
                val v = root.optJSONObject("video")
                if (v != null && (v.has("play_addr") || v.has("playAddr") || v.has("play_url"))) return root
                val keys = root.keys()
                while (keys.hasNext()) {
                    deepFindVideoItem(root.opt(keys.next()), depth + 1)?.let { return it }
                }
            }
        }
        return null
    }

    private fun parseDouyin(url: String): Resolved {
        val finalUrl = expand(url)
        val id = Regex("/(?:video|note|slides)/(\\d+)").find(finalUrl)?.groupValues?.get(1)
            ?: Regex("[?&](?:modal_id|aweme_id|item_ids)=(\\d+)").find(finalUrl)?.groupValues?.get(1)
            ?: Regex("/(\\d{15,})").find(url)?.groupValues?.get(1)
            ?: throw ResolveError("No video id in the Douyin link")
        val share = "https://www.iesdouyin.com/share/video/$id/"
        val html = get(share, mapOf("User-Agent" to UA_MOBILE, "Referer" to "https://www.douyin.com/"))
        val m = Regex("window\\._ROUTER_DATA\\s*=\\s*(\\{[\\s\\S]*?\\})\\s*;?\\s*</script>").find(html)
            ?: throw ResolveError("Douyin share page changed or blocked")
        val data = JSONObject(m.groupValues[1])
        val item = deepFindVideoItem(data.opt("loaderData") ?: data)
            ?: throw ResolveError("No video data in the share page")
        val video = item.optJSONObject("video") ?: JSONObject()
        val play = video.optJSONObject("play_addr") ?: video.optJSONObject("playAddr") ?: JSONObject()
        val list = play.optJSONArray("url_list") ?: play.optJSONArray("urlList")
        var videoUrl = if (list != null && list.length() > 0) list.optString(0) else ""
        if (videoUrl.isBlank()) {
            val uri = play.optString("uri")
            if (uri.isNotBlank()) videoUrl = "https://www.douyin.com/aweme/v1/play/?video_id=$uri&ratio=1080p&line=0"
        }
        if (videoUrl.isBlank()) throw ResolveError("No play URL")
        val title = item.optString("desc").take(80).ifBlank { "douyin_$id" }
        return Resolved(
            "douyin", title, videoUrl, R.string.link_douyin_note,
            mapOf("User-Agent" to UA_MOBILE, "Referer" to "https://www.douyin.com/"),
        )
    }

    private fun parseBilibili(url: String): Resolved {
        val bv = Regex("BV[0-9A-Za-z]{10}").find(url)?.value
        val av = Regex("/av(\\d+)", RegexOption.IGNORE_CASE).find(url)?.groupValues?.get(1)
        if (bv == null && av == null) throw ResolveError("No BV / av id in the Bilibili link")
        val h = mapOf("Referer" to "https://www.bilibili.com/", "User-Agent" to UA_PC)
        val q = if (bv != null) "bvid=$bv" else "aid=$av"
        val view = JSONObject(get("https://api.bilibili.com/x/web-interface/view?$q", h))
        if (view.optInt("code") != 0) throw ResolveError("Bilibili: " + view.optString("message"))
        val d = view.optJSONObject("data") ?: throw ResolveError("Bilibili: empty data")
        val cid = d.optLong("cid")
        val pu = JSONObject(
            get("https://api.bilibili.com/x/player/playurl?$q&cid=$cid&qn=64&fnval=0&fourk=0", h),
        )
        if (pu.optInt("code") != 0) throw ResolveError("Bilibili: " + pu.optString("message"))
        val durl = pu.optJSONObject("data")?.optJSONArray("durl")
        if (durl == null || durl.length() == 0) throw ResolveError("Bilibili: no stream (paid or region locked)")
        val videoUrl = durl.getJSONObject(0).optString("url")
        val title = d.optString("title").take(80).ifBlank { bv ?: "bilibili" }
        return Resolved("bilibili", title, videoUrl, R.string.link_bilibili_note, h)
    }

    private fun parseGeneric(url: String): Resolved {
        val html = get(url)
        val cands = mutableListOf<String>()
        Regex("""<meta[^>]+property=["']og:video(?::url|:secure_url)?["'][^>]+content=["']([^"']+)["']""", RegexOption.IGNORE_CASE)
            .find(html)?.let { cands.add(it.groupValues[1]) }
        Regex("""<video[^>]+src=["']([^"']+)["']""", RegexOption.IGNORE_CASE)
            .find(html)?.let { cands.add(it.groupValues[1]) }
        Regex("""<source[^>]+src=["']([^"']+\.(?:mp4|m3u8)[^"']*)["']""", RegexOption.IGNORE_CASE)
            .find(html)?.let { cands.add(it.groupValues[1]) }
        Regex("""https?://[^\s"'<>\\)]+?\.(?:mp4|m3u8)(?:\?[^\s"'<>\\)]*)?""", RegexOption.IGNORE_CASE)
            .findAll(html).take(6).forEach { cands.add(it.value) }
        val title = Regex("""<title[^>]*>([^<]{1,120})</title>""", RegexOption.IGNORE_CASE)
            .find(html)?.groupValues?.get(1)?.trim()?.take(80) ?: baseName(url)
        for (c0 in cands) {
            var c = c0.replace("&amp;", "&").replace("\\/", "/")
            if (c.startsWith("//")) c = "https:$c"
            else if (c.startsWith("/")) {
                c = runCatching { URI(url).resolve(c).toString() }.getOrNull() ?: continue
            }
            if (!c.startsWith("http", true)) continue
            return Resolved("generic", title.ifBlank { baseName(url) }, c, R.string.link_generic_note, mapOf("User-Agent" to UA_PC, "Referer" to url))
        }
        throw ResolveError("No direct video URL on the page")
    }

    suspend fun resolve(raw: String): Resolved = withContext(Dispatchers.IO) {
        val picked = pickUrl(raw) ?: throw ResolveError("No link found in the text")
        val url = if (picked.startsWith("http", true)) picked else "https://$picked"
        val path = url.toHttpUrlOrNull()?.encodedPath.orEmpty()
        if (MEDIA_EXT.containsMatchIn(path)) {
            return@withContext Resolved(
                "direct", baseName(url), url, R.string.link_direct_note,
                mapOf("User-Agent" to UA_PC, "Referer" to url),
            )
        }
        val host = url.toHttpUrlOrNull()?.host.orEmpty()
        if (host.contains("douyin") || host.contains("iesdouyin")) return@withContext parseDouyin(url)
        if (host.contains("bilibili") || host.contains("b23.tv")) return@withContext parseBilibili(url)
        val finalUrl = runCatching { expand(url) }.getOrDefault(url)
        val fhost = finalUrl.toHttpUrlOrNull()?.host ?: host
        if (fhost.contains("douyin") || fhost.contains("iesdouyin")) return@withContext parseDouyin(finalUrl)
        if (fhost.contains("bilibili")) return@withContext parseBilibili(finalUrl)
        if (MEDIA_EXT.containsMatchIn(finalUrl.toHttpUrlOrNull()?.encodedPath.orEmpty())) {
            return@withContext Resolved(
                "direct", baseName(finalUrl), finalUrl, R.string.link_direct_note,
                mapOf("User-Agent" to UA_PC, "Referer" to finalUrl),
            )
        }
        parseGeneric(finalUrl)
    }
}
