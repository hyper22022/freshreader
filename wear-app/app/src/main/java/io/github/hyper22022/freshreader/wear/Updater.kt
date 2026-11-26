package io.github.hyper22022.freshreader.wear

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

/** Zustand der Update-Funktion (für die Anzeige auf der Übersicht). */
object UpdateState {
    var available by mutableStateOf<String?>(null)   // neuere Version auf dem Server
    var status by mutableStateOf<String?>(null)      // Meldung für die Anzeige
    var busy by mutableStateOf(false)
}

/**
 * Update der Uhr-App: Der FreshReader-Server reicht die Uhr-APK aus dem neuesten GitHub-Release weiter
 * (/app/update?kind=wear, /app/download?kind=wear – angemeldet mit dem Geräte-Token der Uhr).
 * Installiert wird über den PackageInstaller. Ob Wear OS das zulässt, hängt von der Uhr ab – sonst
 * bleibt der Hinweis, die APK wie bisher per adb zu installieren.
 */
object Updater {
    const val ACTION = "io.github.hyper22022.freshreader.wear.UPDATE_STATUS"
    private const val CHECK_EVERY = 12 * 3600_000L

    fun installedVersion(ctx: Context): String =
        try { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: "0" } catch (e: Exception) { "0" }

    /** Vergleicht Versionen zahlenweise („1.10.0“ > „1.9.0“). */
    fun compare(a: String, b: String): Int {
        fun parts(v: String) = v.replace(Regex("[^0-9.].*$"), "").split('.').map { it.toIntOrNull() ?: 0 }
        val x = parts(a); val y = parts(b)
        for (i in 0 until maxOf(x.size, y.size)) {
            val p = x.getOrElse(i) { 0 }; val q = y.getOrElse(i) { 0 }
            if (p != q) return p.compareTo(q)
        }
        return 0
    }

    /** Prüft auf ein Update; automatisch höchstens alle 12 Stunden, manuell immer. */
    suspend fun check(ctx: Context, api: Api, store: Store, manual: Boolean) {
        if (!manual && System.currentTimeMillis() - store.updChecked < CHECK_EVERY) return
        if (manual) UpdateState.status = t("Suche nach Updates …", "Checking for updates …")
        try {
            val latest = api.latestVersion()
            store.updChecked = System.currentTimeMillis()
            val current = installedVersion(ctx)
            UpdateState.available = if (compare(latest, current) > 0) latest else null
            if (manual) UpdateState.status = if (UpdateState.available == null) t("App ist aktuell ($current)", "App is up to date ($current)") else null
        } catch (e: ApiException) {
            if (manual) UpdateState.status = e.message
        }
    }

    /** Startet die Installation. Gibt false zurück, wenn die Uhr keine Installation durch Apps erlaubt. */
    suspend fun install(ctx: Context, store: Store) {
        val pm = ctx.packageManager
        if (!pm.canRequestPackageInstalls()) {
            val opened = try {
                ctx.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.packageName))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                true
            } catch (e: Exception) { false }
            UpdateState.status = if (opened) t("Installation erlauben, dann zurück und erneut tippen", "Allow installation, then go back and tap again")
                else t("Diese Uhr erlaubt keine App-Updates – bitte per adb installieren", "This watch doesn't allow app updates – please install via adb")
            return
        }
        UpdateState.busy = true
        UpdateState.status = t("Update wird geladen …", "Downloading update …")
        try {
            withContext(Dispatchers.IO) { downloadAndCommit(ctx, store) }
            UpdateState.status = t("Wird installiert …", "Installing …")
        } catch (e: Exception) {
            UpdateState.busy = false
            UpdateState.status = t("Download fehlgeschlagen", "Download failed")
        }
    }

    private fun downloadAndCommit(ctx: Context, store: Store) {
        val server = store.server ?: throw IllegalStateException("Keine Server-Adresse")
        val pi = ctx.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(ctx.packageName)
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        val session = pi.openSession(pi.createSession(params))
        try {
            val c = URL("$server/app/download?kind=wear").openConnection() as HttpURLConnection
            try {
                c.connectTimeout = 20000
                c.readTimeout = 120000
                c.setRequestProperty("X-Requested-With", "FreshReader")
                c.setRequestProperty("X-Lang", Lang.code)
                store.token?.let { c.setRequestProperty("Authorization", "Bearer $it") }
                if (c.responseCode != 200) throw IllegalStateException("HTTP ${c.responseCode}")
                val len = c.contentLengthLong
                c.inputStream.use { input ->
                    session.openWrite("freshreader-wear.apk", 0, if (len > 0) len else -1).use { out ->
                        input.copyTo(out, 65536)
                        session.fsync(out)
                    }
                }
            } finally { c.disconnect() }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val pend = PendingIntent.getBroadcast(ctx, 7, Intent(ACTION).setPackage(ctx.packageName), flags)
            session.commit(pend.intentSender)
        } catch (e: Exception) {
            try { session.abandon() } catch (_: Exception) { }
            throw e
        } finally {
            session.close()
        }
    }

    /** Rückmeldungen des PackageInstallers (Bestätigung anzeigen, Fehler melden). */
    fun receiver(): BroadcastReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            when (val st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
                PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                    @Suppress("DEPRECATION")
                    val confirm = i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                    try {
                        confirm?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)?.let { c.startActivity(it) }
                    } catch (e: Exception) {
                        UpdateState.busy = false
                        UpdateState.status = t("Diese Uhr erlaubt keine App-Updates – bitte per adb installieren", "This watch doesn't allow app updates – please install via adb")
                    }
                }
                PackageInstaller.STATUS_SUCCESS -> { UpdateState.busy = false; UpdateState.available = null; UpdateState.status = t("Installiert", "Installed") }
                else -> {
                    UpdateState.busy = false
                    UpdateState.status = if (st == PackageInstaller.STATUS_FAILURE_ABORTED) t("Update abgebrochen", "Update cancelled")
                        else t("Update fehlgeschlagen", "Update failed") + (i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)?.let { ": $it" } ?: "")
                }
            }
        }
    }
}
