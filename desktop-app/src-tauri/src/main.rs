// FreshReader – Windows-App (Tauri 2)
//
// - Lädt den Reader direkt vom eigenen FreshReader-Server (wie die Android-App). Beim ersten Start fragt eine
//   kleine lokale Seite nach der Server-Adresse.
// - Alle fremden Links (Originalartikel, Links im Text) öffnen im Standardbrowser von Windows.
// - Symbol im Infobereich (Schließen = in den Hintergrund), Ungelesen-Zahl als Overlay auf dem Taskleistensymbol,
//   im Fenstertitel und im Tooltip, Autostart (optional), frei wählbares globales Tastenkürzel, Update-Prüfung über
//   den eigenen FreshReader-Server (der die GitHub-Releases auch bei privatem Repository mit Token abruft) bzw.
//   direkt über die GitHub-Releases, wenn das Repository öffentlich ist.
// - Reader und lokale Seiten sprechen mit der App über Adressen der Form freshreader://aktion?… – die App fängt sie
//   ab (kein JavaScript-Zugriff auf native Funktionen nötig).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::image::Image;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder, WindowEvent, Wry};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_window_state::StateFlags;

/// GitHub-Repository für die direkte Update-Prüfung (Rückfall, nur wenn es öffentlich ist).
const UPDATE_REPO: &str = "hyper22022/freshreader";
const DEFAULT_HOTKEY: &str = "Ctrl+Alt+KeyR";
const USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) \
Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0 FreshReaderDesktop/1";

#[derive(Serialize, Deserialize, Clone, Default)]
struct Config {
    server: Option<String>,
    hotkey: Option<String>,   // None = Standard, "" = kein Tastenkürzel
    close_to_tray: Option<bool>,
    lang: Option<String>,        // Auswahl in den App-Einstellungen: None/"auto" = wie der Reader, "de", "en"
    reader_lang: Option<String>, // vom Reader (bzw. beim ersten Start von der Systemsprache) gemeldet
}

/// Texte im Infobereich-Menü (werden beim Sprachwechsel neu gesetzt)
struct MenuTexts {
    open: MenuItem<Wry>,
    settings: MenuItem<Wry>,
    server: MenuItem<Wry>,
    auto: CheckMenuItem<Wry>,
    update: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

struct AppState {
    cfg: Mutex<Config>,
    path: PathBuf,
    unread: Mutex<i64>,
    autostart_item: Mutex<Option<CheckMenuItem<Wry>>>,
    menu: Mutex<Option<MenuTexts>>,
}

/* ---------------- Einstellungen ---------------- */

fn load_cfg(path: &PathBuf) -> Config {
    fs::read_to_string(path).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

fn save_cfg(app: &AppHandle) {
    let st = app.state::<AppState>();
    let cfg = st.cfg.lock().unwrap().clone();
    if let Some(dir) = st.path.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let _ = fs::write(&st.path, serde_json::to_string_pretty(&cfg).unwrap_or_default());
}

fn cfg(app: &AppHandle) -> Config {
    app.state::<AppState>().cfg.lock().unwrap().clone()
}

/* ---------------- Sprache ---------------- */

/// Englisch? Auswahl in der App, sonst die Sprache des Readers, sonst Deutsch.
fn en_cfg(c: &Config) -> bool {
    match c.lang.as_deref() {
        Some("en") => true,
        Some("de") => false,
        _ => c.reader_lang.as_deref() == Some("en"),
    }
}

fn is_en(app: &AppHandle) -> bool {
    en_cfg(&cfg(app))
}

/// Text in der gewählten Sprache.
fn tr(app: &AppHandle, de: &str, en: &str) -> String {
    if is_en(app) { en.to_string() } else { de.to_string() }
}

fn update_menu(app: &AppHandle) {
    let st = app.state::<AppState>();
    let guard = st.menu.lock().unwrap();
    if let Some(m) = guard.as_ref() {
        let _ = m.open.set_text(tr(app, "FreshReader öffnen", "Open FreshReader"));
        let _ = m.settings.set_text(tr(app, "App-Einstellungen …", "App settings …"));
        let _ = m.server.set_text(tr(app, "Server-Adresse ändern …", "Change server address …"));
        let _ = m.auto.set_text(tr(app, "Mit Windows starten", "Start with Windows"));
        let _ = m.update.set_text(tr(app, "Nach Updates suchen", "Check for updates"));
        let _ = m.quit.set_text(tr(app, "Beenden", "Quit"));
    }
}

/// Sprache übernehmen: vom Reader (reader = true) oder aus den App-Einstellungen.
fn set_lang(app: &AppHandle, value: &str, reader: bool, only_if_unset: bool) {
    let v = match value { "de" | "en" => value, "auto" if !reader => "auto", _ => return };
    {
        let st = app.state::<AppState>();
        let mut c = st.cfg.lock().unwrap();
        if reader {
            if only_if_unset && c.reader_lang.is_some() {
                return;
            }
            c.reader_lang = Some(v.to_string());
        } else {
            c.lang = if v == "auto" { None } else { Some(v.to_string()) };
        }
    }
    save_cfg(app);
    update_menu(app);
    let n = *app.state::<AppState>().unread.lock().unwrap();
    refresh_unread(app, n);
}

fn hotkey_of(c: &Config) -> String {
    c.hotkey.clone().unwrap_or_else(|| DEFAULT_HOTKEY.to_string())
}

/* ---------------- Fenster ---------------- */

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

fn toggle_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let visible = w.is_visible().unwrap_or(false);
        let focused = w.is_focused().unwrap_or(false);
        let minimized = w.is_minimized().unwrap_or(false);
        if visible && focused && !minimized {
            let _ = w.hide();
        } else {
            show_main(app);
        }
    }
}

/// Adresse einer lokalen Seite der App (Startseite / Einstellungen).
fn local_url(app: &AppHandle, query: &[(&str, String)]) -> Url {
    let base = if cfg!(windows) { "http://tauri.localhost/index.html" } else { "tauri://localhost/index.html" };
    let mut u = Url::parse(base).unwrap();
    let c = cfg(app);
    {
        let mut q = u.query_pairs_mut();
        for (k, v) in query {
            q.append_pair(k, v);
        }
        if c.lang.is_some() || c.reader_lang.is_some() {
            q.append_pair("ui", if en_cfg(&c) { "en" } else { "de" });
        }
    }
    u
}

fn navigate(app: &AppHandle, u: Url) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.navigate(u);
    }
}

fn go_server(app: &AppHandle) {
    match cfg(app).server.and_then(|s| Url::parse(&format!("{}/", s)).ok()) {
        Some(u) => navigate(app, u),
        None => navigate(app, local_url(app, &[])),
    }
}

fn is_local(u: &Url) -> bool {
    u.scheme() == "tauri" || u.host_str() == Some("tauri.localhost")
}

fn same_origin(a: &Url, b: &Url) -> bool {
    a.scheme() == b.scheme()
        && a.host_str().map(|h| h.to_ascii_lowercase()) == b.host_str().map(|h| h.to_ascii_lowercase())
        && a.port_or_known_default() == b.port_or_known_default()
}

/* ---------------- Navigation: was bleibt in der App, was geht in den Browser ---------------- */

fn handle_nav(app: &AppHandle, u: &Url) -> bool {
    match u.scheme() {
        "freshreader" => {
            let a = app.clone();
            let u = u.clone();
            std::thread::spawn(move || app_call(&a, &u));
            false
        }
        "about" => true,
        "http" | "https" | "tauri" => {
            if is_local(u) {
                return true;
            }
            if let Some(s) = cfg(app).server {
                if let Ok(su) = Url::parse(&s) {
                    if same_origin(&su, u) {
                        return true; // eigener Server bleibt in der App
                    }
                }
            }
            // alles andere: Standardbrowser von Windows
            let _ = app.opener().open_url(u.as_str(), None::<&str>);
            false
        }
        "mailto" => {
            let _ = app.opener().open_url(u.as_str(), None::<&str>);
            false
        }
        _ => false,
    }
}

/// Aktionen, die nur die lokalen Seiten der App (Startseite, App-Einstellungen) auslösen dürfen – nicht der Reader
/// vom Server. So kann z. B. ein präparierter Link nie die Server-Adresse oder Einstellungen ändern.
const LOCAL_ONLY: &[&str] = &["connect", "set", "back", "change-server", "quit"];

fn app_call(app: &AppHandle, u: &Url) {
    let q: HashMap<String, String> = u.query_pairs().into_owned().collect();
    let action = u.host_str().unwrap_or("");
    if LOCAL_ONLY.contains(&action) {
        let from_local = app
            .get_webview_window("main")
            .and_then(|w| w.url().ok())
            .map(|cur| is_local(&cur))
            .unwrap_or(false);
        if !from_local {
            return;
        }
    }
    match action {
        "open" => {
            if let Some(t) = q.get("url") {
                if t.starts_with("http://") || t.starts_with("https://") {
                    let _ = app.opener().open_url(t.as_str(), None::<&str>);
                }
            }
        }
        "unread" => set_unread(app, q.get("n").and_then(|n| n.parse().ok()).unwrap_or(0)),
        "connect" => connect(app, q.get("url").cloned().unwrap_or_default()),
        "settings" => show_settings(app, None),
        "set" => apply_settings(app, &q),
        "lang" => {
            if let Some(l) = q.get("l") {
                set_lang(app, l, true, q.contains_key("sys"));
            }
        }
        "back" => go_server(app),
        "change-server" => navigate(app, local_url(app, &[("change", "1".into())])),
        "update" => check_update(app, true),
        "quit" => app.exit(0),
        _ => {}
    }
}

/* ---------------- Server verbinden ---------------- */

fn normalize_server(raw: &str) -> Option<String> {
    let mut s = raw.trim().replace(' ', "");
    if s.is_empty() {
        return None;
    }
    if !s.starts_with("http://") && !s.starts_with("https://") {
        s = format!("https://{}", s);
    }
    let u = Url::parse(&s).ok()?;
    if u.username() != "" || u.password().is_some() || u.host_str().is_none() {
        return None;
    }
    let mut out = format!("{}://{}", u.scheme(), u.host_str()?);
    if let Some(p) = u.port() {
        out.push_str(&format!(":{}", p));
    }
    out.push_str(u.path().trim_end_matches('/'));
    Some(out)
}

fn connect(app: &AppHandle, raw: String) {
    let fail = |msg: String| navigate(app, local_url(app, &[("error", msg), ("url", raw.clone())]));
    let Some(base) = normalize_server(&raw) else {
        return fail(tr(app, "Das ist keine gültige Adresse.", "This is not a valid address."));
    };
    let ok = ureq::get(&format!("{}/auth/status", base))
        .set("Accept", "application/json")
        .timeout(Duration::from_secs(12))
        .call()
        .ok()
        .and_then(|r| r.into_json::<serde_json::Value>().ok())
        .map(|v| v["mode"] == "server")
        .unwrap_or(false);
    if !ok {
        return fail(tr(
            app,
            "Unter dieser Adresse wurde kein FreshReader-Server gefunden. Adresse und Internetverbindung prüfen.",
            "No FreshReader server was found at this address. Check the address and your internet connection.",
        ));
    }
    {
        let st = app.state::<AppState>();
        st.cfg.lock().unwrap().server = Some(base.clone());
    }
    save_cfg(app);
    if let Ok(u) = Url::parse(&format!("{}/", base)) {
        navigate(app, u);
    }
}

/* ---------------- App-Einstellungen (lokale Seite) ---------------- */

fn show_settings(app: &AppHandle, msg: Option<(String, bool)>) {
    let c = cfg(app);
    let auto = app.autolaunch().is_enabled().unwrap_or(false);
    let mut q = vec![
        ("settings", "1".to_string()),
        ("server", c.server.clone().unwrap_or_default()),
        ("autostart", if auto { "1" } else { "0" }.to_string()),
        ("hotkey", hotkey_of(&c)),
        ("close", if c.close_to_tray.unwrap_or(true) { "1" } else { "0" }.to_string()),
        ("version", app.package_info().version.to_string()),
        ("lang", c.lang.clone().unwrap_or_else(|| "auto".into())),
    ];
    if let Some((m, err)) = msg {
        q.push(("msg", m));
        if err {
            q.push(("err", "1".into()));
        }
    }
    navigate(app, local_url(app, &q));
    show_main(app);
}

fn set_autostart(app: &AppHandle, on: bool) -> bool {
    let al = app.autolaunch();
    let _ = if on { al.enable() } else { al.disable() };
    let now = al.is_enabled().unwrap_or(false);
    if let Some(item) = app.state::<AppState>().autostart_item.lock().unwrap().as_ref() {
        let _ = item.set_checked(now);
    }
    now == on
}

fn apply_hotkey(app: &AppHandle, hk: &str) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    if hk.is_empty() {
        return Ok(());
    }
    gs.register(hk).map_err(|e| e.to_string())
}

fn apply_settings(app: &AppHandle, q: &HashMap<String, String>) {
    let mut msg = tr(app, "Gespeichert.", "Saved.");
    let mut err = false;
    if let Some(v) = q.get("lang") {
        set_lang(app, v, false, false);
        msg = tr(app, "Gespeichert.", "Saved.");
    }
    if let Some(v) = q.get("autostart") {
        if !set_autostart(app, v == "1") {
            msg = tr(app, "Autostart konnte nicht geändert werden.", "Could not change autostart.");
            err = true;
        }
    }
    if let Some(v) = q.get("close") {
        app.state::<AppState>().cfg.lock().unwrap().close_to_tray = Some(v == "1");
    }
    if let Some(hk) = q.get("hotkey") {
        let old = hotkey_of(&cfg(app));
        match apply_hotkey(app, hk) {
            Ok(()) => app.state::<AppState>().cfg.lock().unwrap().hotkey = Some(hk.clone()),
            Err(_) => {
                let _ = apply_hotkey(app, &old);
                msg = tr(
                    app,
                    "Dieses Tastenkürzel ist schon belegt oder ungültig – bitte ein anderes wählen.",
                    "This hotkey is already in use or invalid – please choose another one.",
                );
                err = true;
            }
        }
    }
    save_cfg(app);
    show_settings(app, Some((msg, err)));
}

/* ---------------- Ungelesen-Zahl: Titel, Tooltip, Overlay auf dem Taskleistensymbol ---------------- */

const GLYPHS: [(char, [u8; 5]); 11] = [
    ('0', [0b111, 0b101, 0b101, 0b101, 0b111]),
    ('1', [0b010, 0b110, 0b010, 0b010, 0b111]),
    ('2', [0b111, 0b001, 0b111, 0b100, 0b111]),
    ('3', [0b111, 0b001, 0b111, 0b001, 0b111]),
    ('4', [0b101, 0b101, 0b111, 0b001, 0b001]),
    ('5', [0b111, 0b100, 0b111, 0b001, 0b111]),
    ('6', [0b111, 0b100, 0b111, 0b101, 0b111]),
    ('7', [0b111, 0b001, 0b010, 0b010, 0b010]),
    ('8', [0b111, 0b101, 0b111, 0b101, 0b111]),
    ('9', [0b111, 0b101, 0b111, 0b001, 0b111]),
    ('+', [0b000, 0b010, 0b111, 0b010, 0b000]),
];

/// Roter Kreis mit weißer Zahl (32×32 RGBA) für das Taskleisten-Overlay.
fn badge_rgba(n: i64) -> Vec<u8> {
    const S: i32 = 32;
    let text = if n > 99 { "99+".to_string() } else { n.to_string() };
    let mut px = vec![0u8; (S * S * 4) as usize];
    let (cx, cy, r) = (15.5f32, 15.5f32, 15.5f32);
    for y in 0..S {
        for x in 0..S {
            let d = ((x as f32 - cx).powi(2) + (y as f32 - cy).powi(2)).sqrt();
            let a = (r - d + 0.5).clamp(0.0, 1.0);
            if a > 0.0 {
                let i = ((y * S + x) * 4) as usize;
                px[i] = 0xE5;
                px[i + 1] = 0x48;
                px[i + 2] = 0x4D;
                px[i + 3] = (a * 255.0) as u8;
            }
        }
    }
    let scale: i32 = if text.len() >= 3 { 2 } else { 3 };
    let gw = 3 * scale;
    let gap = scale;
    let total_w = text.len() as i32 * gw + (text.len() as i32 - 1) * gap;
    let mut x0 = (S - total_w) / 2;
    let y0 = (S - 5 * scale) / 2;
    for ch in text.chars() {
        if let Some((_, rows)) = GLYPHS.iter().find(|(c, _)| *c == ch) {
            for (ry, bits) in rows.iter().enumerate() {
                for rx in 0..3 {
                    if bits & (0b100 >> rx) != 0 {
                        for dy in 0..scale {
                            for dx in 0..scale {
                                let x = x0 + rx * scale + dx;
                                let y = y0 + ry as i32 * scale + dy;
                                if (0..S).contains(&x) && (0..S).contains(&y) {
                                    let i = ((y * S + x) * 4) as usize;
                                    px[i] = 255;
                                    px[i + 1] = 255;
                                    px[i + 2] = 255;
                                    px[i + 3] = 255;
                                }
                            }
                        }
                    }
                }
            }
        }
        x0 += gw + gap;
    }
    px
}

fn set_unread(app: &AppHandle, n: i64) {
    {
        let st = app.state::<AppState>();
        let mut cur = st.unread.lock().unwrap();
        if *cur == n {
            return;
        }
        *cur = n;
    }
    refresh_unread(app, n);
}

/// Titel, Overlay und Tooltip für die Zahl n setzen (auch nach einem Sprachwechsel).
fn refresh_unread(app: &AppHandle, n: i64) {
    let title = if n > 0 { format!("FreshReader ({})", n) } else { "FreshReader".to_string() };
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.set_title(&title);
        let icon = if n > 0 { Some(Image::new_owned(badge_rgba(n), 32, 32)) } else { None };
        let _ = w.set_overlay_icon(icon);
    }
    if let Some(tray) = app.tray_by_id("tray") {
        let tip = if n > 0 {
            format!("FreshReader – {} {}", n, tr(app, "ungelesen", "unread"))
        } else if n == 0 {
            tr(app, "FreshReader – alles gelesen", "FreshReader – all read")
        } else {
            "FreshReader".to_string()
        };
        let _ = tray.set_tooltip(Some(tip));
    }
}

/* ---------------- Updates über GitHub-Releases ---------------- */

fn parse_ver(s: &str) -> (u64, u64, u64) {
    let t = s.trim().trim_start_matches('v');
    let mut it = t.split(|c| c == '.' || c == '-').map(|x| x.parse::<u64>().unwrap_or(0));
    (it.next().unwrap_or(0), it.next().unwrap_or(0), it.next().unwrap_or(0))
}

fn info(app: &AppHandle, msg: &str) {
    app.dialog().message(msg).title("FreshReader").kind(MessageDialogKind::Info).blocking_show();
}

fn download(url: &str, cookie: Option<&str>) -> Result<PathBuf, String> {
    let mut req = ureq::get(url)
        .set("User-Agent", "FreshReader-Desktop")
        .set("X-Requested-With", "FreshReader")
        .timeout(Duration::from_secs(600));
    if let Some(c) = cookie {
        req = req.set("Cookie", c);
    }
    let r = req.call().map_err(|e| e.to_string())?;
    let path = std::env::temp_dir().join("FreshReader-Update-setup.exe");
    let mut f = fs::File::create(&path).map_err(|e| e.to_string())?;
    std::io::copy(&mut r.into_reader(), &mut f).map_err(|e| e.to_string())?;
    Ok(path)
}

/// Gefundenes Update: Version, Download-Adresse und (beim eigenen Server) das Sitzungs-Cookie.
struct Update {
    version: String,
    url: String,
    cookie: Option<String>,
}

/// Sitzungs-Cookie des Readers aus der WebView – damit fragt die App den eigenen Server mit deiner Anmeldung.
/// Achtung: unter Windows nur außerhalb des Hauptthreads aufrufen (sonst blockiert WebView2).
fn session_cookie(app: &AppHandle, server: &str) -> Option<String> {
    let w = app.get_webview_window("main")?;
    let url = Url::parse(server).ok()?;
    let list = w.cookies_for_url(url).ok()?;
    let parts: Vec<String> = list.iter().map(|c| format!("{}={}", c.name(), c.value())).collect();
    if parts.iter().any(|p| p.starts_with("fr_sid=")) {
        Some(parts.join("; "))
    } else {
        None
    }
}

/// Weg 1: der eigene FreshReader-Server (funktioniert auch bei privatem Repository, Token liegt auf dem Server).
/// Ok(Some) = Version gefunden, Ok(None) = Server nicht nutzbar (nicht angemeldet, alter Server …), Err = Meldung.
fn update_from_server(app: &AppHandle) -> Result<Option<Update>, String> {
    let Some(server) = cfg(app).server else { return Ok(None) };
    let Some(cookie) = session_cookie(app, &server) else { return Ok(None) };
    let res = ureq::get(&format!("{}/app/update?kind=windows", server))
        .set("User-Agent", "FreshReader-Desktop")
        .set("X-Requested-With", "FreshReader")
        .set("Accept", "application/json")
        .set("Cookie", &cookie)
        .timeout(Duration::from_secs(20))
        .call();
    match res {
        Ok(r) => {
            let v: serde_json::Value = r.into_json().map_err(|_| tr(app, "Antwort des Servers unlesbar", "Unreadable server response"))?;
            let version = v["version"].as_str().unwrap_or("").to_string();
            if version.is_empty() {
                return Ok(None);
            }
            Ok(Some(Update { version, url: format!("{}/app/download?kind=windows", server), cookie: Some(cookie) }))
        }
        Err(ureq::Error::Status(code, r)) => {
            if code == 401 {
                return Ok(None);
            }
            let msg = r
                .into_json::<serde_json::Value>()
                .ok()
                .and_then(|v| v["error"].as_str().map(|s| s.to_string()))
                .unwrap_or_else(|| format!("{} {}", tr(app, "Fehler", "Error"), code));
            Err(msg)
        }
        Err(_) => Err(tr(app, "Server nicht erreichbar", "Server unreachable")),
    }
}

/// Weg 2: direkt bei GitHub (nur wenn das Repository öffentlich ist).
fn update_from_github(app: &AppHandle) -> Result<Update, String> {
    let res = ureq::get(&format!("https://api.github.com/repos/{}/releases/latest", UPDATE_REPO))
        .set("User-Agent", "FreshReader-Desktop")
        .set("Accept", "application/vnd.github+json")
        .timeout(Duration::from_secs(15))
        .call();
    let v: serde_json::Value = match res {
        Ok(r) => r.into_json().map_err(|_| tr(app, "Die Antwort von GitHub konnte nicht gelesen werden.", "Could not read the response from GitHub."))?,
        Err(ureq::Error::Status(404, _)) => {
            return Err(tr(
                app,
                "Das GitHub-Repository ist privat. Damit Updates trotzdem funktionieren, im Reader unter \
                „Konto & Sicherheit → App-Updates“ einen GitHub-Token hinterlegen (nur Administratoren).",
                "The GitHub repository is private. To get updates anyway, add a GitHub token in the reader under \
                \"Account & security → App updates\" (administrators only).",
            ))
        }
        Err(_) => return Err(tr(app, "Keine Verbindung zu GitHub.", "No connection to GitHub.")),
    };
    let tag = v["tag_name"].as_str().unwrap_or("").to_string();
    let url = v["assets"]
        .as_array()
        .and_then(|a| a.iter().find(|x| x["name"].as_str().map(|n| n.ends_with("-setup.exe")).unwrap_or(false)))
        .and_then(|a| a["browser_download_url"].as_str())
        .unwrap_or("")
        .to_string();
    if url.is_empty() {
        return Err(if is_en(app) {
            format!("Version {} is published but contains no Windows setup.", tag)
        } else {
            format!("Version {} ist veröffentlicht, enthält aber kein Windows-Setup.", tag)
        });
    }
    Ok(Update { version: tag.trim_start_matches('v').to_string(), url, cookie: None })
}

fn check_update(app: &AppHandle, manual: bool) {
    let cur = app.package_info().version.to_string();
    let found = match update_from_server(app) {
        Ok(Some(u)) => Ok(u),
        Ok(None) => update_from_github(app),
        Err(server_msg) => update_from_github(app).map_err(|_| server_msg),
    };
    let upd = match found {
        Ok(u) => u,
        Err(msg) => {
            if manual {
                info(app, &format!("{}\n\n{}", tr(app, "Die Update-Prüfung ist fehlgeschlagen.", "The update check failed."), msg));
            }
            return;
        }
    };
    if parse_ver(&upd.version) <= parse_ver(&cur) {
        if manual {
            info(app, &if is_en(app) {
                format!("FreshReader is up to date (version {}).", cur)
            } else {
                format!("FreshReader ist aktuell (Version {}).", cur)
            });
        }
        return;
    }
    let ok = app
        .dialog()
        .message(if is_en(app) {
            format!(
                "Version {} is available (installed: {}).\n\nDownload and install now? FreshReader will close briefly.",
                upd.version, cur
            )
        } else {
            format!(
                "Version {} ist verfügbar (installiert: {}).\n\nJetzt herunterladen und installieren? FreshReader wird dafür kurz beendet.",
                upd.version, cur
            )
        })
        .title("FreshReader – Update")
        .kind(MessageDialogKind::Info)
        .buttons(MessageDialogButtons::OkCancelCustom(tr(app, "Jetzt installieren", "Install now"), tr(app, "Später", "Later")))
        .blocking_show();
    if !ok {
        return;
    }
    match download(&upd.url, upd.cookie.as_deref()) {
        Ok(path) => {
            if std::process::Command::new(&path).spawn().is_ok() {
                app.exit(0);
            } else {
                info(app, &tr(app, "Das Setup konnte nicht gestartet werden.", "Could not start the setup."));
            }
        }
        Err(e) => info(app, &format!("{}: {}", tr(app, "Download fehlgeschlagen", "Download failed"), e)),
    }
}

/* ---------------- Start ---------------- */

fn main() {
    let minimized = std::env::args().any(|a| a == "--minimized");

    tauri::Builder::default()
        // muss als erstes Plugin kommen: zweiter Start holt nur das vorhandene Fenster nach vorn
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--minimized"])))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::all() & !StateFlags::VISIBLE)
                .build(),
        )
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_main(app);
                    }
                })
                .build(),
        )
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let to_tray = window.app_handle().state::<AppState>().cfg.lock().unwrap().close_to_tray.unwrap_or(true);
                if to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .setup(move |app| {
            let path = app
                .path()
                .app_config_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("FreshReader"))
                .join("config.json");
            let c = load_cfg(&path);
            app.manage(AppState {
                cfg: Mutex::new(c.clone()),
                path,
                unread: Mutex::new(-1),
                autostart_item: Mutex::new(None),
                menu: Mutex::new(None),
            });

            // Hauptfenster: Server oder (erster Start) lokale Startseite
            let start = match c.server.as_ref().and_then(|s| Url::parse(&format!("{}/", s)).ok()) {
                Some(u) => WebviewUrl::External(u),
                None => WebviewUrl::App("index.html".into()),
            };
            let h = app.handle().clone();
            WebviewWindowBuilder::new(app, "main", start)
                .title("FreshReader")
                .inner_size(1280.0, 860.0)
                .min_inner_size(480.0, 420.0)
                .user_agent(USER_AGENT)
                .visible(!minimized || c.server.is_none())
                .on_navigation(move |u| handle_nav(&h, u))
                .build()?;

            // Symbol im Infobereich
            let open_i = MenuItem::with_id(app, "open", "FreshReader öffnen", true, None::<&str>)?;
            let settings_i = MenuItem::with_id(app, "settings", "App-Einstellungen …", true, None::<&str>)?;
            let server_i = MenuItem::with_id(app, "server", "Server-Adresse ändern …", true, None::<&str>)?;
            let auto_on = app.autolaunch().is_enabled().unwrap_or(false);
            let auto_i = CheckMenuItem::with_id(app, "autostart", "Mit Windows starten", true, auto_on, None::<&str>)?;
            let upd_i = MenuItem::with_id(app, "update", "Nach Updates suchen", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Beenden", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let menu = Menu::with_items(app, &[&open_i, &sep1, &settings_i, &server_i, &auto_i, &upd_i, &sep2, &quit_i])?;
            *app.state::<AppState>().autostart_item.lock().unwrap() = Some(auto_i.clone());
            *app.state::<AppState>().menu.lock().unwrap() = Some(MenuTexts {
                open: open_i.clone(),
                settings: settings_i.clone(),
                server: server_i.clone(),
                auto: auto_i.clone(),
                update: upd_i.clone(),
                quit: quit_i.clone(),
            });
            update_menu(app.handle());

            let mut tray = TrayIconBuilder::with_id("tray")
                .tooltip("FreshReader")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => show_main(app),
                    "settings" => show_settings(app, None),
                    "server" => {
                        navigate(app, local_url(app, &[("change", "1".into())]));
                        show_main(app);
                    }
                    "autostart" => {
                        let on = !app.autolaunch().is_enabled().unwrap_or(false);
                        set_autostart(app, on);
                    }
                    "update" => {
                        let a = app.clone();
                        std::thread::spawn(move || check_update(&a, true));
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        toggle_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            // Globales Tastenkürzel (Fenster ein-/ausblenden)
            let hk = hotkey_of(&c);
            let _ = apply_hotkey(app.handle(), &hk);

            // Updates im Hintergrund prüfen (still, nur wenn es etwas Neues gibt)
            let a = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(8));
                check_update(&a, false);
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("FreshReader konnte nicht gestartet werden");
}
