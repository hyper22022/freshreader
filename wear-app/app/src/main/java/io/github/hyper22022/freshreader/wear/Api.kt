package io.github.hyper22022.freshreader.wear

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** Fehler vom Server; [deviceGone] = Uhr wurde im Reader getrennt → neu koppeln. */
class ApiException(val code: Int, message: String, val deviceGone: Boolean = false) : Exception(message)

data class Feed(val id: String, val title: String, val count: Int)
data class FeedList(val total: Int, val feeds: List<Feed>)
data class Item(val id: String, val title: String, val time: Long, val read: Boolean, val starred: Boolean, val feed: String = "")
data class Article(
    val id: String, val title: String, val feed: String, val time: Long, val text: String,
    val read: Boolean, val starred: Boolean, val ai: List<String>?, val aiAvailable: Boolean,
)
data class Pairing(val code: String, val poll: String, val interval: Int, val expiresIn: Int)

/** Gespeicherte Einstellungen auf der Uhr. */
class Store(ctx: Context) {
    private val p = ctx.getSharedPreferences("freshreader", Context.MODE_PRIVATE)
    var server: String?
        get() = p.getString("server", null)
        set(v) { p.edit().putString("server", v).apply() }
    var token: String?
        get() = p.getString("token", null)
        set(v) { p.edit().putString("token", v).apply() }
    var area: String
        get() = p.getString("area", "unread") ?: "unread"
        set(v) { p.edit().putString("area", v).apply() }
    /** Ansicht der Übersicht: "all" (alle Artikel), "folder" (Rubriken) oder "feed" (Feeds). */
    var group: String
        get() = p.getString("group", "feed") ?: "feed"
        set(v) { p.edit().putString("group", v).apply() }
    /** Sprache: "auto", "de" oder "en". */
    var lang: String
        get() = p.getString("lang", "auto") ?: "auto"
        set(v) { p.edit().putString("lang", v).apply() }
    /** KI-Zusammenfassung bei Favoriten direkt beim Öffnen anzeigen. */
    var aiStarAuto: Boolean
        get() = p.getBoolean("aiStarAuto", true)
        set(v) { p.edit().putBoolean("aiStarAuto", v).apply() }
    /** Zeitpunkt der letzten Update-Prüfung. */
    var updChecked: Long
        get() = p.getLong("updChecked", 0L)
        set(v) { p.edit().putLong("updChecked", v).apply() }
}

/** Kurze Antwort-Hülle: HTTP-Status + JSON. */
private class Res(val code: Int, val json: JSONObject)

class Api(private val store: Store) {

    private suspend fun req(
        method: String, path: String, body: JSONObject? = null,
        auth: Boolean = true, base: String? = null, readTimeoutMs: Int = 20000,
    ): Res = withContext(Dispatchers.IO) {
        val root = base ?: store.server ?: throw ApiException(0, t("Keine Server-Adresse", "No server address"))
        val c = URL(root + path).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method
            c.connectTimeout = 15000
            c.readTimeout = readTimeoutMs
            c.instanceFollowRedirects = false
            c.setRequestProperty("Accept", "application/json")
            c.setRequestProperty("X-Requested-With", "FreshReader")
            c.setRequestProperty("X-Lang", Lang.code)
            if (auth) store.token?.let { c.setRequestProperty("Authorization", "Bearer $it") }
            if (body != null) {
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = c.responseCode
            val stream = if (code >= 400) c.errorStream else c.inputStream
            val txt = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            val json = try { if (txt.isBlank()) JSONObject() else JSONObject(txt) } catch (e: Exception) { JSONObject() }
            if (code == 401 && c.getHeaderField("X-Reader-Error") == "device") {
                store.token = null
                throw ApiException(code, json.optString("error", t("Uhr nicht mehr verbunden", "Watch no longer connected")), deviceGone = true)
            }
            if (code >= 400 && code != 410) throw ApiException(code, json.optString("error", t("Fehler $code", "Error $code")))
            if (code in 300..399) throw ApiException(code, t("Umleitung – stimmt die Adresse?", "Redirect – is the address correct?"))
            Res(code, json)
        } catch (e: ApiException) {
            throw e
        } catch (e: IOException) {
            throw ApiException(0, t("Server nicht erreichbar", "Server unreachable"))
        } finally {
            c.disconnect()
        }
    }

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")
    private fun JSONArray.strings() = (0 until length()).map { optString(it) }

    /** Prüft, ob unter der Adresse ein FreshReader-Server läuft. */
    suspend fun checkServer(base: String) {
        val r = req("GET", "/auth/status", auth = false, base = base)
        if (r.json.optString("mode") != "server") throw ApiException(0, t("Kein FreshReader-Server unter dieser Adresse", "No FreshReader server at this address"))
    }

    suspend fun startPairing(base: String, name: String): Pairing {
        val r = req("POST", "/auth/device/start", JSONObject().put("name", name), auth = false, base = base)
        return Pairing(r.json.getString("code"), r.json.getString("poll"), r.json.optInt("interval", 3), r.json.optInt("expiresIn", 600))
    }

    /** Token, sobald bestätigt; null = noch offen; Ausnahme = abgelaufen. */
    suspend fun pollPairing(base: String, poll: String): String? {
        val r = req("POST", "/auth/device/poll", JSONObject().put("poll", poll), auth = false, base = base)
        if (r.code == 410) throw ApiException(410, t("Code abgelaufen – bitte neu starten", "Code expired – please start again"))
        return if (r.code == 200) r.json.optString("token").ifBlank { null } else null
    }

    /** Gruppen der Übersicht: Feeds (group = "feed") oder Rubriken (group = "folder"). */
    suspend fun feeds(area: String, group: String = "feed"): FeedList {
        val j = req("GET", "/watch/feeds?area=${enc(area)}&group=${enc(group)}").json
        val a = j.optJSONArray("feeds") ?: JSONArray()
        val list = (0 until a.length()).map { i ->
            val f = a.getJSONObject(i)
            Feed(f.getString("id"), f.optString("title"), f.optInt("count"))
        }
        return FeedList(j.optInt("total"), list)
    }

    /** Artikel eines Feeds, einer Rubrik oder (feed = "all") aller Feeds. */
    suspend fun items(area: String, feed: String): List<Item> {
        val a = req("GET", "/watch/items?area=${enc(area)}&feed=${enc(feed)}").json.optJSONArray("items") ?: JSONArray()
        return (0 until a.length()).map { i ->
            val o = a.getJSONObject(i)
            Item(o.getString("id"), o.optString("title"), o.optLong("time"), o.optBoolean("read"), o.optBoolean("starred"), o.optString("feed"))
        }
    }

    suspend fun article(id: String): Article {
        val o = req("GET", "/watch/item?id=${enc(id)}").json
        val ai = o.optJSONObject("ai")?.optJSONArray("points")?.strings()
        return Article(
            o.getString("id"), o.optString("title"), o.optString("feed"), o.optLong("time"), o.optString("text"),
            o.optBoolean("read"), o.optBoolean("starred"), ai, o.optBoolean("aiAvailable"),
        )
    }

    suspend fun markRead(ids: List<String>, read: Boolean = true) {
        req("POST", "/watch/read", JSONObject().put("ids", JSONArray(ids)).put("read", read))
    }

    suspend fun star(id: String, on: Boolean) {
        req("POST", "/watch/star", JSONObject().put("id", id).put("on", on))
    }

    /** Alle als gelesen – für einen Feed oder (feed = null) alle. */
    suspend fun readAll(feed: String?) {
        val b = JSONObject(); if (feed != null) b.put("feed", feed)
        req("POST", "/watch/read-all", b)
    }

    suspend fun aiSummary(id: String): List<String> =
        req("POST", "/watch/ai", JSONObject().put("id", id), readTimeoutMs = 90000).json.optJSONArray("points")?.strings() ?: emptyList()

    /** Neueste Uhr-App-Version laut Server (aus dem GitHub-Release). */
    suspend fun latestVersion(): String =
        req("GET", "/app/update?kind=wear").json.optString("version").ifBlank { throw ApiException(0, t("Keine Versionsangabe", "No version information")) }

    suspend fun logout() {
        try { req("POST", "/watch/logout", JSONObject()) } catch (_: ApiException) { /* lokal trotzdem abmelden */ }
        store.token = null
    }
}
