package io.github.hyper22022.freshreader;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

/**
 * FreshReader-App.
 *
 * - Lädt zuerst die lokale Startseite (www/index.html). Diese speichert die Server-Adresse
 *   (Capacitor Preferences → SharedPreferences "CapacitorStorage", Schlüssel "serverUrl") und
 *   leitet zum Reader auf dem Server weiter.
 * - Seiten des eigenen Servers bleiben in der App. Alle anderen Adressen (Originalartikel, Links im
 *   Artikeltext) öffnen im Standardbrowser des Geräts als normaler Tab – mit dessen Add-ons.
 * - freshreader://open?url=…  → Standardbrowser,  freshreader://share?url=…&title=… → Teilen-Menü,
 *   freshreader://view?url=…  → Ansicht innerhalb der App (eigene WebView über dem Reader; Zurück schließt sie)
 * - Zurück-Taste/-Geste: fragt den Reader (window.FreshReaderApp.back()); sonst App minimieren.
 * - freshreader://unread?n=…  → Ungelesen-Zähler am App-Symbol (UnreadBadge),
 *   freshreader://bg?min=…&badge=0|1[&ask=1] → Hintergrund-Aktualisierung (UnreadWorker) einstellen.
 * - freshreader://update → nach App-Update suchen (AppUpdater); automatisch beim Öffnen höchstens alle 6 Stunden.
 */
public class MainActivity extends BridgeActivity {

    private static final String PREFS = "CapacitorStorage";
    private static final String KEY_SERVER = "serverUrl";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private int barColor = 0xFF0F1113;
    private boolean resumed = false;
    private AppUpdater updater;

    private final Runnable themePoll = new Runnable() {
        @Override
        public void run() {
            syncBarColor();
            if (resumed) handler.postDelayed(this, 2000);
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        final Bridge bridge = getBridge();
        final WebView webView = bridge.getWebView();

        bridge.setWebViewClient(new ReaderClient(bridge));

        // Randlos (Android 15+ erzwingt das ohnehin): Inhalt per Abstand aus Status-/Navigationsleiste
        // und Tastatur heraushalten, Fläche dahinter in der Farbe des Farbschemas.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        final View container = (View) webView.getParent();
        container.setBackgroundColor(barColor);
        ViewCompat.setOnApplyWindowInsetsListener(container, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
        applyBarAppearance();

        try { UnreadWorker.schedule(this, false); } catch (Exception ignored) { } // Hintergrund-Aktualisierung (bestehenden Zeitplan behalten)
        updater = new AppUpdater(this);
        updater.register();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleBack();
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        resumed = true;
        handler.removeCallbacks(themePoll);
        handler.postDelayed(themePoll, 500);
        handler.postDelayed(() -> { if (resumed && updater != null) updater.autoCheck(); }, 4000); // nach dem Laden/Anmelden
    }

    @Override
    public void onDestroy() {
        if (updater != null) updater.unregister();
        super.onDestroy();
    }

    @Override
    public void onPause() {
        resumed = false;
        handler.removeCallbacks(themePoll);
        CookieManager.getInstance().flush(); // Anmeldung sicher speichern
        super.onPause();
    }

    /* ---------------- Zurück ---------------- */

    private void handleBack() {
        if (viewer != null) {                                       // In-App-Ansicht offen
            if (viewerWeb.canGoBack()) viewerWeb.goBack(); else closeViewer();
            return;
        }
        final WebView wv = getBridge().getWebView();
        String js = "(function(){try{var a=window.FreshReaderApp;"
                + "if(a&&typeof a.back==='function')return a.back()?'1':'0';}catch(e){}return 'n';})()";
        wv.evaluateJavascript(js, value -> {
            if ("\"1\"".equals(value)) return;                       // vom Reader erledigt
            if (!"\"0\"".equals(value) && wv.canGoBack()) { wv.goBack(); return; } // z. B. Startseite
            moveTaskToBack(true);                                   // App minimieren
        });
    }

    /* ---------------- Statusleiste passend zum Farbschema ---------------- */

    private void syncBarColor() {
        WebView wv = getBridge().getWebView();
        if (wv == null) return;
        String js = "(function(){var m=document.querySelector('meta[name=\"theme-color\"]');return m?m.getAttribute('content'):'';})()";
        wv.evaluateJavascript(js, value -> {
            if (value == null) return;
            String c = value.replace("\"", "").trim();
            if (c.isEmpty()) return;
            try {
                int color = Color.parseColor(c) | 0xFF000000;
                if (color != barColor) {
                    barColor = color;
                    ((View) wv.getParent()).setBackgroundColor(color);
                    applyBarAppearance();
                }
            } catch (IllegalArgumentException ignored) {
                // unbekanntes Farbformat → unverändert lassen
            }
        });
    }

    private void applyBarAppearance() {
        double lum = (0.299 * Color.red(barColor) + 0.587 * Color.green(barColor) + 0.114 * Color.blue(barColor)) / 255.0;
        boolean light = lum > 0.6;
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setAppearanceLightStatusBars(light);
        c.setAppearanceLightNavigationBars(light);
    }

    /* ---------------- Links ---------------- */

    private Uri serverUri() {
        SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String s = p.getString(KEY_SERVER, null);
        return s == null || s.isEmpty() ? null : Uri.parse(s);
    }

    private static int port(Uri u) {
        if (u.getPort() != -1) return u.getPort();
        return "http".equalsIgnoreCase(u.getScheme()) ? 80 : 443;
    }

    private static boolean sameOrigin(Uri a, Uri b) {
        return a != null && b != null
                && a.getScheme() != null && a.getScheme().equalsIgnoreCase(b.getScheme())
                && a.getHost() != null && a.getHost().equalsIgnoreCase(b.getHost())
                && port(a) == port(b);
    }

    // Lokale Startseite der App (Capacitor-Standard: https://localhost)
    private static final Uri APP_LOCAL = Uri.parse("https://localhost");

    private boolean isAppLocal(Uri u) {
        return sameOrigin(u, APP_LOCAL);
    }

    private void openExternal(Uri u) {
        Intent i = new Intent(Intent.ACTION_VIEW, u);
        i.addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            startActivity(i);
        } catch (ActivityNotFoundException | SecurityException e) {
            Toast.makeText(this, L.t(this, "Keine App zum Öffnen dieses Links gefunden", "No app found to open this link"), Toast.LENGTH_SHORT).show();
        }
    }

    private void share(String url, String title) {
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, url);
        if (title != null && !title.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, title);
        try {
            startActivity(Intent.createChooser(send, null));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, L.t(this, "Teilen nicht möglich", "Sharing not possible"), Toast.LENGTH_SHORT).show();
        }
    }

    private void showStart(WebView view, String reason) {
        view.loadUrl("https://localhost/index.html?change=1&error=" + Uri.encode(reason));
    }

    private static boolean isWeb(Uri u) {
        String s = u.getScheme();
        return "https".equalsIgnoreCase(s) || "http".equalsIgnoreCase(s);
    }

    /* ---------------- Ungelesen-Zähler / Hintergrund-Aktualisierung ---------------- */

    private static final int REQ_NOTIFY = 42;

    private static int intParam(Uri u, String name, int def) {
        try { return Integer.parseInt(u.getQueryParameter(name)); } catch (Exception e) { return def; }
    }

    /** Benachrichtigungen erlauben (ab Android 13 nötig für den Zähler). force: auch erneut fragen. */
    private void askNotifyPermission(boolean force) {
        if (Build.VERSION.SDK_INT < 33 || UnreadBadge.permitted(this) || !UnreadBadge.enabled(this)) return;
        SharedPreferences p = UnreadBadge.prefs(this);
        if (!force && p.getBoolean(UnreadBadge.KEY_ASKED, false)) return;
        p.edit().putBoolean(UnreadBadge.KEY_ASKED, true).apply();
        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_NOTIFY) UnreadBadge.refreshFromLast(this);
    }

    private void handleAppCall(Uri u) {
        String action = u.getHost() == null ? "" : u.getHost();
        if ("unread".equals(action)) {                              // Zahl vom geöffneten Reader
            UnreadBadge.show(this, Math.max(0, intParam(u, "n", 0)));
            askNotifyPermission(false);
            return;
        }
        if ("lang".equals(action)) {                                // Sprache des Readers für native Texte
            String l = u.getQueryParameter("l");
            boolean changed = !L.lang(this).equals(l);
            L.set(this, l);
            if (changed) UnreadBadge.refreshFromLast(this);         // Benachrichtigungstext neu
            return;
        }
        if ("update".equals(action)) {                              // „Nach App-Update suchen“
            if (updater != null) updater.check(true);
            return;
        }
        if ("bg".equals(action)) {                                  // Einstellung aus dem Reader
            int min = Math.max(0, Math.min(240, intParam(u, "min", 15)));
            boolean badge = !"0".equals(u.getQueryParameter("badge"));
            SharedPreferences p = UnreadBadge.prefs(this);
            boolean changed = p.getInt(UnreadBadge.KEY_MIN, -1) != min || p.getBoolean(UnreadBadge.KEY_BADGE, true) != badge;
            p.edit().putInt(UnreadBadge.KEY_MIN, min).putBoolean(UnreadBadge.KEY_BADGE, badge).apply();
            try { UnreadWorker.schedule(this, changed); } catch (Exception ignored) { }
            UnreadBadge.refreshFromLast(this);
            if ("1".equals(u.getQueryParameter("ask"))) askNotifyPermission(true);
            return;
        }
        String target = u.getQueryParameter("url");
        Uri t = target == null ? null : Uri.parse(target);
        if (t == null || !isWeb(t)) return;
        if ("open".equals(action)) openExternal(t);
        else if ("view".equals(action)) openViewer(t);
        else if ("share".equals(action)) share(target, u.getQueryParameter("title"));
    }

    /* ---------------- Ansicht innerhalb der App ---------------- */

    private LinearLayout viewer;
    private WebView viewerWeb;
    private TextView viewerTitle;

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private TextView barButton(String text, View.OnClickListener l) {
        TextView b = new TextView(this);
        b.setText(text);
        b.setTextColor(0xFFE8EAED);
        b.setTextSize(15);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(14), 0, dp(14), 0);
        b.setClickable(true);
        b.setOnClickListener(l);
        return b;
    }

    private void openViewer(Uri u) {
        if (viewer == null) buildViewer();
        viewerTitle.setText(u.getHost());
        viewerWeb.loadUrl(u.toString());
    }

    private void buildViewer() {
        ViewGroup container = (ViewGroup) getBridge().getWebView().getParent();
        viewer = new LinearLayout(this);
        viewer.setOrientation(LinearLayout.VERTICAL);
        viewer.setBackgroundColor(barColor);
        viewer.setClickable(true); // Berührungen nicht an den Reader darunter durchreichen

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(0xFF15181B);
        TextView close = barButton("✕", v -> closeViewer());
        close.setTextSize(18);
        viewerTitle = new TextView(this);
        viewerTitle.setTextColor(0xFFE8EAED);
        viewerTitle.setTextSize(14);
        viewerTitle.setSingleLine(true);
        viewerTitle.setEllipsize(TextUtils.TruncateAt.END);
        TextView browser = barButton("Browser", v -> {
            String cur = viewerWeb.getUrl();
            if (cur != null && cur.startsWith("http")) openExternal(Uri.parse(cur));
        });
        browser.setTextColor(0xFF6FE0CC);
        bar.addView(close, new LinearLayout.LayoutParams(dp(52), ViewGroup.LayoutParams.MATCH_PARENT));
        bar.addView(viewerTitle, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        bar.addView(browser, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.MATCH_PARENT));

        viewerWeb = new WebView(this);
        WebSettings ws = viewerWeb.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        ws.setBuiltInZoomControls(true);
        ws.setDisplayZoomControls(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        viewerWeb.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (isWeb(u)) return false;                          // Webseiten bleiben in der Ansicht
                String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
                if ("mailto".equals(sc) || "tel".equals(sc) || "market".equals(sc)) openExternal(u);
                return true;                                         // alles andere blockieren
            }
        });
        viewerWeb.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onReceivedTitle(WebView view, String title) {
                if (title != null && !title.isEmpty() && !title.startsWith("http")) viewerTitle.setText(title);
            }
        });

        viewer.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(48)));
        viewer.addView(viewerWeb, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        container.addView(viewer, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void closeViewer() {
        if (viewer == null) return;
        ((ViewGroup) viewer.getParent()).removeView(viewer);
        viewerWeb.stopLoading();
        viewerWeb.destroy();
        viewer = null; viewerWeb = null; viewerTitle = null;
    }

    private class ReaderClient extends BridgeWebViewClient {
        ReaderClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
            if ("freshreader".equals(scheme)) {
                if (request.isForMainFrame()) handleAppCall(u); // nur vom Reader selbst, nie aus iframes
                return true;
            }
            if (!request.isForMainFrame()) return false;        // iframes (z. B. YouTube) normal laden
            if (isAppLocal(u)) return super.shouldOverrideUrlLoading(view, request);
            if (sameOrigin(u, serverUri())) return false;       // eigener Server → in der App
            if ("javascript".equals(scheme) || "file".equals(scheme) || "content".equals(scheme)
                    || "intent".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme)) {
                return true;                                    // nicht erlaubt
            }
            openExternal(u);                                    // alles andere: Standardbrowser bzw. passende App
            return true;
        }

        // Server nicht erreichbar (offline, falsche Adresse, Server/Proxy-Fehler 5xx) → zurück zur Startseite
        // der App mit Hinweis; dort „Verbinden“ = erneut versuchen oder Adresse ändern.
        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            if (request.isForMainFrame() && !isAppLocal(request.getUrl())) showStart(view, "offline");
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            super.onReceivedHttpError(view, request, response);
            if (request.isForMainFrame() && !isAppLocal(request.getUrl()) && response.getStatusCode() >= 500) {
                showStart(view, "http" + response.getStatusCode());
            }
        }
    }
}
