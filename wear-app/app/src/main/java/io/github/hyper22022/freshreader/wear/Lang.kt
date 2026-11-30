package io.github.hyper22022.freshreader.wear

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.util.Locale

/**
 * Sprache der Uhr-App: „auto“ (Uhrsprache), „de“ oder „en“ – auf der Übersicht ganz unten umschaltbar.
 * Server-Meldungen kommen über die Kopfzeile X-Lang in derselben Sprache, ebenso die KI-Zusammenfassung.
 */
object Lang {
    var setting by mutableStateOf("auto")
    val en: Boolean get() = when (setting) {
        "en" -> true
        "de" -> false
        else -> Locale.getDefault().language != "de"
    }
    val code: String get() = if (en) "en" else "de"
    fun next(s: String) = when (s) { "auto" -> "de"; "de" -> "en"; else -> "auto" }
    fun label(s: String) = when (s) {
        "de" -> "Deutsch"
        "en" -> "English"
        else -> t("Automatisch", "Automatic")
    }
}

/** Einstellungen der Uhr, die mehrere Bildschirme brauchen (in Compose sofort wirksam). */
object WearPrefs {
    /** Favorisierte Artikel: KI-Zusammenfassung beim Öffnen direkt anzeigen. */
    var aiStarAuto by mutableStateOf(true)
}

/** Text in der gewählten Sprache (in Compose: wechselt sofort beim Umschalten). */
fun t(de: String, en: String) = if (Lang.en) en else de
