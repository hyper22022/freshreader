package io.github.hyper22022.freshreader;

import android.content.Context;

import java.util.Locale;

/**
 * Sprache der nativen App-Texte (Dialoge, Meldungen, Benachrichtigung).
 * Der Reader meldet seine Sprache über freshreader://lang?l=de|en; sie wird in den Capacitor-Preferences
 * („CapacitorStorage“, Schlüssel „lang“) gespeichert, damit auch die Startseite sie kennt.
 * Ohne Angabe gilt die Gerätesprache (Deutsch bei deutschem Gerät, sonst Englisch).
 */
final class L {
    static final String PREFS = "CapacitorStorage";
    static final String KEY = "lang";

    private L() {}

    static String lang(Context c) {
        String v = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null);
        if ("de".equals(v) || "en".equals(v)) return v;
        return "de".equals(Locale.getDefault().getLanguage()) ? "de" : "en";
    }

    static boolean en(Context c) {
        return "en".equals(lang(c));
    }

    /** Text in der gewählten Sprache. */
    static String t(Context c, String de, String en) {
        return en(c) ? en : de;
    }

    static void set(Context c, String v) {
        if (!"de".equals(v) && !"en".equals(v)) return;
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, v).apply();
    }
}
