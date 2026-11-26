package io.github.hyper22022.freshreader;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.widget.Toast;

import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Update-Funktion der Android-App.
 * Fragt den eigenen FreshReader-Server (/app/update?kind=android) nach der neuesten Version. Der Server holt die
 * APK aus dem GitHub-Release und reicht sie weiter (/app/download), angemeldet wird mit dem Sitzungs-Cookie der App.
 * Installiert wird über den PackageInstaller: Android fragt beim ersten Mal nach der Erlaubnis
 * „Apps aus unbekannten Quellen“, danach je nach Android-Version kurz nach oder installiert direkt.
 */
final class AppUpdater {
    private static final String ACTION = "io.github.hyper22022.freshreader.UPDATE_STATUS";
    private static final String KEY_LAST = "updLast";
    private static final long AUTO_EVERY = 6 * 3600_000L;  // automatische Prüfung höchstens alle 6 Stunden

    private final Activity act;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean busy = false;
    private boolean resumeInstall = false;   // nach Rückkehr aus „Unbekannte Apps installieren“ weitermachen
    private BroadcastReceiver receiver;

    AppUpdater(Activity act) {
        this.act = act;
    }

    void register() {
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
                if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                    Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
                    if (confirm != null) {
                        confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        try { act.startActivity(confirm); } catch (Exception e) { toast(tr("Installation konnte nicht gestartet werden", "Could not start the installation")); }
                    }
                } else if (st != PackageInstaller.STATUS_SUCCESS) {
                    busy = false;
                    String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                    if (st != PackageInstaller.STATUS_FAILURE_ABORTED) toast(tr("Update fehlgeschlagen", "Update failed") + (msg != null ? ": " + msg : ""));
                    else toast(tr("Update abgebrochen", "Update cancelled"));
                }
            }
        };
        ContextCompat.registerReceiver(act, receiver, new IntentFilter(ACTION), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    void unregister() {
        if (receiver != null) try { act.unregisterReceiver(receiver); } catch (Exception ignored) { }
        receiver = null;
    }

    /** Beim Öffnen der App: höchstens alle 6 Stunden. */
    void autoCheck() {
        if (resumeInstall && canInstall()) { resumeInstall = false; download(); return; }
        SharedPreferences p = UnreadBadge.prefs(act);
        if (System.currentTimeMillis() - p.getLong(KEY_LAST, 0) < AUTO_EVERY) return;
        check(false);
    }

    /** manual = über „Nach App-Update suchen“ in den Einstellungen (mit Rückmeldung). */
    void check(boolean manual) {
        if (busy) { if (manual) toast(tr("Update läuft bereits …", "Update already in progress …")); return; }
        final String server = serverUrl();
        if (server == null) return;
        final String cookie = CookieManager.getInstance().getCookie(server);
        if (cookie == null || !cookie.contains("fr_sid=")) { if (manual) toast(tr("Bitte zuerst anmelden", "Please sign in first")); return; }
        if (manual) toast(tr("Suche nach Updates …", "Checking for updates …"));
        new Thread(() -> {
            try {
                HttpURLConnection h = open(server + "/app/update?kind=android", cookie);
                int code = h.getResponseCode();
                String body = read(code < 400 ? h.getInputStream() : h.getErrorStream());
                h.disconnect();
                JSONObject j = new JSONObject(body.isEmpty() ? "{}" : body);
                if (code != 200) {
                    if (manual) toast(j.optString("error", tr("Update-Prüfung fehlgeschlagen", "Update check failed") + " (" + code + ")"));
                    return;
                }
                UnreadBadge.prefs(act).edit().putLong(KEY_LAST, System.currentTimeMillis()).apply();
                final String latest = j.optString("version", "");
                final String current = installedVersion();
                if (compare(latest, current) <= 0) {
                    if (manual) toast(tr("Die App ist aktuell (Version ", "The app is up to date (version ") + current + ")");
                    return;
                }
                ui.post(() -> ask(latest, current, j.optLong("size", 0)));
            } catch (Exception e) {
                if (manual) toast(tr("Server nicht erreichbar", "Server unreachable"));
            }
        }).start();
    }

    private void ask(String latest, String current, long size) {
        if (act.isFinishing()) return;
        String mb = size > 0 ? String.format(L.en(act) ? java.util.Locale.UK : java.util.Locale.GERMANY, " (%.1f MB)", size / 1048576.0) : "";
        new AlertDialog.Builder(act)
                .setTitle(tr("Update verfügbar", "Update available"))
                .setMessage(tr("FreshReader " + latest + " ist verfügbar" + mb + ".\nInstalliert ist Version " + current + ".",
                        "FreshReader " + latest + " is available" + mb + ".\nInstalled version: " + current + "."))
                .setPositiveButton(tr("Jetzt installieren", "Install now"), (d, w) -> startInstall())
                .setNegativeButton(tr("Später", "Later"), null)
                .show();
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || act.getPackageManager().canRequestPackageInstalls();
    }

    private void startInstall() {
        if (!canInstall()) {
            resumeInstall = true;
            toast(tr("Bitte „Aus dieser Quelle zulassen“ aktivieren und dann zurückkehren", "Please enable \"Allow from this source\" and then come back"));
            try {
                act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName())));
            } catch (Exception e) {
                resumeInstall = false;
                toast(tr("Einstellung „Unbekannte Apps installieren“ nicht gefunden", "Setting \"Install unknown apps\" not found"));
            }
            return;
        }
        download();
    }

    private void download() {
        final String server = serverUrl();
        if (server == null) return;
        final String cookie = CookieManager.getInstance().getCookie(server);
        busy = true;
        toast(tr("Update wird geladen …", "Downloading update …"));
        new Thread(() -> {
            PackageInstaller.Session session = null;
            try {
                PackageInstaller pi = act.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(act.getPackageName());
                if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                int id = pi.createSession(params);
                session = pi.openSession(id);
                HttpURLConnection h = open(server + "/app/download?kind=android", cookie);
                h.setReadTimeout(120000);
                if (h.getResponseCode() != 200) throw new Exception("HTTP " + h.getResponseCode());
                long len = h.getContentLengthLong();
                try (InputStream in = h.getInputStream(); OutputStream out = session.openWrite("freshreader.apk", 0, len > 0 ? len : -1)) {
                    byte[] b = new byte[65536];
                    int r;
                    while ((r = in.read(b)) > 0) out.write(b, 0, r);
                    session.fsync(out);
                }
                h.disconnect();
                Intent cb = new Intent(ACTION).setPackage(act.getPackageName());
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                PendingIntent pend = PendingIntent.getBroadcast(act, 7, cb, flags);
                session.commit(pend.getIntentSender());
                session.close();
                session = null;
            } catch (Exception e) {
                busy = false;
                if (session != null) try { session.abandon(); } catch (Exception ignored) { }
                toast(tr("Download fehlgeschlagen", "Download failed"));
            }
        }).start();
    }

    /* ---------------- Hilfsfunktionen ---------------- */

    private String serverUrl() {
        String s = act.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("serverUrl", null);
        if (s == null) return null;
        s = s.trim();
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        return s.startsWith("https://") || s.startsWith("http://") ? s : null;
    }

    private String installedVersion() {
        try { return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName; }
        catch (Exception e) { return "0"; }
    }

    private static HttpURLConnection open(String url, String cookie) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(20000);
        h.setReadTimeout(30000);
        if (cookie != null) h.setRequestProperty("Cookie", cookie);
        h.setRequestProperty("X-Requested-With", "FreshReader");
        return h;
    }

    private static String read(InputStream in) throws Exception {
        if (in == null) return "";
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        try (InputStream i = in) {
            byte[] b = new byte[8192];
            int r;
            while ((r = i.read(b)) > 0) buf.write(b, 0, r);
        }
        return buf.toString(StandardCharsets.UTF_8.name());
    }

    /** Vergleicht „1.10.0“ mit „1.9.0“ zahlenweise; Zusätze wie „-debug“ werden ignoriert. */
    static int compare(String a, String b) {
        String[] x = (a == null ? "" : a).replaceAll("[^0-9.].*$", "").split("\\.");
        String[] y = (b == null ? "" : b).replaceAll("[^0-9.].*$", "").split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length ? num(x[i]) : 0, q = i < y.length ? num(y[i]) : 0;
            if (p != q) return Integer.compare(p, q);
        }
        return 0;
    }

    private static int num(String s) {
        try { return Integer.parseInt(s); } catch (Exception e) { return 0; }
    }

    private String tr(String de, String en) {
        return L.t(act, de, en);
    }

    private void toast(String msg) {
        ui.post(() -> Toast.makeText(act, msg, Toast.LENGTH_LONG).show());
    }
}
