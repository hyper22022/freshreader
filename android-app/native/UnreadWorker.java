package io.github.hyper22022.freshreader;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Hintergrund-Aktualisierung: holt im eingestellten Abstand die Zahl der ungelesenen Artikel vom
 * FreshReader-Server (mit der Anmeldung der App, also dem Sitzungs-Cookie der WebView) und aktualisiert
 * den Zähler am App-Symbol.
 * Einmal-Aufträge, die sich am Ende selbst neu einplanen – so sind auch 5 und 10 Minuten möglich
 * (periodische Aufträge erlaubt Android erst ab 15 Minuten). Im Ruhezustand (Doze) kann Android
 * die Ausführung bis zum nächsten Wartungsfenster verschieben.
 */
public class UnreadWorker extends Worker {
    private static final String WORK = "unread-refresh";

    public UnreadWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    /** replace = true: Einstellung geändert → Zeitplan neu beginnen; false: vorhandenen Zeitplan behalten */
    static void schedule(Context c, boolean replace) {
        schedule(c, replace ? ExistingWorkPolicy.REPLACE : ExistingWorkPolicy.KEEP);
    }

    private static void schedule(Context c, ExistingWorkPolicy policy) {
        WorkManager wm = WorkManager.getInstance(c.getApplicationContext());
        int min = UnreadBadge.prefs(c).getInt(UnreadBadge.KEY_MIN, 15);
        if (min <= 0) { wm.cancelUniqueWork(WORK); return; }
        OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(UnreadWorker.class)
                .setInitialDelay(min, TimeUnit.MINUTES)
                .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build();
        wm.enqueueUniqueWork(WORK, policy, req);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        try {
            int n = fetchUnread(c);
            if (n >= 0) UnreadBadge.show(c, n);
        } catch (Exception ignored) {
            // offline, Server nicht erreichbar … → beim nächsten Mal wieder
        } finally {
            // nächsten Durchlauf anhängen (läuft erst nach Ende dieses Auftrags an)
            schedule(c, ExistingWorkPolicy.APPEND_OR_REPLACE);
        }
        return Result.success();
    }

    private static String serverUrl(Context c) {
        String s = c.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("serverUrl", null);
        if (s == null) return null;
        s = s.trim();
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        return s.startsWith("https://") || s.startsWith("http://") ? s : null;
    }

    /** Sitzungs-Cookie aus der WebView (CookieManager auf dem Hauptthread abfragen). */
    private static String cookieFor(String url) throws InterruptedException {
        final String[] out = new String[1];
        final CountDownLatch done = new CountDownLatch(1);
        new Handler(Looper.getMainLooper()).post(() -> {
            try { out[0] = CookieManager.getInstance().getCookie(url); } catch (Exception ignored) { }
            done.countDown();
        });
        done.await(15, TimeUnit.SECONDS);
        return out[0];
    }

    /** Anzahl ungelesener Artikel, -1 = unbekannt (nicht angemeldet o. Ä.). */
    static int fetchUnread(Context c) throws Exception {
        String server = serverUrl(c);
        if (server == null) return -1;
        String cookie = cookieFor(server);
        if (cookie == null || !cookie.contains("fr_sid=")) return -1;
        HttpURLConnection h = (HttpURLConnection) new URL(server + "/api/greader.php/reader/api/0/unread-count?output=json").openConnection();
        try {
            h.setConnectTimeout(20000);
            h.setReadTimeout(30000);
            h.setRequestProperty("Cookie", cookie);
            h.setRequestProperty("X-Requested-With", "FreshReader");
            h.setRequestProperty("Accept", "application/json");
            if (h.getResponseCode() != 200) return -1;
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            try (InputStream in = h.getInputStream()) {
                byte[] b = new byte[8192];
                int r;
                while ((r = in.read(b)) > 0) buf.write(b, 0, r);
            }
            JSONArray arr = new JSONObject(buf.toString(StandardCharsets.UTF_8.name())).optJSONArray("unreadcounts");
            if (arr == null) return 0;
            int feeds = 0;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                String id = o.optString("id", "");
                int cnt = o.optInt("count", 0);
                if (id.endsWith("/state/com.google/reading-list")) return cnt;
                if (id.startsWith("feed/")) feeds += cnt;
            }
            return feeds;
        } finally {
            h.disconnect();
        }
    }
}
