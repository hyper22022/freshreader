package io.github.hyper22022.freshreader;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;

/**
 * Ungelesen-Zähler am App-Symbol.
 * Android zeigt Zahlen am Symbol nur zu Benachrichtigungen an. Deshalb gibt es eine stille Benachrichtigung
 * (Kanal mit niedrigster Wichtigkeit: kein Ton, kein Symbol in der Statusleiste) mit der Anzahl als „number“.
 * Bei 0 ungelesenen oder ausgeschaltetem Zähler wird sie entfernt.
 */
final class UnreadBadge {
    static final String PREFS = "FreshReaderBg";
    static final String KEY_MIN = "min";        // Intervall in Minuten, 0 = aus
    static final String KEY_BADGE = "badge";    // Zähler anzeigen
    static final String KEY_LAST = "last";      // zuletzt bekannte Anzahl
    static final String KEY_ASKED = "asked";    // Berechtigung schon einmal erfragt
    private static final String CHANNEL = "unread";
    private static final int ID = 1;

    private UnreadBadge() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean enabled(Context c) {
        return prefs(c).getBoolean(KEY_BADGE, true);
    }

    static boolean permitted(Context c) {
        return Build.VERSION.SDK_INT < 33
                || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    static void show(Context c, int n) {
        prefs(c).edit().putInt(KEY_LAST, n).apply();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (n <= 0 || !enabled(c) || !permitted(c)) { nm.cancel(ID); return; }
        if (Build.VERSION.SDK_INT >= 26) { // Kanal anlegen bzw. Namen an die Sprache anpassen
            NotificationChannel ch = new NotificationChannel(CHANNEL, L.t(c, "Ungelesen-Zähler", "Unread count"), NotificationManager.IMPORTANCE_MIN);
            ch.setDescription(L.t(c, "Anzahl ungelesener Artikel am App-Symbol", "Number of unread articles on the app icon"));
            ch.setShowBadge(true);
            ch.enableVibration(false);
            ch.setSound(null, null);
            nm.createNotificationChannel(ch);
        }
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        PendingIntent pi = open == null ? null : PendingIntent.getActivity(c, 0, open,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification note = new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_unread)
                .setContentTitle(L.en(c) ? (n == 1 ? "1 unread article" : n + " unread articles")
                        : (n == 1 ? "1 ungelesener Artikel" : n + " ungelesene Artikel"))
                .setNumber(n)
                .setBadgeIconType(NotificationCompat.BADGE_ICON_SMALL)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setShowWhen(false)
                .setContentIntent(pi)
                .build();
        try {
            nm.notify(ID, note);
        } catch (SecurityException ignored) {
            // Berechtigung inzwischen entzogen
        }
    }

    static void refreshFromLast(Context c) {
        show(c, prefs(c).getInt(KEY_LAST, 0));
    }
}
