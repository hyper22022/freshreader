/*
 * FreshReader-App – lokale Startseite: fragt die Adresse des FreshReader-Servers ab, prüft sie,
 * speichert sie (Capacitor Preferences → wird auch von der nativen App gelesen) und lädt dann den Reader.
 * Aufruf mit ?change=1 (aus den Reader-Einstellungen): Adresse ändern statt direkt weiterzuleiten.
 */
'use strict';
(function () {
  const KEY = 'serverUrl';
  const cap = window.Capacitor && window.Capacitor.Plugins;
  const Prefs = cap && cap.Preferences;
  const Http = cap && cap.CapacitorHttp;
  const $ = (id) => document.getElementById(id);
  const change = new URLSearchParams(location.search).has('change');
  let saved = null;
  let lastCandidate = null;

  // Sprache: vom Reader gemeldet (Preferences „lang“) oder Gerätesprache
  let EN = !/^de\b/i.test(navigator.language || 'de');
  const EN_TEXT = {
    'Adresse deines FreshReader-Servers': 'Address of your FreshReader server',
    'Abbrechen': 'Cancel',
    'Verbinden': 'Connect',
    'Trotzdem diese Adresse verwenden': 'Use this address anyway',
    'Die Adresse wird nur auf diesem Gerät gespeichert. Ändern später über': 'The address is stored on this device only. Change it later via',
    'Einstellungen → App → Server-Adresse ändern': 'Settings → App → Change server address',
    'Bitte die Adresse eingeben.': 'Please enter the address.',
    'Das ist keine gültige Adresse.': 'This is not a valid address.',
    'Bitte eine HTTPS-Adresse verwenden (https://…). Unverschlüsselte Verbindungen sind in der App gesperrt.': 'Please use an HTTPS address (https://…). Unencrypted connections are blocked in the app.',
    'Die Adresse muss mit https:// beginnen.': 'The address must start with https://.',
    'Bitte die Adresse ohne Benutzername/Passwort eingeben.': 'Please enter the address without user name/password.',
    'Unter dieser Adresse wurde kein FreshReader-Server gefunden.': 'No FreshReader server was found at this address.',
    'Verbindung wird geprüft …': 'Checking connection …',
    'Verbunden': 'Connected',
    'Server-Version': 'server version',
    'Reader wird geladen …': 'loading reader …',
    'Server nicht erreichbar: ': 'Server unreachable: ',
    'Erneut verbinden': 'Reconnect',
    'Der Server ist nicht erreichbar. Bitte Internetverbindung und Adresse prüfen.': 'The server is unreachable. Please check your internet connection and the address.',
    'Der Server meldet einen Fehler': 'The server reports an error',
    'Bitte später erneut versuchen.': 'Please try again later.',
  };
  const T = (de) => (EN && EN_TEXT[de]) || de;
  function translatePage() {
    if (!EN) return;
    document.documentElement.lang = 'en';
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) { const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (EN_TEXT[t]) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), EN_TEXT[t]); }
  }

  // Speichern/Lesen – in der App über Preferences, im normalen Browser (Test) über localStorage
  async function getSaved() {
    if (Prefs) { const r = await Prefs.get({ key: KEY }); return r && r.value; }
    try { return localStorage.getItem(KEY); } catch { return null; }
  }
  async function setSaved(v) {
    if (Prefs) return Prefs.set({ key: KEY, value: v });
    try { localStorage.setItem(KEY, v); } catch { /* egal */ }
  }

  // Eingabe → https://host[:port][/pfad] (ohne abschließenden Schrägstrich)
  function normalize(input) {
    let s = String(input || '').trim();
    if (!s) throw new Error(T('Bitte die Adresse eingeben.'));
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    let u;
    try { u = new URL(s); } catch { throw new Error(T('Das ist keine gültige Adresse.')); }
    if (u.protocol === 'http:') throw new Error(T('Bitte eine HTTPS-Adresse verwenden (https://…). Unverschlüsselte Verbindungen sind in der App gesperrt.'));
    if (u.protocol !== 'https:') throw new Error(T('Die Adresse muss mit https:// beginnen.'));
    if (u.username || u.password) throw new Error(T('Bitte die Adresse ohne Benutzername/Passwort eingeben.'));
    return (u.origin + u.pathname).replace(/\/+$/, '');
  }

  // Prüfen, ob unter der Adresse ein FreshReader-Server antwortet (GET /auth/status → mode: 'server')
  async function check(base) {
    const url = base + '/auth/status';
    let status, data;
    if (Http) {
      const r = await Http.request({ url, method: 'GET', headers: { Accept: 'application/json' }, connectTimeout: 10000, readTimeout: 10000 });
      status = r.status; data = r.data;
    } else {
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      status = r.status; data = await r.text();
    }
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch { data = null; } }
    if (status !== 200 || !data || data.mode !== 'server') {
      throw Object.assign(new Error(T('Unter dieser Adresse wurde kein FreshReader-Server gefunden.')), { soft: true });
    }
    return data;
  }

  function msg(text, err) { const m = $('msg'); m.textContent = text || ''; m.classList.toggle('err', !!err); }
  function go(base) { location.replace(base + '/'); }

  async function submit(ev) {
    if (ev) ev.preventDefault();
    $('force').classList.add('hidden');
    let base;
    try { base = normalize($('url').value); } catch (e) { msg(e.message, true); return; }
    $('url').value = base;
    $('go').disabled = true;
    msg(T('Verbindung wird geprüft …'));
    try {
      const st = await check(base);
      msg(T('Verbunden') + (st.version ? ` (${T('Server-Version')} ${st.version})` : '') + ' – ' + T('Reader wird geladen …'));
      await setSaved(base);
      go(base);
    } catch (e) {
      lastCandidate = base;
      msg(e.soft ? e.message : T('Server nicht erreichbar: ') + (e.message || e), true);
      $('force').classList.remove('hidden');
    } finally {
      $('go').disabled = false;
    }
  }

  async function init() {
    saved = await getSaved().catch(() => null);
    if (saved && !change) { go(saved); return; }
    if (Prefs) { try { const l = await Prefs.get({ key: 'lang' }); if (l && (l.value === 'de' || l.value === 'en')) EN = l.value === 'en'; } catch { /* Gerätesprache */ } }
    translatePage();
    $('start').classList.remove('hidden');
    if (saved) { $('url').value = saved; $('cancel').classList.remove('hidden'); }
    const err = new URLSearchParams(location.search).get('error');
    if (err) {
      $('cancel').classList.add('hidden');
      $('go').textContent = T('Erneut verbinden');
      msg(err === 'offline'
        ? T('Der Server ist nicht erreichbar. Bitte Internetverbindung und Adresse prüfen.')
        : `${T('Der Server meldet einen Fehler')} (${err.replace(/^http/, 'HTTP ')}). ${T('Bitte später erneut versuchen.')}`, true);
    }
    $('form').addEventListener('submit', submit);
    $('cancel').addEventListener('click', () => go(saved));
    $('force').addEventListener('click', async () => {
      if (!lastCandidate) return;
      await setSaved(lastCandidate);
      go(lastCandidate);
    });
    if (!saved) setTimeout(() => $('url').focus(), 150);
    // Zurück-Taste der App: beim Ändern zurück zum Reader, sonst App minimieren
    window.FreshReaderApp = { back() { if (saved && !err) { go(saved); return true; } return false; } };
  }

  init().catch((e) => { $('start').classList.remove('hidden'); msg(String(e.message || e), true); });
})();
