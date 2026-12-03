/*
 * FreshReader – Web-Frontend für FreshRSS über die Google-Reader-API.
 * Reines HTML/CSS/JS, kein Build-Schritt nötig.
 */
'use strict';

/* ---------------- Konstanten ---------------- */
const S = {
  READ: 'user/-/state/com.google/read',
  STAR: 'user/-/state/com.google/starred',
  ALL: 'user/-/state/com.google/reading-list',
};
const NONE = '__none__';

/* ---------------- Android-App (Capacitor) ----------------
   Die App lädt diese Oberfläche direkt vom Server und hängt „FreshReaderApp/x“ an den User-Agent an.
   Native Funktionen werden über Adressen der Form freshreader://aktion?… angestoßen – die App fängt
   sie ab (kein JavaScript-Zugriff auf native Funktionen nötig, auch nicht für Artikel-iframes). */
const IN_APP = /\bFreshReaderApp\/\d/.test(navigator.userAgent || '');
const APP_VER = IN_APP ? parseInt((/\bFreshReaderApp\/(\d+)/.exec(navigator.userAgent) || [])[1], 10) || 1 : 0; // ab 2: Ansicht in der App
const APP_START = 'https://localhost/index.html'; // lokale Startseite der App (Server-Adresse)
// Aufrufe nacheinander absetzen: zwei Navigationen direkt hintereinander würden sich gegenseitig abbrechen
const appQueue = []; let appBusy = false;
function appCall(action, params) {
  const q = new URLSearchParams(params || {}).toString();
  appQueue.push(`freshreader://${action}${q ? '?' + q : ''}`);
  if (!appBusy) appNext();
}
function appNext() {
  const u = appQueue.shift();
  if (!u) { appBusy = false; return; }
  appBusy = true; location.href = u;
  setTimeout(appNext, 120);
}
if (IN_APP) document.documentElement.classList.add('in-app');
// Windows-App (Tauri): User-Agent enthält „FreshReaderDesktop/x“; Aufrufe ebenfalls über freshreader://…
const IN_DESKTOP = /\bFreshReaderDesktop\/\d/.test(navigator.userAgent || '');
if (IN_DESKTOP) document.documentElement.classList.add('in-desktop');
let deskUnread = -1;
function desktopUnread(n) { // Zahl für Taskleiste/Infobereich bzw. App-Symbol – nur bei Änderung melden
  if (!(IN_DESKTOP || APP_VER >= 3) || n === deskUnread) return;
  deskUnread = n; appCall('unread', { n: String(n) });
}
// Android-App ab Version 3: Ungelesen-Zähler am App-Symbol und Hintergrund-Aktualisierung.
// Die Einstellung gilt nur für dieses Gerät (localStorage) und wird der App beim Start mitgeteilt.
const APP_BG_KEY = 'fr.appBg';
const APP_BG_STEPS = [0, 5, 10, 15, 30, 45, 60, 120, 240];
function appBgGet() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(APP_BG_KEY) || 'null'); } catch { v = null; }
  const min = v && APP_BG_STEPS.includes(+v.min) ? +v.min : 15;
  return { min, badge: v ? v.badge !== false : true };
}
function appBgSet(v, ask) {
  try { localStorage.setItem(APP_BG_KEY, JSON.stringify(v)); } catch { /* egal */ }
  appCall('bg', { min: String(v.min), badge: v.badge ? '1' : '0', ...(ask ? { ask: '1' } : {}) });
}
if (APP_VER >= 3) setTimeout(() => appBgSet(appBgGet(), false), 1500);
// Sprache an die Apps melden (native Texte: Dialoge, Benachrichtigung, Infobereich)
if ((IN_APP || IN_DESKTOP) && window.FRI18N) setTimeout(() => appCall('lang', { l: FRI18N.lang }), 1700);
if (IN_DESKTOP) {
  // Links zu fremden Seiten (z. B. im Artikeltext) immer im Standardbrowser öffnen
  const ext = (ev) => {
    if (ev.defaultPrevented || (ev.type === 'auxclick' && ev.button !== 1)) return;
    const a = ev.target instanceof Element && ev.target.closest('a[href]');
    if (!a) return;
    let u; try { u = new URL(a.href, location.href); } catch { return; }
    if (!/^https?:$/.test(u.protocol) || u.origin === location.origin) return;
    ev.preventDefault(); appCall('open', { url: u.href });
  };
  document.addEventListener('click', ext);
  document.addEventListener('auxclick', ext);
}
const PAGE = 40;

const I = {
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
  inbox: '<svg viewBox="0 0 24 24"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
  star: '<svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  tag: '<svg viewBox="0 0 24 24"><path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
  list: '<svg viewBox="0 0 24 24"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  check: '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
  checks: '<svg viewBox="0 0 24 24"><polyline points="17 6 8 15 4 11"/><polyline points="22 6 13 15 11.5 13.5"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
  back: '<svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
  dot: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/></svg>',
  fulltext: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
  tabfg: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M9 4v5"/></svg>',
  win: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="15" height="13" rx="2"/><path d="M7 7V5a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-4"/></svg>',
  columns: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="16" rx="1.5"/><rect x="17" y="4" width="4" height="16" rx="1.5"/></svg>',
  feedcols: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="4" height="16" rx="1"/><rect x="7.5" y="4" width="4" height="16" rx="1"/><rect x="13" y="4" width="4" height="16" rx="1"/><rect x="18.5" y="4" width="3.5" height="16" rx="1"/></svg>',
  share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/><line x1="15.4" y1="6.5" x2="8.6" y2="10.5"/></svg>',
  rss: '<svg viewBox="0 0 24 24"><path d="M5 19a1 1 0 1 0 0-.01M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/></svg>',
};

/* ---------------- Hilfsfunktionen ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });
const byName = (a, b) => collator.compare(a, b);

const store = {
  get(k, d) { try { const v = localStorage.getItem('freshreader.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('freshreader.' + k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem('freshreader.' + k); } catch { /* ignore */ } },
};

function decodeText(s) {
  if (!s) return '';
  if (!/[&<]/.test(s)) return s;
  return new DOMParser().parseFromString(s, 'text/html').documentElement.textContent || '';
}
function labelName(id) { return decodeText((id || '').split('/label/')[1] || id || ''); }
function hue(str) { let h = 0; for (const ch of String(str)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return h % 360; }
function avatar(title, cls = '') {
  const t = (title || '?').trim();
  const letter = (t.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase();
  return `<span class="av ${cls}" style="--h:${hue(t)}" aria-hidden="true">${esc(letter)}</span>`;
}
function ago(sec) {
  if (!sec) return '';
  const d = Date.now() / 1000 - sec;
  if (d < 60) return 'gerade eben';
  if (d < 3600) return `vor ${Math.floor(d / 60)} Min.`;
  if (d < 86400) return `vor ${Math.floor(d / 3600)} Std.`;
  if (d < 7 * 86400) { const n = Math.floor(d / 86400); return `vor ${n} ${n === 1 ? 'Tag' : 'Tagen'}`; }
  return new Date(sec * 1000).toLocaleDateString(window.FRI18N ? FRI18N.locale : 'de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });
}
function fullDate(sec) {
  return sec ? new Date(sec * 1000).toLocaleString(window.FRI18N ? FRI18N.locale : 'de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : '';
}
let toastTimer;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg; t.classList.toggle('err', err); t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), err ? 5000 : 2200);
}

/* ---------------- Zustand ---------------- */
const DEFAULT_PREFS = { unreadOnly: true, images: true, compact: false, font: 16, markOnOpen: true, collapsed: {}, fulltext: {}, fulltextDefault: false, viewUnread: {}, groupFeeds: true, collapsedGroups: {}, pendingLabels: [], markOnScroll: true, swipe: true, swipeMouse: true, swipeLeft: 'star', swipeRight: 'bg', openMode: 'bg', board: {}, boardLayout: 'feed', sidebarUnreadOnly: false, markOnOriginal: true, swipeCatLeft: null, swipeCatRight: null, swipeFeedLeft: null, swipeFeedRight: null, paneW: {}, boardColW: {}, confirmMarkAll: true, mobileOpen: 'tab', appOpen: 'browser', foldLayout: 'list-right', quickActionsBrowser: false, themeDesktop: 'dark', themeMobile: 'system', aiAuto: {}, aiAutoMode: 'feeds', aiLang: 'ui', articleSwipe: true, aiStarBg: true, foldFollow: true };
const state = {
  cfg: store.get('cfg', null), // { api, user, auth }
  token: null,
  subs: [], subById: new Map(),
  labels: [], labelIds: new Set(),
  unread: new Map(),
  starred: [],
  index: new Map(),
  area: 'unread',
  view: null,
  items: [], cont: null, done: false, loading: false, seq: 0,
  current: null,
  prefs: Object.assign(JSON.parse(JSON.stringify(DEFAULT_PREFS)), store.get('prefs', {})),
  serverMode: false,
};
const savePrefs = () => { store.set('prefs', state.prefs); if (state.serverMode) Account.queuePrefs(); };

/* ---------------- API (Google Reader / FreshRSS) ---------------- */
const api = {
  isProxy() { return /proxy\.php$/i.test(state.cfg.api.split('?')[0]); },
  url(path, params = {}) {
    const base = state.cfg.api.replace(/\/+$/, '');
    const qs = new URLSearchParams();
    if (this.isProxy()) qs.set('_p', path);
    for (const [k, v] of Object.entries(params)) if (v != null && v !== '') qs.set(k, v);
    const q = qs.toString();
    if (this.isProxy()) return base + (base.includes('?') ? '&' : '?') + q;
    return base + path.split('/').map(encodeURIComponent).join('/') + (q ? '?' + q : '');
  },
  async call(path, { params, form, auth = true, as = 'json', retried = false } = {}) {
    const headers = {};
    if (state.serverMode) headers['X-Requested-With'] = 'FreshReader'; // Anmeldung läuft über das Sitzungs-Cookie
    else if (auth && state.cfg && state.cfg.auth) {
      headers.Authorization = 'GoogleLogin auth=' + state.cfg.auth;
      if (this.isProxy()) headers['X-Reader-Auth'] = headers.Authorization;
    }
    let body; let method = 'GET';
    if (form) {
      method = 'POST';
      body = new URLSearchParams();
      for (const [k, v] of Object.entries(form)) {
        if (v == null) continue;
        (Array.isArray(v) ? v : [v]).forEach((x) => body.append(k, x));
      }
    }
    let res;
    try {
      res = await fetch(this.url(path, params), { method, headers, body, credentials: state.serverMode ? 'same-origin' : 'omit', cache: 'no-store' });
    } catch (e) {
      const err = new Error('Server nicht erreichbar oder Anfrage durch CORS blockiert. Siehe README → „Verbindung“.');
      err.network = true; throw err;
    }
    const why = res.headers.get('X-Reader-Error');
    if (state.serverMode && (why === 'session' || (res.status === 409 && why === 'freshrss'))) {
      const err = new Error(why === 'session' ? 'Sitzung abgelaufen – bitte neu anmelden.' : 'Kein FreshRSS-Konto verbunden.');
      err.status = 401; err.freshrss = why === 'freshrss'; throw err;
    }
    if (res.status === 401 && auth) {
      if (form && form.T && !retried) { // Schreib-Token abgelaufen → neu holen und einmal wiederholen
        state.token = null;
        form.T = await this.token();
        return this.call(path, { params, form, auth, as, retried: true });
      }
      const err = new Error('Sitzung abgelaufen – bitte neu anmelden.'); err.status = 401; err.freshrss = state.serverMode; throw err;
    }
    if (!res.ok) { const err = new Error(`Serverfehler ${res.status} (${path})`); err.status = res.status; throw err; }
    return as === 'text' ? res.text() : res.json();
  },
  async login(apiUrl, user, pass) {
    state.cfg = { api: apiUrl, user, auth: null };
    const txt = await this.call('/accounts/ClientLogin', { form: { Email: user, Passwd: pass }, auth: false, as: 'text' });
    const m = txt.match(/Auth=([^\s]+)/);
    if (!m) throw new Error('Unerwartete Antwort vom Server.');
    state.cfg.auth = m[1];
    state.token = null;
    store.set('cfg', state.cfg);
  },
  async token() {
    if (!state.token) state.token = (await this.call('/reader/api/0/token', { as: 'text' })).trim();
    return state.token;
  },
  async edit(ids, add, remove) {
    const T = await this.token();
    return this.call('/reader/api/0/edit-tag', { form: { i: ids, a: add, r: remove, T }, as: 'text' });
  },
  stream(id, params) { return this.call('/reader/api/0/stream/contents/' + id, { params: { output: 'json', ...params } }); },
};

/* ---------------- Datenmodell ---------------- */
function reg(raw) {
  const ex = state.index.get(raw.id);
  if (ex) { if (raw.categories) ex.categories = raw.categories; return ex; }
  raw.categories = raw.categories || [];
  state.index.set(raw.id, raw);
  return raw;
}
const has = (it, t) => it.categories.includes(t);
function setTag(it, t, on) {
  const i = it.categories.indexOf(t);
  if (on && i < 0) it.categories.push(t);
  if (!on && i >= 0) it.categories.splice(i, 1);
}
const itemTime = (it) => it.published || (it.crawlTimeMsec ? it.crawlTimeMsec / 1000 : 0) || (it.timestampUsec ? it.timestampUsec / 1e6 : 0);
function safeUrl(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
const itemLink = (it) => safeUrl((it.canonical && it.canonical[0] && it.canonical[0].href) || (it.alternate && it.alternate[0] && it.alternate[0].href) || '');
const itemHtml = (it) => (it.content && it.content.content) || (it.summary && it.summary.content) || '';

function folderOfSub(sub) {
  const c = sub && sub.categories && sub.categories[0];
  return c ? { id: c.id, name: c.label || labelName(c.id) } : { id: NONE, name: 'Unkategorisiert' };
}
function feedInfo(it) {
  const fid = it.origin && it.origin.streamId;
  const sub = state.subById.get(fid);
  const f = folderOfSub(sub);
  return {
    id: fid || NONE,
    title: decodeText((sub && sub.title) || (it.origin && it.origin.title) || 'Unbekannter Feed'),
    htmlUrl: (sub && sub.htmlUrl) || (it.origin && it.origin.htmlUrl) || '',
    folderId: f.id, folderName: f.name,
  };
}
function folders() {
  const map = new Map();
  for (const s of state.subs) {
    const f = folderOfSub(s);
    if (!map.has(f.id)) map.set(f.id, { id: f.id, name: f.name, feeds: [] });
    map.get(f.id).feeds.push(s);
  }
  const arr = [...map.values()].sort((a, b) => byName(a.name, b.name));
  arr.forEach((f) => f.feeds.sort((a, b) => byName(a.title, b.title)));
  return arr;
}
function starCounts() {
  const m = new Map();
  const inc = (k) => m.set(k, (m.get(k) || 0) + 1);
  for (const it of state.starred) {
    const fi = feedInfo(it);
    inc(fi.id); inc(fi.folderId);
    it.categories.forEach((c) => { if (state.labelIds.has(c)) inc(c); });
  }
  return m;
}
function snippet(it) {
  if (it._snip == null) {
    const t = decodeText(itemHtml(it).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '));
    it._snip = t.replace(/\s+/g, ' ').trim().slice(0, 260);
  }
  return it._snip;
}
function thumb(it) {
  if (it._thumb !== undefined) return it._thumb;
  let src = '';
  const enc = (it.enclosure || []).find((e) => /^image\//i.test(e.type || '') && e.href);
  if (enc) src = enc.href;
  if (!src) {
    const re = /<img\b[^>]*>/gi; let m;
    while ((m = re.exec(itemHtml(it)))) {
      const tag = m[0];
      if (/\b(width|height)=["']?1["'\s/>]/i.test(tag)) continue; // Tracking-Pixel
      const s = tag.match(/\bsrc=["']([^"']+)["']/i);
      if (s) { src = decodeText(s[1]); break; }
    }
  }
  try { src = src ? new URL(src, itemLink(it) || undefined).href : ''; } catch { src = ''; }
  it._thumb = safeUrl(src);
  return it._thumb;
}

/* ---------------- HTML-Sanitizer für Artikelinhalte ---------------- */
const DROP = 'script,style,link,meta,object,embed,applet,form,input,button,textarea,select,option,frame,frameset,base,noscript,template,dialog,svg,math';
const URL_ATTRS = ['href', 'src', 'poster', 'cite', 'action', 'background', 'longdesc', 'xlink:href'];
function absUrl(v, base, allowDataImg) {
  v = (v || '').trim();
  if (!v) return '';
  if (/^data:image\//i.test(v)) return allowDataImg ? v : '';
  try {
    const u = new URL(v, base || undefined);
    if (['http:', 'https:', 'mailto:'].includes(u.protocol)) return u.href;
  } catch { /* ungültig */ }
  return '';
}
function sanitize(html, base) {
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${html}</body>`, 'text/html');
  const root = doc.body;
  root.querySelectorAll(DROP).forEach((n) => n.remove());
  root.querySelectorAll('iframe').forEach((f) => {
    const src = absUrl(f.getAttribute('src'), base);
    if (/^https:\/\/(www\.)?(youtube(-nocookie)?\.com\/embed\/|player\.vimeo\.com\/video\/)/i.test(src)) {
      const n = doc.createElement('iframe');
      n.setAttribute('src', src);
      n.setAttribute('allowfullscreen', '');
      n.setAttribute('loading', 'lazy');
      n.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups');
      n.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      f.replaceWith(n);
    } else if (src) {
      const a = doc.createElement('a'); a.setAttribute('href', src); a.textContent = 'Eingebetteten Inhalt öffnen'; f.replaceWith(a);
    } else f.remove();
  });
  root.querySelectorAll('*').forEach((el) => {
    if (el.tagName === 'IFRAME') return;
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on') || ['style', 'id', 'class', 'srcdoc', 'formaction', 'target', 'name'].includes(n)) { el.removeAttribute(a.name); continue; }
      // Feste Breiten aus Tabellen/Layouts entfernen, damit nichts über die Leseansicht hinausragt
      if ((n === 'width' || n === 'height' || n === 'nowrap') && !['IMG', 'VIDEO'].includes(el.tagName)) { el.removeAttribute(a.name); continue; }
      if (URL_ATTRS.includes(n)) {
        const u = absUrl(a.value, base, n === 'src' || n === 'poster');
        if (u) el.setAttribute(a.name, u); else el.removeAttribute(a.name);
      } else if (n === 'srcset') {
        const v = a.value.split(',').map((part) => {
          const [u, d] = part.trim().split(/\s+/, 2);
          const abs = absUrl(u, base, true);
          return abs ? abs + (d ? ' ' + d : '') : '';
        }).filter(Boolean).join(', ');
        if (v) el.setAttribute('srcset', v); else el.removeAttribute('srcset');
      }
    }
    if (el.tagName === 'A') { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
    if (el.tagName === 'IMG') { el.setAttribute('loading', 'lazy'); el.setAttribute('referrerpolicy', 'no-referrer'); }
  });
  return root.innerHTML;
}

/* ---------------- Laden ---------------- */
async function loadMeta() {
  const [subs, tags, counts] = await Promise.all([
    api.call('/reader/api/0/subscription/list', { params: { output: 'json' } }),
    api.call('/reader/api/0/tag/list', { params: { output: 'json' } }),
    api.call('/reader/api/0/unread-count', { params: { output: 'json' } }),
  ]);
  state.subs = (subs.subscriptions || []).map((s) => ({ ...s, title: decodeText(s.title) }));
  state.subById = new Map(state.subs.map((s) => [s.id, s]));
  applyTagList(tags);
  setCounts(counts);
  loadLabelTotals();
}
/* Gesamtzahl der Artikel je Label (gelesen + ungelesen) – im Hintergrund nachladen */
function labelTotal(id) {
  const l = state.labels.find((x) => x.id === id);
  if (l && l.pending) return 0;
  return state.labelTotal && state.labelTotal.has(id) ? state.labelTotal.get(id) : null;
}
let labelTotalSeq = 0;
async function loadLabelTotals() {
  const seq = ++labelTotalSeq;
  const ids = state.labels.filter((l) => !l.pending).map((l) => l.id);
  const res = await Promise.all(ids.map(async (id) => {
    try {
      const r = await api.call('/reader/api/0/stream/items/ids', { params: { output: 'json', s: id, n: 10000 } });
      return [id, (r.itemRefs || []).length];
    } catch (e) { return [id, null]; }
  }));
  if (seq !== labelTotalSeq) return;
  state.labelTotal = new Map(res.filter(([, n]) => n !== null));
  renderSidebar();
}
function applyTagList(tags) {
  const folderIds = new Set();
  state.subs.forEach((s) => (s.categories || []).forEach((c) => folderIds.add(c.id)));
  state.labels = [];
  for (const t of tags.tags || []) {
    if (!t.id || !t.id.includes('/label/')) continue;
    const isFolder = t.type ? t.type === 'folder' : folderIds.has(t.id);
    if (!isFolder) state.labels.push({ id: t.id, name: labelName(t.id), unread: t.unread_count });
  }
  // Hier angelegte, noch keinem Artikel zugewiesene Labels (FreshRSS speichert sie erst bei der ersten Zuweisung)
  const pend = (state.prefs.pendingLabels || []).filter((id) => !state.labels.some((l) => l.id === id));
  state.prefs.pendingLabels = pend;
  pend.forEach((id) => state.labels.push({ id, name: labelName(id), unread: 0, pending: true }));
  state.labels.sort((a, b) => byName(a.name, b.name));
  state.labelIds = new Set(state.labels.map((l) => l.id));
}
function setCounts(counts) {
  state.unread = new Map((counts.unreadcounts || []).map((c) => [c.id, +c.count || 0]));
  if (!state.unread.has(S.ALL)) {
    let sum = 0; state.unread.forEach((v, k) => { if (k.startsWith('feed/')) sum += v; });
    state.unread.set(S.ALL, sum);
  }
}
async function loadStarred() {
  const out = []; let c = null;
  for (let i = 0; i < 20; i++) {
    const r = await api.stream(S.STAR, { n: 250, c });
    out.push(...(r.items || []).map(reg));
    c = r.continuation;
    if (!c) break;
  }
  out.forEach((it) => setTag(it, S.STAR, true));
  state.starred = out;
}
async function reloadAll() {
  const btn = $('[data-act="refresh"]');
  btn.classList.add('spin');
  try {
    await loadMeta();
    await loadStarred();
    renderSidebar();
    if (state.view && state.view.board) await renderBoard(); else await openList(true);
  } finally { btn.classList.remove('spin'); }
}
async function refreshCounts() {
  try { setCounts(await api.call('/reader/api/0/unread-count', { params: { output: 'json' } })); renderSidebar(); renderListHead(); }
  catch (e) { if (e.status === 401) handleErr(e); }
}

/* ---------------- Sidebar ---------------- */
function navItem(kind, icon, label, count, gold) {
  const v = state.view;
  const active = v && v.kind === kind;
  const badge = count ? `<span class="badge ${gold ? 'gold' : ''}">${count}</span>` : '';
  return `<button class="nav-item ${active ? 'active' : ''}" data-view="${kind}">${icon}<span class="label">${esc(label)}</span>${badge}</button>`;
}
function isActive(kind, id) {
  const v = state.view;
  return v && v.kind === kind && v.stream === id ? 'active' : '';
}
function renderSidebar() {
  const total = state.unread.get(S.ALL) || 0;
  desktopUnread(total);
  const coll = state.prefs.collapsed;
  // Labels: immer oben unter „Favoriten“, mit Gesamtzahl der Artikel (unabhängig von Ungelesen/Favoriten)
  const lkey = 'nav:labels';
  const labelsHtml = `<div class="sec nav-labels ${coll[lkey] ? 'collapsed' : ''}">
      <div class="sec-head"><button class="chev" data-collapse="${lkey}">${I.chev}</button><span class="sec-title">Labels</span><button class="sec-add" data-act="new-label" title="Neues Label anlegen">${I.plus}</button></div>
      <div class="sec-body">` +
    state.labels.map((l) => {
      const n = labelTotal(l.id);
      return `<button class="feed-item ${isActive('label', l.id)}" data-view="label" data-id="${esc(l.id)}" title="${esc(l.name)}">${I.tag}<span class="label">${esc(l.name)}</span>${n === null ? '' : `<span class="count">${n}</span>`}</button>`;
    }).join('') + (state.labels.length ? '' : '<div class="side-empty">Noch keine Labels – mit + anlegen.</div>') + '</div></div>';
  $('#nav').innerHTML =
    navItem('all', I.inbox, 'Alle Feeds', total) +
    navItem('unread', I.eye, 'Ungelesen', total) +
    navItem('starred', I.star, 'Favoriten', state.starred.length, true) +
    labelsHtml;

  $$('#segment button').forEach((b) => b.classList.toggle('active', b.dataset.area === state.area));

  const fav = state.area === 'fav';
  const sc = fav ? starCounts() : null;
  const cnt = (id) => (fav ? sc.get(id) : state.unread.get(id)) || 0;
  let html = '';

  /* Labels stehen jetzt oben in der Navigation
  const labels = fav ? state.labels.filter((l) => cnt(l.id) > 0) : state.labels;
  if (labels.length || !fav) {
    const key = state.area + ':labels';
    html += `<div class="sec ${coll[key] ? 'collapsed' : ''}">
      <div class="sec-head"><button class="chev" data-collapse="${esc(key)}">${I.chev}</button><span class="sec-title">Labels</span>${fav ? '' : `<button class="sec-add" data-act="new-label" title="Neues Label anlegen">${I.plus}</button>`}</div>
      <div class="sec-body">` +
      labels.map((l) => {
        const n = fav ? cnt(l.id) : (state.unread.has(l.id) ? state.unread.get(l.id) : (+l.unread || 0));
        return `<button class="feed-item ${isActive('label', l.id)}" data-view="label" data-id="${esc(l.id)}">${I.tag}<span class="label">${esc(l.name)}</span>${fav ? `<span class="badge gold">${n}</span>` : `<span class="count">${n}</span>`}</button>`;
      }).join('') + (labels.length ? '' : '<div class="side-empty">Noch keine Labels – mit + anlegen.</div>') + '</div></div>';
  }
  */

  // Kategorien → Feeds
  const fl = folders();
  if (fav) {
    // Favoriten von Feeds, die nicht (mehr) abonniert sind
    const orphans = new Map();
    state.starred.forEach((it) => { const fi = feedInfo(it); if (!state.subById.has(fi.id)) orphans.set(fi.id, { id: fi.id, title: fi.title }); });
    if (orphans.size) fl.push({ id: NONE, name: 'Sonstige', feeds: [...orphans.values()], virtual: true });
  }
  let any = false;
  for (const f of fl) {
    const onlyUnread = fav || state.prefs.sidebarUnreadOnly;
    // Gelesene Feeds ausblenden (der gerade geöffnete bleibt sichtbar)
    const feeds = onlyUnread ? f.feeds.filter((s) => cnt(s.id) > 0 || isActive('feed', s.id)) : f.feeds;
    if (onlyUnread && !feeds.length && !isActive('folder', f.id)) continue;
    any = true;
    const key = state.area + ':' + f.id;
    const n = cnt(f.id);
    const clickable = f.id !== NONE || fav;
    html += `<div class="sec ${coll[key] ? 'collapsed' : ''}">
      <div class="sec-head ${isActive('folder', f.id)}" ${clickable ? `data-view="folder" data-id="${esc(f.id)}" style="cursor:pointer"` : ''}>
        <button class="chev" data-collapse="${esc(key)}">${I.chev}</button>
        <span class="sec-title">${esc(f.name)}</span>${n ? `<span class="count">${n}</span>` : ''}
      </div>
      <div class="sec-body">` +
      feeds.map((s) => {
        const c = cnt(s.id);
        const badge = c ? `<span class="badge ${fav ? 'gold' : ''}">${c}</span>` : '';
        return `<button class="feed-item ${isActive('feed', s.id)} ${!fav && !c ? 'dim' : ''}" data-view="feed" data-id="${esc(s.id)}" title="${esc(s.title)}">${avatar(s.title)}<span class="label">${esc(s.title)}</span>${badge}</button>`;
      }).join('') + '</div></div>';
  }
  if (fav && !any) html += '<div class="side-empty">Noch keine Favoriten.</div>';
  if (!fav && !any && fl.length) html += '<div class="side-empty">Alles gelesen.</div>';
  if (!fav && !fl.length) html += '<div class="side-empty">Keine Abonnements gefunden.</div>';
  $('#tree').innerHTML = html;
  updateFab();
}

/* ---------------- Ansichten ---------------- */
function viewTitle(kind, id) {
  if (kind === 'feed') {
    const s = state.subById.get(id);
    if (s) return s.title;
    const it = state.starred.find((x) => x.origin && x.origin.streamId === id);
    return it ? feedInfo(it).title : 'Feed';
  }
  if (kind === 'folder') {
    if (id === NONE) return 'Sonstige';
    const f = folders().find((x) => x.id === id);
    return f ? f.name : labelName(id);
  }
  if (kind === 'label') return labelName(id);
  return '';
}
/* Filter „Nur ungelesene“ pro Ansicht:
   gespeicherte Einstellung der Ansicht → bei Feeds die der Rubrik → Standard (Labels: Alle, sonst: Nur ungelesene) */
const FILTER_KINDS = ['feed', 'folder', 'label'];
function savedUnread(kind, id) {
  const m = state.prefs.viewUnread || {};
  const k = kind + ':' + id;
  return Object.prototype.hasOwnProperty.call(m, k) ? !!m[k] : undefined;
}
function defaultUnread(kind, id) {
  if (kind === 'label') return false;
  if (kind === 'feed') {
    const f = folderOfSub(state.subById.get(id));
    const s = savedUnread('folder', f.id);
    if (s !== undefined) return s;
  }
  return true;
}
function effectiveUnread(kind, id) {
  const s = savedUnread(kind, id);
  return s !== undefined ? s : defaultUnread(kind, id);
}
function setViewUnread(kind, id, val) {
  state.prefs.viewUnread = state.prefs.viewUnread || {};
  const k = kind + ':' + id;
  if (val === null) delete state.prefs.viewUnread[k]; else state.prefs.viewUnread[k] = !!val;
  savePrefs();
  const v = state.view;
  if (v && v.area === 'unread' && FILTER_KINDS.includes(v.kind)) {
    const nv = effectiveUnread(v.kind, v.stream);
    if (nv !== v.unreadOnly) { v.unreadOnly = nv; openList(true); } else renderListHead();
  }
}
let keepMenuOnce = false;
function selectView(kind, id, keepCurrent = false) {
  let v;
  if (kind === 'all' || kind === 'unread') state.lastRoot = kind;
  switch (kind) {
    case 'all': state.area = 'unread'; v = { kind, stream: S.ALL, title: 'Alle Feeds', unreadOnly: false }; break;
    case 'unread': state.area = 'unread'; v = { kind, stream: S.ALL, title: 'Ungelesen', unreadOnly: true }; break;
    case 'starred': state.area = 'fav'; v = { kind, stream: null, title: 'Favoriten' }; break;
    default: v = { kind, stream: id, title: viewTitle(kind, id), unreadOnly: effectiveUnread(kind, id) };
  }
  // Labels zeigen immer alle ihre Artikel – unabhängig davon, ob gerade „Ungelesen“ oder „Favoriten“ gewählt ist
  v.area = kind === 'label' ? 'unread' : state.area;
  v.board = BOARD_KINDS.includes(kind) && !!boardPrefs()[kind];
  state.view = v;
  store.set('view', { kind, id, area: state.area });
  savePrefs();
  // In der App (PWA) bleibt die Seitenleiste beim Wechsel Ungelesen/Favoriten offen
  const keepMenu = keepMenuOnce && $('#app').classList.contains('menu-open');
  keepMenuOnce = false;
  if (!keepMenu) {
    document.body.classList.remove('menu-open');
    if ($('#app').classList.contains('menu-open') && history.state && history.state.fr === 'menu') history.back();
    $('#app').classList.remove('menu-open');
    if (!(history.state && history.state.fr === 'menu')) ensureListEntry();
  }
  $('#app').classList.toggle('board-mode', v.board);
  updateToolbarBoard();
  closeLabelPop();
  renderSidebar();
  if (v.board) { if (rowObserver) rowObserver.disconnect(); state.current = null; renderReader(); renderBoard(); return; }
  openList(keepCurrent);
}
function setArea(area) {
  if (area === state.area && state.view && BOARD_KINDS.includes(state.view.kind)) return;
  selectView(area === 'fav' ? 'starred' : (state.lastRoot || 'unread'));
}

function renderListHead() {
  const v = state.view; if (!v) return;
  $('#list-title').textContent = v.title;
  let sub = '';
  if (v.area === 'fav') {
    const n = state.items.length;
    let ctx = ' · nach Rubrik und Feed gruppiert';
    if (v.kind === 'feed') { const s = state.subById.get(v.stream); ctx = ' · ' + (s ? folderOfSub(s).name : 'Sonstige'); }
    else if (v.kind === 'label') ctx = ' · Label';
    else if (v.kind === 'folder') ctx = ' · Rubrik';
    sub = `${n} ${n === 1 ? 'Favorit' : 'Favoriten'}` + ctx;
  } else {
    sub = `${state.unread.get(v.stream) || 0} ungelesen`;
  }
  $('#list-sub').textContent = sub;
  const acts = [boardSwitch(false)];
  if (v.area === 'unread') {
    acts.push(`<button class="chip ${v.unreadOnly ? 'on' : ''}" data-act="unread-only" title="Nur ungelesene Artikel anzeigen">${I.eye}<span>Nur ungelesene</span></button>`);
    if (FILTER_KINDS.includes(v.kind)) {
      const saved = savedUnread(v.kind, v.stream) !== undefined;
      acts.push(`<button class="chip pin ${saved ? 'on' : ''}" data-act="pin-filter" title="${saved
        ? 'Für diese Ansicht gespeichert – klicken, um wieder den Standard zu verwenden'
        : 'Aktuellen Filter („' + (v.unreadOnly ? 'Nur ungelesene' : 'Alle') + '“) für diese Ansicht speichern'}">${I.pin}<span>${saved ? 'Ansicht gespeichert' : 'Speichere Ansicht'}</span></button>`);
    }
    // In App/PWA (Schnellaktionen unten rechts) nicht doppelt anzeigen
    if (!quickActionsOn()) acts.push(`<button class="chip" data-act="mark-all" title="Alle als gelesen markieren">${I.checks}<span>Alle gelesen</span></button>`);
  }
  if (quickActionsOn()) { $('#head-actions').innerHTML = acts.join(''); updateFab(); return; }
  const en = window.FRI18N && FRI18N.lang === 'en';
  const lblPrev = en ? 'Previous' : 'Zurück', lblNext = en ? 'Next' : 'Vor';
  if (v.kind === 'feed' && prevFeedId()) acts.push(`<button class="chip next prev" data-act="prev-feed" title="Zum vorherigen Feed mit ${v.area === 'fav' ? 'Favoriten' : 'ungelesenen Artikeln'} springen"><svg viewBox="0 0 24 24"><polyline points="15 6 9 12 15 18"/></svg><span data-no-tr>${lblPrev}</span></button>`);
  if (v.kind === 'feed' && nextFeedId()) acts.push(`<button class="chip next" data-act="next-feed" title="Zum nächsten Feed mit ${v.area === 'fav' ? 'Favoriten' : 'ungelesenen Artikeln'} springen"><span data-no-tr>${lblNext}</span><svg viewBox="0 0 24 24"><polyline points="9 6 15 12 9 18"/></svg></button>`);
  $('#head-actions').innerHTML = acts.join('');
  updateFab();
}

async function openList(keepCurrent = false) {
  const v = state.view;
  if (v.board) { renderBoard(); return; }
  state.seq++;
  state.items = []; state.cont = null; state.done = false; state.loading = false;
  state.ordered = null; state.nav = null;
  if (!keepCurrent) { state.current = null; renderReader(); }
  renderListHead();
  const list = $('#list');
  list.innerHTML = '';
  list.scrollTop = 0;
  list.classList.toggle('fav-list', v.area === 'fav'); // Favoriten: Überschriften immer gut lesbar (nur Optik)
  list.classList.toggle('scroll-pad', !!state.prefs.markOnScroll); // Platz unten, damit auch die letzten Artikel „weggescrollt“ werden können
  updateListPad();
  if (v.area === 'fav') { renderFav(); return; }
  await loadMore();
}
async function loadMore() {
  if (state.loading || state.done) return;
  const v = state.view; const seq = state.seq;
  state.loading = true;
  const list = $('#list');
  let loader = $('.loader', list);
  if (!loader) { loader = document.createElement('div'); loader.className = 'loader'; list.appendChild(loader); }
  loader.textContent = 'Lädt …';
  try {
    const params = { n: isGrouped(v) ? 150 : PAGE, c: state.cont };
    if (v.unreadOnly) params.xt = S.READ;
    const r = await api.stream(v.stream, params);
    if (seq !== state.seq) return;
    const items = (r.items || []).map(reg);
    state.items.push(...items);
    state.cont = r.continuation || null;
    state.done = !state.cont || !items.length;
    loader.remove();
    if (isGrouped(v)) renderStreamGrouped();
    else {
      list.insertAdjacentHTML('beforeend', items.map((it) => rowHtml(it)).join(''));
      if (!state.items.length) list.innerHTML = emptyMsg();
      if (state.current) markActiveRow();
      observeRows();
    }
  } catch (e) {
    if (seq !== state.seq) return;
    loader.remove();
    if (!state.items.length) list.innerHTML = `<div class="list-msg">${esc(e.message)}</div>`;
    handleErr(e);
  } finally {
    if (seq === state.seq) {
      state.loading = false;
      if (!state.done && list.scrollHeight - scrollPad(list) <= list.clientHeight + 200) loadMore();
    }
  }
}
function emptyMsg() {
  const v = state.view;
  if (v.area === 'fav') return `<div class="list-msg">${I.star}Keine Favoriten in dieser Rubrik.</div>`;
  return `<div class="list-msg">${I.check}${v.unreadOnly ? 'Alles gelesen – keine ungelesenen Artikel.' : 'Keine Artikel.'}</div>`;
}

// Gruppierte Darstellung (Rubrik → Feed → Artikel) mit Ein-/Ausklappen
function isGrouped(v = state.view) {
  return !!v && (v.area === 'fav' || (state.prefs.groupFeeds && (v.kind === 'all' || v.kind === 'unread')));
}
function gKey(code) { return state.view.kind + '|' + state.view.area + '|' + code; }
function isGCollapsed(code) { return !!(state.prefs.collapsedGroups || {})[gKey(code)]; }
function toggleGroup(code) {
  state.prefs.collapsedGroups = state.prefs.collapsedGroups || {};
  const k = gKey(code);
  if (state.prefs.collapsedGroups[k]) delete state.prefs.collapsedGroups[k]; else state.prefs.collapsedGroups[k] = true;
  savePrefs();
  rerenderList(true);
}
function collapseAll(on) {
  state.prefs.collapsedGroups = state.prefs.collapsedGroups || {};
  const prefix = state.view.kind + '|' + state.view.area + '|';
  Object.keys(state.prefs.collapsedGroups).forEach((k) => { if (k.startsWith(prefix)) delete state.prefs.collapsedGroups[k]; });
  if (on) $$('#list [data-gtoggle^="f|"]').forEach((h) => { state.prefs.collapsedGroups[prefix + h.dataset.gtoggle] = true; });
  savePrefs();
  rerenderList(true);
}
function groupedHtml(items, gold) {
  const v = state.view;
  const groups = new Map();
  for (const it of items) {
    const fi = feedInfo(it);
    const known = state.subById.has(fi.id);
    const gid = known ? fi.folderId : NONE;
    if (!groups.has(gid)) groups.set(gid, { id: gid, name: known ? fi.folderName : 'Sonstige', feeds: new Map() });
    const g = groups.get(gid);
    if (!g.feeds.has(fi.id)) g.feeds.set(fi.id, { id: fi.id, title: fi.title, items: [] });
    g.feeds.get(fi.id).items.push(it);
  }
  // Zähler: Favoriten = Anzahl, „Nur ungelesene“ = ungelesene laut Server, sonst geladene Artikel
  const countOf = (id, loaded) => (gold || !v.unreadOnly ? loaded : (state.unread.get(id) || loaded));
  const ordered = []; const nav = [];
  let html = '';
  const gs = [...groups.values()].sort((a, b) => (a.id === NONE) - (b.id === NONE) || byName(a.name, b.name));
  for (const g of gs) {
    const fs = [...g.feeds.values()].sort((a, b) => byName(a.title, b.title));
    const loaded = fs.reduce((n, f) => n + f.items.length, 0);
    const gColl = isGCollapsed('g|' + g.id);
    html += `<div class="group-head ${gColl ? 'collapsed' : ''}" data-gtoggle="g|${esc(g.id)}" data-ctx-kind="folder" data-ctx-id="${esc(g.id)}" title="Ein-/Ausklappen">
      <span class="gchev">${I.chev}</span>${esc(g.name)}${readBtn(g.id, g.name)}<span class="count">${countOf(g.id, loaded)}</span></div>`;
    for (const f of fs) {
      f.items.sort((a, b) => itemTime(b) - itemTime(a));
      ordered.push(...f.items);
      if (gColl) continue;
      const fColl = isGCollapsed('f|' + f.id);
      html += `<div class="feed-head ${fColl ? 'collapsed' : ''}" data-gtoggle="f|${esc(f.id)}" data-ctx-kind="feed" data-ctx-id="${esc(f.id)}" title="Ein-/Ausklappen">
        <span class="gchev">${I.chev}</span>${avatar(f.title, 'lg')}<span class="fh-title">${esc(f.title)}</span>${readBtn(f.id, f.title)}<span class="badge ${gold ? 'gold' : ''}">${countOf(f.id, f.items.length)}</span></div>`;
      if (fColl) continue;
      html += f.items.map((it) => rowHtml(it, true)).join('');
      nav.push(...f.items);
    }
  }
  return { html, ordered, nav };
}
function renderStreamGrouped() {
  const list = $('#list');
  const st = list.scrollTop;
  const r = groupedHtml(state.items, false);
  state.ordered = r.ordered; state.nav = r.nav;
  list.innerHTML = state.items.length ? r.html : emptyMsg();
  if (!state.done) list.insertAdjacentHTML('beforeend', `<div class="loader">${state.loading ? 'Lädt …' : ''}</div>`);
  list.scrollTop = st;
  if (state.current) markActiveRow(false);
  observeRows();
}
function renderFav(keepScroll = false) {
  const v = state.view;
  let items = state.starred.slice();
  if (v.kind === 'feed') items = items.filter((it) => feedInfo(it).id === v.stream);
  else if (v.kind === 'folder') items = items.filter((it) => feedInfo(it).folderId === v.stream && (v.stream !== NONE || !state.subById.has(feedInfo(it).id)));
  else if (v.kind === 'label') items = items.filter((it) => has(it, v.stream));
  const list = $('#list');
  const st = list.scrollTop;
  const r = groupedHtml(items, true);
  state.items = r.ordered; state.ordered = r.ordered; state.nav = r.nav;
  state.done = true;
  list.innerHTML = r.html || emptyMsg();
  if (keepScroll) list.scrollTop = st;
  renderListHead();
  if (state.current) markActiveRow(!keepScroll);
  observeRows();
}

function rowHtml(it, inGroup = false) {
  const fi = feedInfo(it);
  const unread = !has(it, S.READ);
  const starred = has(it, S.STAR);
  const th = state.prefs.images ? thumb(it) : '';
  const snip = state.prefs.compact ? '' : snippet(it);
  return `<article class="row ${unread ? 'unread' : ''} ${state.current === it ? 'active' : ''}" data-item="${esc(it.id)}">
    <div class="row-main">
      <div class="row-meta">
        <i class="udot"></i>${inGroup ? '' : `${avatar(fi.title)}<span class="feed">${esc(fi.title)}</span><span>·</span>`}<time title="${esc(fullDate(itemTime(it)))}">${esc(ago(itemTime(it)))}</time>
        <span class="flags">
          <button class="lbl-btn ${itemLabels(it).length ? 'on' : ''}" data-act="row-labels" title="Labels${itemLabels(it).length ? ': ' + esc(itemLabels(it).map(labelName).join(', ')) : ''}">${I.tag}</button>
          ${itemLink(it) ? `<a class="orig-btn" data-act="row-orig" href="${esc(itemLink(it))}" target="_blank" rel="noopener noreferrer" title="${esc(origTitle())}">${I.ext}</a>` : ''}
          <button class="star ${starred ? 'on' : ''}" data-act="row-star" title="Favorit">${I.star}</button>
        </span>
      </div>
      <h3 class="row-title">${esc(decodeText(it.title) || '(ohne Titel)')}</h3>
      ${snip ? `<p class="row-snip">${esc(snip)}</p>` : ''}
    </div>
    ${th ? `<img class="thumb" src="${esc(th)}" alt="" draggable="false" loading="lazy" referrerpolicy="no-referrer">` : ''}
  </article>`;
}
function rowEl(it) { return $(`#list .row[data-item="${CSS.escape(it.id)}"]`); }
function refreshItemUI(it) {
  const el = rowEl(it);
  if (el) {
    el.classList.toggle('unread', !has(it, S.READ));
    $('.star', el).classList.toggle('on', has(it, S.STAR));
    const lb = $('.lbl-btn', el);
    if (lb) { const ls = itemLabels(it); lb.classList.toggle('on', ls.length > 0); lb.title = 'Labels' + (ls.length ? ': ' + ls.map(labelName).join(', ') : ''); }
  }
  refreshBoardCard(it);
  if (state.current === it) renderReaderBar();
}
function markActiveRow(scroll = true) {
  $$('#list .row.active').forEach((r) => r.classList.remove('active'));
  const el = state.current && rowEl(state.current);
  if (el) { el.classList.add('active'); if (scroll) el.scrollIntoView({ block: 'nearest' }); }
}

/* ---------------- Reader ---------------- */
function renderReader() {
  closeLabelPop();
  const el = $('#reader');
  const it = state.current;
  if (!it) {
    $('#app').classList.remove('reading');
    el.innerHTML = `<div class="reader-empty"><div>${I.rss}<div>Wähle einen Artikel aus</div></div></div>`;
    return;
  }
  const fi = feedInfo(it);
  const link = itemLink(it);
  const title = decodeText(it.title) || '(ohne Titel)';
  el.innerHTML = `<div class="reader-bar" id="reader-bar"></div>
    <article class="reader-article">
      <div class="r-meta">${avatar(fi.title, 'lg')}<span class="feed" data-view="feed" data-id="${esc(fi.id)}">${esc(fi.title)}</span>
        <span>·</span><time>${esc(fullDate(itemTime(it)))}</time>${it.author ? `<span>·</span><span>${esc(decodeText(it.author))}</span>` : ''}</div>
      <h1>${link ? `<a data-act="orig" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>` : esc(title)}</h1>
      <div class="r-labels" id="r-labels"></div>
      <div class="ai-box hidden" id="ai-box" aria-live="polite"></div>
      <div class="r-content" id="r-content"></div>
      ${link ? `<div class="r-footer"><a class="btn" data-act="orig" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${I.ext} Originalquelle öffnen</a></div>` : ''}
    </article>`;
  renderReaderBar();
  renderReaderLabels();
  renderContent();
  el.scrollTop = 0;
  $('#app').classList.add('reading');
  // KI automatisch: je nach Einstellung für alle Artikel, nur Favoriten oder ausgewählte Feeds
  if (state.serverMode && aiAutoFor(it, fi) && Account.me && Account.me.aiActive) aiSummary(true);
}
function itemLabels(it) { return it.categories.filter((c) => state.labelIds.has(c)); }
function renderReaderBar() {
  const it = state.current; const bar = $('#reader-bar');
  if (!it || !bar) return;
  const unread = !has(it, S.READ);
  const link = itemLink(it);
  const nLabels = itemLabels(it).length;
  const full = isFulltextFeed(feedInfo(it).id);
  bar.innerHTML = `
    <button class="rb back" data-act="close-reader" title="Zurück">${I.back}</button>
    <button class="rb star ${has(it, S.STAR) ? 'on' : ''}" data-act="star" title="Favorit (s)">${I.star}<span class="lbl">${has(it, S.STAR) ? 'Favorisiert' : 'Favorit'}</span></button>
    <button class="rb ${unread ? 'on' : ''}" data-act="read" title="Gelesen/Ungelesen (m)">${unread ? I.dot : I.check}<span class="lbl">${unread ? 'Ungelesen' : 'Gelesen'}</span></button>
    <button class="rb ${nLabels ? 'on' : ''}" data-act="labels" title="Labels setzen (t)">${I.tag}<span class="lbl">Labels</span>${nLabels ? `<span class="mini">${nLabels}</span>` : ''}</button>
    <button class="rb ${full ? 'on' : ''}" data-act="fulltext" title="Volltext für diesen Feed ein/aus (f)">${I.fulltext}<span class="lbl">Volltext</span></button>
    ${state.serverMode ? `<button class="rb ai ${it._aiShown ? 'on' : ''}" data-act="ai-summary" title="KI-Kurzzusammenfassung mit Google Gemini (z)">${I.spark}<span class="lbl">KI</span></button>` : ''}
    <span class="spacer"></span>
    ${link ? `<button class="rb secondary" data-act="copy" title="Link kopieren (c)">${I.copy}<span class="lbl">Link kopieren</span></button>
    ${isTouch() ? `<a class="rb orig def" data-act="orig" href="${esc(link)}" target="_blank" rel="noopener noreferrer" title="Originalquelle öffnen (gedrückt halten: Browser-Menü)">${I.ext}<span class="lbl">Öffnen</span></a>
      ${canShare() ? `<button class="rb" data-act="share" title="Teilen">${I.share}<span class="lbl">Teilen</span></button>` : ''}` : `<span class="rb-group" title="Originalquelle öffnen"><span class="rb-group-lbl">Original</span>${Object.entries(OPEN_MODES).map(([m, d]) =>
      `<a class="rb orig ${(state.prefs.openMode || 'bg') === m ? 'def' : ''}" data-act="orig" data-mode="${m}" href="${esc(link)}" target="_blank" rel="noopener noreferrer"
        title="Originalquelle ${esc(d.phrase)} öffnen${(state.prefs.openMode || 'bg') === m ? ' (Standard, Taste v)' : ''}">${d.icon()}<span class="lbl">${esc(d.short)}</span></a>`).join('')}</span>`}` : ''}`;
}
function renderReaderLabels() {
  const it = state.current; const box = $('#r-labels');
  if (!it || !box) return;
  const ls = itemLabels(it);
  box.innerHTML = ls.map((id) => `<button class="lchip" data-view="label" data-id="${esc(id)}">${I.tag}${esc(labelName(id))}</button>`).join('');
  box.classList.toggle('hidden', !ls.length);
}
function renderContent() {
  const it = state.current; const box = $('#r-content');
  if (!it || !box) return;
  const fi = feedInfo(it);
  const feedHtml = sanitize(itemHtml(it), itemLink(it) || safeUrl(fi.htmlUrl) || undefined)
    || '<p style="color:var(--muted)">Kein Inhalt im Feed – öffne die Originalquelle.</p>';
  if (!isFulltextFeed(fi.id)) { box.innerHTML = feedHtml; return; }
  if (it._full) { box.innerHTML = it._full.html; return; }
  box.innerHTML = `<div class="ft-note">${I.fulltext} Volltext wird geladen …</div>` + feedHtml;
  fetchFulltext(it).then(() => {
    if (state.current === it && box.isConnected && isFulltextFeed(fi.id)) box.innerHTML = it._full.html;
  }).catch((e) => {
    const n = box.isConnected && $('.ft-note', box);
    if (n) { n.classList.add('err'); n.textContent = 'Volltext nicht verfügbar: ' + e.message; }
  });
}
// Auf dem Smartphone legt das Öffnen eines Artikels einen Verlaufseintrag an,
// damit die Zurück-Taste/-Geste den Artikel schließt statt die App zu verlassen.
// Smartphone-Ansicht: bis 860px Breite – außer bei Touch-Geräten ab 600px (z. B. Fold aufgeklappt hochkant),
// die bekommen die geteilte Ansicht (Liste links, Artikel rechts).
// Aufgeklapptes Foldable in App/PWA: Anordnung „list-right“ (Standard), „list-left“ oder „single“ (wie Smartphone)
const foldPref = () => (state.prefs && state.prefs.foldLayout) || 'list-right';
const foldApp = () => touchDevice() && window.matchMedia('(min-width: 600px)').matches && (isPWA() || !!(state.prefs && state.prefs.quickActionsBrowser));
const isNarrow = () => (window.matchMedia('(max-width: 860px)').matches && !(touchDevice() && window.matchMedia('(min-width: 600px)').matches))
  || (foldApp() && foldPref() === 'single');
// Tablet/aufgeklapptes Foldable: Touch-Gerät, breiter als ein Smartphone → Feedliste links, Artikel rechts,
// Seitenleiste als einblendbare Leiste von rechts.
// Touch-Gerät erkennen. Foldables mit Stift-Unterstützung melden teils „hover“ – daher zusätzlich
// über Android/iPad + Touchpunkte prüfen.
function touchDevice() {
  if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return true;
  return (navigator.maxTouchPoints || 0) > 0 && /Android|iPad|iPhone|Mobile/i.test(navigator.userAgent || '');
}
const isTablet = () => touchDevice() && !isNarrow();
const isOverlay = () => isNarrow() || isTablet();          // Seitenleiste überlagert die Ansicht
const readerOverlay = () => isNarrow() && $('#app').classList.contains('reading'); // Artikel als Vollbild
function pushOverlay(kind) {
  if (kind === 'reader' ? !isNarrow() : !isOverlay()) return;
  if (history.state && history.state.fr === kind) return;
  // Direkt vom Start-Eintrag aus: erst „list“, dann Overlay – verzögert, damit Firefox die
  // Berührung noch dem Start-Eintrag zuordnet (sonst wird er beim Zurück übersprungen).
  if (!history.state || !history.state.fr || history.state.fr === 'root') {
    clearTimeout(listTimer);
    const push = (sync) => {
      rootMarked = true;
      if (!(history.state && history.state.fr)) history.pushState({ fr: 'list' }, '');
      const app = $('#app');
      const open = kind === 'reader' ? readerOverlay() : app.classList.contains('menu-open');
      if ((sync || open) && history.state.fr !== kind) history.pushState({ fr: kind }, '');
    };
    if (rootMarked) push(true); else setTimeout(() => push(false), 600);
    return;
  }
  history.pushState({ fr: kind }, '');
}
// Verlauf auf dem Smartphone:  root ← list ← (menu | reader)
//  - Zurück im Artikel/Menü schließt diesen
//  - Zurück in der Feedübersicht öffnet die Seitenleiste
//  - Zurück bei so geöffneter Seitenleiste verlässt die App
// Firefox überspringt beim Zurückgehen Verlaufseinträge, auf denen der Nutzer noch nicht interagiert hat.
// Deshalb wird der „list“-Eintrag erst kurz nach der ersten Berührung/Taste angelegt.
// Nur ein echtes Antippen/Klicken oder eine Taste zählt (Scrollen nicht). Bei jedem Antippen wird geprüft,
// ob der Eintrag fehlt, und er wird ggf. nachgeholt.
let historyArmed = false;
let historyInit = false;
// Der Start-Eintrag wird NICHT verändert (Firefox überspringt per replaceState geänderte Einträge).
// „Start“ = Eintrag ohne eigenen Zustand. Der „list“-Eintrag entsteht direkt im Moment des Antippens.
const atRoot = () => !history.state || !history.state.fr || history.state.fr === 'root';
function initHistory() {
  if (!isOverlay() || historyInit) return;
  historyInit = true;
  const arm = (ev) => {
    if (ev.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta'].includes(ev.key)) return;
    historyArmed = true;
    const app = $('#app');
    if (!isOverlay() || app.classList.contains('hidden') || app.classList.contains('menu-open') || readerOverlay()) return;
    scheduleListEntry();
  };
  document.addEventListener('click', arm, true);
  document.addEventListener('keydown', arm, true);
}
// Firefox merkt sich die Berührung erst kurz NACH dem Antippen am aktuellen Eintrag. Würde der neue
// Eintrag sofort angelegt, landet die Markierung dort und der Start-Eintrag wird beim Zurück übersprungen
// (grauer Bildschirm). Deshalb wird der Eintrag mit kurzer Verzögerung angelegt.
let listTimer = 0;
let rootMarked = false; // nur beim allerersten Mal ist die Verzögerung nötig
function scheduleListEntry() {
  clearTimeout(listTimer);
  listTimer = setTimeout(() => {
    rootMarked = true;
    const app = $('#app');
    if (!historyArmed || !isOverlay() || app.classList.contains('hidden') || app.classList.contains('menu-open') || readerOverlay()) return;
    if (atRoot()) history.pushState({ fr: 'list' }, '');
  }, rootMarked ? 0 : 600);
}
function ensureListEntry() {
  if (historyArmed && isOverlay() && atRoot()) scheduleListEntry();
}
function closeOverlays() {
  const fr = history.state && history.state.fr;
  if (fr === 'reader' || fr === 'menu') { history.back(); return; }
  $('#app').classList.remove('reading', 'menu-open');
  ensureListEntry();
}
window.addEventListener('popstate', (ev) => {
  const app = $('#app');
  if (app.classList.contains('hidden')) return;
  const root = !ev.state || !ev.state.fr || ev.state.fr === 'root';
  if (readerOverlay()) { app.classList.remove('reading'); if (root) ensureListEntry(); return; }
  if (app.classList.contains('menu-open')) { app.classList.remove('menu-open'); return; }
  if (root && isOverlay()) app.classList.add('menu-open'); // Zurück in der Feedübersicht → Seitenleiste
});
// Native Zurück-Taste/-Geste der Android-App: Dialog/Menü schließen → Artikel schließen →
// Seitenleiste öffnen → (false) App minimieren
if (IN_APP) {
  window.FreshReaderApp = {
    back() {
      const dlgs = $$('dialog[open]');
      if (dlgs.length) { dlgs[dlgs.length - 1].close(); return true; }
      if (ctxMenu) { closeCtx(); return true; }
      if (labelPop) { closeLabelPop(); return true; }
      const app = $('#app');
      if (!app || app.classList.contains('hidden')) return false;
      if (readerOverlay()) { closeOverlays(); return true; }
      if (isOverlay() && !app.classList.contains('menu-open')) { pushOverlay('menu'); app.classList.add('menu-open'); return true; }
      return false;
    },
  };
}
function openItem(it) {
  pushOverlay('reader');
  state.current = it;
  markActiveRow();
  renderReader();
  if (state.prefs.markOnOpen && !has(it, S.READ)) setRead(it, true);
}

/* ---------------- Volltext ---------------- */
// Pro Feed gespeicherte Einstellung hat Vorrang, sonst gilt der Standard aus den Einstellungen
function isFulltextFeed(fid) {
  const m = state.prefs.fulltext || {};
  return Object.prototype.hasOwnProperty.call(m, fid) ? !!m[fid] : !!state.prefs.fulltextDefault;
}
function toggleFulltextFeed(fid, title) {
  state.prefs.fulltext = state.prefs.fulltext || {};
  const on = !isFulltextFeed(fid);
  if (on === !!state.prefs.fulltextDefault) delete state.prefs.fulltext[fid]; // entspricht Standard → Ausnahme entfernen
  else state.prefs.fulltext[fid] = on;
  savePrefs();
  if (state.current && feedInfo(state.current).id === fid) { renderReaderBar(); renderContent(); }
  toast(on ? `Volltext für „${title}“ aktiviert` : `Volltext für „${title}“ deaktiviert`);
}
function toggleFulltext(it = state.current) {
  if (!it) return;
  const fi = feedInfo(it);
  toggleFulltextFeed(fi.id, fi.title);
}
function fulltextEndpoint(pageUrl) {
  if (api.isProxy()) {
    const base = state.cfg.api;
    return base + (base.includes('?') ? '&' : '?') + '_fulltext=' + encodeURIComponent(pageUrl);
  }
  return '/fulltext?url=' + encodeURIComponent(pageUrl);
}
function decodeBytes(buf, contentType) {
  let cs = (/charset=["']?([\w-]+)/i.exec(contentType || '') || [])[1];
  if (!cs) {
    const head = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(buf.byteLength, 4096)));
    cs = (/<meta[^>]+charset=["']?([\w-]+)/i.exec(head) || [])[1];
  }
  try { return new TextDecoder(cs || 'utf-8').decode(buf); } catch { return new TextDecoder('utf-8').decode(buf); }
}
/* ---------------- KI-Kurzzusammenfassung (Google Gemini, über den eigenen Server) ---------------- */
function htmlToText(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  $$('script,style,.ft-note,figure figcaption', d).forEach((x) => x.remove());
  return (d.textContent || '').replace(/\s+/g, ' ').trim();
}
// Automatische KI-Zusammenfassung: off | feeds (ausgewählte Feeds) | all (alle Artikel) | starred (nur Favoriten)
function aiAutoFor(it, fi) {
  const mode = state.prefs.aiAutoMode || 'feeds';
  if (mode === 'all') return true;
  if (mode === 'starred') return has(it, S.STAR);
  if (mode === 'feeds') return !!(fi && (state.prefs.aiAuto || {})[fi.id]);
  return false;
}
async function aiSummary(auto = false, fresh = false) {
  const it = state.current; const box = $('#ai-box');
  if (!it || !box) return;
  if (auto) it._aiShown = false; // automatisch: immer einblenden (bereits erstellte Zusammenfassung ohne neue Anfrage)
  if (!state.serverMode) { toast('KI-Zusammenfassung gibt es nur mit Benutzerverwaltung (server.js).', true); return; }
  if (it._aiShown && !box.classList.contains('hidden') && !box.classList.contains('loading')) { // nochmal drücken = ausblenden
    it._aiShown = false; box.classList.add('hidden'); renderReaderBar(); return;
  }
  const me = Account.me;
  if (me && !me.aiActive) {
    toast('Bitte zuerst unter „Konto & Sicherheit“ Gemini oder ein lokales Modell einrichten.', true);
    Account.openAccount('ai'); return;
  }
  it._aiShown = true; renderReaderBar();
  box.classList.remove('hidden');
  const head = (extra = '') => `<div class="ai-head">${I.spark}<b>KI-Zusammenfassung</b>${extra}<button class="ai-x" data-act="ai-close" title="Ausblenden">✕</button></div>`;
  const show = (r) => {
    box.classList.remove('loading', 'err');
    box.innerHTML = head(`<span class="ai-model">${esc(r.model || '')}</span>`) +
      `<ul>${r.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
       <div class="ai-foot">Automatisch erstellt – kann Fehler enthalten.${r.t ? ` <span>Erstellt ${esc(fullDate(Math.round(r.t / 1000)))}</span>` : ''} <button class="ai-redo" data-act="ai-redo">Neu erstellen</button></div>`;
  };
  if (it._ai && !fresh) { show(it._ai); return; }
  const call = async (method, url, body) => {
    const res = await fetch(url, {
      method, credentials: 'same-origin', cache: 'no-store',
      headers: { 'X-Requested-With': 'FreshReader', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = {}; try { data = await res.json(); } catch { /* leer */ }
    return { res, data };
  };
  box.classList.add('loading'); box.classList.remove('err');
  box.innerHTML = head() + '<div class="ai-wait"><span class="ai-spin"></span>Zusammenfassung wird geladen …</div>';
  try {
    // 1. Schon auf dem Server gespeichert (z. B. auf einem anderen Gerät erstellt)? → ohne neue Anfrage anzeigen
    if (!fresh) {
      const c = await call('GET', 'auth/ai/summary?id=' + encodeURIComponent(it.id));
      if (c.res.ok && c.data.points) {
        it._ai = c.data;
        if (state.current === it && box.isConnected) show(c.data);
        return;
      }
    }
    const w = box.isConnected && $('.ai-wait', box);
    if (w) w.innerHTML = '<span class="ai-spin"></span>Zusammenfassung wird erstellt …';
    const title = decodeText(it.title) || '';
    let text = htmlToText(it._full ? it._full.html : itemHtml(it));
    if (text.length < 600 && itemLink(it)) { // Feed liefert nur einen Anriss → Volltext versuchen
      try { const f = await fetchFulltext(it); const t = htmlToText(f.html); if (t.length > text.length) text = t; } catch { /* dann eben der Anriss */ }
    }
    const { res, data } = await call('POST', 'auth/ai/summary', { id: it.id, title, text, fresh });
    if (!res.ok) throw new Error(data.error || `Fehler ${res.status}`);
    it._ai = data;
    if (state.current === it && box.isConnected) show(data);
  } catch (e) {
    if (state.current !== it || !box.isConnected) return;
    box.classList.remove('loading'); box.classList.add('err');
    box.innerHTML = head() + `<div class="ai-wait">${esc(e.message)}</div>`;
  }
}
async function fetchFulltext(it) {
  if (it._full) return it._full;
  const link = itemLink(it);
  if (!link) throw new Error('kein Originallink vorhanden.');
  const headers = {};
  if (api.isProxy() && state.cfg.auth) headers['X-Reader-Auth'] = 'GoogleLogin auth=' + state.cfg.auth;
  let res;
  // Mit Benutzerverwaltung braucht der eigene Server die Anmeldung (Cookie) – sonst antwortet er mit 401
  if (state.serverMode) headers['X-Requested-With'] = 'FreshReader';
  try { res = await fetch(fulltextEndpoint(link), { headers, cache: 'no-store', credentials: state.serverMode ? 'same-origin' : 'omit' }); }
  catch { throw new Error('Server nicht erreichbar.'); }
  if (res.headers.get('X-Reader-Error') === 'session') throw new Error('Anmeldung abgelaufen – bitte neu anmelden.');
  if (res.status === 404 && !api.isProxy()) throw new Error('benötigt den FreshReader-Server (server.js bzw. Docker).');
  if (!res.ok) throw new Error(`Originalseite lieferte HTTP ${res.status}.`);
  const buf = await res.arrayBuffer();
  const finalUrl = res.headers.get('X-Final-Url') || link;
  const html = decodeBytes(buf, res.headers.get('X-Content-Type'));
  const content = extractArticle(html, finalUrl);
  if (!content) throw new Error('kein Artikeltext erkannt (evtl. Paywall oder Login nötig).');
  it._full = { html: sanitize(content, finalUrl), url: finalUrl };
  return it._full;
}
// Einfache „Readability“-Heuristik: findet den Container mit dem meisten Fließtext
function extractArticle(html, url) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  if (!doc.body) return '';
  let ld = '';
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    const walk = (o) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (typeof o.articleBody === 'string' && o.articleBody.length > ld.length) ld = o.articleBody;
      Object.values(o).forEach((v) => { if (v && typeof v === 'object') walk(v); });
    };
    try { walk(JSON.parse(s.textContent)); } catch { /* ignore */ }
  });
  doc.querySelectorAll('img').forEach((img) => {
    const ds = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original')
      || ((img.getAttribute('data-srcset') || '').trim().split(/\s+/)[0]);
    const src = img.getAttribute('src') || '';
    if (ds && (!src || src.startsWith('data:'))) img.setAttribute('src', ds);
  });
  doc.querySelectorAll('script,style,noscript,nav,header,footer,aside,form,button,svg,dialog,template,link,meta').forEach((n) => n.remove());
  const junk = /comment|disqus|footer|sidebar|related|share|sharing|social|advert|\bads?\b|ad-slot|promo|newsletter|cookie|consent|banner|paywall|subscribe|breadcrumb|teaser|recommend|outbrain|taboola|popup|modal|widget|author-?box|toolbar|pagination/i;
  const keep = /article|content|body|post|entry|main|story|text/i;
  [...doc.body.querySelectorAll('*')].forEach((el) => {
    if (!el.isConnected || ['MAIN', 'ARTICLE'].includes(el.tagName)) return;
    const sig = (el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '') + ' ' + (el.getAttribute('role') || '');
    if (sig.trim() && junk.test(sig) && !keep.test(sig)) el.remove();
  });
  const scores = new Map();
  doc.body.querySelectorAll('p, pre').forEach((p) => {
    const t = p.textContent.trim();
    if (t.length < 40) return;
    const s = 1 + (t.match(/,/g) || []).length + Math.min(3, Math.floor(t.length / 100));
    let el = p.parentElement; let f = 1;
    for (let i = 0; i < 3 && el && el !== doc.documentElement; i++, el = el.parentElement, f /= 2) scores.set(el, (scores.get(el) || 0) + s * f);
  });
  let best = null; let bestScore = 0;
  scores.forEach((s, el) => {
    const tl = el.textContent.length || 1;
    const linkLen = [...el.querySelectorAll('a')].reduce((n, a) => n + a.textContent.length, 0);
    const adj = s * (1 - Math.min(0.9, linkLen / tl));
    if (adj > bestScore) { bestScore = adj; best = el; }
  });
  if (!best) best = [...doc.querySelectorAll('article')].sort((a, b) => b.textContent.length - a.textContent.length)[0] || null;
  const textLen = best ? best.textContent.trim().length : 0;
  if (ld.length > 400 && ld.length > textLen * 1.3) {
    return ld.split(/\n+/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');
  }
  if (textLen < 200) return '';
  return best.innerHTML;
}

/* ---------------- Labels ---------------- */
let labelPop = null;
function closeLabelPop() { if (labelPop) { labelPop.remove(); labelPop = null; } }
function openLabelPop(anchor, it = state.current) {
  closeLabelPop(); closeCtx();
  if (!it || !anchor) return;
  labelPop = document.createElement('div');
  labelPop.className = 'pop'; labelPop.id = 'label-pop';
  labelPop.innerHTML = `<input type="text" placeholder="Label suchen oder neues anlegen …" spellcheck="false"><div class="pop-list"></div>
    <div class="pop-foot">Neues Label: Namen eintippen und <kbd>Enter</kbd></div>`;
  document.body.appendChild(labelPop);
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor;
  const w = 280;
  if (r.top > window.innerHeight / 2) { // Leiste unten (App): nach oben aufklappen
    labelPop.style.bottom = (window.innerHeight - r.top + 6) + 'px';
    labelPop.style.maxHeight = Math.max(200, r.top - 16) + 'px';
  } else labelPop.style.top = (r.bottom + 6) + 'px';
  labelPop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px';
  const input = $('input', labelPop);
  const draw = () => {
    if (!labelPop) return;
    const q = input.value.trim();
    const ql = q.toLowerCase();
    const list = state.labels.filter((l) => !ql || l.name.toLowerCase().includes(ql));
    const exact = state.labels.some((l) => l.name.toLowerCase() === ql);
    let html = list.map((l) => `<label class="pop-item"><input type="checkbox" data-label="${esc(l.id)}" ${has(it, l.id) ? 'checked' : ''}><span>${esc(l.name)}</span></label>`).join('');
    if (q && !exact) html += `<button class="pop-new" data-new="${esc(q)}">${I.plus}„${esc(q)}“ anlegen</button>`;
    if (!html) html = '<div class="pop-empty">Noch keine Labels – Namen eingeben und Enter drücken.</div>';
    $('.pop-list', labelPop).innerHTML = html;
  };
  draw();
  input.focus();
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { closeLabelPop(); return; }
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    const q = input.value.trim(); if (!q) return;
    const ex = state.labels.find((l) => l.name.toLowerCase() === q.toLowerCase());
    setLabel(it, ex ? ex.id : 'user/-/label/' + q, ex ? !has(it, ex.id) : true);
    input.value = ''; draw();
  });
  labelPop.addEventListener('change', (ev) => {
    const cb = ev.target.closest('[data-label]');
    if (cb) setLabel(it, cb.dataset.label, cb.checked);
  });
  labelPop.addEventListener('click', (ev) => {
    const nb = ev.target.closest('[data-new]');
    if (nb) { setLabel(it, 'user/-/label/' + nb.dataset.new.replace(/\//g, '-'), true); input.value = ''; draw(); input.focus(); }
  });
  labelPop._redraw = draw;
  labelPop._item = it;
  // Mit FreshRSS abgleichen (dort neu angelegte/gelöschte Labels übernehmen)
  api.call('/reader/api/0/tag/list', { params: { output: 'json' } })
    .then((tags) => { applyTagList(tags); if (labelPop) draw(); renderSidebar(); })
    .catch(() => { /* Liste aus dem Cache reicht */ });
}
function cleanLabelName(n) { return (n || '').replace(/\//g, '-').replace(/\s+/g, ' ').trim(); }
function createLabel() {
  const name = cleanLabelName(prompt('Name des neuen Labels:'));
  if (!name) return;
  const id = 'user/-/label/' + name;
  if (state.labels.some((l) => l.name.toLowerCase() === name.toLowerCase())) { toast(`Label „${name}“ gibt es schon`, true); return; }
  state.prefs.pendingLabels = [...(state.prefs.pendingLabels || []), id];
  savePrefs();
  state.labels.push({ id, name, unread: 0, pending: true });
  state.labels.sort((a, b) => byName(a.name, b.name));
  state.labelIds.add(id);
  renderSidebar();
  toast(`Label „${name}“ angelegt – über das Label-Symbol am Artikel zuweisen`);
}
function replaceLabelLocally(oldId, newId) {
  state.index.forEach((it) => {
    const i = it.categories.indexOf(oldId);
    if (i >= 0) { if (newId) it.categories[i] = newId; else it.categories.splice(i, 1); }
  });
  const m = state.prefs.viewUnread || {};
  if (Object.prototype.hasOwnProperty.call(m, 'label:' + oldId)) { if (newId) m['label:' + newId] = m['label:' + oldId]; delete m['label:' + oldId]; }
  state.prefs.pendingLabels = (state.prefs.pendingLabels || []).filter((x) => x !== oldId);
  savePrefs();
}
async function renameLabel(id) {
  const l = state.labels.find((x) => x.id === id); if (!l) return;
  const name = cleanLabelName(prompt('Neuer Name für das Label:', l.name));
  if (!name || name === l.name) return;
  if (state.labels.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) { toast(`Label „${name}“ gibt es schon`, true); return; }
  const newId = 'user/-/label/' + name;
  try {
    if (!l.pending) await api.call('/reader/api/0/rename-tag', { form: { s: id, dest: newId, T: await api.token() }, as: 'text' });
    replaceLabelLocally(id, newId);
    if (l.pending) state.prefs.pendingLabels = [...(state.prefs.pendingLabels || []), newId];
    l.id = newId; l.name = name;
    state.labels.sort((a, b) => byName(a.name, b.name));
    state.labelIds = new Set(state.labels.map((x) => x.id));
    savePrefs();
    if (state.view && state.view.kind === 'label' && state.view.stream === id) { state.view.stream = newId; state.view.title = name; store.set('view', { kind: 'label', id: newId, area: state.area }); renderListHead(); }
    renderSidebar(); renderReaderLabels(); renderReaderBar(); rerenderList();
    toast(`Label umbenannt in „${name}“`);
  } catch (e) { handleErr(e); }
}
async function deleteLabel(id) {
  const l = state.labels.find((x) => x.id === id); if (!l) return;
  if (!confirm(`Label „${l.name}“ löschen?\nDie Artikel selbst bleiben erhalten, nur das Label wird entfernt.`)) return;
  try {
    if (!l.pending) await api.call('/reader/api/0/disable-tag', { form: { s: id, T: await api.token() }, as: 'text' });
    replaceLabelLocally(id, null);
    state.labels = state.labels.filter((x) => x.id !== id);
    state.labelIds.delete(id);
    toast(`Label „${l.name}“ gelöscht`);
    if (state.view && state.view.kind === 'label' && state.view.stream === id) selectView('unread');
    else { renderSidebar(); renderReaderLabels(); renderReaderBar(); rerenderList(); }
  } catch (e) { handleErr(e); }
}
async function setLabel(it, lid, on) {
  if (has(it, lid) === on) return;
  if (on && !state.labelIds.has(lid)) {
    state.labels.push({ id: lid, name: labelName(lid), unread: 0 });
    state.labels.sort((a, b) => byName(a.name, b.name));
    state.labelIds.add(lid);
  }
  const apply = (o) => {
    setTag(it, lid, o);
    if (state.labelTotal) state.labelTotal.set(lid, Math.max(0, (state.labelTotal.get(lid) || 0) + (o ? 1 : -1)));
    if (!has(it, S.READ)) state.unread.set(lid, Math.max(0, (state.unread.get(lid) || 0) + (o ? 1 : -1)));
    refreshItemUI(it); renderReaderLabels(); renderSidebar(); syncViewMembership(it);
    if (labelPop && labelPop._redraw) labelPop._redraw();
  };
  apply(on);
  try {
    await api.edit(it.id, on ? lid : null, on ? null : lid);
    const l = state.labels.find((x) => x.id === lid);
    if (on && l && l.pending) { l.pending = false; state.prefs.pendingLabels = (state.prefs.pendingLabels || []).filter((x) => x !== lid); savePrefs(); }
    toast(on ? `Label „${labelName(lid)}“ gesetzt` : `Label „${labelName(lid)}“ entfernt`);
  }
  catch (e) { apply(!on); handleErr(e); }
}

/* ---------------- Rechtsklick-Menüs ---------------- */
let ctxMenu = null;
function closeCtx() { if (ctxMenu) { ctxMenu.remove(); ctxMenu = null; } }
function showMenu(x, y, entries) {
  closeCtx(); closeLabelPop();
  ctxMenu = document.createElement('div');
  ctxMenu.className = 'ctx';
  ctxMenu.innerHTML = entries.filter(Boolean).map((e, i) => {
    if (e === '-') return '<div class="ctx-sep"></div>';
    if (e.head) return `<div class="ctx-head">${esc(e.head)}</div>`;
    return `<button class="ctx-item" data-i="${i}" ${e.disabled ? 'disabled' : ''}>${e.icon || '<svg></svg>'}<span>${esc(e.label)}</span>${e.key ? `<kbd>${esc(e.key)}</kbd>` : ''}</button>`;
  }).join('');
  const list = entries.filter(Boolean);
  document.body.appendChild(ctxMenu);
  const w = ctxMenu.offsetWidth; const h = ctxMenu.offsetHeight;
  ctxMenu.style.left = Math.max(6, Math.min(x, window.innerWidth - w - 6)) + 'px';
  ctxMenu.style.top = Math.max(6, Math.min(y, window.innerHeight - h - 6)) + 'px';
  ctxMenu.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const b = ev.target.closest('[data-i]');
    if (!b || b.disabled) return;
    const e = list[+b.dataset.i];
    const rect = b.getBoundingClientRect();
    closeCtx();
    e.run(rect);
  });
  ctxMenu.addEventListener('contextmenu', (ev) => ev.preventDefault());
}
function itemMenu(it, inList) {
  const fi = feedInfo(it);
  const link = itemLink(it);
  const unread = !has(it, S.READ);
  const starred = has(it, S.STAR);
  const full = isFulltextFeed(fi.id);
  const title = decodeText(it.title) || '(ohne Titel)';
  const seq = state.ordered || state.items;
  const idx = seq.indexOf(it);
  return [
    { head: title.length > 70 ? title.slice(0, 68) + ' …' : title },
    { icon: unread ? I.check : I.dot, label: unread ? 'Als gelesen markieren' : 'Als ungelesen markieren', key: 'm', run: () => setRead(it, unread) },
    { icon: I.star, label: starred ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen', key: 's', run: () => setStar(it, !starred) },
    { icon: I.tag, label: 'Labels …', key: 't', run: (rect) => openLabelPop(rect, it) },
    { icon: I.fulltext, label: full ? `Volltext für „${fi.title}“ ausschalten` : `Volltext für „${fi.title}“ einschalten`, key: 'f', run: () => toggleFulltextFeed(fi.id, fi.title) },
    '-',
    { icon: I.copy, label: 'Link kopieren', key: 'c', disabled: !link, run: () => copyLink(link) },
    ...(isTouch() ? [
      { icon: I.ext, label: 'Originalquelle öffnen', key: 'v', disabled: !link, run: () => openItemOriginal(it, 'fg') },
      canShare() ? { icon: I.share, label: 'Teilen …', disabled: !link, run: () => shareLink(link, title) } : null,
    ] : []),
    ...(isTouch() ? [] : Object.entries(OPEN_MODES)).map(([m, d]) => ({ icon: d.icon(), label: `Originalquelle ${d.phrase} öffnen`,
      key: (state.prefs.openMode || 'bg') === m ? 'v' : '', disabled: !link, run: () => openItemOriginal(it, m) })),
    inList && idx >= 0 ? '-' : null,
    inList && idx >= 0 ? { icon: I.checks, label: 'Alle darüber als gelesen markieren', disabled: idx === 0, run: () => markManyRead(seq.slice(0, idx)) } : null,
    inList && idx >= 0 ? { icon: I.checks, label: 'Alle darunter als gelesen markieren', disabled: idx === seq.length - 1, run: () => markManyRead(seq.slice(idx + 1)) } : null,
    inList && idx >= 0 ? { icon: I.checks, label: 'Alle in dieser Liste als gelesen markieren', run: () => markManyRead(seq) } : null,
  ];
}
function streamMenu(kind, id) {
  let stream = id; let title = viewTitle(kind, id);
  if (kind === 'all' || kind === 'unread') { stream = S.ALL; title = kind === 'all' ? 'Alle Feeds' : 'Ungelesen'; }
  if (kind === 'starred') { stream = S.STAR; title = 'Favoriten'; }
  const canMark = stream && stream !== NONE;
  const entries = [
    { head: title },
    { icon: I.checks, label: 'Alle als gelesen markieren', disabled: !canMark, run: () => markAllRead(stream, title) },
    { icon: I.eye, label: 'Öffnen', run: () => selectView(kind, id) },
  ];
  if (FILTER_KINDS.includes(kind) && id && id !== NONE) {
    const eff = effectiveUnread(kind, id);
    const saved = savedUnread(kind, id) !== undefined;
    const what = kind === 'folder' ? 'Rubrik (gilt auch für ihre Feeds)' : kind === 'label' ? 'Label' : 'Feed';
    entries.push('-', { head: `Standardansicht für diese ${what}` },
      { icon: eff ? I.check : '<svg></svg>', label: 'Nur ungelesene anzeigen', run: () => setViewUnread(kind, id, true) },
      { icon: !eff ? I.check : '<svg></svg>', label: 'Alle anzeigen', run: () => setViewUnread(kind, id, false) });
    if (saved) entries.push({ icon: I.refresh, label: 'Auf Standard zurücksetzen', run: () => setViewUnread(kind, id, null) });
  }
  if (kind === 'label' && state.labelIds.has(id)) {
    entries.push('-',
      { icon: I.plus, label: 'Neues Label anlegen …', run: () => createLabel() },
      { icon: I.tag, label: 'Umbenennen …', run: () => renameLabel(id) },
      { icon: I.trash, label: 'Löschen …', run: () => deleteLabel(id) });
  }
  if (kind === 'feed') {
    const sub = state.subById.get(id);
    const full = isFulltextFeed(id);
    entries.push('-',
      { icon: I.fulltext, label: full ? 'Volltext für diesen Feed ausschalten' : 'Volltext für diesen Feed einschalten', run: () => toggleFulltextFeed(id, title) });
    const site = safeUrl(sub && sub.htmlUrl);
    const feedUrl = safeUrl(sub && sub.url);
    entries.push({ icon: I.ext, label: 'Website im Hintergrund öffnen', disabled: !site, run: () => openInBackground(site) });
    entries.push({ icon: I.copy, label: 'Feed-Adresse kopieren', disabled: !feedUrl, run: () => copyLink(feedUrl) });
  }
  return entries;
}
function onContextMenu(ev) {
  if (ev.shiftKey) { closeCtx(); return; } // Umschalt + Rechtsklick → normales Browser-Menü
  const t = ev.target;
  if ($('#app').classList.contains('hidden') || t.closest('input, textarea, select, dialog, #label-pop, .ctx')) return;
  if (t.closest('#list a[href], #board a[href]')) { closeCtx(); return; } // Links: Browser-Menü (Android: „In neuem Tab öffnen“)
  const row = t.closest('#list .row, #board .bcard');
  if (row) {
    const it = state.index.get(row.dataset.item);
    if (!it) return;
    ev.preventDefault();
    showMenu(ev.clientX, ev.clientY, itemMenu(it, !!row.closest('#list')));
    return;
  }
  const bh = t.closest('#board [data-board-open]');
  if (bh) { ev.preventDefault(); showMenu(ev.clientX, ev.clientY, streamMenu(bh.dataset.boardOpen, bh.dataset.id)); return; }
  if (t.closest('#reader')) {
    if (!state.current) return;
    const sel = String(window.getSelection() || '').trim();
    // Auf Links/Bildern im Artikel oder bei markiertem Text bleibt das Browser-Menü
    if (sel || t.closest('.r-content a, .r-content img, .r-content video, .r-content iframe, .reader-article h1 a')) { closeCtx(); return; }
    ev.preventDefault();
    showMenu(ev.clientX, ev.clientY, itemMenu(state.current, false));
    return;
  }
  const gh = t.closest('#list [data-ctx-kind]');
  if (gh) {
    ev.preventDefault();
    const entries = streamMenu(gh.dataset.ctxKind, gh.dataset.ctxId);
    entries.push('-',
      { icon: I.chev, label: 'Alle Feeds einklappen', run: () => collapseAll(true) },
      { icon: I.chev, label: 'Alle ausklappen', run: () => collapseAll(false) });
    showMenu(ev.clientX, ev.clientY, entries);
    return;
  }
  const sv = t.closest('#sidebar [data-view], #list [data-view]');
  if (sv) {
    ev.preventDefault();
    showMenu(ev.clientX, ev.clientY, streamMenu(sv.dataset.view, sv.dataset.id));
  }
}
async function markManyRead(list, silent = false) {
  const items = list.filter((x) => !has(x, S.READ));
  if (!items.length) { if (!silent) toast('Nichts zu markieren'); return; }
  const apply = (read) => {
    items.forEach((x) => { setTag(x, S.READ, read); adjustUnread(x, read ? -1 : 1); refreshItemUI(x); });
    renderSidebar(); renderListHead();
  };
  apply(true);
  try {
    for (let i = 0; i < items.length; i += 200) await api.edit(items.slice(i, i + 200).map((x) => x.id), S.READ, null);
    if (!silent) toast(`${items.length} Artikel als gelesen markiert`);
  } catch (e) { apply(false); handleErr(e); }
}
function itemInStream(it, stream) {
  if (stream === S.ALL) return true;
  const fid = it.origin && it.origin.streamId;
  if (fid === stream || has(it, stream)) return true;
  const sub = state.subById.get(fid);
  return !!(sub && (sub.categories || []).some((c) => c.id === stream));
}

/* ---------------- Gelesen beim Scrollen ---------------- */
// Ein Artikel gilt als gelesen, sobald er (nach Sichtbarkeit) oben aus der Liste herausgescrollt wurde.
let rowObserver = null;
const rowPos = new WeakMap(); // Element → 'visible' | 'below' | 'above'
const scrollQueue = new Set();
let scrollFlushTimer = null;
// Leerraum unter der Liste = genau die sichtbare Listenhöhe, damit auch der letzte Artikel ganz nach oben
// herausgescrollt werden kann (Kopfbereich ist je nach Gerät/Modus unterschiedlich hoch)
function updateListPad() {
  const l = $('#list'); if (!l || !l.clientHeight) return;
  const v = (l.clientHeight + 4) + 'px';
  if (l.style.getPropertyValue('--pad-h') !== v) l.style.setProperty('--pad-h', v);
}
if ('ResizeObserver' in window && $('#list')) new ResizeObserver(updateListPad).observe($('#list')); // Script steht am Ende der Seite
window.addEventListener('resize', updateListPad);
function scrollPad(list) {
  if (!list.classList.contains('scroll-pad')) return 0;
  return parseFloat(getComputedStyle(list, '::after').height) || 0;
}
function observeRows() {
  if (!('IntersectionObserver' in window)) return;
  if (!rowObserver) {
    rowObserver = new IntersectionObserver((entries) => {
      const listEl = $('#list');
      // Liste ausgeblendet (Übersicht, Dialog o. Ä.) → nichts markieren
      if (!listEl.offsetParent || listEl.clientHeight === 0 || (state.view && state.view.board)) return;
      for (const e of entries) {
        const root = e.rootBounds;
        if (!root || root.height === 0 || e.boundingClientRect.height === 0) continue;
        const pos = e.isIntersecting ? 'visible' : (root && e.boundingClientRect.bottom <= root.top ? 'above' : 'below');
        const prev = rowPos.get(e.target);
        rowPos.set(e.target, pos);
        if (pos === 'above' && (prev === 'visible' || prev === 'below') && state.prefs.markOnScroll) {
          const it = state.index.get(e.target.dataset.item);
          if (it && !has(it, S.READ)) queueScrollRead(it);
        }
      }
    }, { root: $('#list'), threshold: 0 });
  }
  rowObserver.disconnect();
  $$('#list .row').forEach((el) => rowObserver.observe(el));
}
/* Übersicht: „Gelesen beim Scrollen“ pro Spalte – Karten, die oben aus der Spalte geschoben werden */
let boardObservers = [];
function observeBoard() {
  boardObservers.forEach((o) => o.disconnect()); boardObservers = [];
  const box = $('#board-cols'); if (!box) return;
  box.classList.toggle('scroll-pad', !!state.prefs.markOnScroll);
  if (!state.prefs.markOnScroll || !('IntersectionObserver' in window)) return;
  $$('.bcol-body', box).forEach((body) => {
    const pos = new WeakMap();
    const o = new IntersectionObserver((entries) => {
      if (!state.view || !state.view.board || !body.offsetParent || !state.prefs.markOnScroll) return;
      for (const e of entries) {
        const root = e.rootBounds;
        if (!root || root.height === 0 || e.boundingClientRect.height === 0) continue;
        const p = e.isIntersecting ? 'visible' : (e.boundingClientRect.bottom <= root.top ? 'above' : 'below');
        const prev = pos.get(e.target); pos.set(e.target, p);
        if (p === 'above' && (prev === 'visible' || prev === 'below')) {
          const it = state.index.get(e.target.dataset.item);
          if (it && !has(it, S.READ)) queueScrollRead(it);
        }
      }
    }, { root: body, threshold: 0 });
    $$('.bcard', body).forEach((c) => o.observe(c));
    boardObservers.push(o);
  });
}
function queueScrollRead(it) {
  scrollQueue.add(it);
  clearTimeout(scrollFlushTimer);
  scrollFlushTimer = setTimeout(() => {
    const list = [...scrollQueue]; scrollQueue.clear();
    markManyRead(list, true);
  }, 500);
}

/* ---------------- Wischgesten ---------------- */
const SWIPE_ACTIONS = {
  none: { label: 'Keine Aktion' },
  star: { label: 'Favorit umschalten', icon: () => I.star, text: (it) => (has(it, S.STAR) ? 'Favorit entfernen' : 'Favorit') },
  read: { label: 'Gelesen/Ungelesen umschalten', icon: () => I.check, text: (it) => (has(it, S.READ) ? 'Ungelesen' : 'Gelesen') },
  open: { label: 'Originalquelle öffnen (Standard aus Einstellungen)', icon: () => I.ext, text: () => 'Original öffnen' },
  bg: { label: 'Originalquelle im Hintergrund-Tab', icon: () => I.ext, text: () => 'Hintergrund-Tab' },
  fg: { label: 'Originalquelle im Vordergrund-Tab', icon: () => I.tabfg, text: () => 'Vordergrund-Tab' },
  win: { label: 'Originalquelle in neuem Fenster', icon: () => I.win, text: () => 'Neues Fenster' },
  copy: { label: 'Link kopieren', icon: () => I.copy, text: () => 'Link kopieren' },
  labels: { label: 'Labels öffnen', icon: () => I.tag, text: () => 'Labels' },
  fulltext: { label: 'Volltext für den Feed umschalten', icon: () => I.fulltext, text: () => 'Volltext' },
};
function runSwipeAction(action, it, rowEl) {
  switch (action) {
    case 'star': setStar(it, !has(it, S.STAR)); break;
    case 'read': setRead(it, !has(it, S.READ)); break;
    case 'open': case 'bg': case 'fg': case 'win':
      openItemOriginal(it, action === 'open' ? null : action);
      break;
    case 'copy': copyLink(itemLink(it)); break;
    case 'labels': openLabelPop($('.lbl-btn', rowEl) || rowEl, it); break;
    case 'fulltext': toggleFulltext(it); break;
    default: break;
  }
}
let swipe = null;
let suppressClickUntil = 0;
// Belegung je Ort: Artikelliste, Übersicht „Rubriken“, Übersicht „Feeds“ (leer = wie Artikelliste)
function swipeActionFor(el, dx) {
  const p = state.prefs;
  const left = dx < 0;
  let a = left ? p.swipeLeft : p.swipeRight;
  if (el.closest('#board')) {
    const lay = boardLayout();
    const v = lay === 'feed' ? (left ? p.swipeFeedLeft : p.swipeFeedRight) : (left ? p.swipeCatLeft : p.swipeCatRight);
    if (v) a = v;
  }
  return a || 'none';
}
/* Übersicht am Desktop: mit gedrückter linker Maustaste auf freier Fläche seitlich ziehen = waagrecht blättern.
   Auf Kacheln, Spaltenköpfen und Knöpfen bleibt alles wie gewohnt (Klicken, Scrollen, Wischaktionen). */
function bindBoardDrag() {
  const board = $('#board'); if (!board) return;
  let suppressClick = false;
  board.addEventListener('click', (ev) => { if (suppressClick) { suppressClick = false; ev.preventDefault(); ev.stopPropagation(); } }, true);
  board.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType !== 'mouse' || ev.button !== 0 || !(ev.target instanceof Element)) return;
    const cols = ev.target.closest('.board-cols'); if (!cols) return;
    if (ev.target.closest('.bcard, .bcol-head, .bcol-resize, .resizer, button, a, input, select, textarea, label')) return;
    if (cols.scrollWidth <= cols.clientWidth) return; // nichts zu blättern
    const startX = ev.clientX; const startLeft = cols.scrollLeft; let moved = false;
    const move = (e) => {
      const dx = e.clientX - startX;
      if (!moved) { if (Math.abs(dx) < 5) return; moved = true; cols.classList.add('dragging'); }
      cols.scrollLeft = startLeft - dx;
      e.preventDefault();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (moved) { cols.classList.remove('dragging'); suppressClick = true; setTimeout(() => { suppressClick = false; }, 0); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    ev.preventDefault(); // keine Textauswahl beim Ziehen
  });
}
function bindSwipe() {
  const reset = (row) => {
    row.classList.remove('swiping', 'armed');
    row.style.removeProperty('--dx');
    const ind = $('.swipe-ind', row); if (ind) ind.remove();
  };
  const attach = (container) => {
    container.addEventListener('pointerdown', (ev) => {
      if (!state.prefs.swipe || swipe) return;
      if (ev.pointerType === 'mouse' && (ev.button !== 0 || !state.prefs.swipeMouse)) return;
      const row = ev.target.closest('.row, .bcard');
      // Übersicht (Kacheln) auf Touch: seitliches Wischen blättert durch die Spalten
      if (row && ev.pointerType === 'touch' && row.closest('#board')) return;
      if (!row || ev.target.closest('button, a')) return;
      swipe = { row, id: ev.pointerId, x: ev.clientX, y: ev.clientY, dx: 0, active: false, hist: [{ x: ev.clientX, t: ev.timeStamp }] };
    });
    container.addEventListener('pointermove', (ev) => {
      if (!swipe || ev.pointerId !== swipe.id) return;
      const dx = ev.clientX - swipe.x; const dy = ev.clientY - swipe.y;
      swipe.hist.push({ x: ev.clientX, t: ev.timeStamp }); if (swipe.hist.length > 6) swipe.hist.shift();
      if (!swipe.active) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { swipe = null; return; } // vertikal → normales Scrollen
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
        swipe.active = true;
        try { swipe.row.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
        swipe.row.classList.add('swiping');
        swipe.row.insertAdjacentHTML('afterbegin', '<div class="swipe-ind"></div>');
      }
      const it = state.index.get(swipe.row.dataset.item);
      const action = swipeActionFor(swipe.row, dx);
      const width = swipe.row.offsetWidth;
      const threshold = swipeThreshold(width);
      const limited = action === 'none' ? Math.sign(dx) * Math.min(Math.abs(dx), 30) : Math.sign(dx) * Math.min(Math.abs(dx), width * 0.65);
      swipe.dx = dx;
      swipe.row.style.setProperty('--dx', limited + 'px');
      const armed = action !== 'none' && Math.abs(dx) >= threshold;
      swipe.row.classList.toggle('armed', armed);
      const ind = $('.swipe-ind', swipe.row);
      const def = SWIPE_ACTIONS[action] || SWIPE_ACTIONS.none;
      if (ind && it) {
        ind.className = 'swipe-ind ' + (dx < 0 ? 'right' : 'left') + ' act-' + action;
        ind.style.width = Math.abs(limited) + 'px';
        ind.innerHTML = action === 'none' ? '' : `${def.icon()}<span>${esc(def.text(it))}</span>`;
      }
      ev.preventDefault();
    });
    const end = (ev) => {
      if (!swipe || ev.pointerId !== swipe.id) return;
      const s = swipe; swipe = null;
      if (!s.active) return;
      suppressClickUntil = Date.now() + 400;
      const it = state.index.get(s.row.dataset.item);
      const action = swipeActionFor(s.row, s.dx);
      // ausgelöst: weit genug gezogen ODER kurz und schnell „geschnippt“
      const armed = action !== 'none' && (Math.abs(s.dx) >= swipeThreshold(s.row.offsetWidth) || isFlick(s.hist, s.dx, ev.timeStamp));
      s.row.classList.add('swipe-back');
      s.row.style.setProperty('--dx', '0px');
      setTimeout(() => { s.row.classList.remove('swipe-back'); reset(s.row); }, 180);
      if (armed && it && ev.type === 'pointerup') runSwipeAction(action, it, s.row);
    };
    container.addEventListener('pointerup', end);
    container.addEventListener('pointercancel', end);
    container.addEventListener('dragstart', (ev) => { if (state.prefs.swipe && ev.target.closest('.row, .bcard')) ev.preventDefault(); });
  };
  attach($('#list'));
  attach($('#board'));
  // Klick direkt nach einer Wischgeste nicht als „Artikel öffnen“ werten
  document.addEventListener('click', (ev) => {
    if (Date.now() < suppressClickUntil && ev.target.closest('#list, #board')) { ev.stopPropagation(); ev.preventDefault(); }
  }, true);
}
/* Wischgesten: Mindestweg und „Schnippen“ (kurzer, schneller Wisch) */
function swipeThreshold(width) { return Math.max(60, Math.min(100, width * 0.22)); }
function isFlick(hist, dx, now) {
  if (Math.abs(dx) < 35 || !hist || hist.length < 2) return false;
  const last = hist[hist.length - 1];
  let first = hist[0];
  for (const h of hist) if (last.t - h.t <= 120) { first = h; break; } // Tempo der letzten ~120 ms
  const dt = Math.max(1, last.t - first.t);
  const v = (last.x - first.x) / dt; // px pro ms
  return now - last.t < 120 && Math.abs(v) > 0.45 && Math.sign(v) === Math.sign(dx);
}
function applySwipePrefs() {
  ['#list', '#board'].forEach((sel) => {
    const el = $(sel);
    el.classList.toggle('swipe-on', !!state.prefs.swipe);
    el.classList.toggle('swipe-mouse', !!(state.prefs.swipe && state.prefs.swipeMouse));
  });
}

/* ---------------- Originalquelle öffnen (3 Varianten) ---------------- */
const OPEN_MODES = {
  bg: { label: 'Hintergrund-Tab', phrase: 'im Hintergrund-Tab', short: 'Hintergrund', icon: () => I.ext },
  fg: { label: 'Vordergrund-Tab', phrase: 'im Vordergrund-Tab', short: 'Vordergrund', icon: () => I.tabfg },
  win: { label: 'Neues Fenster', phrase: 'in neuem Fenster', short: 'Fenster', icon: () => I.win },
};
function origTitle() {
  const d = OPEN_MODES[state.prefs.openMode] || OPEN_MODES.bg;
  return `Originalquelle ${d.phrase} öffnen (Standard aus den Einstellungen; Rechtsklick auf den Artikel: alle Varianten)`;
}
function originalMenu(it) {
  const link = itemLink(it);
  const def = state.prefs.openMode || 'bg';
  return [
    { head: 'Originalquelle öffnen' },
    ...Object.entries(OPEN_MODES).map(([m, d]) => ({ icon: d.icon(), label: d.label + (m === def ? ' (Standard)' : ''), key: m === def ? 'v' : '',
      run: () => openItemOriginal(it, m) })),
    '-',
    { icon: I.copy, label: 'Link kopieren', key: 'c', run: () => copyLink(link) },
  ];
}
// Originalquelle eines Artikels öffnen und – je nach Einstellung – als gelesen markieren
function openItemOriginal(it, mode) {
  const link = it && itemLink(it);
  if (!link) return;
  openOriginal(link, mode, decodeText(it.title));
  if (state.prefs.markOnOriginal && !has(it, S.READ)) setRead(it, true);
}
// Touch-Geräte (Smartphone/Tablet): Browser erlauben dort keine Hintergrund-Tabs oder Popup-Fenster
const isTouch = () => touchDevice();
const canShare = () => IN_APP || !!(navigator.share && window.isSecureContext);
function shareLink(url, title) {
  if (IN_APP) { if (url) appCall('share', { url, title: title || '' }); return; }
  if (canShare()) navigator.share({ url, title: title || undefined }).catch(() => {});
  else copyLink(url);
}
function openOriginal(url, mode, title) {
  if (!url) return;
  mode = mode || state.prefs.openMode || 'bg';
  // In der Android-App: Standardbrowser des Geräts (normaler Tab mit Add-ons), Teilen oder Kopieren
  if (IN_DESKTOP) { appCall('open', { url }); return; } // Windows-App: Standardbrowser
  if (IN_APP) {
    if (state.prefs.appOpen === 'inapp' && APP_VER >= 2) appCall('view', { url });
    else appCall('open', { url });
    return;
  }
  if (isTouch() && mode !== 'fg') {
    const m = state.prefs.mobileOpen || 'tab';
    if (m === 'share') { shareLink(url, title); return; }
    if (m === 'copy') { copyLink(url); return; }
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  if (mode === 'fg') window.open(url, '_blank', 'noopener,noreferrer');
  else if (mode === 'win') {
    const w = Math.min(1280, (screen.availWidth || 1400) - 80);
    const h = Math.min(960, (screen.availHeight || 1000) - 80);
    window.open(url, '_blank', `noopener,noreferrer,popup,width=${w},height=${h}`);
  } else openInBackground(url);
}

/* ---------------- Rubriken-Übersicht (Board) ---------------- */
const BOARD_KINDS = ['all', 'unread', 'starred'];
function rootKind() { return state.area === 'fav' ? 'starred' : (state.lastRoot || 'unread'); }
const BOARD_LAYOUTS = {
  cat: { label: 'Rubriken', key: '1', icon: () => I.columns, title: 'Übersicht: eine Spalte pro Rubrik, Feeds darin gruppiert (Taste 1)' },
  feed: { label: 'Feeds', key: '2', icon: () => I.feedcols, title: 'Übersicht: eine Spalte pro Feed, nebeneinander (Taste 2)' },
};
// Desktop und Smartphone/Tablet haben getrennte Übersicht-Einstellungen:
// Desktop: standardmäßig an, Darstellung „Feeds“ (2) · Mobil: standardmäßig aus (einschaltbar)
const isMobileDevice = () => touchDevice() || isNarrow();
function boardPrefs() {
  const p = state.prefs;
  if (isMobileDevice()) { if (!p.boardMobile) p.boardMobile = {}; return p.boardMobile; }
  if (!p.boardDesktopInit) { p.board = { all: true, unread: true, starred: true }; p.boardLayout = 'feed'; p.boardDesktopInit = true; savePrefs(); }
  if (!p.board) p.board = {};
  return p.board;
}
function boardLayout() {
  if (isMobileDevice()) return state.prefs.boardLayoutMobile === 'feed' ? 'feed' : 'cat';
  return state.prefs.boardLayout === 'cat' ? 'cat' : 'feed';
}
function setBoardLayout(l) { if (isMobileDevice()) state.prefs.boardLayoutMobile = l; else state.prefs.boardLayout = l; }
function boardSwitch(on) {
  return `<button class="switch ${on ? 'on' : ''}" data-act="board-toggle" title="${on ? 'Übersicht schließen' : 'Übersicht anzeigen (1 = Rubriken, 2 = Feeds)'}"><span class="sw"><i></i></span>${I.columns}<span>Übersicht</span></button>`;
}
function toggleBoard() {
  const root = rootKind();
  const bp = boardPrefs();
  const on = !(state.view && state.view.board);
  if (on) rememberBoardFocus();
  bp[root] = on;
  savePrefs();
  selectView(root);
}
// Übersicht in einer bestimmten Darstellung öffnen; nochmal gleiche Taste → zurück zur Liste
function showBoard(layout) {
  const root = rootKind();
  const bp = boardPrefs();
  if (state.view && state.view.board && boardLayout() === layout) {
    bp[root] = false; savePrefs(); selectView(root); return;
  }
  if (!(state.view && state.view.board)) rememberBoardFocus();
  setBoardLayout(layout);
  bp[root] = true;
  savePrefs();
  if (state.view && state.view.board && state.view.kind === root) { renderBoard(); updateToolbarBoard(); } else selectView(root);
}
// Spalte merken, zu der nach dem Öffnen der Übersicht gescrollt wird (aktueller Feed / Rubrik)
function rememberBoardFocus() {
  const v = state.view; if (!v) { state.boardFocus = null; return; }
  if (v.kind === 'feed') state.boardFocus = { feed: v.stream, folder: folderOfSub(state.subById.get(v.stream)).id };
  else if (v.kind === 'folder') state.boardFocus = { folder: v.stream };
  else state.boardFocus = null;
}
function updateToolbarBoard() {
  const on = !!(state.view && state.view.board);
  $$('[data-act="board-cat"], [data-act="board-feed"]').forEach((b) => b.classList.toggle('on', on && b.dataset.act === 'board-' + boardLayout()));
}
function boardCard(it, openKind, openId, showFeed = openKind !== 'feed') {
  const fi = feedInfo(it);
  const th = state.prefs.images ? thumb(it) : '';
  return `<article class="bcard ${has(it, S.READ) ? '' : 'unread'}" data-item="${esc(it.id)}" data-open-kind="${openKind}" data-open-id="${esc(openId)}">
    <div class="bmeta"><i class="udot"></i>${!showFeed ? '' : `${avatar(fi.title)}<span class="feed">${esc(fi.title)}</span><span>·</span>`}<time title="${esc(fullDate(itemTime(it)))}">${esc(ago(itemTime(it)))}</time>
      ${itemLink(it) ? `<a class="orig-btn" data-act="row-orig" href="${esc(itemLink(it))}" target="_blank" rel="noopener noreferrer" title="${esc(origTitle())}">${I.ext}</a>` : ''}<button class="bstar ${has(it, S.STAR) ? 'on' : ''}" data-act="board-star" title="Favorit">${I.star}</button></div>
    <div class="bbody"><div class="btitle">${esc(decodeText(it.title) || '(ohne Titel)')}</div>
      ${th ? `<img class="bthumb" src="${esc(th)}" alt="" draggable="false" loading="lazy" referrerpolicy="no-referrer">` : ''}</div>
  </article>`;
}
// Mehrere Anfragen mit begrenzter Parallelität
async function mapLimit(arr, limit, fn) {
  const out = new Array(arr.length); let i = 0;
  const worker = async () => { while (i < arr.length) { const k = i++; out[k] = await fn(arr[k], k); } };
  await Promise.all(Array.from({ length: Math.min(limit, arr.length) }, worker));
  return out;
}
async function renderBoard() {
  const v = state.view; const seq = ++state.seq;
  const el = $('#board');
  const fav = v.area === 'fav';
  const layout = boardLayout();
  updateToolbarBoard();
  el.classList.toggle('board-fav', fav);
  el.innerHTML = `<header class="list-head">
      <button class="tb only-mobile" data-act="menu" title="Menü">${I.list}</button>
      <div class="titles"><h1>${esc(v.title)}</h1><div class="sub" id="board-sub">Übersicht</div></div>
      <div class="head-actions">
        <div class="seg-mini" role="tablist">${Object.entries(BOARD_LAYOUTS).map(([k, d]) =>
          `<button class="${k === layout ? 'on' : ''}" data-act="board-layout" data-layout="${k}" title="${esc(d.title)}">${d.icon()}<span>${d.label}</span><kbd>${d.key}</kbd></button>`).join('')}</div>
        ${boardSwitch(true)}
      </div>
    </header>
    <div class="board-cols" id="board-cols"><div class="loader">Lädt …</div></div>`;
  const unreadOnly = v.kind === 'unread';
  let cols = [];
  try {
    if (layout === 'cat') {
      // Spalte = Rubrik, darin Feeds als Gruppen
      let groups;
      if (fav) groups = groupItems(state.starred);
      else {
        const fl = folders().filter((f) => f.id !== NONE && (!unreadOnly || (state.unread.get(f.id) || 0) > 0));
        const res = await mapLimit(fl, 6, (f) => api.stream(f.id, { n: 80, xt: unreadOnly ? S.READ : null }).then((r) => (r.items || []).map(reg)).catch(() => []));
        if (seq !== state.seq) return;
        groups = groupItems(res.flat());
        // Rubriken ohne geladene Artikel trotzdem zeigen (nur bei „Alle“)
        if (!unreadOnly) fl.forEach((f) => { if (!groups.some((g) => g.id === f.id)) groups.push({ id: f.id, name: f.name, feeds: [] }); });
        groups.sort((a, b) => (a.id === NONE) - (b.id === NONE) || byName(a.name, b.name));
      }
      cols = groups.map((g) => ({
        id: g.id, kind: 'folder', name: g.name, super: '',
        count: fav ? g.feeds.reduce((n, f) => n + f.items.length, 0) : (state.unread.get(g.id) || 0),
        body: g.feeds.map((f) => `<div class="bfeed" data-board-open="feed" data-id="${esc(f.id)}" title="Feed öffnen">${avatar(f.title)}<span>${esc(f.title)}</span>${readBtn(f.id, f.title)}
            <span class="badge ${fav ? 'gold' : ''}">${fav ? f.items.length : (state.unread.get(f.id) || f.items.length)}</span></div>` +
          f.items.map((it) => boardCard(it, 'folder', g.id, false)).join('')).join(''),
        empty: !g.feeds.length,
      }));
    } else {
      // Spalte = Feed („Gaming · GameStar“), von links nach rechts
      let feedsList = [];
      if (fav) {
        groupItems(state.starred).forEach((g) => g.feeds.forEach((f) => feedsList.push({ id: f.id, title: f.title, folderName: g.name, items: f.items })));
      } else {
        const subs = folders().filter((f) => f.id !== NONE).flatMap((f) => f.feeds.map((s) => ({ id: s.id, title: s.title, folderName: f.name })));
        const wanted = subs.filter((s) => !unreadOnly || (state.unread.get(s.id) || 0) > 0);
        const res = await mapLimit(wanted, 6, (s) => api.stream(s.id, { n: 30, xt: unreadOnly ? S.READ : null }).then((r) => (r.items || []).map(reg)).catch(() => []));
        if (seq !== state.seq) return;
        feedsList = wanted.map((s, i) => ({ ...s, items: res[i] })).filter((f) => !unreadOnly || f.items.length);
      }
      cols = feedsList.map((f) => ({
        id: f.id, kind: 'feed', name: f.title, super: f.folderName,
        count: fav ? f.items.length : (state.unread.get(f.id) || 0),
        body: f.items.map((it) => boardCard(it, 'feed', f.id)).join(''),
        empty: !f.items.length,
      }));
    }
  } catch (e) { if (seq === state.seq) handleErr(e); return; }
  if (seq !== state.seq) return;
  const html = cols.map((c) => `<section class="bcol ${layout === 'feed' ? 'bcol-feed' : ''}" data-col-kind="${c.kind}" data-col-id="${esc(c.id)}">
      <div class="bcol-resize" title="Spaltenbreite ziehen (gilt für alle Spalten) · Doppelklick: zurücksetzen"></div>
      <div class="bcol-head" data-board-open="${c.kind}" data-id="${esc(c.id)}" title="${c.kind === 'feed' ? 'Feed' : 'Rubrik'} öffnen">
        ${c.kind === 'feed' ? avatar(c.name, 'lg') : ''}
        <span class="bcol-titles">${c.super ? `<span class="bcol-super">${esc(c.super)}</span>` : ''}<span class="bcol-title ${c.kind === 'feed' ? 'is-feed' : ''}">${esc(c.name)}</span></span>
        ${readBtn(c.id, c.name)}<span class="badge ${fav ? 'gold' : ''}">${c.count}</span>
      </div>
      <div class="bcol-body">${c.body}
        ${c.empty ? '<div class="side-empty">Keine Artikel</div>' : `<button class="bcol-more" data-board-open="${c.kind}" data-id="${esc(c.id)}">${c.kind === 'feed' ? 'Feed' : 'Rubrik'} öffnen ${I.back}</button>`}
      </div>
    </section>`).join('');
  const box = $('#board-cols');
  applyBoardColW(box);
  box.innerHTML = html || `<div class="list-msg">${fav ? I.star + 'Noch keine Favoriten.' : I.check + 'Alles gelesen – keine ungelesenen Artikel.'}</div>`;
  observeBoard();
  const n = cols.length;
  updateFab();
  $('#board-sub').textContent = `${n} ${layout === 'feed' ? (n === 1 ? 'Feed' : 'Feeds') : (n === 1 ? 'Rubrik' : 'Rubriken')} · ${fav ? 'Favoriten' : unreadOnly ? 'nur ungelesene' : 'alle Artikel'}`;
  // Zur Spalte des zuletzt gelesenen Feeds / der Rubrik springen
  const f = state.boardFocus; state.boardFocus = null;
  if (f) {
    const target = layout === 'feed' && f.feed ? $(`.bcol[data-col-id="${CSS.escape(f.feed)}"]`, box)
      : $(`.bcol[data-col-id="${CSS.escape(f.folder || '')}"]`, box);
    if (target) {
      box.scrollLeft = Math.max(0, target.offsetLeft - box.clientWidth / 2 + target.offsetWidth / 2);
      target.classList.add('focus'); setTimeout(() => target.classList.remove('focus'), 1400);
    }
  }
}
function groupItems(items) {
  const map = new Map();
  for (const it of items) {
    const fi = feedInfo(it);
    const known = state.subById.has(fi.id);
    const gid = known ? fi.folderId : NONE;
    if (!map.has(gid)) map.set(gid, { id: gid, name: known ? fi.folderName : 'Sonstige', feeds: new Map() });
    const g = map.get(gid);
    if (!g.feeds.has(fi.id)) g.feeds.set(fi.id, { id: fi.id, title: fi.title, items: [] });
    g.feeds.get(fi.id).items.push(it);
  }
  return [...map.values()].sort((a, b) => (a.id === NONE) - (b.id === NONE) || byName(a.name, b.name)).map((g) => ({
    id: g.id, name: g.name,
    feeds: [...g.feeds.values()].sort((a, b) => byName(a.title, b.title)).map((f) => ({ ...f, items: f.items.sort((a, b) => itemTime(b) - itemTime(a)) })),
  }));
}
function scrollBoard(dir) {
  const box = $('#board-cols'); if (!box) return;
  const col = $('.bcol', box);
  const step = col ? (col.offsetWidth + 14) * Math.max(1, Math.floor(box.clientWidth / (col.offsetWidth + 14)) - 1 || 1) : 340;
  box.scrollBy({ left: dir * step, behavior: 'smooth' });
}
function openBoardTarget(kind, id) { selectView(kind, id); }
function openFromBoard(it, kind, id) {
  pushOverlay('reader');
  state.current = it;
  selectView(kind, id, true);
  renderReader();
  if (state.prefs.markOnOpen && !has(it, S.READ)) setRead(it, true);
}
function refreshBoardCard(it) {
  $$(`#board .bcard[data-item="${CSS.escape(it.id)}"]`).forEach((c) => {
    c.classList.toggle('unread', !has(it, S.READ));
    const st = $('.bstar', c); if (st) st.classList.toggle('on', has(it, S.STAR));
  });
}

/* ---------------- Breiten per Ziehgriff ---------------- */
const PANE_LIMITS = { side: [200, 460], list: [280, 1000] };
function applyPaneWidths() {
  const app = $('#app'); const w = state.prefs.paneW || {};
  ['side', 'list'].forEach((k) => {
    if (w[k]) app.style.setProperty(`--${k}-w`, w[k] + 'px'); else app.style.removeProperty(`--${k}-w`);
  });
  // Foldable/Tablet: eigene Listenbreite, an die Bildschirmbreite angepasst (hochkant/quer)
  if (w.tablet) app.style.setProperty('--tab-list-w', Math.max(260, Math.min(window.innerWidth - 280, w.tablet)) + 'px');
  else app.style.removeProperty('--tab-list-w');
}
function applyBoardColW(box = $('#board-cols')) {
  if (!box) return;
  const w = (state.prefs.boardColW || {})[boardLayout()];
  if (w) box.style.setProperty('--bcol-w', w + 'px'); else box.style.removeProperty('--bcol-w');
}
function startDrag(ev, handle, getStart, onMove, onEnd, dir = 1) {
  ev.preventDefault();
  const x0 = ev.clientX; const start = getStart();
  handle.classList.add('dragging'); document.body.classList.add('resizing');
  try { handle.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
  const move = (e) => onMove(start + dir * (e.clientX - x0));
  const up = () => {
    handle.classList.remove('dragging'); document.body.classList.remove('resizing');
    handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
    onEnd();
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', up);
  handle.addEventListener('pointercancel', up);
}
function bindResizers() {
  document.addEventListener('pointerdown', (ev) => {
    const pane = ev.target.closest('.resizer');
    if (pane && pane.dataset.resize === 'list' && isTablet()) {
      // Foldable/Tablet: eigene Breite (Liste rechts in der App → Ziehen nach links macht sie breiter)
      const listRight = quickActionsOn() && foldPref() !== 'list-left';
      state.prefs.paneW = state.prefs.paneW || {};
      startDrag(ev, pane, () => $('.list-pane').getBoundingClientRect().width,
        (w) => { state.prefs.paneW.tablet = Math.round(Math.max(260, Math.min(window.innerWidth - 280, w))); applyPaneWidths(); },
        () => savePrefs(), listRight ? -1 : 1);
      return;
    }
    if (pane) {
      const k = pane.dataset.resize; const [min, max] = PANE_LIMITS[k];
      const el = k === 'side' ? $('#sidebar') : $('.list-pane');
      state.prefs.paneW = state.prefs.paneW || {};
      startDrag(ev, pane, () => el.getBoundingClientRect().width,
        (w) => { state.prefs.paneW[k] = Math.round(Math.max(min, Math.min(max, w))); applyPaneWidths(); },
        () => savePrefs());
      return;
    }
    const col = ev.target.closest('.bcol-resize');
    if (col) {
      ev.stopPropagation();
      const box = $('#board-cols'); const lay = boardLayout();
      state.prefs.boardColW = state.prefs.boardColW || {};
      startDrag(ev, col, () => col.parentElement.getBoundingClientRect().width,
        (w) => { state.prefs.boardColW[lay] = Math.round(Math.max(220, Math.min(800, w))); applyBoardColW(box); },
        () => savePrefs());
    }
  }, true);
  document.addEventListener('dblclick', (ev) => {
    const pane = ev.target.closest('.resizer');
    if (pane) { delete (state.prefs.paneW || {})[pane.dataset.resize === 'list' && isTablet() ? 'tablet' : pane.dataset.resize]; applyPaneWidths(); savePrefs(); return; }
    if (ev.target.closest('.bcol-resize')) { delete (state.prefs.boardColW || {})[boardLayout()]; applyBoardColW(); savePrefs(); }
  });
}

/* ---------------- App-Modus (PWA): Schnellaktionen ---------------- */
// Nur in der installierten App auf Touch-Geräten (Smartphone, Foldable/Tablet) – optional auch im Browser
const isPWA = () => IN_APP || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => window.matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true;
const quickActionsOn = () => isTouch() && (isPWA() || !!state.prefs.quickActionsBrowser);
/* Farbschema: getrennt für Desktop und Smartphone/Tablet (Einstellungen werden zwischen Geräten geteilt).
   „Wie System“: helles System → Hell, dunkles System → auf Mobilgeräten AMOLED, am Desktop Dunkel. */
function themeKey() { return touchDevice() ? 'themeMobile' : 'themeDesktop'; }
function resolvedTheme() {
  let t = state.prefs[themeKey()] || (touchDevice() ? 'system' : 'dark');
  if (t === 'system') {
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    t = dark ? (touchDevice() ? 'amoled' : 'dark') : 'light';
  }
  return t;
}
function applyTheme() {
  const t = resolvedTheme();
  const root = document.documentElement;
  if (t === 'dark') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'light' ? '#f3f5f6' : t === 'amoled' ? '#000000' : '#0f1113');
}
function applyPwaMode() {
  applyTheme();
  document.documentElement.classList.toggle('narrow', isNarrow());
  document.documentElement.classList.toggle('pwa-touch', quickActionsOn());
  const tab = isTablet();
  document.documentElement.classList.toggle('tablet', tab);
  document.documentElement.classList.toggle('fold-left', tab && quickActionsOn() && foldPref() === 'list-left');
  // Knöpfe und Seitenleiste auf die Seite der Feedliste (abschaltbar → immer rechts)
  document.documentElement.classList.toggle('fold-mirror', tab && quickActionsOn() && foldPref() === 'list-left' && state.prefs.foldFollow !== false);
  if (!tab && !isNarrow()) $('#app').classList.remove('menu-open');
  updateFab();
}
// Auf-/Zuklappen des Foldables: Ansicht neu bestimmen
let foldTimer = 0;
window.addEventListener('resize', () => { clearTimeout(foldTimer); foldTimer = setTimeout(() => { applyPwaMode(); applyPaneWidths(); if (isOverlay()) initHistory(); }, 150); });
['(max-width: 860px)', '(min-width: 600px)', '(hover: none) and (pointer: coarse)'].forEach((q) => {
  const mq = window.matchMedia(q);
  if (mq.addEventListener) mq.addEventListener('change', () => { applyPwaMode(); if (isOverlay()) initHistory(); });
});
['standalone', 'fullscreen', 'minimal-ui'].forEach((m) => {
  const mq = window.matchMedia(`(display-mode: ${m})`);
  if (mq.addEventListener) mq.addEventListener('change', applyPwaMode);
});
document.documentElement.classList.toggle('narrow', isNarrow()); // sofort, auch für die Anmeldeseite
applyTheme();
{
  const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
  if (mqDark.addEventListener) mqDark.addEventListener('change', applyTheme);
}
// „Alle gelesen“-Knopf unten rechts
function updateFab() {
  const fab = $('#fab-read'); if (!fab) return;
  const v = state.view;
  const n = v && v.area === 'unread' && v.stream ? (state.unread.get(v.stream) || 0) : 0;
  fab.classList.toggle('hidden', !quickActionsOn() || !n);
  const c = $('.fab-count', fab); if (c) c.textContent = n > 999 ? '999+' : String(n);
  const nx = $('#fab-next');
  const nl = $('#fab-next-lbl'); if (nl && window.FRI18N && FRI18N.lang === 'en') nl.textContent = 'Next';
  if (nx) {
    const show = quickActionsOn() && !!nextFeedId() && !(v && v.board);
    nx.classList.toggle('hidden', !show);
    const pv = $('#fab-prev');
    if (pv) pv.classList.toggle('hidden', !(quickActionsOn() && !!prevFeedId() && !(v && v.board)));
  }
}
/* Nächster/vorheriger Feed (in Reihenfolge der Seitenleiste) mit ungelesenen Artikeln bzw. Favoriten */
function nextFeedId() { return neighborFeedId(1); }
function prevFeedId() { return neighborFeedId(-1); }
function neighborFeedId(dir) {
  const v = state.view;
  if (!v || v.kind !== 'feed') return null;
  const fav = v.area === 'fav';
  const sc = fav ? starCounts() : null;
  const cnt = (id) => (fav ? sc.get(id) : state.unread.get(id)) || 0;
  const order = [];
  folders().forEach((f) => f.feeds.forEach((s) => order.push(s.id)));
  const i = order.indexOf(v.stream);
  const L = order.length;
  for (let k = 1; k <= L; k++) {
    const id = order[(((i < 0 ? (dir > 0 ? -1 : 0) : i) + dir * k) % L + L) % L];
    if (id !== v.stream && cnt(id) > 0) return id;
  }
  return null;
}
function goNextFeed() {
  const id = nextFeedId();
  if (id) selectView('feed', id); else toast('Kein weiterer Feed mit neuen Artikeln');
}
function goPrevFeed() {
  const id = prevFeedId();
  if (id) selectView('feed', id); else toast('Kein vorheriger Feed mit neuen Artikeln');
}
function fabMarkRead() {
  const v = state.view;
  if (!v || v.area !== 'unread' || !v.stream) return;
  markAllRead(v.stream, v.title);
}
// Nach unten ziehen zum Aktualisieren (Feedliste und Spalten der Übersicht)
/* Im geöffneten Artikel (App/PWA auf dem Touchscreen) seitlich wischen:
   nach links = nächster Artikel, nach rechts = vorheriger Artikel – wie j/k in der aktuellen Liste. */
function articleNeighbor(dir) {
  const list = state.nav || state.items;
  const i = state.current ? list.indexOf(state.current) : -1;
  if (i < 0) { const g = gapIndex(state.current, list); return g < 0 ? null : list[dir > 0 ? g : g - 1] || null; }
  return list[i + dir] || null;
}
function bindArticleSwipe() {
  const pane = $('#reader');
  const EDGE = 24;      // Rand frei lassen für die Zurück-Geste von Android
  const TH = () => Math.max(50, Math.min(80, pane.clientWidth * 0.16)); // Mindestweg in px
  let st = null;
  const art = () => $('.reader-article', pane);
  const reset = (a) => { if (!a) return; a.style.transition = 'transform .18s ease, opacity .18s ease'; a.style.transform = ''; a.style.opacity = ''; setTimeout(() => { a.style.transition = ''; }, 200); };
  // Liegt der Finger auf etwas, das selbst seitlich scrollt (Tabelle, Code, Bildergalerie)?
  const hScroll = (el) => {
    for (let n = el; n && n !== pane; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 2) { const ox = getComputedStyle(n).overflowX; if (ox === 'auto' || ox === 'scroll') return true; }
    }
    return false;
  };
  pane.addEventListener('touchstart', (ev) => {
    st = null;
    if (state.prefs.articleSwipe === false || !quickActionsOn() || ev.touches.length !== 1 || !state.current || !art()) return;
    const t = ev.touches[0];
    if (t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return;
    if (ev.target.closest('.reader-bar, button, input, select, textarea, video, iframe, .ai-box button') || hScroll(ev.target)) return;
    st = { x: t.clientX, y: t.clientY, dx: 0, active: false, hist: [{ x: t.clientX, t: ev.timeStamp }] };
  }, { passive: true });
  pane.addEventListener('touchmove', (ev) => {
    if (!st) return;
    const t = ev.touches[0]; const dx = t.clientX - st.x; const dy = t.clientY - st.y;
    st.hist.push({ x: t.clientX, t: ev.timeStamp }); if (st.hist.length > 6) st.hist.shift();
    if (!st.active) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { st = null; return; } // senkrecht → normal scrollen
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      st.active = true;
    }
    if (ev.cancelable) ev.preventDefault();
    st.dx = dx;
    const a = art(); if (!a) return;
    const free = articleNeighbor(dx < 0 ? 1 : -1) || (dx < 0 && !state.done);
    const move = free ? dx * 0.85 : dx * 0.25; // ohne Nachbar nur leicht nachgeben
    a.style.transform = `translateX(${move}px)`;
    a.style.opacity = String(Math.max(0.35, 1 - Math.abs(move) / (pane.clientWidth * 1.4)));
  }, { passive: false });
  const end = (ev) => {
    if (!st) return;
    const s = st; st = null;
    const a = art();
    if (!s.active) return;
    const dir = s.dx < 0 ? 1 : -1;
    if (Math.abs(s.dx) < TH() && !isFlick(s.hist, s.dx, ev.timeStamp)) { reset(a); return; }
    if (!articleNeighbor(dir)) {
      reset(a);
      if (dir > 0 && !state.done) { loadMore(); toast('Weitere Artikel werden geladen …'); }
      else toast(dir > 0 ? 'Kein weiterer Artikel' : 'Kein vorheriger Artikel');
      return;
    }
    // alten Artikel hinausschieben, neuen von der anderen Seite hereinholen
    if (a) { a.style.transition = 'transform .14s ease-in, opacity .14s ease-in'; a.style.transform = `translateX(${dir > 0 ? -pane.clientWidth : pane.clientWidth}px)`; a.style.opacity = '0'; }
    setTimeout(() => {
      step(dir);
      const n = art();
      if (n) {
        n.style.transition = 'none'; n.style.transform = `translateX(${dir > 0 ? 40 : -40}px)`; n.style.opacity = '0';
        requestAnimationFrame(() => requestAnimationFrame(() => {
          n.style.transition = 'transform .18s ease-out, opacity .18s ease-out'; n.style.transform = ''; n.style.opacity = '';
          setTimeout(() => { n.style.transition = ''; }, 220);
        }));
      }
    }, 130);
  };
  pane.addEventListener('touchend', end);
  pane.addEventListener('touchcancel', () => { if (st && st.active) reset(art()); st = null; });
}

function bindPullToRefresh() {
  const ind = $('#ptr');
  const TH = 64; const MAX = 110;
  let st = null; let busy = false;
  const hide = () => { ind.classList.remove('show', 'ready', 'loading'); ind.style.transform = ''; };
  document.addEventListener('touchstart', (ev) => {
    st = null;
    if (busy || !quickActionsOn() || ev.touches.length !== 1) return;
    const sc = ev.target.closest('#list, .bcol-body');
    if (!sc || sc.scrollTop > 0 || ev.target.closest('dialog, #label-pop, .ctx')) return;
    const r = sc.getBoundingClientRect();
    ind.style.left = (r.left + r.width / 2) + 'px';
    ind.style.top = (r.top + 6) + 'px';
    st = { sc, x: ev.touches[0].clientX, y: ev.touches[0].clientY, dy: 0, active: false };
  }, { passive: true });
  document.addEventListener('touchmove', (ev) => {
    if (!st) return;
    const t = ev.touches[0]; const dx = t.clientX - st.x; const dy = t.clientY - st.y;
    // Firefox entscheidet bei der ERSTEN Bewegung, ob die Seite selbst scrollt → sofort übernehmen,
    // wenn oben am Listenanfang nach unten gezogen wird (seitliches Wischen bleibt frei)
    if (!st.claimed) {
      if (st.sc.scrollTop > 0 || dy < 0 || Math.abs(dx) > Math.abs(dy) || (typeof swipe !== 'undefined' && swipe && swipe.active)) { st = null; return; }
      if (dy === 0) return;
      st.claimed = true;
    }
    if (ev.cancelable) ev.preventDefault();
    if (!st.active) {
      if (Math.abs(dx) > 30 && Math.abs(dx) > dy) { st = null; hide(); return; }
      if (dy < 10) return;
      st.active = true;
    }
    st.dy = Math.max(0, Math.min(MAX, (dy - 10) * 0.55));
    ind.classList.add('show');
    ind.classList.toggle('ready', st.dy >= TH);
    ind.style.transform = `translate(-50%, ${st.dy}px) rotate(${st.dy * 3}deg)`;
  }, { passive: false });
  const end = () => {
    if (!st) return;
    const s = st; st = null;
    if (!s.active) return;
    if (s.dy < TH) { hide(); return; }
    busy = true;
    ind.classList.add('loading'); ind.classList.remove('ready');
    ind.style.transform = `translate(-50%, ${TH}px)`;
    reloadAll().then(() => toast('Aktualisiert')).catch(handleErr).finally(() => { busy = false; hide(); });
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
}

/* ---------------- Link-Aktionen ---------------- */
// Öffnet die URL wie ein Strg-/Cmd-Klick → der Browser lädt den Tab im Hintergrund.
function openInBackground(url) {
  if (IN_DESKTOP) { if (url) appCall('open', { url }); return; }
  if (IN_APP) { if (url) appCall('open', { url }); return; }
  if (!url) return;
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  const mac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  a.dispatchEvent(new MouseEvent('click', { bubbles: false, cancelable: true, view: window, ctrlKey: !mac, metaKey: mac }));
  a.remove();
}
async function copyLink(url) {
  if (!url) return;
  try { await navigator.clipboard.writeText(url); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } finally { ta.remove(); }
  }
  toast('Link kopiert');
}
/* Gehört ein Artikel nicht mehr in die aktuelle Ansicht (Favorit bzw. Label entfernt), verschwindet er sofort
   aus der Liste. Ist er gerade geöffnet, bleibt er im Reader; Vor/Zurück und Wischen machen an seiner alten Stelle weiter. */
function inCurrentView(it) {
  const v = state.view; if (!v) return true;
  if (v.area === 'fav') return has(it, S.STAR);
  if (v.kind === 'label') return has(it, v.stream);
  return true;
}
function gapIndex(it, list) { // ehemalige Position eines eben entfernten, noch geöffneten Artikels
  return it && it._gap && it._gap.view === state.view && list === (state.nav || state.items) ? it._gap.nav : -1;
}
function syncViewMembership(it) {
  const v = state.view; if (!v) return;
  if (v.board) {
    if (v.area === 'fav' && !has(it, S.STAR)) collapseOut($$(`#board .bcard[data-item="${CSS.escape(it.id)}"]`), () => {});
    return;
  }
  const inList = (state.nav || state.items).includes(it);
  if (inCurrentView(it)) { // wieder hinzugefügt (oder Fehler rückgängig gemacht): an alter Stelle einsetzen
    if (!inList && it._gap && it._gap.view === v) {
      if (v.area !== 'fav') state.items.splice(Math.min(it._gap.items, state.items.length), 0, it);
      it._gap = null; rerenderList(true); renderListHead();
    }
    return;
  }
  if (!inList) return;
  const nav = state.nav || state.items;
  it._gap = { view: v, nav: nav.indexOf(it), items: state.items.indexOf(it) };
  if (v.area !== 'fav') state.items = state.items.filter((x) => x !== it); // Favoriten werden aus state.starred neu aufgebaut
  if (state.nav) state.nav = state.nav.filter((x) => x !== it);
  if (state.ordered) state.ordered = state.ordered.filter((x) => x !== it);
  const el = rowEl(it);
  collapseOut(el ? [el] : [], () => { if (state.view === v) { rerenderList(true); renderListHead(); } });
}
function collapseOut(els, done) {
  if (!els.length) { done(); return; }
  els.forEach((el) => {
    el.style.overflow = 'hidden'; el.style.height = el.offsetHeight + 'px';
    void el.offsetHeight;
    el.style.transition = 'height .2s ease, opacity .2s ease, padding .2s ease';
    el.style.height = '0px'; el.style.opacity = '0'; el.style.paddingTop = '0'; el.style.paddingBottom = '0';
  });
  setTimeout(() => { els.forEach((el) => el.remove()); done(); }, 210);
}
function step(dir) {
  const list = state.nav || state.items;
  if (!list.length) return;
  let i = state.current ? list.indexOf(state.current) : -1;
  if (i < 0) {
    const g = gapIndex(state.current, list);
    if (g >= 0) { const t = list[dir > 0 ? g : g - 1]; if (t) openItem(t); if (g >= list.length - 3) loadMore(); return; }
  }
  i = Math.min(list.length - 1, Math.max(0, i + dir));
  if (list[i] && list[i] !== state.current) openItem(list[i]);
  if (i >= list.length - 3) loadMore();
}

/* ---------------- Aktionen ---------------- */
function adjustUnread(it, d) {
  const keys = new Set([S.ALL]);
  const fid = it.origin && it.origin.streamId;
  if (fid) keys.add(fid);
  const sub = state.subById.get(fid);
  ((sub && sub.categories) || []).forEach((c) => keys.add(c.id));
  it.categories.forEach((c) => { if (c.startsWith('user/-/label/')) keys.add(c); });
  keys.forEach((k) => state.unread.set(k, Math.max(0, (state.unread.get(k) || 0) + d)));
}
async function setRead(it, read) {
  if (has(it, S.READ) === read) return;
  const apply = (r) => { setTag(it, S.READ, r); adjustUnread(it, r ? -1 : 1); refreshItemUI(it); renderSidebar(); renderListHead(); };
  apply(read);
  try { await api.edit(it.id, read ? S.READ : null, read ? null : S.READ); }
  catch (e) { apply(!read); handleErr(e); }
}
async function setStar(it, on) {
  if (has(it, S.STAR) === on) return;
  const apply = (o) => {
    setTag(it, S.STAR, o);
    const i = state.starred.indexOf(it);
    if (o && i < 0) state.starred.unshift(it);
    if (!o && i >= 0) state.starred.splice(i, 1);
    refreshItemUI(it); renderSidebar(); syncViewMembership(it);
  };
  apply(on);
  try {
    await api.edit(it.id, on ? S.STAR : null, on ? null : S.STAR); toast(on ? 'Zu Favoriten hinzugefügt' : 'Aus Favoriten entfernt');
    if (on && it === state.current && state.serverMode && (state.prefs.aiAutoMode || 'feeds') === 'starred' && !it._aiShown
      && Account.me && Account.me.aiActive) aiSummary(true);
  }
  catch (e) { apply(!on); handleErr(e); }
}
// Kleiner „Alle gelesen“-Button für Kopfzeilen (nur wenn es dort Ungelesenes gibt)
function readBtn(id, title) {
  if (!id || id === NONE || !(state.unread.get(id) > 0)) return '';
  return `<button class="hd-read" data-act="mark-stream" data-id="${esc(id)}" data-title="${esc(title)}" title="„${esc(title)}“ als gelesen markieren">${I.checks}</button>`;
}
async function markAllRead(stream, title) {
  const v = state.view;
  if (!stream) {
    if (!v || v.area !== 'unread') return;
    stream = v.stream; title = v.title;
  }
  if (state.prefs.confirmMarkAll && !confirm(`Alle Artikel in „${title}“ als gelesen markieren?`)) return;
  try {
    const T = await api.token();
    await api.call('/reader/api/0/mark-all-as-read', { form: { s: stream, ts: String(Date.now() * 1000), T }, as: 'text' });
    state.index.forEach((it) => { if (itemInStream(it, stream) && !has(it, S.READ)) { setTag(it, S.READ, true); refreshItemUI(it); } });
    toast(`„${title}“ als gelesen markiert`);
    await refreshCounts();
    // Übersicht bzw. gruppierte Liste neu aufbauen (Zähler, gelesene Spalten ausblenden)
    if (state.view && state.view.board) renderBoard();
    else if (isGrouped()) rerenderList(true);
  } catch (e) { handleErr(e); }
}
async function addFeed(url, folderId) {
  try {
    const T = await api.token();
    const r = await api.call('/reader/api/0/subscription/quickadd', { form: { quickadd: url, T } });
    const sid = r && r.streamId;
    if (!sid) throw new Error((r && r.error) || 'Feed konnte nicht hinzugefügt werden.');
    if (folderId) await api.call('/reader/api/0/subscription/edit', { form: { ac: 'edit', s: sid, a: folderId, T: await api.token() }, as: 'text' });
    toast('Feed hinzugefügt');
    await loadMeta(); renderSidebar();
    selectView('feed', sid);
  } catch (e) { handleErr(e); }
}

function handleErr(e) {
  console.error(e);
  if (e && e.status === 401) {
    if (state.serverMode) { Account.unauthorized(e); return; }
    logout('Sitzung abgelaufen – bitte neu anmelden.'); return;
  }
  toast((e && e.message) || 'Unbekannter Fehler', true);
}

/* ---------------- Einstellungen ---------------- */
function applyPrefs() {
  const p = state.prefs;
  applyPwaMode();
  document.documentElement.style.setProperty('--fs', p.font + 'px');
  const app = $('#app');
  app.classList.toggle('compact', !!p.compact);
  app.classList.toggle('no-images', !p.images);
  const tb = (act, icon, on) => { const b = $(`[data-act="${act}"]`); if (icon) b.innerHTML = icon; if (on != null) b.classList.toggle('on', on); };
  tb('settings', I.gear); tb('images', I.image, p.images); tb('density', I.list, p.compact);
  tb('refresh', I.refresh); tb('add', I.plus); tb('menu', I.list);
  tb('board-cat', I.columns); tb('board-feed', I.feedcols);
}
function rerenderList(keepScroll = true) {
  if (!state.view) return;
  if (state.view.area === 'fav') renderFav(keepScroll);
  else if (isGrouped()) renderStreamGrouped();
  else {
    const list = $('#list'); const st = list.scrollTop;
    list.innerHTML = state.items.map((it) => rowHtml(it)).join('') || emptyMsg();
    list.scrollTop = st; markActiveRow(false);
    observeRows();
  }
}
function openSettings() {
  const d = $('#settings-dialog');
  const f = $('form', d);
  const ver = $('#app-version');
  if (ver && !ver.textContent) {
    fetch('auth/status', { credentials: 'same-origin' }).then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j && j.version) ver.textContent = 'Version ' + j.version; }).catch(() => {});
  }
  $('#acct').innerHTML = Account.settingsHtml() || `Angemeldet als <b>${esc(state.cfg.user)}</b><br>${esc(state.cfg.api)}`;
  f.markOnOpen.checked = state.prefs.markOnOpen;
  f.images.checked = state.prefs.images;
  f.compact.checked = state.prefs.compact;
  f.fulltextDefault.checked = !!state.prefs.fulltextDefault;
  f.groupFeeds.checked = !!state.prefs.groupFeeds;
  f.sidebarUnreadOnly.checked = !!state.prefs.sidebarUnreadOnly;
  f.markOnScroll.checked = !!state.prefs.markOnScroll;
  f.openMode.value = state.prefs.openMode || 'bg';
  f.swipe.checked = !!state.prefs.swipe;
  f.swipeMouse.checked = !!state.prefs.swipeMouse;
  f.articleSwipe.checked = state.prefs.articleSwipe !== false;
  const opts = Object.entries(SWIPE_ACTIONS).map(([k, a]) => `<option value="${k}">${esc(a.label)}</option>`).join('');
  const same = '<option value="">Wie Artikelliste</option>';
  ['swipeLeft', 'swipeRight'].forEach((n) => { f[n].innerHTML = opts; f[n].value = state.prefs[n] || 'none'; });
  ['swipeCatLeft', 'swipeCatRight', 'swipeFeedLeft', 'swipeFeedRight'].forEach((n) => { f[n].innerHTML = same + opts; f[n].value = state.prefs[n] || ''; });
  f.markOnOriginal.checked = !!state.prefs.markOnOriginal;
  f.confirmMarkAll.checked = !!state.prefs.confirmMarkAll;
  f.mobileOpen.value = state.prefs.mobileOpen || 'tab';
  f.appOpen.value = state.prefs.appOpen === 'inapp' ? 'inapp' : 'browser';
  f.foldLayout.value = foldPref();
  f.foldFollow.checked = state.prefs.foldFollow !== false;
  $('#fold-opt').classList.toggle('hidden', !touchDevice());
  $('#fold-follow-opt').classList.toggle('hidden', !touchDevice());
  if (IN_APP) { const o = f.appOpen.querySelector('option[value=inapp]'); if (o) { o.disabled = APP_VER < 2; if (APP_VER < 2) o.textContent = 'in der App öffnen (neue App-Version nötig)'; } }
  if (IN_APP) $('#app-server').textContent = location.host;
  if (IN_APP) {
    const bg = appBgGet();
    f.appBg.value = String(bg.min); f.appBadge.checked = bg.badge;
    f.appBg.disabled = f.appBadge.disabled = APP_VER < 3;
    $('#app-bg-old').classList.toggle('hidden', APP_VER >= 3);
    $('#app-update-btn').classList.toggle('hidden', APP_VER < 4);
  }
  f.theme.value = state.prefs[themeKey()] || (touchDevice() ? 'system' : 'dark');
  if (f.lang && window.FRI18N) f.lang.value = FRI18N.setting;
  $('#theme-device').textContent = touchDevice() ? 'Smartphone/Tablet' : 'Desktop';
  f.quickActionsBrowser.checked = !!state.prefs.quickActionsBrowser;
  renderAiSettings();
  d.returnValue = '';
  d.showModal();
}
document.addEventListener('change', (ev) => {
  if (ev.target.name === 'aiAutoMode') { $('#ai-feeds-wrap').classList.toggle('hidden', ev.target.value !== 'feeds'); return; }
  const c = ev.target.closest && ev.target.closest('[data-ai-cat]');
  if (c) { $$(`#ai-feeds [data-ai-feed][data-cat="${CSS.escape(c.dataset.aiCat)}"]`).forEach((x) => { x.checked = c.checked; }); return; }
  const fd = ev.target.closest && ev.target.closest('[data-ai-feed]');
  if (fd) {
    const cat = $(`#ai-feeds [data-ai-cat="${CSS.escape(fd.dataset.cat)}"]`);
    if (cat) cat.checked = $$(`#ai-feeds [data-ai-feed][data-cat="${CSS.escape(fd.dataset.cat)}"]`).every((x) => x.checked);
  }
});
function renderAiSettings() {
  const wrap = $('#ai-settings'); if (!wrap) return;
  wrap.classList.toggle('hidden', !state.serverMode);
  if (!state.serverMode) return;
  const me = Account.me;
  const a = me && me.aiActive;
  $('#ai-settings-state').innerHTML = a ? `Aktiv: ${a.provider === 'local' ? 'lokales Modell' : 'Google Gemini'} (${esc(a.model || '')}) – ändern unter „Konto &amp; Sicherheit“.`
    : 'Noch keine KI eingerichtet – unter „Konto &amp; Sicherheit“ Gemini oder ein lokales Modell eintragen.';
  const sel = $('#settings-dialog select[name=aiAutoMode]');
  if (sel) { sel.value = state.prefs.aiAutoMode || 'feeds'; $('#ai-feeds-wrap').classList.toggle('hidden', sel.value !== 'feeds'); }
  const lsel = $('#settings-dialog select[name=aiLang]');
  if (lsel) lsel.value = state.prefs.aiLang || 'ui';
  const sbg = $('#settings-dialog input[name=aiStarBg]');
  if (sbg) sbg.checked = state.prefs.aiStarBg !== false;
  const auto = state.prefs.aiAuto || {};
  $('#ai-feeds').innerHTML = folders().map((f) => {
    if (!f.feeds.length) return '';
    const all = f.feeds.every((x) => auto[x.id]);
    return `<label class="ai-cat"><input type="checkbox" data-ai-cat="${esc(f.id)}" ${all ? 'checked' : ''}> ${esc(f.name)}</label>` +
      f.feeds.map((x) => `<label class="check"><input type="checkbox" data-ai-feed="${esc(x.id)}" data-cat="${esc(f.id)}" ${auto[x.id] ? 'checked' : ''}> ${esc(x.title)}</label>`).join('');
  }).join('') || '<small class="hint">Keine Feeds gefunden.</small>';
}
function openAdd() {
  const d = $('#add-dialog');
  $('#add-folder').innerHTML = '<option value="">– keine –</option>' +
    folders().filter((f) => f.id !== NONE).map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('');
  $('#add-form').reset();
  d.returnValue = '';
  d.showModal();
}

/* ---------------- Login / Start ---------------- */
function normalizeApi(u) {
  u = u.trim().replace(/\/+$/, '');
  if (!u) return u;
  if (/greader\.php|proxy\.php/i.test(u)) return u;
  if (/^[\w.-]+(:\d+)?(\/|$)/.test(u) && !u.startsWith('/')) u = 'https://' + u;
  return u + '/api/greader.php';
}
function showLogin(msg) {
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
  const f = $('#login-form');
  if (state.cfg) { f.api.value = state.cfg.api || ''; f.user.value = state.cfg.user || ''; }
  if (!f.api.value && location.hostname === 'localhost') f.api.value = '/api/greader.php'; // FreshRSS-API auf derselben Adresse
  const err = $('#login-error');
  err.textContent = msg || ''; err.classList.toggle('hidden', !msg);
}
function logout(msg) {
  if (state.serverMode) { Account.logout(); return; }
  if (state.cfg) { state.cfg.auth = null; store.set('cfg', state.cfg); }
  state.token = null;
  showLogin(msg);
}
async function startApp() {
  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  initHistory();
  applyPrefs();
  const last = store.get('view', null);
  state.area = last && last.area === 'fav' ? 'fav' : 'unread';
  state.view = { kind: 'unread', stream: S.ALL, title: 'Ungelesen', area: 'unread' };
  try {
    await loadMeta();
    await loadStarred();
    selectView(last && last.kind !== 'later' ? last.kind : 'unread', last && last.id);
  } catch (e) {
    handleErr(e);
    renderSidebar();
  }
}

/* ---------------- Events ---------------- */
function bind() {
  $('#login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.target; const btn = $('button[type=submit]', f);
    const apiUrl = normalizeApi(f.api.value);
    f.api.value = apiUrl;
    btn.disabled = true; btn.textContent = 'Verbinde …';
    $('#login-error').classList.add('hidden');
    try {
      await api.login(apiUrl, f.user.value.trim(), f.pass.value);
      f.pass.value = '';
      await startApp();
    } catch (e) {
      const msg = e.status === 401 || e.status === 403
        ? 'Benutzername oder API-Passwort falsch (oder API-Zugriff in FreshRSS deaktiviert).'
        : e.message;
      showLogin(msg);
    } finally { btn.disabled = false; btn.textContent = 'Anmelden'; }
  });

  document.addEventListener('click', (ev) => {
    const t = ev.target;
    if (ctxMenu && !t.closest('.ctx')) {
      const same = ctxMenu._for && t.closest('[data-act="row-orig"]') === ctxMenu._for;
      closeCtx();
      if (same) return; // gleicher Button nochmal → nur schließen
    }
    if (labelPop && !t.closest('#label-pop') && !t.closest('[data-act="labels"], [data-act="row-labels"]')) closeLabelPop();
    const collapse = t.closest('[data-collapse]');
    if (collapse) {
      ev.stopPropagation();
      const k = collapse.dataset.collapse;
      state.prefs.collapsed[k] = !state.prefs.collapsed[k]; savePrefs();
      collapse.closest('.sec').classList.toggle('collapsed', !!state.prefs.collapsed[k]);
      return;
    }
    const bf = t.closest('#board [data-board-open]');
    if (bf && !t.closest('[data-act]')) { openBoardTarget(bf.dataset.boardOpen, bf.dataset.id); return; }
    const bc = t.closest('#board .bcard');
    if (bc && !t.closest('[data-act]')) { const bi = state.index.get(bc.dataset.item); if (bi) openFromBoard(bi, bc.dataset.openKind, bc.dataset.openId); return; }
    const gt = t.closest('#list [data-gtoggle]');
    if (gt && !t.closest('[data-act]')) { toggleGroup(gt.dataset.gtoggle); return; }
    const area = t.closest('[data-area]');
    const view = t.closest('[data-view]');
    // Seitenleiste bleibt nur beim Wechsel Ungelesen/Favoriten offen; Klick auf Ansicht, Label, Rubrik oder Feed schließt sie
    if (area && t.closest('#sidebar') && quickActionsOn()) keepMenuOnce = true;
    if (area) { setArea(area.dataset.area); keepMenuOnce = false; return; }
    if (view) { selectView(view.dataset.view, view.dataset.id); keepMenuOnce = false; return; }

    const actEl = t.closest('[data-act]');
    const rowNode = t.closest('.row, .bcard');
    const rowItem = rowNode && state.index.get(rowNode.dataset.item);
    if (actEl) {
      const act = actEl.dataset.act;
      const it = state.current;
      switch (act) {
        case 'row-star': if (rowItem) setStar(rowItem, !has(rowItem, S.STAR)); return;
        case 'row-orig':
          if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return; // Browser-Verhalten (z. B. Strg+Klick)
          ev.preventDefault();
          if (rowItem) openItemOriginal(rowItem);
          return;
        case 'row-labels': if (rowItem) { if (labelPop && labelPop._item === rowItem) closeLabelPop(); else openLabelPop(actEl, rowItem); } return;
        case 'star': if (it) setStar(it, !has(it, S.STAR)); return;
        case 'read': if (it) setRead(it, has(it, S.READ) ? false : true); return;
        case 'labels': if (labelPop) closeLabelPop(); else openLabelPop(actEl); return;
        case 'fulltext': toggleFulltext(); return;
        case 'ai-summary': aiSummary(); return;
        case 'ai-close': { const it = state.current; if (it) it._aiShown = false; $('#ai-box').classList.add('hidden'); renderReaderBar(); return; }
        case 'ai-redo': { const it = state.current; if (it) { it._ai = null; it._aiShown = false; } aiSummary(false, true); return; }
        case 'copy': if (it) copyLink(itemLink(it)); return;
        case 'share': if (it) shareLink(itemLink(it), decodeText(it.title)); return;
        case 'orig':
          // Strg-/Mittelklick usw. dem Browser überlassen, normalen Klick als Hintergrund-Tab öffnen
          if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || !ev.isTrusted) return;
          ev.preventDefault();
          if (state.current && actEl.closest('#reader')) openItemOriginal(state.current, actEl.dataset.mode);
          else openOriginal(actEl.getAttribute('href'), actEl.dataset.mode);
          return;
        case 'board-toggle': toggleBoard(); return;
        case 'board-cat': showBoard('cat'); return;
        case 'board-feed': showBoard('feed'); return;
        case 'board-layout': if (boardLayout() !== actEl.dataset.layout) showBoard(actEl.dataset.layout); return;
        case 'board-scroll': scrollBoard(+actEl.dataset.dir); return;
        case 'board-star': { const c = actEl.closest('.bcard'); const bi = c && state.index.get(c.dataset.item); if (bi) setStar(bi, !has(bi, S.STAR)); return; }
        case 'close-reader': closeOverlays(); return;
        case 'unread-only': {
          const v = state.view;
          if (v.kind === 'all' || v.kind === 'unread') selectView(v.kind === 'all' ? 'unread' : 'all');
          else {
            v.unreadOnly = !v.unreadOnly;
            // Ist die Ansicht gemerkt, wird die Änderung direkt mitgespeichert
            if (FILTER_KINDS.includes(v.kind) && savedUnread(v.kind, v.stream) !== undefined) setViewUnread(v.kind, v.stream, v.unreadOnly);
            openList(true);
          }
          return;
        }
        case 'pin-filter': {
          const v = state.view;
          if (savedUnread(v.kind, v.stream) !== undefined) {
            setViewUnread(v.kind, v.stream, null);
            toast('Gespeicherte Ansicht entfernt – Standard wird verwendet');
          } else {
            setViewUnread(v.kind, v.stream, v.unreadOnly);
            toast(`„${v.title}“ zeigt jetzt immer: ${v.unreadOnly ? 'Nur ungelesene' : 'Alle'}`);
          }
          renderListHead();
          return;
        }
        case 'mark-all': markAllRead(); return;
        case 'fab-read': fabMarkRead(); return;
        case 'next-feed': goNextFeed(); return;
        case 'prev-feed': goPrevFeed(); return;
        case 'mark-stream': markAllRead(actEl.dataset.id, actEl.dataset.title); return;
        case 'new-label': createLabel(); return;
        case 'refresh': reloadAll().catch(handleErr); return;
        case 'settings': {
          // Auf Tablet/Foldable zuerst die Seitenleiste schließen, dann den Dialog öffnen
          const app = $('#app');
          if (app.classList.contains('menu-open') && !isNarrow()) app.classList.remove('menu-open');
          setTimeout(() => { try { openSettings(); } catch (e) { console.error(e); toast('Einstellungen konnten nicht geöffnet werden: ' + e.message, true); } }, 0);
          return;
        }
        case 'account-open': $('#settings-dialog').close(); Account.openAccount(); return;
        case 'admin-open': $('#settings-dialog').close(); Account.openAdmin().catch((e) => toast(e.message, true)); return;
        case 'add': openAdd(); return;
        case 'app-server': location.href = APP_START + '?change=1'; return;
        case 'app-update': appCall('update'); return;
        case 'desk-settings': appCall('settings'); return;
        case 'fold-swap': // Foldable: Feedliste und Artikel tauschen
          state.prefs.foldLayout = foldPref() === 'list-left' ? 'list-right' : 'list-left';
          savePrefs(); applyPwaMode(); applyPaneWidths(); return;
        case 'images': state.prefs.images = !state.prefs.images; savePrefs(); applyPrefs(); rerenderList(); return;
        case 'density': state.prefs.compact = !state.prefs.compact; savePrefs(); applyPrefs(); rerenderList(); return;
        case 'font-down': state.prefs.font = Math.max(13, state.prefs.font - 1); savePrefs(); applyPrefs(); return;
        case 'font-up': state.prefs.font = Math.min(24, state.prefs.font + 1); savePrefs(); applyPrefs(); return;
        case 'menu': pushOverlay('menu'); $('#app').classList.add('menu-open'); return;
        case 'close-menu': closeOverlays(); return;
        default: if (actEl.tagName === 'A') return; // Links normal öffnen
      }
    }
    if (rowItem && !t.closest('a')) openItem(rowItem);
  });

  // Mausrad über Spaltenköpfen/Zwischenräumen der Übersicht → seitlich scrollen
  $('#board').addEventListener('wheel', (ev) => {
    const box = ev.target.closest('#board-cols');
    if (!box || ev.target.closest('.bcol-body') || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    box.scrollLeft += ev.deltaY; ev.preventDefault();
  }, { passive: false });
  bindSwipe();
  bindBoardDrag();
  applySwipePrefs();
  bindPullToRefresh();
  bindArticleSwipe();
  bindResizers();
  applyPaneWidths();
  $('#list').addEventListener('scroll', (ev) => {
    const l = ev.currentTarget;
    if (l.scrollTop + l.clientHeight > l.scrollHeight - scrollPad(l) - 500) loadMore();
  }, { passive: true });

  $('#add-dialog').addEventListener('close', (ev) => {
    const d = ev.currentTarget;
    if (d.returnValue !== 'ok') return;
    const f = $('#add-form');
    addFeed(f.url.value.trim(), f.folder.value);
  });
  $('#settings-dialog').addEventListener('close', (ev) => {
    const d = ev.currentTarget; const f = $('form', d);
    if (d.returnValue === 'logout') { logout(); return; }
    const p = state.prefs;
    const changed = p.images !== f.images.checked || p.compact !== f.compact.checked;
    const ftChanged = p.fulltextDefault !== f.fulltextDefault.checked;
    const grpChanged = p.groupFeeds !== f.groupFeeds.checked;
    p.groupFeeds = f.groupFeeds.checked;
    p.sidebarUnreadOnly = f.sidebarUnreadOnly.checked;
    renderSidebar();
    p.markOnScroll = f.markOnScroll.checked;
    if (state.view && state.view.board) setTimeout(observeBoard, 0);
    $('#list').classList.toggle('scroll-pad', !!p.markOnScroll);
    p.openMode = f.openMode.value;
    if (state.current) renderReaderBar();
    p.swipe = f.swipe.checked; p.swipeMouse = f.swipeMouse.checked; p.articleSwipe = f.articleSwipe.checked;
    p.swipeLeft = f.swipeLeft.value; p.swipeRight = f.swipeRight.value;
    ['swipeCatLeft', 'swipeCatRight', 'swipeFeedLeft', 'swipeFeedRight'].forEach((n) => { p[n] = f[n].value || null; });
    p.markOnOriginal = f.markOnOriginal.checked;
    p.confirmMarkAll = f.confirmMarkAll.checked;
    p.mobileOpen = f.mobileOpen.value;
    p.appOpen = f.appOpen.value;
    if (APP_VER >= 3) {
      const was = appBgGet(), bg = { min: parseInt(f.appBg.value, 10) || 0, badge: f.appBadge.checked };
      if (bg.min !== was.min || bg.badge !== was.badge) appBgSet(bg, bg.badge && !was.badge);
    }
    p.foldLayout = f.foldLayout.value;
    p.foldFollow = f.foldFollow.checked;
    p[themeKey()] = f.theme.value;
    let langReload = false;
    if (f.lang && window.FRI18N) { p.lang = f.lang.value; langReload = FRI18N.set(p.lang); }
    if (state.serverMode) {
      const auto = {};
      $$('#ai-feeds [data-ai-feed]').forEach((c) => { if (c.checked) auto[c.dataset.aiFeed] = true; });
      p.aiAuto = auto;
      p.aiAutoMode = f.aiAutoMode.value;
      p.aiLang = f.aiLang.value;
      p.aiStarBg = f.aiStarBg.checked;
    }
    p.quickActionsBrowser = f.quickActionsBrowser.checked;
    applyPwaMode();
    if (state.view && !state.view.board) rerenderList(); // Tooltip des Original-Symbols aktualisieren
    applySwipePrefs();
    p.markOnOpen = f.markOnOpen.checked; p.images = f.images.checked; p.compact = f.compact.checked;
    p.fulltextDefault = f.fulltextDefault.checked;
    savePrefs(); applyPrefs();
    if (changed) rerenderList();
    if (ftChanged && state.current) { renderReaderBar(); renderContent(); }
    if (grpChanged && state.view && state.view.area === 'unread') openList(true);
    if (langReload) setTimeout(() => location.reload(), 1200); // neue Sprache: Oberfläche neu aufbauen (nach dem Speichern im Konto)
  });

  document.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('blur', closeCtx);
  window.addEventListener('resize', closeCtx);
  document.addEventListener('scroll', closeCtx, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && ctxMenu) { closeCtx(); ev.stopPropagation(); } }, true);

  document.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.target.closest('input, textarea, select, dialog') || $('#app').classList.contains('hidden')) return;
    const it = state.current;
    switch (ev.key) {
      case 'j': case 'n': case 'ArrowDown': if (ev.key === 'ArrowDown' && ev.target.closest('.reader-pane')) return; step(1); break;
      case 'k': case 'p': case 'ArrowUp': if (ev.key === 'ArrowUp' && ev.target.closest('.reader-pane')) return; step(-1); break;
      case 's': if (it) setStar(it, !has(it, S.STAR)); break;
      case 'm': if (it) setRead(it, !has(it, S.READ)); break;
      case 'v': case 'o': if (it) openItemOriginal(it); break;
      case 'c': if (it) copyLink(itemLink(it)); break;
      case 'f': if (it) toggleFulltext(); break;
      case 'z': if (it) aiSummary(); break;
      case 't': { const b = $('[data-act="labels"]'); if (b) openLabelPop(b); break; }
      case 'r': reloadAll().catch(handleErr); break;
      case '1': showBoard('cat'); break;
      case '2': showBoard('feed'); break;
      case 'ArrowLeft': if (state.view && state.view.board) scrollBoard(-1); else return; break;
      case 'ArrowRight': if (state.view && state.view.board) scrollBoard(1); else return; break;
      case 'Escape': if (ctxMenu) { closeCtx(); break; } if (labelPop) { closeLabelPop(); break; } $('#app').classList.remove('reading', 'menu-open'); break;
      default: return;
    }
    ev.preventDefault();
  });

  // Zähler regelmäßig aktualisieren
  setInterval(() => { if (state.cfg && state.cfg.auth && !document.hidden) refreshCounts(); }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.cfg && state.cfg.auth) refreshCounts(); });
}

bind();
Account.bind();
// Defekte Vorschaubilder entfernen (ohne Inline-Skript, wegen Content-Security-Policy)
document.addEventListener('error', (ev) => { const t = ev.target; if (t && t.matches && t.matches('img.thumb, img.bthumb')) t.remove(); }, true);
Account.boot();
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
