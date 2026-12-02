#!/usr/bin/env node
/*
 * FreshReader – Server mit Benutzerverwaltung und TOTP-2FA
 * ---------------------------------------------------------
 * - liefert die Web-Oberfläche aus (index.html, app.js, …)
 * - Benutzerkonten (Passwörter mit scrypt), Sitzungen per HttpOnly-Cookie
 * - optionale Zwei-Faktor-Anmeldung (TOTP, RFC 6238) mit Wiederherstellungscodes
 * - pro Benutzer genau eine FreshRSS-Verbindung (Token AES-256-GCM-verschlüsselt gespeichert)
 * - leitet /api/greader.php/... mit dem Token des angemeldeten Benutzers an FreshRSS weiter
 * - /fulltext lädt Originalseiten für die Volltext-Ansicht (mit Schutz vor Zugriffen ins interne Netz)
 *
 * Keine externen Pakete nötig – nur Node.js ≥ 18.
 *
 * Umgebungsvariablen (alle optional):
 *   PORT=8080            Port
 *   HOST=127.0.0.1       Adresse (für Docker/Server: 0.0.0.0)
 *   DATA_DIR=./data      Speicherort für Benutzerdaten und Schlüssel
 *   TRUST_PROXY=1        hinter Reverse-Proxy: X-Forwarded-For/-Proto auswerten
 *   SECURE_COOKIE=1      Cookie nur über HTTPS senden (bei TRUST_PROXY + HTTPS automatisch)
 *   SESSION_DAYS=30      Gültigkeit einer Anmeldung
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');

const ROOT = __dirname;
const PORT = parseInt(process.env.PORT || '8080', 10);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const FORCE_SECURE = process.env.SECURE_COOKIE === '1';
const SESSION_DAYS = Math.max(1, parseInt(process.env.SESSION_DAYS || '30', 10));
const COOKIE = 'fr_sid';
const ISSUER = 'FreshReader';
const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/account.js': ['account.js', 'text/javascript; charset=utf-8'],
  '/qr.js': ['qr.js', 'text/javascript; charset=utf-8'],
  '/i18n.js': ['i18n.js', 'text/javascript; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
  '/icons/icon-192.png': ['icons/icon-192.png', 'image/png'],
  '/icons/icon-512.png': ['icons/icon-512.png', 'image/png'],
  '/icons/maskable-512.png': ['icons/maskable-512.png', 'image/png'],
  '/icons/apple-touch-icon.png': ['icons/apple-touch-icon.png', 'image/png'],
};

/* =========================================================================
 * Speicher (JSON-Datei, atomar geschrieben) + Schlüssel
 * ========================================================================= */
fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
const DB_FILE = path.join(DATA_DIR, 'db.json');
const KEY_FILE = path.join(DATA_DIR, 'secret.key');

function loadKey() {
  if (process.env.FRESHREADER_SECRET) return crypto.createHash('sha256').update(process.env.FRESHREADER_SECRET).digest();
  if (!fs.existsSync(KEY_FILE)) fs.writeFileSync(KEY_FILE, crypto.randomBytes(32).toString('base64'), { mode: 0o600 });
  const k = Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'base64');
  if (k.length !== 32) throw new Error('secret.key ist beschädigt');
  return k;
}
const KEY = loadKey();

// Versionsnummer: kommt beim Docker-Build aus dem Git-Tag (z. B. v1.2.0), lokal „dev“
const APP_VERSION = (process.env.APP_VERSION || 'dev').trim();
const GITHUB_API = (process.env.GITHUB_API || 'https://api.github.com').replace(/\/+$/, ''); // GITHUB_API nur für Tests
let db = { version: 1, users: [], sessions: [] };
if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
if (!Array.isArray(db.devices)) db.devices = []; // gekoppelte Geräte (z. B. Wear-OS-Uhr)
let saveTimer = null;
function saveDb(now = false) {
  const write = () => {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, DB_FILE);
  };
  clearTimeout(saveTimer);
  if (now) write(); else saveTimer = setTimeout(write, 150);
}

/* KI-Zusammenfassungen: eigener Zwischenspeicher pro Benutzer (data/ai-cache.json), 30 Tage */
const AI_CACHE_FILE = path.join(DATA_DIR, 'ai-cache.json');
const AI_CACHE_DAYS = 30;
const AI_CACHE_MAX = 5000; // pro Benutzer
let aiCache = {};
try { if (fs.existsSync(AI_CACHE_FILE)) aiCache = JSON.parse(fs.readFileSync(AI_CACHE_FILE, 'utf8')) || {}; } catch { aiCache = {}; }
let aiCacheTimer = null;
function pruneAiCache() {
  const limit = Date.now() - AI_CACHE_DAYS * 864e5;
  const ids = new Set(db.users.map((u) => u.id));
  for (const uid of Object.keys(aiCache)) {
    if (!ids.has(uid)) { delete aiCache[uid]; continue; }
    const m = aiCache[uid];
    let entries = Object.entries(m).filter(([, v]) => v && v.t > limit);
    if (entries.length > AI_CACHE_MAX) entries = entries.sort((a, b) => b[1].t - a[1].t).slice(0, AI_CACHE_MAX);
    aiCache[uid] = Object.fromEntries(entries);
    if (!entries.length) delete aiCache[uid];
  }
}
function saveAiCache() {
  clearTimeout(aiCacheTimer);
  aiCacheTimer = setTimeout(() => {
    try {
      const tmp = AI_CACHE_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(aiCache), { mode: 0o600 });
      fs.renameSync(tmp, AI_CACHE_FILE);
    } catch (e) { console.error('KI-Zwischenspeicher:', e.message); }
  }, 1000);
}
const aiKey = (id) => String(id || '').slice(0, 300);
function getAiCached(uid, id) {
  const v = aiCache[uid] && aiCache[uid][aiKey(id)];
  return v && v.t > Date.now() - AI_CACHE_DAYS * 864e5 ? v : null;
}
function putAiCached(uid, id, v) {
  if (!id) return;
  (aiCache[uid] = aiCache[uid] || {})[aiKey(id)] = { points: v.points, model: v.model, t: Date.now() };
  saveAiCache();
}

function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const ct = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
function decrypt(b64) {
  const buf = Buffer.from(b64, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
}
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/* =========================================================================
 * Passwörter (scrypt)
 * ========================================================================= */
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
function hashPassword(pw) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(pw, salt, 32, SCRYPT, (err, key) => (err ? reject(err) : resolve({ alg: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, salt: salt.toString('base64'), hash: key.toString('base64') })));
  });
}
const DUMMY_PW = { alg: 'scrypt', N: SCRYPT.N, r: 8, p: 1, salt: crypto.randomBytes(16).toString('base64'), hash: crypto.randomBytes(32).toString('base64') };
function verifyPassword(pw, rec) {
  rec = rec || DUMMY_PW;
  return new Promise((resolve) => {
    crypto.scrypt(String(pw), Buffer.from(rec.salt, 'base64'), 32, { N: rec.N, r: rec.r, p: rec.p, maxmem: SCRYPT.maxmem }, (err, key) => {
      if (err) return resolve(false);
      const ref = Buffer.from(rec.hash, 'base64');
      resolve(ref.length === key.length && crypto.timingSafeEqual(ref, key));
    });
  });
}
function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Das Passwort muss mindestens 10 Zeichen lang sein.';
  if (pw.length > 200) return 'Das Passwort ist zu lang.';
  return null;
}
const USERNAME_RE = /^[A-Za-z0-9._-]{3,32}$/;

/* =========================================================================
 * TOTP (RFC 6238, SHA-1, 6 Stellen, 30 s)
 * ========================================================================= */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Encode(buf) {
  let bits = 0; let val = 0; let out = '';
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function base32Decode(str) {
  const s = str.replace(/=+$/, '').replace(/\s+/g, '').toUpperCase();
  let bits = 0; let val = 0; const out = [];
  for (const ch of s) { const i = B32.indexOf(ch); if (i < 0) continue; val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
function hotp(secretBuf, counter) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', secretBuf).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 1000000).padStart(6, '0');
}
// Gibt den verwendeten Zeitschritt zurück (oder -1); lastCounter verhindert Wiederverwendung eines Codes
function verifyTotp(secretB32, code, lastCounter = -1) {
  code = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return -1;
  const secret = base32Decode(secretB32);
  const now = Math.floor(Date.now() / 1000 / 30);
  let hit = -1;
  for (const c of [now - 1, now, now + 1]) if (safeEq(hotp(secret, c), code)) hit = c;
  return hit > lastCounter ? hit : -1;
}
function newRecoveryCodes() {
  const codes = Array.from({ length: 10 }, () => {
    const s = base32Encode(crypto.randomBytes(5)).toLowerCase();
    return s.slice(0, 4) + '-' + s.slice(4, 8);
  });
  return { codes, hashes: codes.map((c) => sha256(c)) };
}

/* =========================================================================
 * Anmeldeversuche begrenzen
 * ========================================================================= */
const attempts = new Map(); // key → { n, until, first }
function limited(key) {
  const a = attempts.get(key);
  return a && a.until > Date.now() ? Math.ceil((a.until - Date.now()) / 60000) : 0;
}
function fail(key, max = 5, lockMin = 15) {
  const now = Date.now();
  let a = attempts.get(key);
  if (!a || now - a.first > lockMin * 60000) a = { n: 0, until: 0, first: now };
  a.n++;
  if (a.n >= max) { a.until = now + lockMin * 60000; a.n = 0; a.first = now; }
  attempts.set(key, a);
}
const clearFails = (key) => attempts.delete(key);
setInterval(() => { const now = Date.now(); for (const [k, a] of attempts) if (a.until < now && now - a.first > 3600e3) attempts.delete(k); }, 600e3).unref();

const tickets = new Map(); // 2FA-Zwischenschritt: ticket → { userId, exp, tries }

/* =========================================================================
 * HTTP-Hilfen
 * ========================================================================= */
function clientIp(req) {
  if (TRUST_PROXY && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return req.socket.remoteAddress || '';
}
function isHttps(req) {
  return FORCE_SECURE || req.socket.encrypted || (TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
}
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  'img-src * data: blob:',
  'media-src * data: blob:',
  'frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com',
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
function baseHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}
function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  if (res.headersSent) return;
  if (res.lang === 'en' && status >= 400 && typeof body === 'string' && type.startsWith('text/plain')) body = I18N.tr(body);
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(body);
}
/* Sprache der Antwort (Fehlermeldungen, KI): X-Lang-Kopfzeile der Apps, Cookie fr_lang vom Reader oder Accept-Language */
const I18N = require('./i18n.js');
function reqLang(req) {
  const h = String(req.headers['x-lang'] || '').toLowerCase();
  if (h === 'de' || h === 'en') return h;
  const c = /(?:^|;\s*)fr_lang=(de|en)\b/.exec(String(req.headers.cookie || ''));
  if (c) return c[1];
  const al = String(req.headers['accept-language'] || '').toLowerCase();
  return /^en\b/.test(al) ? 'en' : 'de';
}
const DATA_WORDS = new Set(['(ohne Titel)', 'Sonstige', 'Ohne Rubrik']); // Platzhalter in Listen der Uhr
function trData(v) {
  if (typeof v === 'string') return DATA_WORDS.has(v) ? I18N.tr(v) : v;
  if (Array.isArray(v)) return v.map(trData);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = trData(v[k]); return o; }
  return v;
}
const json = (res, status, obj, extra) => {
  if (res.lang === 'en' && obj && typeof obj.error === 'string') obj = { ...obj, error: I18N.tr(obj.error) };
  if (res.lang === 'en' && res.trData && obj) obj = trData(obj);
  return send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8', extra);
};
function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Anfrage zu groß'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const b = await readBody(req, 64 * 1024);
  try { return b.length ? JSON.parse(b.toString('utf8')) : {}; } catch { throw Object.assign(new Error('Ungültige Anfrage'), { status: 400 }); }
}
function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
}
// Schutz gegen Cross-Site-Anfragen: Schreibzugriffe brauchen den eigenen Header und dürfen nicht von fremden Seiten kommen
function sameOriginWrite(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  if (req.headers['x-requested-with'] !== 'FreshReader') return false;
  const origin = req.headers.origin;
  if (origin && origin !== 'null') {
    try {
      const o = new URL(origin);
      const host = (TRUST_PROXY && req.headers['x-forwarded-host']) || req.headers.host;
      if (o.host !== host) return false;
    } catch { return false; }
  }
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  return true;
}

/* =========================================================================
 * Sitzungen
 * ========================================================================= */
function setSessionCookie(req, res, token, maxAgeSec) {
  const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSec}`];
  if (isHttps(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}
function createSession(req, res, user) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  db.sessions.push({ hash: sha256(token), userId: user.id, created: now, seen: now, expires: now + SESSION_DAYS * 864e5, ip: clientIp(req), ua: String(req.headers['user-agent'] || '').slice(0, 160) });
  user.lastLogin = now;
  saveDb();
  setSessionCookie(req, res, token, SESSION_DAYS * 86400);
}
function currentSession(req) {
  const tok = parseCookies(req)[COOKIE];
  if (!tok || tok.length > 100) return null;
  const h = sha256(tok);
  const s = db.sessions.find((x) => safeEq(x.hash, h));
  if (!s || s.expires < Date.now()) return null;
  const user = db.users.find((u) => u.id === s.userId);
  if (!user || user.disabled) return null;
  if (Date.now() - s.seen > 3600e3) { s.seen = Date.now(); s.expires = Date.now() + SESSION_DAYS * 864e5; saveDb(); }
  return { s, user };
}
function dropSessions(userId, exceptHash = null) {
  db.sessions = db.sessions.filter((x) => x.userId !== userId || x.hash === exceptHash);
  saveDb();
}
pruneAiCache();
setInterval(() => { pruneAiCache(); saveAiCache(); }, 864e5).unref();
setInterval(() => { const n = db.sessions.length; db.sessions = db.sessions.filter((x) => x.expires > Date.now()); if (db.sessions.length !== n) saveDb(); }, 3600e3).unref();

function publicUser(u) {
  return {
    id: u.id, username: u.username, role: u.role, totp: !!(u.totp && u.totp.enabled), mustChangePassword: !!u.mustChangePassword,
    freshrss: u.freshrss ? { api: u.freshrss.api, user: u.freshrss.user, connectedAt: u.freshrss.connectedAt } : null,
    recoveryLeft: u.totp && u.totp.enabled ? (u.totp.recovery || []).length : 0,
    ai: u.ai ? { model: u.ai.model, hint: u.ai.hint, connectedAt: u.ai.connectedAt } : null,
    aiLocal: u.aiLocal ? { url: u.aiLocal.url, model: u.aiLocal.model, hint: u.aiLocal.hint || '', connectedAt: u.aiLocal.connectedAt } : null,
    aiActive: aiActive(u),
    ...(u.role === 'admin' ? { updates: updInfo() } : {}),
    createdAt: u.createdAt, lastLogin: u.lastLogin || null,
  };
}
const admins = () => db.users.filter((u) => u.role === 'admin' && !u.disabled);

/* =========================================================================
 * FreshRSS
 * ========================================================================= */
function normalizeApi(u) {
  u = String(u || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  if (!/\/api\/greader\.php$/i.test(u)) u = u.replace(/(\/api|\/i|\/p\/i|\/p)$/i, '') + '/api/greader.php';
  const p = new URL(u);
  if (!['http:', 'https:'].includes(p.protocol)) throw new Error('Nur http/https erlaubt');
  return p.href.replace(/\/+$/, '');
}
async function freshLogin(api, user, pass) {
  const r = await fetch(api + '/accounts/ClientLogin', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ Email: user, Passwd: pass }).toString(),
  });
  const txt = await r.text();
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('FreshRSS: Benutzername oder API-Passwort falsch (oder API-Zugriff deaktiviert).'), { status: 400 });
  if (!r.ok) throw Object.assign(new Error(`FreshRSS antwortet mit HTTP ${r.status}.`), { status: 502 });
  const m = txt.match(/Auth=([^\s]+)/);
  if (!m) throw Object.assign(new Error('Unerwartete Antwort von FreshRSS – stimmt die Adresse?'), { status: 502 });
  return m[1];
}
async function proxyFreshRSS(req, res, user, subpath) {
  if (!user.freshrss) return send(res, 409, 'Kein FreshRSS-Konto verbunden', 'text/plain; charset=utf-8', { 'X-Reader-Error': 'freshrss' });
  if (!/^\/(accounts\/ClientLogin|reader\/api\/0\/)/.test(subpath.split('?')[0])) return send(res, 404, 'Not found');
  if (subpath.startsWith('/accounts/')) return send(res, 404, 'Not found'); // Anmeldung läuft über den Server
  const target = user.freshrss.api + subpath;
  const body = req.method === 'POST' ? await readBody(req, 2 * 1024 * 1024) : undefined;
  let r;
  try {
    r = await fetch(target, {
      method: req.method, body, redirect: 'manual', signal: AbortSignal.timeout(60000),
      headers: {
        Authorization: 'GoogleLogin auth=' + decrypt(user.freshrss.tokenEnc),
        Accept: 'application/json, text/plain, */*',
        ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
    });
  } catch (e) {
    return send(res, 502, 'FreshRSS nicht erreichbar: ' + (e.cause && e.cause.code ? e.cause.code : e.message), 'text/plain; charset=utf-8', { 'X-Reader-Error': 'upstream' });
  }
  const buf = Buffer.from(await r.arrayBuffer());
  const extra = {};
  if (r.status === 401) extra['X-Reader-Error'] = 'freshrss';
  send(res, r.status, buf, r.headers.get('content-type') || 'application/octet-stream', extra);
  // Neu favorisiert → KI-Zusammenfassung im Hintergrund vorbereiten
  if (body && r.ok && subpath.split('?')[0] === '/reader/api/0/edit-tag') {
    const f = new URLSearchParams(body.toString('utf8'));
    if (f.getAll('a').includes(ST.STAR)) aiBackground(user, f.getAll('i'), aiLangOf(user, res.lang));
  }
}

/* =========================================================================
 * Volltext: Originalseite laden (nur öffentliche Adressen)
 * ========================================================================= */
/** IPv6-Adresse in 8 Zahlenblöcke zerlegen (inkl. „::“-Kurzform und eingebetteter IPv4), sonst null. */
function ipv6Words(ip) {
  let s = ip.toLowerCase().split('%')[0];
  const m = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (m) {
    const b = m[2].split('.').map(Number);
    if (b.some((x) => x > 255)) return null;
    s = m[1] + ((b[0] << 8) | b[1]).toString(16) + ':' + ((b[2] << 8) | b[3]).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 1 ? fill !== 0 : fill < 1) return null;
  const words = [...head, ...Array(halves.length === 2 ? fill : 0).fill('0'), ...tail].map((w) => parseInt(w, 16));
  return words.length === 8 && words.every((w) => w >= 0 && w <= 0xffff) ? words : null;
}
/** true = Adresse gehört nicht ins öffentliche Internet (lokal, privat, Link-Local, Multicast, reserviert …). */
function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const w = ipv6Words(ip);
  if (!w) return true; // unbekanntes Format → sicherheitshalber sperren
  const v4 = (hi, lo) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  const zero = (n) => w.slice(0, n).every((x) => x === 0);
  if (zero(5) && w[5] === 0xffff) return privateIp(v4(w[6], w[7]));       // ::ffff:a.b.c.d (IPv4-mapped)
  if (zero(6)) return true;                                               // ::, ::1, ::a.b.c.d
  if (w[0] === 0x64 && w[1] === 0xff9b) return privateIp(v4(w[6], w[7])); // NAT64
  if (w[0] === 0x2002) return privateIp(v4(w[1], w[2]));                 // 6to4
  return (w[0] & 0xfe00) === 0xfc00 || (w[0] & 0xffc0) === 0xfe80 || (w[0] & 0xff00) === 0xff00 || w[0] === 0x2001 && w[1] === 0xdb8;
}
/** Namensauflösung, die nur öffentliche Adressen zulässt – wird direkt beim Verbindungsaufbau benutzt,
 *  damit eine Adresse zwischen Prüfung und Verbindung nicht umgebogen werden kann (DNS-Rebinding). */
function publicLookup(hostname, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  require('dns').lookup(hostname, { all: true }, (err, list) => {
    if (err) return cb(err);
    if (!list.length || list.some((a) => privateIp(a.address))) {
      return cb(Object.assign(new Error('Interne Adressen sind für Volltext nicht erlaubt'), { status: 403, code: 'EPRIVATE' }));
    }
    if (opts && opts.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
}
function assertPublicUrl(u) {
  const url = new URL(u);
  if (!['http:', 'https:'].includes(url.protocol)) throw Object.assign(new Error('Nur http/https erlaubt'), { status: 400 });
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && privateIp(host)) throw Object.assign(new Error('Interne Adressen sind für Volltext nicht erlaubt'), { status: 403 });
  return url;
}
const FETCH_MAX = 8 * 1024 * 1024;
/** Eine Anfrage an eine öffentliche Adresse (ohne Weiterleitungen), Antwort max. 8 MB, entpackt. */
function publicRequest(url) {
  const mod = url.protocol === 'https:' ? require('https') : http;
  return new Promise((resolve, reject) => {
    const req = mod.request(url, {
      method: 'GET', lookup: publicLookup, timeout: 20000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.7',
        'Accept-Encoding': 'gzip, deflate, br',
      },
    }, (res) => {
      const enc = String(res.headers['content-encoding'] || '').toLowerCase();
      const zlib = require('zlib');
      const body = enc === 'gzip' ? res.pipe(zlib.createGunzip()) : enc === 'deflate' ? res.pipe(zlib.createInflate())
        : enc === 'br' ? res.pipe(zlib.createBrotliDecompress()) : res;
      const parts = []; let size = 0; let done = false;
      const finish = () => { if (done) return; done = true; resolve({ status: res.statusCode, headers: res.headers, buf: Buffer.concat(parts) }); };
      body.on('data', (c) => { size += c.length; if (size > FETCH_MAX) { finish(); req.destroy(); } else parts.push(c); });
      body.on('end', finish);
      body.on('error', (e) => (parts.length ? finish() : reject(e)));
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('Zeitüberschreitung'), { status: 504 })));
    req.on('error', reject);
    req.end();
  });
}
async function fetchPublic(u) {
  let url = assertPublicUrl(u); let r;
  for (let hop = 0; hop < 6; hop++) {
    r = await publicRequest(url);
    if (r.status >= 300 && r.status < 400 && r.headers.location) { url = assertPublicUrl(new URL(r.headers.location, url).href); continue; }
    break;
  }
  return { status: r.status, buf: r.buf, url: url.href, type: String(r.headers['content-type'] || '') };
}
async function fulltext(req, res) {
  const u = new URL(req.url, 'http://x').searchParams.get('url') || '';
  const { status, buf, url, type } = await fetchPublic(u);
  send(res, status, buf, 'application/octet-stream', {
    'X-Final-Url': url.replace(/[\r\n]/g, ''), 'X-Content-Type': type.replace(/[\r\n]/g, ''),
    'Content-Disposition': 'attachment', 'Content-Security-Policy': 'sandbox',
  });
}

/* =========================================================================
 * Gekoppelte Geräte (Wear-OS-Uhr)
 *  Kopplung wie beim Fernseher: Die Uhr fordert einen Code an und zeigt ihn an, der Benutzer
 *  bestätigt ihn angemeldet im Reader (Einstellungen → Uhr verbinden). Danach erhält die Uhr
 *  ein eigenes Zugangs-Token (nur als SHA-256 gespeichert, jederzeit im Reader widerrufbar).
 * ========================================================================= */
const PAIR_TTL = 10 * 60e3;
const pairings = new Map(); // sha256(poll) → { code, name, expires, token?, userName? }
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newUserCode() {
  const b = crypto.randomBytes(8); let s = '';
  for (let i = 0; i < 8; i++) s += CODE_ABC[b[i] % CODE_ABC.length];
  return s.slice(0, 4) + '-' + s.slice(4);
}
const normCode = (c) => { const x = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return x.length === 8 ? x.slice(0, 4) + '-' + x.slice(4) : ''; };
setInterval(() => { const now = Date.now(); for (const [k, v] of pairings) if (v.expires < now) pairings.delete(k); }, 60e3).unref();

async function devicePairStart(req, res, ip) {
  const rk = 'pairstart:' + ip;
  if (limited(rk)) return json(res, 429, { error: 'Zu viele Kopplungsversuche – bitte später erneut versuchen.' });
  fail(rk, 20, 10); // max. 20 Codes in 10 Minuten pro Adresse
  if (pairings.size > 1000) return json(res, 429, { error: 'Zu viele offene Kopplungen – bitte später erneut versuchen.' });
  let body = {}; try { body = await readJson(req); } catch { /* ohne Angaben ok */ }
  const name = String((body && body.name) || 'Uhr').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || 'Uhr';
  let code; do { code = newUserCode(); } while ([...pairings.values()].some((p) => p.code === code));
  const poll = crypto.randomBytes(32).toString('base64url');
  pairings.set(sha256(poll), { code, name, expires: Date.now() + PAIR_TTL });
  return json(res, 200, { code, poll, expiresIn: PAIR_TTL / 1000, interval: 3 });
}
async function devicePairPoll(req, res) {
  let body = {}; try { body = await readJson(req); } catch { return json(res, 400, { error: 'Ungültig' }); }
  const key = sha256(String((body && body.poll) || ''));
  const p = pairings.get(key);
  if (!p || p.expires < Date.now()) { pairings.delete(key); return json(res, 410, { error: 'Code abgelaufen – bitte neu starten.' }); }
  if (!p.token) return json(res, 202, { pending: true });
  pairings.delete(key);
  return json(res, 200, { token: p.token, user: p.userName });
}
async function devicePairApprove(req, res, me) {
  const rk = 'pairok:' + me.id;
  if (limited(rk)) return json(res, 429, { error: 'Zu viele falsche Codes – bitte in einigen Minuten erneut versuchen.' });
  let body = {}; try { body = await readJson(req); } catch { return json(res, 400, { error: 'Ungültig' }); }
  const code = normCode(body && body.code);
  const entry = code && [...pairings.values()].find((p) => p.code === code && !p.token && p.expires > Date.now());
  if (!entry) { fail(rk, 8, 10); return json(res, 404, { error: 'Code nicht gefunden oder abgelaufen. Bitte den Code auf der Uhr prüfen.' }); }
  clearFails(rk);
  const token = crypto.randomBytes(32).toString('base64url');
  const dev = { id: crypto.randomBytes(6).toString('hex'), userId: me.id, hash: sha256(token), name: entry.name, created: Date.now(), lastUsed: null };
  db.devices.push(dev); saveDb();
  entry.token = token; entry.userName = me.username;
  return json(res, 200, { ok: true, device: { id: dev.id, name: dev.name } });
}
function currentDevice(req) {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,100})$/.exec(String(req.headers.authorization || ''));
  if (!m) return null;
  const h = sha256(m[1]);
  const d = db.devices.find((x) => safeEq(x.hash, h));
  if (!d) return null;
  const user = db.users.find((u) => u.id === d.userId);
  if (!user || user.disabled) return null;
  if (!d.lastUsed || Date.now() - d.lastUsed > 3600e3) { d.lastUsed = Date.now(); saveDb(); }
  return { d, user };
}

/* ---------- KI-Zusammenfassung eines Artikels (Uhr, Hintergrund) ----------
 * Text aus dem Feed, bei kurzem Anriss von der Originalseite. Gleichzeitige Anfragen für denselben Artikel
 * teilen sich eine Berechnung (aiInflight). */
const aiInflight = new Map();
const aiJobKey = (u, id, lang) => u.id + '|' + aiId(id, lang);
function summarizeItem(u, id, lang) {
  const c = getAiCached(u.id, aiId(id, lang));
  if (c) return Promise.resolve({ points: c.points, model: c.model, cached: true });
  const key = aiJobKey(u, id, lang);
  if (aiInflight.has(key)) return aiInflight.get(key);
  const job = (async () => {
    const it = await itemById(u, id);
    let text = htmlText(itemHtmlRaw(it)).replace(/\s+/g, ' ');
    const link = itemUrl(it);
    if (text.length < 600 && link) { // nur Anriss im Feed → Originalseite laden
      try { const f = await fetchPublic(link); if (f.status < 400) { const t = pageText(f.buf.toString('utf8')).replace(/\s+/g, ' '); if (t.length > text.length) text = t; } } catch { /* Anriss reicht */ }
    }
    text = text.slice(0, 40000);
    if (text.length < 80) { const e = new Error('Zu wenig Text für eine Zusammenfassung.'); e.status = 400; throw e; }
    const r = await aiSummarize(u, decodeEnt(it.title || ''), text, lang);
    putAiCached(u.id, aiId(id, lang), r);
    if (it.id && it.id !== id) putAiCached(u.id, aiId(it.id, lang), r);
    return r;
  })();
  aiInflight.set(key, job);
  job.finally(() => aiInflight.delete(key)).catch(() => {});
  return job;
}
/* Neue Favoriten im Hintergrund zusammenfassen (Einstellung „aiStarBg“, Standard: an).
   Eine Warteschlange für alle Benutzer, nacheinander abgearbeitet – schont Gemini-Kontingent und lokalen PC. */
const aiQueue = [];
let aiQueueBusy = false;
function aiBackground(u, ids, lang) {
  if (!u || !aiActive(u) || (u.prefs && u.prefs.aiStarBg === false)) return;
  for (const id of ids) {
    if (!id || getAiCached(u.id, aiId(id, lang)) || aiQueue.some((q) => q.u.id === u.id && q.id === id && q.lang === lang)) continue;
    if (aiQueue.length >= 200) break;
    aiQueue.push({ u, id, lang });
  }
  aiQueueRun();
}
async function aiQueueRun() {
  if (aiQueueBusy) return;
  aiQueueBusy = true;
  while (aiQueue.length) {
    const { u, id, lang } = aiQueue.shift();
    const user = db.users.find((x) => x.id === u.id); // Benutzer könnte inzwischen gelöscht sein
    if (!user || !aiActive(user)) continue;
    try { await summarizeItem(user, id, lang); } catch (e) { console.warn('KI im Hintergrund:', e.message); }
  }
  aiQueueBusy = false;
}

/* ---------- App-Updates (Android-, Wear-OS- und Windows-App) über die GitHub-Releases ----------
 * Der Server fragt GitHub (bei privatem Repository mit dem vom Admin hinterlegten Token) und reicht die APK an
 * die angemeldete App bzw. die verbundene Uhr weiter – die Geräte brauchen selbst keinen GitHub-Zugang. */
const UPDATE_REPO_DEFAULT = (process.env.UPDATE_REPO || 'hyper22022/freshreader').trim();
const UPD_KINDS = {
  android: /^FreshReader-(\d+\.\d+\.\d+)\.apk$/,
  wear: /^FreshReader-(?:WearOS|Uhr)-(\d+\.\d+\.\d+)\.apk$/, // „Uhr“ = alter Name bis 1.0.0
  windows: /^FreshReader_(\d+\.\d+\.\d+)_x64-setup\.exe$/,
};
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
let updCache = null;
function updErr(status, msg) { const e = new Error(msg); e.status = status; return e; }
function updCfg() {
  const u = db.updates || {};
  let token = '';
  try { token = u.tokenEnc ? decrypt(u.tokenEnc) : ''; } catch { token = ''; }
  return { repo: u.repo || UPDATE_REPO_DEFAULT, token };
}
function updInfo() {
  const u = db.updates || {};
  return { repo: u.repo || UPDATE_REPO_DEFAULT, hint: u.hint || '', setAt: u.setAt || null };
}
function ghFetch(url, token, opts = {}) {
  const headers = { 'User-Agent': 'FreshReader', 'X-GitHub-Api-Version': '2022-11-28', Accept: 'application/vnd.github+json', ...(opts.headers || {}) };
  if (token) headers.Authorization = 'Bearer ' + token;
  return fetch(url, { method: 'GET', redirect: opts.redirect || 'follow', headers, signal: AbortSignal.timeout(opts.timeout || 20000) });
}
async function latestRelease(cfg, force) {
  const key = cfg.repo + '|' + (cfg.token ? sha256(cfg.token) : '');
  if (!force && updCache && updCache.key === key && Date.now() - updCache.t < 600e3) return updCache.rel;
  let r;
  try { r = await ghFetch(`${GITHUB_API}/repos/${cfg.repo}/releases/latest`, cfg.token); }
  catch { throw updErr(502, 'GitHub ist nicht erreichbar.'); }
  if (r.status === 404) throw updErr(404, cfg.token ? 'Kein Release gefunden oder der Token hat keinen Zugriff auf dieses Repository.' : 'Kein Release gefunden. Ist das Repository privat, muss ein Administrator unter „Konto → App-Updates“ einen GitHub-Token hinterlegen.');
  if (r.status === 401 || r.status === 403) throw updErr(502, 'GitHub verweigert den Zugriff (Token ungültig oder abgelaufen).');
  if (!r.ok) throw updErr(502, 'GitHub antwortet mit Fehler ' + r.status + '.');
  const j = await r.json();
  const rel = { tag: String(j.tag_name || ''), assets: (j.assets || []).map((a) => ({ id: a.id, name: String(a.name || ''), size: a.size || 0 })) };
  updCache = { key, t: Date.now(), rel };
  return rel;
}
function relAsset(rel, kind) {
  for (const a of rel.assets) { const m = UPD_KINDS[kind].exec(a.name); if (m) return { ...a, version: m[1] }; }
  return null;
}
async function handleAppUpdate(req, res, route, url) {
  const who = currentSession(req) || currentDevice(req);
  if (!who) return json(res, 401, { error: 'Nicht angemeldet' });
  const kind = url.searchParams.get('kind');
  if (!UPD_KINDS[kind]) return json(res, 400, { error: 'Unbekannte App' });
  if (route !== 'GET /app/update' && route !== 'GET /app/download') return json(res, 404, { error: 'Nicht gefunden' });
  const cfg = updCfg();
  const rel = await latestRelease(cfg, false);
  const a = relAsset(rel, kind);
  if (!a) return json(res, 404, { error: 'Im neuesten Release liegt keine passende APK.' });
  if (route === 'GET /app/update') return json(res, 200, { version: a.version, tag: rel.tag, size: a.size, name: a.name });
  // Download: GitHub leitet auf einen signierten Speicher-Link um – dorthin ohne Token weiter
  let r = await ghFetch(`${GITHUB_API}/repos/${cfg.repo}/releases/assets/${a.id}`, cfg.token, { headers: { Accept: 'application/octet-stream' }, redirect: 'manual', timeout: 30000 });
  const loc = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
  if (loc) r = await fetch(loc, { headers: { 'User-Agent': 'FreshReader' }, signal: AbortSignal.timeout(600000) });
  if (!r.ok || !r.body) return json(res, 502, { error: 'Download von GitHub fehlgeschlagen (' + r.status + ').' });
  const len = r.headers.get('content-length');
  res.writeHead(200, {
    'Content-Type': kind === 'windows' ? 'application/octet-stream' : 'application/vnd.android.package-archive',
    'Content-Disposition': `attachment; filename="${a.name.replace(/[^\w.-]/g, '_')}"`,
    'Cache-Control': 'no-store',
    ...(len ? { 'Content-Length': len } : {}),
  });
  try { await require('stream/promises').pipeline(require('stream').Readable.fromWeb(r.body), res); }
  catch { res.destroy(); } // Verbindung abgebrochen
}

/* ---------- Schnittstelle für die Uhr (/watch/*): kompaktes JSON statt Google-Reader-API ---------- */
const ST = { ALL: 'user/-/state/com.google/reading-list', READ: 'user/-/state/com.google/read', STAR: 'user/-/state/com.google/starred' };
async function frCall(user, sub, { params, form } = {}) {
  if (!user.freshrss) throw Object.assign(new Error('Kein FreshRSS-Konto verbunden – bitte im Reader unter „Konto & Sicherheit“ verbinden.'), { status: 409 });
  const qs = new URLSearchParams({ output: 'json', ...(params || {}) });
  let body;
  if (form) { body = new URLSearchParams(); for (const [k, v] of Object.entries(form)) (Array.isArray(v) ? v : [v]).forEach((x) => { if (x != null) body.append(k, x); }); }
  let r;
  try {
    r = await fetch(user.freshrss.api + sub + '?' + qs, {
      method: form ? 'POST' : 'GET', body: body ? body.toString() : undefined, redirect: 'manual', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'GoogleLogin auth=' + decrypt(user.freshrss.tokenEnc), Accept: 'application/json, text/plain, */*', ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    });
  } catch (e) { throw Object.assign(new Error('FreshRSS nicht erreichbar'), { status: 502 }); }
  if (r.status === 401) throw Object.assign(new Error('FreshRSS-Anmeldung abgelaufen – bitte im Reader neu verbinden.'), { status: 409 });
  if (!r.ok) throw Object.assign(new Error(`FreshRSS antwortet mit HTTP ${r.status}`), { status: 502 });
  return r;
}
const frJson = async (user, sub, opt) => (await frCall(user, sub, opt)).json();
async function frEdit(user, form) {
  const T = (await (await frCall(user, '/reader/api/0/token')).text()).trim();
  await frCall(user, '/reader/api/0/edit-tag', { form: { ...form, T } });
}
async function frStarred(user) { // alle Favoriten (max. 1000)
  let out = []; let c;
  for (let i = 0; i < 4; i++) {
    const r = await frJson(user, '/reader/api/0/stream/contents/' + ST.STAR, { params: { n: 250, ...(c ? { c } : {}) } });
    out = out.concat(r.items || []);
    c = r.continuation; if (!c) break;
  }
  return out;
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '', ndash: '–', mdash: '—', hellip: '…', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', sbquo: '‚', laquo: '«', raquo: '»', euro: '€', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', deg: '°', times: '×' };
function decodeEnt(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch { return m; } }
    return Object.prototype.hasOwnProperty.call(ENT, e) ? ENT[e] : m;
  });
}
function htmlText(html) {
  return decodeEnt(String(html || '')
    .replace(/<(script|style|noscript|svg|figure|iframe|form|nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr|section|article)>/gi, '\n\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function pageText(html) { // Hauptinhalt einer Originalseite grob herauslösen
  const m = /<article\b[\s\S]*?<\/article>/i.exec(html) || /<main\b[\s\S]*?<\/main>/i.exec(html) || /<body\b[\s\S]*?<\/body>/i.exec(html);
  return htmlText(m ? m[0] : html);
}
const itemUrl = (it) => ((it.canonical && it.canonical[0]) || (it.alternate && it.alternate[0]) || {}).href || '';
const itemHtmlRaw = (it) => (it.content && it.content.content) || (it.summary && it.summary.content) || '';
function itemBrief(it) {
  const cats = it.categories || [];
  return { id: it.id, title: decodeEnt(it.title || '(ohne Titel)'), time: it.published || Math.floor(Number(it.crawlTimeMsec || 0) / 1000), read: cats.includes(ST.READ), starred: cats.includes(ST.STAR) };
}
const byTitle = (a, b) => a.title.localeCompare(b.title, 'de', { sensitivity: 'base' });
async function itemById(user, id) {
  const r = await frJson(user, '/reader/api/0/stream/items/contents', { form: { i: id } });
  const it = (r.items || [])[0];
  if (!it) throw Object.assign(new Error('Artikel nicht gefunden'), { status: 404 });
  return it;
}

// Streams der Uhr: feed/…, user/-/label/…, „all“ (alles) oder „nolabel“ (Feeds ohne Rubrik)
const WATCH_STREAM = /^(feed\/\S{1,300}|user\/-\/label\/[^\n]{1,200}|all|nolabel)$/;
const labelPath = (id) => id.replace(/^(user\/-\/label\/)([\s\S]*)$/, (m, a, b) => a + encodeURIComponent(b));
async function frSubs(user) {
  const subs = (await frJson(user, '/reader/api/0/subscription/list')).subscriptions || [];
  return subs.map((x) => ({ id: x.id, title: decodeEnt(x.title || x.id), labels: (x.categories || []).map((c) => ({ id: c.id, title: decodeEnt(c.label || String(c.id).replace(/^user\/-\/label\//, '')) })) }));
}
function inStream(subsById, stream, feedId) {
  if (stream === 'all') return true;
  if (stream.startsWith('feed/')) return feedId === stream;
  const s = subsById.get(feedId); const labels = s ? s.labels : [];
  if (stream === 'nolabel') return labels.length === 0;
  return labels.some((l) => l.id === stream);
}

async function handleWatch(req, res, route, url) {
  res.trData = true;
  const dev = currentDevice(req);
  if (!dev) return json(res, 401, { error: 'Uhr nicht (mehr) verbunden – bitte neu koppeln.' }, { 'X-Reader-Error': 'device' });
  const me = dev.user;
  const q = url.searchParams;
  const area = q.get('area') === 'fav' ? 'fav' : 'unread';

  if (route === 'GET /watch/me') return json(res, 200, { user: me.username, device: dev.d.name, ai: !!aiActive(me), freshrss: !!me.freshrss, version: APP_VERSION });
  if (route === 'POST /watch/logout') { db.devices = db.devices.filter((d) => d !== dev.d); saveDb(); return json(res, 200, { ok: true }); }

  // Übersicht: Feeds mit Anzahl (Ungelesen bzw. Favoriten), alphabetisch
  if (route === 'GET /watch/feeds') { // group=feed (Standard) oder folder (Rubriken)
    const group = q.get('group') === 'folder' ? 'folder' : 'feed';
    const subs = await frSubs(me);
    const byId = new Map(subs.map((s) => [s.id, s]));
    const perFeed = new Map(); // Feed-ID → { title, count }
    if (area === 'unread') {
      const uc = (await frJson(me, '/reader/api/0/unread-count')).unreadcounts || [];
      const cnt = new Map(uc.map((u) => [u.id, Number(u.count) || 0]));
      for (const s of subs) { const n = cnt.get(s.id) || 0; if (n > 0) perFeed.set(s.id, { title: s.title, count: n }); }
    } else {
      for (const it of await frStarred(me)) {
        const fid = (it.origin && it.origin.streamId) || 'unbekannt';
        const f = perFeed.get(fid) || { title: (byId.get(fid) || {}).title || decodeEnt((it.origin && it.origin.title) || 'Sonstige'), count: 0 };
        f.count++; perFeed.set(fid, f);
      }
    }
    let feeds;
    if (group === 'feed') {
      feeds = [...perFeed].map(([id, f]) => ({ id, title: f.title, count: f.count }));
    } else {
      const m = new Map();
      for (const [fid, f] of perFeed) {
        const s = byId.get(fid);
        const labels = s && s.labels.length ? s.labels : [{ id: 'nolabel', title: 'Ohne Rubrik' }];
        for (const l of labels) { const g = m.get(l.id) || { id: l.id, title: l.title, count: 0 }; g.count += f.count; m.set(l.id, g); }
      }
      feeds = [...m.values()];
    }
    feeds.sort(byTitle);
    const total = [...perFeed.values()].reduce((a, f) => a + f.count, 0);
    return json(res, 200, { area, group, total, feeds });
  }

  // Artikel eines Feeds (neueste zuerst)
  if (route === 'GET /watch/items') { // feed = Feed, Rubrik, „all“ oder „nolabel“
    const feed = String(q.get('feed') || '');
    if (!WATCH_STREAM.test(feed)) return json(res, 400, { error: 'Feed fehlt' });
    let items;
    if (area === 'unread' && feed !== 'nolabel') {
      const path = feed === 'all' ? ST.ALL : feed.startsWith('user/-/label/') ? labelPath(feed) : feed;
      items = (await frJson(me, '/reader/api/0/stream/contents/' + path, { params: { n: feed === 'all' ? 150 : 100, xt: ST.READ } })).items || [];
    } else {
      const byId = new Map((await frSubs(me)).map((s) => [s.id, s]));
      const src = area === 'unread'
        ? (await frJson(me, '/reader/api/0/stream/contents/' + ST.ALL, { params: { n: 250, xt: ST.READ } })).items || []
        : await frStarred(me);
      items = src.filter((it) => inStream(byId, feed, (it.origin && it.origin.streamId) || 'unbekannt'));
    }
    const list = items.map((it) => ({ ...itemBrief(it), feed: decodeEnt((it.origin && it.origin.title) || '') })).sort((a, b) => b.time - a.time);
    return json(res, 200, { area, feed, items: list });
  }

  // Einzelner Artikel: Kurztext (+ vorhandene KI-Zusammenfassung)
  if (route === 'GET /watch/item') {
    const it = await itemById(me, String(q.get('id') || ''));
    let text = htmlText(itemHtmlRaw(it));
    if (text.length > 6000) text = text.slice(0, 6000).replace(/\s+\S*$/, '') + ' …';
    const ai = getAiCached(me.id, aiId(it.id, aiLangOf(me, res.lang)));
    return json(res, 200, {
      ...itemBrief(it), feed: decodeEnt((it.origin && it.origin.title) || ''), url: itemUrl(it), text,
      ai: ai ? { points: ai.points, model: ai.model } : null, aiAvailable: !!aiActive(me),
    });
  }

  if (route === 'POST /watch/read') { // { ids: [...], read: true|false }
    const b = (await readJson(req)) || {};
    const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).filter((x) => typeof x === 'string' && x).slice(0, 200);
    if (!ids.length) return json(res, 400, { error: 'Keine Artikel' });
    await frEdit(me, b.read === false ? { i: ids, r: ST.READ } : { i: ids, a: ST.READ });
    return json(res, 200, { ok: true });
  }
  if (route === 'POST /watch/star') { // { id, on }
    const b = (await readJson(req)) || {};
    if (typeof b.id !== 'string' || !b.id) return json(res, 400, { error: 'Kein Artikel' });
    await frEdit(me, b.on === false ? { i: b.id, r: ST.STAR } : { i: b.id, a: ST.STAR });
    if (b.on !== false) aiBackground(me, [b.id], aiLangOf(me, res.lang));
    return json(res, 200, { ok: true });
  }
  if (route === 'POST /watch/read-all') { // { feed? } – ohne Feed: alle Ungelesenen
    const b = (await readJson(req)) || {};
    const f = typeof b.feed === 'string' && WATCH_STREAM.test(b.feed) ? b.feed : 'all';
    const T = (await (await frCall(me, '/reader/api/0/token')).text()).trim();
    const ts = String(Date.now() * 1000);
    const streams = f === 'nolabel' ? (await frSubs(me)).filter((x) => !x.labels.length).map((x) => x.id) : [f === 'all' ? ST.ALL : f];
    for (const s of streams) await frCall(me, '/reader/api/0/mark-all-as-read', { form: { s, ts, T } });
    return json(res, 200, { ok: true });
  }

  // KI-Kurzzusammenfassung (gemeinsamer Zwischenspeicher mit dem Reader)
  if (route === 'POST /watch/ai') {
    const b = (await readJson(req)) || {};
    const id = typeof b.id === 'string' ? b.id : '';
    if (!id) return json(res, 400, { error: 'Kein Artikel' });
    const c = getAiCached(me.id, aiId(id, aiLangOf(me, res.lang)));
    if (c) return json(res, 200, { points: c.points, model: c.model, cached: true });
    if (!aiActive(me)) return json(res, 409, { error: 'Keine KI eingerichtet (Reader → Konto & Sicherheit).' });
    if (!aiInflight.has(aiJobKey(me, id, aiLangOf(me, res.lang))) && !aiRate('ai:' + me.id)) return json(res, 429, { error: 'Bitte kurz warten – zu viele Anfragen.' });
    try {
      const r = await summarizeItem(me, id, aiLangOf(me, res.lang));
      return json(res, 200, r);
    } catch (e) { return json(res, e.status || 502, { error: e.message }); }
  }
  return json(res, 404, { error: 'Nicht gefunden' });
}

/* =========================================================================
 * Routen
 * ========================================================================= */
async function handleAuth(req, res, route) {
  const sess = currentSession(req);
  const me = sess && sess.user;
  const ip = clientIp(req);

  if (route === 'GET /auth/status') {
    return json(res, 200, { mode: 'server', version: APP_VERSION, setupNeeded: db.users.length === 0, user: me ? publicUser(me) : null });
  }

  if (route === 'POST /auth/setup') {
    if (db.users.length) return json(res, 403, { error: 'Die Einrichtung ist bereits abgeschlossen.' });
    const { username, password } = await readJson(req);
    if (!USERNAME_RE.test(username || '')) return json(res, 400, { error: 'Benutzername: 3–32 Zeichen, nur Buchstaben, Ziffern, . _ -' });
    const p = passwordProblem(password); if (p) return json(res, 400, { error: p });
    const u = { id: crypto.randomUUID(), username, role: 'admin', pw: await hashPassword(password), createdAt: Date.now(), freshrss: null, prefs: null, totp: null };
    db.users.push(u); saveDb(true);
    createSession(req, res, u);
    return json(res, 200, { ok: true, user: publicUser(u) });
  }

  if (route === 'POST /auth/login') {
    const { username, password } = await readJson(req);
    const key = 'ip:' + ip; const ukey = 'user:' + String(username || '').toLowerCase();
    const wait = limited(key) || limited(ukey);
    if (wait) return json(res, 429, { error: `Zu viele Fehlversuche. Bitte in ${wait} Min. erneut versuchen.` });
    const u = db.users.find((x) => x.username.toLowerCase() === String(username || '').toLowerCase() && !x.disabled);
    const ok = await verifyPassword(password || '', u && u.pw);
    if (!u || !ok) { fail(key, 10); fail(ukey); return json(res, 401, { error: 'Benutzername oder Passwort falsch.' }); }
    clearFails(ukey);
    if (u.totp && u.totp.enabled) {
      const ticket = crypto.randomBytes(24).toString('base64url');
      tickets.set(ticket, { userId: u.id, exp: Date.now() + 5 * 60000, tries: 0 });
      return json(res, 200, { needTotp: true, ticket });
    }
    createSession(req, res, u);
    return json(res, 200, { ok: true, user: publicUser(u) });
  }

  if (route === 'POST /auth/login/totp') {
    const { ticket, code } = await readJson(req);
    const t = tickets.get(String(ticket || ''));
    if (!t || t.exp < Date.now()) { tickets.delete(ticket); return json(res, 401, { error: 'Anmeldung abgelaufen – bitte erneut anmelden.', restart: true }); }
    const u = db.users.find((x) => x.id === t.userId);
    const ukey = 'totp:' + t.userId;
    const wait = limited(ukey);
    if (wait) return json(res, 429, { error: `Zu viele falsche Codes. Bitte in ${wait} Min. erneut versuchen.`, restart: true });
    const input = String(code || '').trim().toLowerCase();
    let ok = false;
    if (/^\d{6}$/.test(input.replace(/\s/g, ''))) {
      const c = verifyTotp(decrypt(u.totp.secretEnc), input, u.totp.lastCounter ?? -1);
      if (c >= 0) { u.totp.lastCounter = c; ok = true; }
    } else if (/^[a-z2-7]{4}-?[a-z2-7]{4}$/.test(input)) {
      const h = sha256(input.includes('-') ? input : input.slice(0, 4) + '-' + input.slice(4));
      const i = (u.totp.recovery || []).findIndex((x) => safeEq(x, h));
      if (i >= 0) { u.totp.recovery.splice(i, 1); ok = true; }
    }
    if (!ok) {
      fail(ukey); t.tries++;
      if (t.tries >= 5) tickets.delete(ticket);
      return json(res, 401, { error: 'Code ungültig.', restart: t.tries >= 5 });
    }
    tickets.delete(ticket); clearFails(ukey);
    createSession(req, res, u);
    return json(res, 200, { ok: true, user: publicUser(u) });
  }

  if (route === 'POST /auth/logout') {
    if (sess) { db.sessions = db.sessions.filter((x) => x !== sess.s); saveDb(); }
    res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
    return json(res, 200, { ok: true });
  }

  // ---- Gerät koppeln (Uhr): Code anfordern / auf Bestätigung warten – ohne Anmeldung ----
  if (route === 'POST /auth/device/start') return devicePairStart(req, res, ip);
  if (route === 'POST /auth/device/poll') return devicePairPoll(req, res, ip);

  // ---- ab hier nur angemeldet ----
  if (!me) return json(res, 401, { error: 'Nicht angemeldet' }, { 'X-Reader-Error': 'session' });
  if (route === 'POST /auth/device/approve') return devicePairApprove(req, res, me);
  if (route === 'GET /auth/devices') {
    return json(res, 200, { devices: db.devices.filter((d) => d.userId === me.id).map((d) => ({ id: d.id, name: d.name, created: d.created, lastUsed: d.lastUsed || null })) });
  }
  if (route === 'DELETE /auth/devices') {
    const id = new URL(req.url, 'http://x').searchParams.get('id');
    const n = db.devices.length;
    db.devices = db.devices.filter((d) => !(d.userId === me.id && d.id === id));
    if (db.devices.length === n) return json(res, 404, { error: 'Gerät nicht gefunden' });
    saveDb(); return json(res, 200, { ok: true });
  }

  if (route === 'POST /auth/password') {
    const { current, next } = await readJson(req);
    if (!(await verifyPassword(current || '', me.pw))) return json(res, 400, { error: 'Das aktuelle Passwort ist falsch.' });
    const p = passwordProblem(next); if (p) return json(res, 400, { error: p });
    me.pw = await hashPassword(next); me.mustChangePassword = false;
    dropSessions(me.id, sess.s.hash); saveDb(true);
    return json(res, 200, { ok: true, user: publicUser(me) });
  }
  if (route === 'POST /auth/sessions/revoke-others') {
    dropSessions(me.id, sess.s.hash);
    return json(res, 200, { ok: true });
  }

  // 2FA einrichten
  if (route === 'POST /auth/totp/setup') {
    if (me.totp && me.totp.enabled) return json(res, 400, { error: '2FA ist bereits aktiv.' });
    const secret = base32Encode(crypto.randomBytes(20));
    me.totpPending = { secretEnc: encrypt(secret), created: Date.now() }; saveDb();
    const label = encodeURIComponent(`${ISSUER}:${me.username}`);
    return json(res, 200, { secret, uri: `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=6&period=30` });
  }
  if (route === 'POST /auth/totp/enable') {
    const { code } = await readJson(req);
    if (limited('totpsetup:' + me.id)) return json(res, 429, { error: 'Zu viele Fehlversuche, bitte später erneut versuchen.' });
    const p = me.totpPending;
    if (!p || Date.now() - p.created > 15 * 60000) return json(res, 400, { error: 'Einrichtung abgelaufen – bitte neu starten.' });
    const c = verifyTotp(decrypt(p.secretEnc), code);
    if (c < 0) { fail('totpsetup:' + me.id, 10); return json(res, 400, { error: 'Code stimmt nicht. Uhrzeit von Handy und Server prüfen.' }); }
    const rc = newRecoveryCodes();
    me.totp = { enabled: true, secretEnc: p.secretEnc, lastCounter: c, recovery: rc.hashes, enabledAt: Date.now() };
    delete me.totpPending;
    dropSessions(me.id, sess.s.hash); saveDb(true);
    return json(res, 200, { ok: true, recoveryCodes: rc.codes, user: publicUser(me) });
  }
  if (route === 'POST /auth/totp/disable' || route === 'POST /auth/totp/recovery') {
    const { password, code } = await readJson(req);
    if (!me.totp || !me.totp.enabled) return json(res, 400, { error: '2FA ist nicht aktiv.' });
    const ukey = 'totp:' + me.id;
    if (limited(ukey)) return json(res, 429, { error: 'Zu viele Fehlversuche, bitte später erneut versuchen.' });
    if (!(await verifyPassword(password || '', me.pw))) { fail(ukey); return json(res, 400, { error: 'Passwort falsch.' }); }
    const c = verifyTotp(decrypt(me.totp.secretEnc), code, me.totp.lastCounter ?? -1);
    if (c < 0) { fail(ukey); return json(res, 400, { error: '2FA-Code ungültig.' }); }
    if (route.endsWith('disable')) {
      me.totp = null;
      saveDb(true);
      return json(res, 200, { ok: true, user: publicUser(me) });
    }
    const rc = newRecoveryCodes();
    me.totp.lastCounter = c; me.totp.recovery = rc.hashes; saveDb(true);
    return json(res, 200, { ok: true, recoveryCodes: rc.codes, user: publicUser(me) });
  }

  // FreshRSS-Verbindung
  if (route === 'POST /auth/freshrss') {
    const { api, user, pass } = await readJson(req);
    if (!api || !user || !pass) return json(res, 400, { error: 'Bitte Adresse, Benutzername und API-Passwort angeben.' });
    let norm;
    try { norm = normalizeApi(api); } catch { return json(res, 400, { error: 'Die FreshRSS-Adresse ist ungültig.' }); }
    const key = 'fr:' + me.id;
    if (limited(key)) return json(res, 429, { error: 'Zu viele Fehlversuche, bitte später erneut versuchen.' });
    let token;
    try { token = await freshLogin(norm, String(user), String(pass)); }
    catch (e) {
      fail(key, 10);
      const msg = e.status ? e.message : 'FreshRSS nicht erreichbar: ' + (e.cause && e.cause.code ? e.cause.code : e.message);
      return json(res, e.status || 502, { error: msg });
    }
    me.freshrss = { api: norm, user: String(user), tokenEnc: encrypt(token), connectedAt: Date.now() };
    saveDb(true);
    return json(res, 200, { ok: true, user: publicUser(me) });
  }
  if (route === 'DELETE /auth/freshrss') {
    me.freshrss = null; saveDb(true);
    return json(res, 200, { ok: true, user: publicUser(me) });
  }

  // KI-Zusammenfassung (Google Gemini) – Schlüssel pro Benutzer, verschlüsselt gespeichert
  if (route === 'PUT /auth/ai') {
    const { key, model } = await readJson(req);
    let m = cleanModel(model) || (me.ai && me.ai.model) || AI_DEFAULT_MODEL;
    const newKey = key ? String(key).trim() : '';
    if (!newKey && !me.ai) return json(res, 400, { error: 'Bitte einen Gemini-API-Schlüssel eingeben.' });
    if (newKey && !/^[A-Za-z0-9._\-]{20,300}$/.test(newKey)) return json(res, 400, { error: 'Der Schlüssel sieht nicht wie ein Gemini-API-Schlüssel aus.' });
    // Schlüssel testen und prüfen, ob das Modell für diesen Schlüssel verfügbar ist
    let list;
    try { list = await geminiModels(newKey || decrypt(me.ai.keyEnc)); } catch (e) { return json(res, e.status || 502, { error: e.message }); }
    if (list.length && !list.some((x) => x.id === m)) {
      const builtIn = ['gemini-flash-lite-latest', 'gemini-flash-latest'].includes(m);
      const pick = builtIn && (list.find((x) => /flash-lite/.test(x.id) && !/preview|exp/.test(x.id)) || list.find((x) => /flash/.test(x.id) && !/preview|exp/.test(x.id)));
      if (!pick) return json(res, 400, { error: `Das Modell „${m}“ ist für diesen Schlüssel nicht verfügbar. Bitte „Verfügbare Modelle laden“ und ein anderes wählen.` });
      m = pick.id;
    }
    me.ai = {
      keyEnc: newKey ? encrypt(newKey) : me.ai.keyEnc,
      hint: newKey ? newKey.slice(0, newKey.startsWith('AQ.') ? 3 : 4) + '…' + newKey.slice(-4) : me.ai.hint,
      model: m, connectedAt: newKey ? Date.now() : me.ai.connectedAt,
    };
    me.aiProvider = 'gemini';
    saveDb(true);
    return json(res, 200, { ok: true, user: publicUser(me) });
  }
  if (route === 'DELETE /auth/ai') {
    me.ai = null; if (me.aiProvider === 'gemini') me.aiProvider = me.aiLocal ? 'local' : null;
    saveDb(true);
    return json(res, 200, { ok: true, user: publicUser(me) });
  }
  // Anbieter umschalten (nur zwischen eingerichteten)
  if (route === 'PUT /auth/ai/provider') {
    const { provider } = await readJson(req);
    if (provider === 'local' ? !me.aiLocal : provider === 'gemini' ? !me.ai : true) return json(res, 400, { error: 'Dieser Anbieter ist noch nicht eingerichtet.' });
    me.aiProvider = provider; saveDb(true);
    return json(res, 200, { ok: true, user: publicUser(me) });
  }
  // Lokales Modell (LM Studio, Ollama o. Ä. mit OpenAI-kompatibler Schnittstelle) – nur Administratoren,
  // da der Server dafür beliebige Adressen im eigenen Netz anspricht
  if (route === 'POST /auth/ai/local/models' || route === 'PUT /auth/ai/local') {
    if (me.role !== 'admin') return json(res, 403, { error: 'Ein lokales Modell können nur Administratoren einrichten.' });
    const b = (await readJson(req)) || {};
    const base = cleanLocalUrl(b.url);
    if (!base) return json(res, 400, { error: 'Bitte die Adresse im Format http://IP-ADRESSE:1234/v1 eingeben.' });
    const tok = b.key ? String(b.key).trim() : '';
    if (tok && !/^[\x21-\x7e]{4,300}$/.test(tok)) return json(res, 400, { error: 'Der API-Token enthält ungültige Zeichen.' });
    const sameUrl = me.aiLocal && me.aiLocal.url === base;
    const useTok = tok || (sameUrl && me.aiLocal.keyEnc ? decrypt(me.aiLocal.keyEnc) : '');
    let models;
    try { models = await localModels(base, useTok); } catch (e) { return json(res, e.status || 502, { error: e.message }); }
    if (route === 'POST /auth/ai/local/models') return json(res, 200, { models });
    const m = String(b.model || '').trim();
    if (!/^[\w.\-/:@]{1,200}$/.test(m)) return json(res, 400, { error: 'Bitte ein Modell auswählen („Modelle laden“).' });
    if (models.length && !models.includes(m)) return json(res, 400, { error: `Das Modell „${m}“ ist in LM Studio nicht vorhanden. Bitte „Modelle laden“ und neu wählen.` });
    me.aiLocal = {
      url: base, model: m,
      keyEnc: useTok ? encrypt(useTok) : null,
      hint: useTok ? useTok.slice(0, 3) + '…' + useTok.slice(-3) : '',
      connectedAt: Date.now(),
    };
    me.aiProvider = 'local';
    saveDb(true);
    return json(res, 200, { ok: true, user: publicUser(me) });
  }
  if (route === 'DELETE /auth/ai/local') {
    me.aiLocal = null; if (me.aiProvider === 'local') me.aiProvider = me.ai ? 'gemini' : null;
    saveDb(true);
    return json(res, 200, { ok: true, user: publicUser(me) });
  }
  // GitHub-Zugang für App-Updates (gilt für den ganzen Server) – nur Administratoren
  if (route === 'PUT /auth/updates' || route === 'DELETE /auth/updates') {
    if (me.role !== 'admin') return json(res, 403, { error: 'Nur Administratoren können das einstellen.' });
    if (route === 'DELETE /auth/updates') {
      db.updates = { ...(db.updates || {}), tokenEnc: null, hint: '', setAt: null }; updCache = null; saveDb(true);
      return json(res, 200, { ok: true, user: publicUser(me) });
    }
    const b = (await readJson(req)) || {};
    const repo = String(b.repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$|\/+$/g, '') || UPDATE_REPO_DEFAULT;
    if (!REPO_RE.test(repo)) return json(res, 400, { error: 'Repository bitte im Format besitzer/name angeben.' });
    const tok = b.token ? String(b.token).trim() : '';
    if (tok && !/^[A-Za-z0-9_]{20,255}$/.test(tok)) return json(res, 400, { error: 'Der Token sieht nicht wie ein GitHub-Token aus (beginnt mit „github_pat_“ oder „ghp_“).' });
    const cfg = { repo, token: tok || updCfg().token };
    let rel;
    try { rel = await latestRelease(cfg, true); } catch (e) { return json(res, e.status || 502, { error: e.message }); }
    db.updates = {
      repo,
      tokenEnc: cfg.token ? encrypt(cfg.token) : null,
      hint: cfg.token ? cfg.token.slice(0, 4) + '…' + cfg.token.slice(-3) : '',
      setAt: Date.now(),
    };
    saveDb(true);
    return json(res, 200, { ok: true, latest: rel.tag, user: publicUser(me) });
  }
  if (route === 'GET /auth/ai/models') {
    if (!me.ai) return json(res, 409, { error: 'Kein Gemini-Schlüssel hinterlegt.' });
    try { return json(res, 200, { models: await geminiModels(decrypt(me.ai.keyEnc)), current: me.ai.model }); }
    catch (e) { return json(res, e.status || 502, { error: e.message }); }
  }
  if (route === 'GET /auth/ai/summary') {
    const id = new URL(req.url, 'http://x').searchParams.get('id');
    const v = getAiCached(me.id, aiId(id, aiLangOf(me, res.lang)));
    if (!v) return json(res, 404, { error: 'Keine gespeicherte Zusammenfassung' });
    return json(res, 200, { points: v.points, model: v.model, cached: true, t: v.t });
  }
  if (route === 'POST /auth/ai/summary') {
    if (!aiActive(me)) return json(res, 409, { error: 'Keine KI eingerichtet. Bitte unter „Konto & Sicherheit“ Gemini oder ein lokales Modell eintragen.' }, { 'X-Reader-Error': 'ai' });
    const b = await readBody(req, 512 * 1024);
    let body; try { body = JSON.parse(b.toString('utf8')); } catch { return json(res, 400, { error: 'Ungültig' }); }
    const itemId = body.id ? String(body.id) : '';
    if (itemId && !body.fresh) {
      const v = getAiCached(me.id, aiId(itemId, aiLangOf(me, res.lang)));
      if (v) return json(res, 200, { points: v.points, model: v.model, cached: true, t: v.t });
      const running = aiInflight.get(aiJobKey(me, itemId, aiLangOf(me, res.lang)));
      if (running) { // wird gerade im Hintergrund erstellt → darauf warten
        try { const r = await running; return json(res, 200, { ...r, t: Date.now() }); } catch { /* unten neu versuchen */ }
      }
    }
    if (!aiRate('ai:' + me.id)) return json(res, 429, { error: 'Bitte kurz warten – zu viele Zusammenfassungen in kurzer Zeit.' });
    const title = String(body.title || '').slice(0, 500);
    const text = String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, 40000);
    if (text.length < 80) return json(res, 400, { error: 'Zu wenig Text für eine Zusammenfassung – ggf. erst „Volltext“ laden.' });
    try {
      const r = await aiSummarize(me, title, text, aiLangOf(me, res.lang));
      putAiCached(me.id, aiId(itemId, aiLangOf(me, res.lang)), r);
      return json(res, 200, { ...r, t: Date.now() });
    } catch (e) { return json(res, e.status || 502, { error: e.message }); }
  }

  // Einstellungen des Readers pro Benutzer
  if (route === 'GET /auth/prefs') return json(res, 200, { prefs: me.prefs || null });
  if (route === 'PUT /auth/prefs') {
    const b = await readBody(req, 256 * 1024);
    let prefs;
    try { prefs = JSON.parse(b.toString('utf8')); } catch { return json(res, 400, { error: 'Ungültig' }); }
    if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs)) return json(res, 400, { error: 'Ungültig' });
    me.prefs = prefs; saveDb();
    return json(res, 200, { ok: true });
  }

  // ---- Benutzerverwaltung (nur Admin) ----
  if (route.includes(' /admin/')) {
    if (me.role !== 'admin') return json(res, 403, { error: 'Nur für Administratoren' });
    if (route === 'GET /admin/users') return json(res, 200, { users: db.users.map(publicUser), me: me.id });
    if (route === 'POST /admin/users') {
      const { username, password, role } = await readJson(req);
      if (!USERNAME_RE.test(username || '')) return json(res, 400, { error: 'Benutzername: 3–32 Zeichen, nur Buchstaben, Ziffern, . _ -' });
      if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) return json(res, 400, { error: 'Diesen Benutzernamen gibt es schon.' });
      const p = passwordProblem(password); if (p) return json(res, 400, { error: p });
      const u = { id: crypto.randomUUID(), username, role: role === 'admin' ? 'admin' : 'user', pw: await hashPassword(password), mustChangePassword: true, createdAt: Date.now(), freshrss: null, prefs: null, totp: null };
      db.users.push(u); saveDb(true);
      return json(res, 200, { ok: true, user: publicUser(u) });
    }
    const m = route.match(/^(\w+) \/admin\/users\/([\w-]+)(\/[\w-]+)?$/);
    if (m) {
      const [, method, id, action] = m;
      const u = db.users.find((x) => x.id === id);
      if (!u) return json(res, 404, { error: 'Benutzer nicht gefunden' });
      const lastAdmin = u.role === 'admin' && admins().length <= 1;
      if (method === 'DELETE' && !action) {
        if (u.id === me.id) return json(res, 400, { error: 'Du kannst dich nicht selbst löschen.' });
        if (lastAdmin) return json(res, 400, { error: 'Der letzte Administrator kann nicht gelöscht werden.' });
        db.users = db.users.filter((x) => x !== u); dropSessions(u.id); saveDb(true);
        if (aiCache[u.id]) { delete aiCache[u.id]; saveAiCache(); }
        return json(res, 200, { ok: true });
      }
      if (method === 'POST' && action === '/password') {
        const { password } = await readJson(req);
        const p = passwordProblem(password); if (p) return json(res, 400, { error: p });
        u.pw = await hashPassword(password); u.mustChangePassword = u.id !== me.id;
        dropSessions(u.id, u.id === me.id ? sess.s.hash : null); saveDb(true);
        return json(res, 200, { ok: true, user: publicUser(u) });
      }
      if (method === 'POST' && action === '/reset-totp') {
        u.totp = null; delete u.totpPending; dropSessions(u.id, u.id === me.id ? sess.s.hash : null); saveDb(true);
        return json(res, 200, { ok: true, user: publicUser(u) });
      }
      if (method === 'POST' && action === '/role') {
        const { role } = await readJson(req);
        const r = role === 'admin' ? 'admin' : 'user';
        if (r === 'user' && lastAdmin) return json(res, 400, { error: 'Es muss mindestens einen Administrator geben.' });
        u.role = r; saveDb(true);
        return json(res, 200, { ok: true, user: publicUser(u) });
      }
      if (method === 'DELETE' && action === '/freshrss') {
        u.freshrss = null; saveDb(true);
        return json(res, 200, { ok: true, user: publicUser(u) });
      }
    }
  }
  return json(res, 404, { error: 'Unbekannte Anfrage' });
}

/* =========================================================================
 * Google Gemini (KI-Zusammenfassung)
 * ========================================================================= */
const AI_DEFAULT_MODEL = 'gemini-flash-lite-latest'; // Alias zeigt immer auf das aktuelle Flash-Lite-Modell (Gratis-Kontingent)
const GEMINI = process.env.GEMINI_BASE || 'https://generativelanguage.googleapis.com/v1beta'; // GEMINI_BASE nur für Tests
const cleanModel = (m) => { const x = String(m || '').trim().replace(/^models\//, ''); return /^[a-z0-9.\-]{3,80}$/i.test(x) ? x : ''; };
const aiHits = new Map();
function aiRate(key) { // max. 12 Anfragen pro Minute und Benutzer
  const now = Date.now();
  const arr = (aiHits.get(key) || []).filter((t) => now - t < 60000);
  if (arr.length >= 12) { aiHits.set(key, arr); return false; }
  arr.push(now); aiHits.set(key, arr); return true;
}
function geminiError(status, data) {
  const msg = (data && data.error && data.error.message) || '';
  const reason = JSON.stringify((data && data.error && data.error.details) || '');
  const e = new Error(
    /API_KEY_INVALID|API key not valid/i.test(reason + msg) ? 'Gemini lehnt den API-Schlüssel ab (ungültig oder gelöscht).'
      : status === 429 ? 'Gratis-Kontingent von Gemini erschöpft – bitte später erneut versuchen (das Tageslimit setzt sich um 9 Uhr deutscher Zeit zurück).'
      : status === 404 ? 'Das gewählte Gemini-Modell ist nicht (mehr) verfügbar – bitte unter „Konto & Sicherheit“ ein anderes wählen.'
      : status === 403 ? 'Gemini verweigert den Zugriff (Schlüssel gesperrt oder Region nicht unterstützt).'
      : 'Gemini-Fehler ' + status + (msg ? ': ' + msg.slice(0, 200) : ''));
  e.status = status === 429 ? 429 : status === 404 || status === 400 || status === 403 ? 400 : 502;
  return e;
}
async function geminiFetch(key, pathPart, init = {}) {
  let r;
  try {
    r = await fetch(GEMINI + pathPart, { ...init, headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json', ...(init.headers || {}) }, signal: AbortSignal.timeout(45000) });
  } catch (e) { const x = new Error('Gemini nicht erreichbar: ' + (e.cause && e.cause.code ? e.cause.code : e.message)); x.status = 502; throw x; }
  let data = null; try { data = await r.json(); } catch { /* leer */ }
  if (!r.ok) throw geminiError(r.status, data);
  return data;
}
async function geminiModels(key) {
  const d = await geminiFetch(key, '/models?pageSize=200');
  return (d.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && /^models\/gemini/.test(m.name) && !/tts|image|live|audio|embedding|robotics|computer-use/i.test(m.name))
    .map((m) => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name }));
}
/** Anweisung an die KI je nach Sprache: de, en oder article (= Sprache des Artikels) */
function aiPrompt(lang, title, text, asJson) {
  const json = asJson ? '\nReply only with JSON in the format {"punkte": ["…", "…"]}.' : '';
  const jsonDe = asJson ? '\nAntworte ausschließlich mit JSON im Format {"punkte": ["…", "…"]}.' : '';
  if (lang === 'article') {
    return {
      system: 'You summarize news articles concisely and factually, always in the language the article is written in. Answer directly, without deliberation.',
      prompt: `Summarize the following news article in 3 to 6 short, factual bullet points.
Write the bullet points in the SAME LANGUAGE as the article (a German article gets German bullet points, an English article English ones).
Each bullet point is a complete, concise sentence. Only facts from the article, no opinion, no introduction.${json}

Title: ${title}

Article:
${text}`,
    };
  }
  if (lang === 'en') {
    return {
      system: 'You summarize news articles concisely and factually, always in English (also for German articles). Answer directly, without deliberation.',
      prompt: `Summarize the following news article in English in 3 to 6 short, factual bullet points.
Each bullet point is a complete, concise sentence. Only facts from the article, no opinion, no introduction.
Always write in English, even if the article is in another language.${json}

Title: ${title}

Article:
${text}`,
    };
  }
  return {
    system: 'Du fasst Nachrichtenartikel knapp und sachlich zusammen, immer auf Deutsch (auch bei fremdsprachigen Artikeln). Antworte direkt, ohne Vorüberlegungen.',
    prompt: `Fasse den folgenden Nachrichtenartikel auf Deutsch in 3 bis 6 kurzen, sachlichen Stichpunkten zusammen.
Jeder Stichpunkt ist ein vollständiger, knapper Satz. Nur Fakten aus dem Artikel, keine Wertung, keine Einleitung.
Schreibe immer auf Deutsch, auch wenn der Artikel in einer anderen Sprache ist.${jsonDe}

Titel: ${title}

Artikel:
${text}`,
  };
}
async function geminiSummary(key, model, title, text, lang) {
  const { prompt } = aiPrompt(lang, title, text, false);
  const d = await geminiFetch(key, `/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3, maxOutputTokens: 4096,
        responseMimeType: 'application/json',
        responseSchema: { type: 'ARRAY', items: { type: 'STRING' } },
      },
    }),
  });
  const cand = d && d.candidates && d.candidates[0];
  const out = cand && cand.content && (cand.content.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
  if (!out) {
    const why = (d && d.promptFeedback && d.promptFeedback.blockReason) || (cand && cand.finishReason) || 'leer';
    const e = new Error('Gemini hat keine Zusammenfassung geliefert (' + why + ').'); e.status = 502; throw e;
  }
  let points;
  try { points = JSON.parse(out); } catch { points = out.split(/\n+/); }
  if (!Array.isArray(points)) points = [String(points)];
  points = points.map((x) => String(x).replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean).slice(0, 8);
  return { points, model };
}

/* =========================================================================
 * Lokales Modell (OpenAI-kompatibel, z. B. LM Studio mit Qwen3.5-9B) und Anbieterwahl
 * ========================================================================= */
const LOCAL_MAX_CHARS = 14000; // passt mit Anweisung und Antwort in einen Kontext von 8192 Tokens
function cleanLocalUrl(u) {
  let s = String(u || '').trim();
  if (!s) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^https?:\/\//i.test(s)) return '';
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  let x; try { x = new URL(s); } catch { return ''; }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password || x.search || x.hash) return '';
  let p = x.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '');
  if (!/\/v1$/.test(p)) p += '/v1';
  return x.origin + p;
}
async function localFetch(base, tok, pathPart, init = {}, timeoutMs = 15000) {
  let r;
  try {
    r = await fetch(base + pathPart, {
      ...init, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
      headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(init.headers || {}) },
    });
  } catch (e) {
    const why = e.name === 'TimeoutError' ? 'keine Antwort (Zeitüberschreitung)' : (e.cause && e.cause.code) || e.message;
    const x = new Error(`Lokales Modell nicht erreichbar (${why}). Läuft der PC mit LM Studio und ist der Server gestartet?`); x.status = 502; throw x;
  }
  let data = null; const txt = await r.text(); try { data = JSON.parse(txt); } catch { /* kein JSON */ }
  if (!r.ok) {
    const msg = (data && data.error && (data.error.message || data.error)) || txt.slice(0, 200);
    const x = new Error(r.status === 401 || r.status === 403 ? 'LM Studio verlangt einen gültigen API-Token (Developer → Server Settings → Require Authentication).'
      : `Lokales Modell meldet Fehler ${r.status}${msg ? ': ' + String(msg).slice(0, 200) : ''}`);
    x.status = r.status === 400 ? 400 : 502; x.http = r.status; throw x;
  }
  return data;
}
async function localModels(base, tok) {
  const d = await localFetch(base, tok, '/models');
  return ((d && d.data) || []).map((m) => String(m.id || '')).filter((id) => id && !/embed/i.test(id));
}
function parsePoints(out) {
  let s = String(out || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*<\/think>/i, '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  let v = null;
  const j = /[[{][\s\S]*[\]}]/.exec(s);
  if (j) { try { v = JSON.parse(j[0]); } catch { v = null; } }
  if (v && !Array.isArray(v)) v = v.punkte || v.points || v.stichpunkte || Object.values(v).find(Array.isArray) || null;
  const arr = Array.isArray(v) ? v : s.split(/\n+/);
  return arr.map((x) => String(x).replace(/^\s*([-*•]|\d+[.)])\s*/, '').replace(/^["']|["'],?$/g, '').trim()).filter((x) => x.length > 2).slice(0, 8);
}
async function localSummary(cfg, title, text, lang) {
  const tok = cfg.keyEnc ? decrypt(cfg.keyEnc) : '';
  const { system, prompt } = aiPrompt(lang, title, text.slice(0, LOCAL_MAX_CHARS), true);
  const base = {
    model: cfg.model, stream: false, temperature: 0.3, max_tokens: 3000,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: prompt + '\n\n/no_think' },
    ],
  };
  const extra = {
    chat_template_kwargs: { enable_thinking: false }, // Qwen: „Denken“ abschalten (wird nicht von jedem Modell beachtet)
    response_format: { type: 'json_schema', json_schema: { name: 'zusammenfassung', strict: true, schema: {
      type: 'object', properties: { punkte: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 8 } }, required: ['punkte'] } } },
  };
  // Denken nur für diese Anfrage ausschalten – im Chat von LM Studio bleibt es an.
  // reasoning_effort: LM Studio ab 0.4.8 (wirkt auch bei Qwen 3.5, das /no_think und enable_thinking ignoriert)
  const noThink = { reasoning_effort: 'none' };
  const tries = [{ ...base, ...extra, ...noThink }, { ...base, ...extra }, base];
  let d;
  for (let i = 0; i < tries.length; i++) {
    try { d = await localFetch(cfg.url, tok, '/chat/completions', { method: 'POST', body: JSON.stringify(tries[i]) }, 180000); break; }
    catch (e) { if (e.http !== 400 || i === tries.length - 1) throw e; } // ältere/andere Server kennen die Zusatzangaben nicht → ohne erneut versuchen
  }
  const msg = d && d.choices && d.choices[0] && d.choices[0].message;
  const points = parsePoints(msg && msg.content);
  if (!points.length) {
    const e = new Error(msg && msg.reasoning_content
      ? 'Das Modell hat nur „nachgedacht“ und keine Antwort geliefert. Bitte in LM Studio beim Modell das Denken (Thinking/Reasoning) ausschalten.'
      : 'Das lokale Modell hat keine Zusammenfassung geliefert.');
    e.status = 502; throw e;
  }
  return { points, model: cfg.model + ' (lokal)' };
}
/** Aktiver KI-Anbieter eines Benutzers: { provider, model } oder null. */
function aiActive(u) {
  if (!u) return null;
  const want = u.aiProvider || (u.ai ? 'gemini' : u.aiLocal ? 'local' : null);
  if (want === 'local' && u.aiLocal) return { provider: 'local', model: u.aiLocal.model };
  if (want === 'gemini' && u.ai) return { provider: 'gemini', model: u.ai.model };
  if (u.ai) return { provider: 'gemini', model: u.ai.model };
  if (u.aiLocal) return { provider: 'local', model: u.aiLocal.model };
  return null;
}
async function aiSummarize(u, title, text, lang) {
  const a = aiActive(u);
  if (!a) { const e = new Error('Keine KI eingerichtet.'); e.status = 409; throw e; }
  if (a.provider === 'local') return localSummary(u.aiLocal, title, text, lang);
  return geminiSummary(decrypt(u.ai.keyEnc), u.ai.model || AI_DEFAULT_MODEL, title, text, lang);
}
/** Sprache der Zusammenfassung: Einstellung „aiLang“ des Benutzers (de/en/article), sonst die Oberflächensprache */
function aiLangOf(u, uiLang) {
  const v = u && u.prefs && u.prefs.aiLang;
  return v === 'de' || v === 'en' || v === 'article' ? v : (uiLang === 'en' ? 'en' : 'de');
}
/** Zwischenspeicher-Schlüssel: je Sprache getrennt (Deutsch ohne Zusatz wie bisher) */
const aiId = (id, lang) => (!id || lang === 'de' ? id : id + (lang === 'en' ? '|en' : '|art'));

function fileHash(f) {
  try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 10); }
  catch { return '0'; }
}

const server = http.createServer(async (req, res) => {
  baseHeaders(res);
  res.lang = reqLang(req);
  if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=15552000'); // nur HTTPS (180 Tage)
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    // Statische Dateien
    if ((req.method === 'GET' || req.method === 'HEAD') && STATIC[p]) {
      const [file, type] = STATIC[p];
      let buf = fs.readFileSync(path.join(ROOT, file));
      // Cache-Busting: Skripte/Styles mit Prüfsumme verlinken, damit kein Zwischenspeicher
      // (Browser, Reverse-Proxy wie „Cache Assets“ im Nginx Proxy Manager) alte Versionen ausliefert
      if (file === 'index.html') {
        buf = Buffer.from(buf.toString('utf8').replace(/(src|href)="((?:styles\.css|app\.js|account\.js|qr\.js|i18n\.js))"/g,
          (m, a, f) => `${a}="${f}?v=${fileHash(f)}"`));
      }
      res.writeHead(200, {
        'Content-Type': type,
        'Cache-Control': file.startsWith('icons/') ? 'public, max-age=86400' : 'no-cache',
        ...(file === 'index.html' ? { 'Content-Security-Policy': CSP } : {}),
      });
      return res.end(req.method === 'HEAD' ? undefined : buf);
    }
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method)) return send(res, 405, 'Method not allowed');
    if (!sameOriginWrite(req)) return json(res, 403, { error: 'Anfrage abgelehnt (Herkunft)' });

    if (p.startsWith('/auth/') || p.startsWith('/admin/')) return await handleAuth(req, res, `${req.method} ${p}`);

    if (p.startsWith('/watch/')) return await handleWatch(req, res, `${req.method} ${p}`, url);

    if (p.startsWith('/app/')) return await handleAppUpdate(req, res, `${req.method} ${p}`, url);

    if (p.startsWith('/api/greader.php/') || p === '/fulltext') {
      const sess = currentSession(req);
      if (!sess) return send(res, 401, 'Nicht angemeldet', 'text/plain; charset=utf-8', { 'X-Reader-Error': 'session' });
      if (sess.user.mustChangePassword) return send(res, 403, 'Passwort ändern erforderlich', 'text/plain; charset=utf-8', { 'X-Reader-Error': 'session' });
      if (p === '/fulltext') return await fulltext(req, res);
      return await proxyFreshRSS(req, res, sess.user, p.slice('/api/greader.php'.length) + url.search);
    }
    return send(res, 404, 'Nicht gefunden');
  } catch (e) {
    if (e.status && e.status < 500) return json(res, e.status, { error: e.message });
    console.error(new Date().toISOString(), req.method, p, e);
    return send(res, 502, 'Fehler: ' + (e.message || e));
  }
});
// Notfall-Befehle (Server vorher beenden):
//   node server.js --reset-password <benutzer>   → neues Startpasswort
//   node server.js --reset-2fa <benutzer>        → 2FA ausschalten
const cli = process.argv.slice(2);
if (cli[0] === '--reset-password' || cli[0] === '--reset-2fa') {
  (async () => {
    const u = db.users.find((x) => x.username.toLowerCase() === String(cli[1] || '').toLowerCase());
    if (!u) { console.error(`Benutzer „${cli[1] || ''}“ nicht gefunden. Vorhanden: ${db.users.map((x) => x.username).join(', ') || '–'}`); process.exit(1); }
    if (cli[0] === '--reset-password') {
      const pw = crypto.randomBytes(12).toString('base64url');
      u.pw = await hashPassword(pw); u.mustChangePassword = true;
      console.log(`\n  Neues Startpasswort für ${u.username}:  ${pw}\n  (muss bei der nächsten Anmeldung geändert werden)\n`);
    } else {
      u.totp = null; delete u.totpPending;
      console.log(`\n  2FA für ${u.username} wurde ausgeschaltet.\n`);
    }
    db.sessions = db.sessions.filter((x) => x.userId !== u.id);
    saveDb(true);
    process.exit(0);
  })();
} else startServer();

function startServer() {
server.headersTimeout = 30000;
server.requestTimeout = 120000;
server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' || HOST === '::' ? 'localhost' : HOST;
  console.log('');
  console.log('  FreshReader läuft:  http://' + shown + ':' + PORT + '/');
  console.log('  Daten:              ' + DATA_DIR);
  if (!db.users.length) console.log('  Erster Start: im Browser den Administrator anlegen.');
  console.log('  Beenden mit Strg+C.');
  console.log('');
  if (process.env.OPEN_BROWSER === '1') {
    const cmd = process.platform === 'win32' ? `start "" "http://${shown}:${PORT}/"` : process.platform === 'darwin' ? `open http://${shown}:${PORT}/` : `xdg-open http://${shown}:${PORT}/`;
    require('child_process').exec(cmd);
  }
});
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`\n  Port ${PORT} ist belegt. Anderen Port wählen, z. B.:  set PORT=8081  (Windows)\n`);
  else console.error(e);
  process.exit(1);
});
}
