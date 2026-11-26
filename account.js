/*
 * FreshReader – Konten, Anmeldung (inkl. TOTP-2FA) und Benutzerverwaltung
 * Wird nur aktiv, wenn der Reader über server.js läuft (Server-Modus).
 */
'use strict';
const Account = (() => {
  let me = null;
  let prefsTimer = null;

  /* ---------- Hilfen ---------- */
  async function call(method, url, body) {
    const opt = { method, headers: { 'X-Requested-With': 'FreshReader' }, credentials: 'same-origin', cache: 'no-store' };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    let r;
    try { r = await fetch(url, opt); } catch { throw new Error('Server nicht erreichbar.'); }
    let data = {};
    try { data = await r.json(); } catch { /* keine JSON-Antwort */ }
    if (!r.ok) { const e = new Error(data.error || `Fehler ${r.status}`); e.status = r.status; e.data = data; throw e; }
    return data;
  }
  const h = (s) => esc(s);
  function genPassword(len = 16) {
    const cs = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_!';
    const v = crypto.getRandomValues(new Uint32Array(len));
    return Array.from(v, (x) => cs[x % cs.length]).join('');
  }
  async function copyText(t, msg = 'Kopiert') {
    try { await navigator.clipboard.writeText(t); } catch {
      const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } finally { ta.remove(); }
    }
    toast(msg);
  }
  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString(window.FRI18N ? FRI18N.locale : 'de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '–');
  const host = (u) => { try { return new URL(u).host; } catch { return u || ''; } };

  /* ---------- Anmelde-Bildschirme ---------- */
  function screen(html, onSubmit) {
    $('#app').classList.add('hidden');
    $('#login').classList.add('hidden');
    const box = $('#auth');
    box.classList.remove('hidden');
    box.innerHTML = `<form class="login-card" id="auth-form" autocomplete="on" novalidate>
      <div class="login-logo"><svg viewBox="0 0 24 24"><path d="M5 19a1 1 0 1 0 0-.01M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/></svg><span>FreshReader</span></div>
      ${html}
      <div id="auth-error" class="login-error hidden"></div>
    </form>`;
    const f = $('#auth-form');
    const first = $('input', f); if (first) setTimeout(() => first.focus(), 30);
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const btn = $('button[type=submit]', f); const label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Bitte warten …';
      $('#auth-error').classList.add('hidden');
      try { await onSubmit(f); } catch (e) { showErr(e.message); } finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = label; } }
    });
    f.addEventListener('click', (ev) => { const a = ev.target.closest('[data-auth]'); if (a) { ev.preventDefault(); if (a.dataset.auth === 'logout') logout(); } });
    return f;
  }
  function showErr(msg) { const e = $('#auth-error'); if (e) { e.textContent = msg; e.classList.remove('hidden'); } }

  function renderSetup() {
    screen(`<p class="login-hint"><b>Ersteinrichtung:</b> Lege das Administrator-Konto an. Weitere Benutzer legst du danach in der Benutzerverwaltung an.</p>
      <label>Benutzername<input name="username" type="text" required autocomplete="username" spellcheck="false" maxlength="32"></label>
      <label>Passwort<input name="password" type="password" required autocomplete="new-password"><small>Mindestens 10 Zeichen.</small></label>
      <label>Passwort wiederholen<input name="password2" type="password" required autocomplete="new-password"></label>
      <button type="submit" class="btn primary">Administrator anlegen</button>`, async (f) => {
      if (f.password.value !== f.password2.value) throw new Error('Die Passwörter stimmen nicht überein.');
      await call('POST', '/auth/setup', { username: f.username.value.trim(), password: f.password.value });
      await flow();
    });
  }
  function renderLogin(msg) {
    screen(`<p class="login-hint">Melde dich mit deinem FreshReader-Konto an.</p>
      <label>Benutzername<input name="username" type="text" required autocomplete="username" spellcheck="false"></label>
      <label>Passwort<input name="password" type="password" required autocomplete="current-password"></label>
      <button type="submit" class="btn primary">Anmelden</button>`, async (f) => {
      const r = await call('POST', '/auth/login', { username: f.username.value.trim(), password: f.password.value });
      if (r.needTotp) renderTotp(r.ticket); else await flow();
    });
    if (msg) showErr(msg);
  }
  function renderTotp(ticket) {
    screen(`<p class="login-hint"><b>Zwei-Faktor-Anmeldung:</b> Gib den 6-stelligen Code aus deiner Authenticator-App ein.</p>
      <label>Code<input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" required maxlength="9" class="code-input" spellcheck="false">
        <small>Kein Zugriff aufs Handy? Einen Wiederherstellungscode (xxxx-xxxx) eingeben.</small></label>
      <button type="submit" class="btn primary">Bestätigen</button>
      <a href="#" class="auth-link" data-auth="back">Zurück zur Anmeldung</a>`, async (f) => {
      try {
        await call('POST', '/auth/login/totp', { ticket, code: f.code.value.trim() });
      } catch (e) {
        if (e.data && e.data.restart) { renderLogin(e.message); return; }
        f.code.value = ''; f.code.focus(); throw e;
      }
      await flow();
    });
    $('[data-auth="back"]').addEventListener('click', (ev) => { ev.preventDefault(); renderLogin(); });
    // Automatisch absenden, sobald 6 Ziffern eingegeben sind
    $('#auth-form').code.addEventListener('input', (ev) => { if (/^\d{6}$/.test(ev.target.value.trim())) $('#auth-form').requestSubmit(); });
  }
  function renderChangePw(forced) {
    screen(`<p class="login-hint">${forced ? '<b>Bitte ändere dein Startpasswort,</b> bevor du weitermachst.' : 'Passwort ändern'}</p>
      <label>Aktuelles Passwort<input name="current" type="password" required autocomplete="current-password"></label>
      <label>Neues Passwort<input name="next" type="password" required autocomplete="new-password"><small>Mindestens 10 Zeichen.</small></label>
      <label>Neues Passwort wiederholen<input name="next2" type="password" required autocomplete="new-password"></label>
      <button type="submit" class="btn primary">Passwort speichern</button>
      <a href="#" class="auth-link" data-auth="logout">Abmelden</a>`, async (f) => {
      if (f.next.value !== f.next2.value) throw new Error('Die neuen Passwörter stimmen nicht überein.');
      await call('POST', '/auth/password', { current: f.current.value, next: f.next.value });
      toast('Passwort geändert');
      await flow();
    });
  }
  function renderConnect(msg) {
    const fr = me && me.freshrss;
    screen(`<p class="login-hint">Hallo <b>${h(me.username)}</b>! Verbinde jetzt dein FreshRSS-Konto.
        In FreshRSS unter <i>Einstellungen → Profil</i> <b>ein API-Passwort</b> festlegen und hier eintragen.</p>
      <label>FreshRSS-Adresse<input name="api" type="text" required placeholder="https://rss.deinedomain.de" spellcheck="false" value="${h(fr ? fr.api : '')}">
        <small>Adresse von FreshRSS – <code>/api/greader.php</code> wird automatisch ergänzt.</small></label>
      <label>FreshRSS-Benutzername<input name="user" type="text" required spellcheck="false" autocomplete="off" value="${h(fr ? fr.user : '')}"></label>
      <label>API-Passwort<input name="pass" type="password" required autocomplete="off">
        <small>Das API-Passwort wird nicht gespeichert – nur ein verschlüsseltes Zugriffstoken.</small></label>
      <button type="submit" class="btn primary">Verbinden</button>
      <a href="#" class="auth-link" data-auth="logout">Abmelden</a>`, async (f) => {
      const r = await call('POST', '/auth/freshrss', { api: f.api.value.trim(), user: f.user.value.trim(), pass: f.pass.value });
      me = r.user; toast('FreshRSS verbunden');
      location.reload();
    });
    if (msg) showErr(msg);
  }

  /* ---------- Ablauf ---------- */
  async function flow() {
    const st = await call('GET', '/auth/status');
    if (st.setupNeeded) return renderSetup();
    if (!st.user) return renderLogin();
    me = st.user;
    if (me.mustChangePassword) return renderChangePw(true);
    if (!me.freshrss) return renderConnect();
    return startServerApp();
  }
  async function startServerApp() {
    state.serverMode = true;
    state.cfg = { api: '/api/greader.php', user: me.freshrss.user, auth: 'server' };
    try {
      const r = await call('GET', '/auth/prefs');
      if (r.prefs) state.prefs = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PREFS)), r.prefs);
      else queuePrefs(); // vorhandene Browser-Einstellungen ins Konto übernehmen
      // Sprache gehört zum Konto: auf diesem Gerät übernehmen (einmal neu laden) bzw. erstmals ins Konto schreiben
      if (window.FRI18N) {
        if (state.prefs.lang) {
          if (FRI18N.set(state.prefs.lang) && !sessionStorage.getItem('fr.langReload')) { sessionStorage.setItem('fr.langReload', '1'); location.reload(); return; }
        } else if (FRI18N.setting !== 'auto') { state.prefs.lang = FRI18N.setting; queuePrefs(); }
      }
      sessionStorage.removeItem('fr.langReload');
    } catch { /* lokale Einstellungen verwenden */ }
    store.set('prefs', state.prefs);
    $('#auth').classList.add('hidden');
    await startApp();
  }
  async function boot() {
    let st = null;
    try {
      const r = await fetch('/auth/status', { credentials: 'same-origin', cache: 'no-store' });
      if (r.ok && (r.headers.get('content-type') || '').includes('json')) st = await r.json();
    } catch { /* kein Server-Modus */ }
    if (!st || st.mode !== 'server') { // klassischer Modus ohne server.js (direkt mit FreshRSS)
      if (state.cfg && state.cfg.auth && state.cfg.auth !== 'server') startApp(); else showLogin();
      return;
    }
    try { await flow(); } catch (e) { renderLogin(e.message); }
  }
  function queuePrefs() {
    if (!state.serverMode) return;
    clearTimeout(prefsTimer);
    prefsTimer = setTimeout(() => {
      fetch('/auth/prefs', { method: 'PUT', credentials: 'same-origin', headers: { 'X-Requested-With': 'FreshReader', 'Content-Type': 'application/json' }, body: JSON.stringify(state.prefs) }).catch(() => {});
    }, 800);
  }
  async function logout() {
    try { await call('POST', '/auth/logout'); } catch { /* egal */ }
    store.del('view');
    location.reload();
  }
  function unauthorized(e) {
    if (e && e.freshrss) renderConnect('FreshRSS hat die Anmeldung abgelehnt (API-Passwort geändert?). Bitte neu verbinden.');
    else renderLogin('Sitzung abgelaufen – bitte neu anmelden.');
  }

  /* ---------- Einstellungen-Dialog: Kontobereich ---------- */
  function settingsHtml() {
    if (!state.serverMode || !me) return null;
    return `Angemeldet als <b>${h(me.username)}</b>${me.role === 'admin' ? ' (Administrator)' : ''}<br>
      FreshRSS: ${h(me.freshrss ? `${me.freshrss.user} @ ${host(me.freshrss.api)}` : 'nicht verbunden')}
      <div class="acct-btns">
        <button type="button" class="btn small" data-act="account-open">Konto &amp; Sicherheit</button>
        ${me.role === 'admin' ? '<button type="button" class="btn small" data-act="admin-open">Benutzerverwaltung</button>' : ''}
      </div>`;
  }

  /* ---------- Dialog „Konto & Sicherheit“ ---------- */
  function openAccount(focus) {
    const d = $('#account-dialog');
    renderAccount();
    if (!d.open) d.showModal();
    if (focus === 'ai') {
      const sec = $('#acc-ai'); if (sec) { const det = $('details', sec); if (det) det.open = true; sec.scrollIntoView({ block: 'start' }); const i = $('input[name=key]', sec); if (i) i.focus(); }
    }
  }
  const AI_MODELS = [
    ['gemini-flash-lite-latest', 'Gemini Flash-Lite (aktuell) – schnell, größtes Gratis-Kontingent'],
    ['gemini-flash-latest', 'Gemini Flash (aktuell) – etwas besser, kleineres Gratis-Kontingent'],
  ];
  function aiModelOptions(cur, list) {
    const all = (list || AI_MODELS.map(([id, name]) => ({ id, name }))).slice();
    if (cur && !all.some((m) => m.id === cur)) all.unshift({ id: cur, name: cur });
    return all.map((m) => `<option value="${h(m.id)}" ${m.id === cur ? 'selected' : ''}>${h(m.name === m.id ? m.id : `${m.name} (${m.id})`)}</option>`).join('');
  }
  async function loadDevices() {
    const box = $('#acc-devices'); if (!box) return;
    try {
      const r = await call('GET', '/auth/devices');
      box.innerHTML = r.devices.length
        ? r.devices.map((x) => `<div class="acc-row"><span>${h(x.name)}</span><span class="muted">verbunden ${h(fmtDate(x.created))} · zuletzt ${h(fmtDate(x.lastUsed))}</span>
            <button class="btn danger small" data-x="device-remove" data-id="${h(x.id)}" data-name="${h(x.name)}">Entfernen</button></div>`).join('')
        : 'Noch keine Uhr verbunden.';
      box.classList.toggle('muted', !r.devices.length);
    } catch (e) { box.textContent = 'Geräte konnten nicht geladen werden: ' + e.message; }
  }
  function renderAccount(extra = '') {
    setTimeout(loadDevices, 0);
    const d = $('#account-dialog');
    const fr = me.freshrss;
    d.innerHTML = `<div class="dlg-body">
      <div class="dlg-title"><h2>Konto &amp; Sicherheit</h2><button class="tb" data-x="close" title="Schließen">✕</button></div>
      ${extra}
      <section class="acc-sec">
        <h3 class="dlg-sec">Konto</h3>
        <div class="acc-row"><span>Benutzer</span><b>${h(me.username)}</b>${me.role === 'admin' ? '<span class="pill">Admin</span>' : ''}</div>
        <details class="acc-details"><summary>Passwort ändern</summary>
          <form class="acc-form" data-form="password">
            <input type="password" name="current" placeholder="Aktuelles Passwort" autocomplete="current-password" required>
            <input type="password" name="next" placeholder="Neues Passwort (mind. 10 Zeichen)" autocomplete="new-password" required>
            <input type="password" name="next2" placeholder="Neues Passwort wiederholen" autocomplete="new-password" required>
            <button class="btn primary small">Speichern</button>
            <small>Andere angemeldete Geräte werden dabei abgemeldet.</small>
          </form></details>
        <button class="btn small" data-x="revoke">Auf allen anderen Geräten abmelden</button>
      </section>
      <section class="acc-sec">
        <h3 class="dlg-sec">Zwei-Faktor-Anmeldung (TOTP)</h3>
        ${me.totp ? `<div class="acc-row"><span>Status</span><b class="ok">Aktiv</b><span class="muted">${me.recoveryLeft} Wiederherstellungscodes übrig</span></div>
          <details class="acc-details"><summary>Neue Wiederherstellungscodes erzeugen</summary>
            <form class="acc-form" data-form="recovery">
              <input type="password" name="password" placeholder="Passwort" autocomplete="current-password" required>
              <input type="text" name="code" placeholder="Aktueller 6-stelliger Code" inputmode="numeric" autocomplete="one-time-code" required>
              <button class="btn small">Neue Codes erzeugen</button><small>Die alten Codes werden ungültig.</small>
            </form></details>
          <details class="acc-details"><summary>2FA deaktivieren</summary>
            <form class="acc-form" data-form="disable">
              <input type="password" name="password" placeholder="Passwort" autocomplete="current-password" required>
              <input type="text" name="code" placeholder="Aktueller 6-stelliger Code" inputmode="numeric" autocomplete="one-time-code" required>
              <button class="btn danger small">2FA deaktivieren</button>
            </form></details>`
          : `<div class="acc-row"><span>Status</span><b class="warn">Nicht aktiv</b></div>
          <p class="muted">Mit 2FA brauchst du beim Anmelden zusätzlich einen Code aus einer Authenticator-App (z. B. Aegis, 2FAS, Google oder Microsoft Authenticator).</p>
          <div id="totp-setup"><button class="btn primary small" data-x="totp-start">2FA einrichten</button></div>`}
      </section>
      <section class="acc-sec">
        <h3 class="dlg-sec">FreshRSS-Verbindung</h3>
        <div class="acc-row"><span>Konto</span><b>${h(fr ? fr.user : '–')}</b><span class="muted">${h(fr ? host(fr.api) : '')}</span></div>
        <details class="acc-details"><summary>Verbindung ändern</summary>
          <form class="acc-form" data-form="freshrss">
            <input type="text" name="api" placeholder="FreshRSS-Adresse" value="${h(fr ? fr.api : '')}" required spellcheck="false">
            <input type="text" name="user" placeholder="FreshRSS-Benutzername" value="${h(fr ? fr.user : '')}" required spellcheck="false" autocomplete="off">
            <input type="password" name="pass" placeholder="API-Passwort" required autocomplete="off">
            <button class="btn primary small">Verbinden</button>
          </form></details>
        <button class="btn danger small" data-x="disconnect">FreshRSS-Verbindung trennen</button>
      </section>
      <section class="acc-sec" id="acc-watch">
        <h3 class="dlg-sec">Uhr verbinden (Wear OS)</h3>
        <p class="muted">In der FreshReader-App auf der Uhr „Verbinden“ wählen und den angezeigten Code hier eingeben.</p>
        <form class="acc-form inline" data-form="device">
          <input type="text" name="code" placeholder="ABCD-EFGH" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" required class="code-input">
          <button class="btn primary small">Verbinden</button>
        </form>
        <div id="acc-devices" class="muted">Verbundene Geräte werden geladen …</div>
      </section>
      <section class="acc-sec" id="acc-ai">
        <h3 class="dlg-sec">KI-Zusammenfassung</h3>
        <div class="acc-row"><span>Aktiv</span>${me.aiActive ? `<b class="ok">${me.aiActive.provider === 'local' ? 'Lokales Modell' : 'Google Gemini'}</b><span class="muted">${h(me.aiActive.model || '')}</span>` : '<b class="warn">Keine KI eingerichtet</b>'}
          ${me.ai && me.aiLocal ? `<button class="btn small" data-x="ai-provider" data-p="${me.aiActive && me.aiActive.provider === 'local' ? 'gemini' : 'local'}">Zu ${me.aiActive && me.aiActive.provider === 'local' ? 'Gemini' : 'lokalem Modell'} wechseln</button>` : ''}</div>
        <h4 class="acc-sub">Google Gemini</h4>
        <div class="acc-row"><span>Status</span>${me.ai ? `<b class="ok">Verbunden</b><span class="muted">Schlüssel ${h(me.ai.hint || '')} · ${h(me.ai.model || '')}</span>` : '<b class="warn">Kein Schlüssel</b>'}</div>
        <p class="muted">Kostenlosen Schlüssel erstellen: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">aistudio.google.com/apikey</a> → „Create API key“. Der Schlüssel wird verschlüsselt auf dem Server gespeichert und nie an den Browser zurückgegeben.
          Hinweis: Im Gratis-Tarif darf Google die gesendeten Artikeltexte zur Verbesserung seiner Dienste verwenden.</p>
        <details class="acc-details" ${me.ai ? '' : 'open'}><summary>${me.ai ? 'Schlüssel oder Modell ändern' : 'Schlüssel hinterlegen'}</summary>
          <form class="acc-form" data-form="ai">
            <input type="password" name="key" placeholder="${me.ai ? 'Neuer API-Schlüssel (leer lassen = bisherigen behalten)' : 'Gemini-API-Schlüssel (beginnt mit „AQ.“ oder „AIza“)'}" autocomplete="off" spellcheck="false" ${me.ai ? '' : 'required'}>
            <label class="acc-lbl">Modell
              <select name="model">${aiModelOptions(me.ai ? me.ai.model : 'gemini-flash-lite-latest')}</select></label>
            <div class="acct-btns"><button class="btn primary small">Speichern &amp; testen</button>
              ${me.ai ? '<button class="btn small" type="button" data-x="ai-models">Verfügbare Modelle laden</button>' : ''}</div>
          </form></details>
        ${me.ai ? '<button class="btn danger small" data-x="ai-remove">Schlüssel entfernen</button>' : ''}
        ${me.role === 'admin' ? `<h4 class="acc-sub">Lokales Modell (LM Studio)</h4>
        <div class="acc-row"><span>Status</span>${me.aiLocal ? `<b class="ok">Eingerichtet</b><span class="muted">${h(me.aiLocal.model)} · ${h(me.aiLocal.url)}${me.aiLocal.hint ? ' · Token ' + h(me.aiLocal.hint) : ''}</span>` : '<b class="muted">Nicht eingerichtet</b>'}</div>
        <p class="muted">Läuft auf deinem eigenen PC (z.&nbsp;B. LM Studio mit Qwen3.5-9B) – Artikeltexte verlassen dein Netz nicht. Der PC muss dafür eingeschaltet sein und LM Studio im Netzwerk erreichbar.</p>
        <details class="acc-details" ${me.aiLocal ? '' : 'open'}><summary>${me.aiLocal ? 'Lokales Modell ändern' : 'Lokales Modell einrichten'}</summary>
          <form class="acc-form" data-form="ai-local">
            <label class="acc-lbl">Adresse von LM Studio
              <input type="text" name="url" value="${h(me.aiLocal ? me.aiLocal.url : '')}" placeholder="http://192.168.178.20:1234/v1" autocomplete="off" spellcheck="false" required></label>
            <label class="acc-lbl">API-Token (nur wenn in LM Studio „Require Authentication“ an ist)
              <input type="password" name="key" placeholder="${me.aiLocal && me.aiLocal.hint ? 'leer lassen = bisherigen behalten' : 'optional'}" autocomplete="off" spellcheck="false"></label>
            <label class="acc-lbl">Modell
              <select name="model">${me.aiLocal ? `<option value="${h(me.aiLocal.model)}" selected>${h(me.aiLocal.model)}</option>` : '<option value="">– erst „Modelle laden“ –</option>'}</select></label>
            <div class="acct-btns"><button class="btn small" type="button" data-x="ai-local-models">Modelle laden</button>
              <button class="btn primary small">Speichern &amp; als aktiv setzen</button></div>
          </form></details>
        ${me.aiLocal ? '<button class="btn danger small" data-x="ai-local-remove">Lokales Modell entfernen</button>' : ''}` : ''}
      </section>
      ${me.role === 'admin' && me.updates ? `<section class="acc-sec" id="acc-updates">
        <h3 class="dlg-sec">App-Updates (Android, Wear OS &amp; Windows)</h3>
        <div class="acc-row"><span>Quelle</span><b>${h(me.updates.repo)}</b><span class="muted">${me.updates.hint ? 'Token ' + h(me.updates.hint) : 'ohne Token (nur bei öffentlichem Repository)'}</span></div>
        <p class="muted">Android-, Uhr- und Windows-App fragen diesen Server nach neuen Versionen; der Server holt die Datei aus dem neuesten GitHub-Release.
          Solange das Repository privat ist, braucht er dafür einen Lese-Token: GitHub → Settings → Developer settings → Fine-grained tokens → „Generate new token“,
          nur dieses Repository auswählen, Berechtigung <b>Contents: Read-only</b>. Der Token wird verschlüsselt gespeichert und nie angezeigt.</p>
        <details class="acc-details" ${me.updates.hint ? '' : 'open'}><summary>${me.updates.hint ? 'Token oder Repository ändern' : 'Token hinterlegen'}</summary>
          <form class="acc-form" data-form="updates">
            <label class="acc-lbl">Repository
              <input type="text" name="repo" value="${h(me.updates.repo)}" placeholder="besitzer/name" autocomplete="off" spellcheck="false"></label>
            <label class="acc-lbl">GitHub-Token
              <input type="password" name="token" placeholder="${me.updates.hint ? 'leer lassen = bisherigen behalten' : 'github_pat_…'}" autocomplete="off" spellcheck="false"></label>
            <div class="acct-btns"><button class="btn primary small">Speichern &amp; testen</button></div>
          </form></details>
        ${me.updates.hint ? '<button class="btn danger small" data-x="updates-remove">Token entfernen</button>' : ''}
      </section>` : ''}
    </div>`;
  }
  async function accountAction(d, ev) {
    const x = ev.target.closest('[data-x]');
    if (x) {
      ev.preventDefault();
      const a = x.dataset.x;
      if (a === 'close') d.close();
      if (a === 'revoke') { await call('POST', '/auth/sessions/revoke-others'); toast('Andere Geräte abgemeldet'); }
      if (a === 'disconnect') {
        if (!confirm('FreshRSS-Verbindung wirklich trennen?')) return;
        const r = await call('DELETE', '/auth/freshrss'); me = r.user; d.close(); renderConnect();
      }
      if (a === 'totp-start') {
        const r = await call('POST', '/auth/totp/setup');
        $('#totp-setup').innerHTML = `<div class="totp-box">
            <div class="qr">${QR.svg(r.uri, { scale: 4 })}</div>
            <div class="totp-steps">
              <ol>
                <li>Authenticator-App öffnen und den QR-Code scannen.</li>
                <li>Oder den Schlüssel manuell eingeben:<br><code class="secret">${h(r.secret.replace(/(.{4})/g, '$1 ').trim())}</code>
                  <button class="btn small" data-x="copy-secret" data-secret="${h(r.secret)}">Kopieren</button></li>
                <li>Den angezeigten 6-stelligen Code eingeben:</li>
              </ol>
              <form class="acc-form inline" data-form="totp-enable">
                <input type="text" name="code" placeholder="123456" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required class="code-input">
                <button class="btn primary small">Aktivieren</button>
              </form>
            </div>
          </div>`;
        $('#totp-setup input').focus();
      }
      if (a === 'ai-remove') {
        if (!confirm('Gemini-Schlüssel wirklich entfernen?')) return;
        const r = await call('DELETE', '/auth/ai'); me = r.user; toast('Schlüssel entfernt'); renderAccount();
      }
      if (a === 'ai-provider') {
        const r = await call('PUT', '/auth/ai/provider', { provider: x.dataset.p }); me = r.user;
        toast(x.dataset.p === 'local' ? 'Lokales Modell ist jetzt aktiv' : 'Gemini ist jetzt aktiv'); renderAccount();
      }
      if (a === 'updates-remove') {
        if (!confirm('GitHub-Token wirklich entfernen? Bei privatem Repository finden die Apps dann keine Updates mehr.')) return;
        const r = await call('DELETE', '/auth/updates'); me = r.user; toast('Token entfernt'); renderAccount();
      }
      if (a === 'ai-local-remove') {
        if (!confirm('Lokales Modell wirklich entfernen?')) return;
        const r = await call('DELETE', '/auth/ai/local'); me = r.user; toast('Lokales Modell entfernt'); renderAccount();
      }
      if (a === 'ai-local-models') {
        const f = x.closest('form'); x.disabled = true;
        try {
          const r = await call('POST', '/auth/ai/local/models', { url: f.url.value.trim(), key: f.key.value.trim() });
          const cur = f.model.value;
          f.model.innerHTML = r.models.length
            ? r.models.map((m) => `<option value="${h(m)}" ${m === cur || (!cur && /qwen/i.test(m)) ? 'selected' : ''}>${h(m)}</option>`).join('')
            : '<option value="">– keine Modelle gefunden –</option>';
          toast(r.models.length ? `${r.models.length} Modelle gefunden` : 'LM Studio erreichbar, aber kein Modell vorhanden', !r.models.length);
        } catch (e) { toast(e.message, true); } finally { x.disabled = false; }
      }
      if (a === 'ai-models') {
        x.disabled = true;
        try {
          const r = await call('GET', '/auth/ai/models');
          const sel = $('#acc-ai select[name=model]');
          sel.innerHTML = aiModelOptions(sel.value, [...AI_MODELS.map(([id, name]) => ({ id, name })), ...r.models]);
          toast(`${r.models.length} Modelle gefunden`);
        } catch (e) { toast(e.message, true); } finally { x.disabled = false; }
      }
      if (a === 'device-remove') {
        if (!confirm(`„${x.dataset.name}“ wirklich trennen? Die Uhr muss danach neu verbunden werden.`)) return;
        await call('DELETE', '/auth/devices?id=' + encodeURIComponent(x.dataset.id)); toast('Gerät getrennt'); loadDevices();
      }
      if (a === 'copy-secret') copyText(x.dataset.secret, 'Schlüssel kopiert');
      if (a === 'copy-codes') copyText(x.dataset.codes, 'Codes kopiert');
      if (a === 'dl-codes') download('freshreader-wiederherstellungscodes.txt', `FreshReader – Wiederherstellungscodes für ${me.username}\nJeder Code funktioniert genau einmal.\n\n${x.dataset.codes}\n`);
    }
  }
  function recoveryBox(codes) {
    const txt = codes.join('\n');
    return `<div class="recovery">
      <b>Deine Wiederherstellungscodes</b>
      <p>Jetzt sicher aufbewahren (z. B. im Passwort-Manager). Jeder Code funktioniert einmal, falls du keinen Zugriff auf dein Handy hast. Sie werden nur jetzt angezeigt.</p>
      <div class="codes">${codes.map((c) => `<code>${h(c)}</code>`).join('')}</div>
      <div class="acct-btns"><button class="btn small" data-x="copy-codes" data-codes="${h(txt)}">Kopieren</button>
        <button class="btn small" data-x="dl-codes" data-codes="${h(txt)}">Als Datei speichern</button></div>
    </div>`;
  }
  async function accountSubmit(d, ev) {
    const f = ev.target.closest('form[data-form]'); if (!f) return;
    ev.preventDefault();
    const btn = $('button', f); btn.disabled = true;
    try {
      const k = f.dataset.form;
      if (k === 'password') {
        if (f.next.value !== f.next2.value) throw new Error('Die neuen Passwörter stimmen nicht überein.');
        const r = await call('POST', '/auth/password', { current: f.current.value, next: f.next.value });
        me = r.user; toast('Passwort geändert'); renderAccount();
      }
      if (k === 'totp-enable') {
        const r = await call('POST', '/auth/totp/enable', { code: f.code.value.trim() });
        me = r.user; toast('2FA ist jetzt aktiv'); renderAccount(recoveryBox(r.recoveryCodes));
      }
      if (k === 'recovery') {
        const r = await call('POST', '/auth/totp/recovery', { password: f.password.value, code: f.code.value.trim() });
        me = r.user; renderAccount(recoveryBox(r.recoveryCodes));
      }
      if (k === 'disable') {
        if (!confirm('2FA wirklich deaktivieren?')) return;
        const r = await call('POST', '/auth/totp/disable', { password: f.password.value, code: f.code.value.trim() });
        me = r.user; toast('2FA deaktiviert'); renderAccount();
      }
      if (k === 'updates') {
        const r = await call('PUT', '/auth/updates', { repo: f.repo.value.trim(), token: f.token.value.trim() });
        me = r.user; toast(`Verbindung klappt – neuestes Release: ${r.latest}`); renderAccount();
      }
      if (k === 'ai-local') {
        const r = await call('PUT', '/auth/ai/local', { url: f.url.value.trim(), key: f.key.value.trim(), model: f.model.value });
        me = r.user; toast('Lokales Modell verbunden und aktiv'); renderAccount();
      }
      if (k === 'ai') {
        const r = await call('PUT', '/auth/ai', { key: f.key.value.trim(), model: f.model.value });
        me = r.user; toast('Gemini verbunden'); renderAccount();
      }
      if (k === 'device') {
        const r = await call('POST', '/auth/device/approve', { code: f.code.value.trim() });
        f.reset(); toast(`„${r.device.name}“ verbunden – die Uhr lädt jetzt deine Feeds.`); loadDevices();
      }
      if (k === 'freshrss') {
        await call('POST', '/auth/freshrss', { api: f.api.value.trim(), user: f.user.value.trim(), pass: f.pass.value });
        toast('FreshRSS verbunden'); location.reload();
      }
    } catch (e) { toast(e.message, true); } finally { if (btn.isConnected) btn.disabled = false; }
  }

  /* ---------- Dialog „Benutzerverwaltung“ (Admin) ---------- */
  let adminNote = '';
  async function openAdmin() {
    const d = $('#admin-dialog');
    await renderAdmin();
    if (!d.open) d.showModal();
  }
  async function renderAdmin() {
    const d = $('#admin-dialog');
    const { users, me: myId } = await call('GET', '/admin/users');
    d.innerHTML = `<div class="dlg-body">
      <div class="dlg-title"><h2>Benutzerverwaltung</h2><button class="tb" data-x="close" title="Schließen">✕</button></div>
      ${adminNote}
      <div class="table-wrap"><table class="users">
        <thead><tr><th>Benutzer</th><th>Rolle</th><th>2FA</th><th>FreshRSS</th><th>Letzte Anmeldung</th><th></th></tr></thead>
        <tbody>${users.map((u) => `<tr data-id="${h(u.id)}" data-name="${h(u.username)}">
          <td><b>${h(u.username)}</b>${u.id === myId ? ' <span class="muted">(du)</span>' : ''}${u.mustChangePassword ? '<br><small class="muted">Startpasswort</small>' : ''}</td>
          <td>${u.role === 'admin' ? '<span class="pill">Admin</span>' : 'Benutzer'}</td>
          <td>${u.totp ? '<span class="ok">aktiv</span>' : '<span class="muted">–</span>'}</td>
          <td>${u.freshrss ? `${h(u.freshrss.user)}<br><small class="muted">${h(host(u.freshrss.api))}</small>` : '<span class="muted">–</span>'}</td>
          <td><small>${fmtDate(u.lastLogin)}</small></td>
          <td class="actions">
            <button class="btn small" data-u="password" title="Neues Startpasswort vergeben">Passwort</button>
            ${u.totp ? '<button class="btn small" data-u="reset-totp" title="2FA zurücksetzen">2FA aus</button>' : ''}
            <button class="btn small" data-u="role">${u.role === 'admin' ? 'Zu Benutzer' : 'Zu Admin'}</button>
            ${u.freshrss ? '<button class="btn small" data-u="freshrss" title="FreshRSS-Verbindung trennen">FreshRSS trennen</button>' : ''}
            ${u.id === myId ? '' : '<button class="btn small danger" data-u="delete">Löschen</button>'}
          </td></tr>`).join('')}</tbody></table></div>
      <h3 class="dlg-sec">Neuen Benutzer anlegen</h3>
      <form class="acc-form grid" data-form="create">
        <input type="text" name="username" placeholder="Benutzername" required spellcheck="false" autocomplete="off" maxlength="32">
        <div class="pw-gen"><input type="text" name="password" value="${h(genPassword())}" required spellcheck="false" autocomplete="off">
          <button type="button" class="btn small" data-x="regen" title="Neues Passwort erzeugen">Neu</button></div>
        <select name="role"><option value="user">Benutzer</option><option value="admin">Administrator</option></select>
        <button class="btn primary small">Anlegen</button>
      </form>
      <small class="muted">Der neue Benutzer muss das Startpasswort bei der ersten Anmeldung ändern und verbindet danach sein eigenes FreshRSS-Konto.</small>
    </div>`;
    adminNote = '';
  }
  function credNote(user, pw, created) {
    return `<div class="recovery"><b>${created ? 'Benutzer angelegt' : 'Neues Startpasswort'}: ${h(user)}</b>
      <p>Gib diese Zugangsdaten sicher weiter. Das Passwort muss bei der ersten Anmeldung geändert werden und wird nur jetzt angezeigt.</p>
      <div class="codes"><code>${h(user)}</code><code>${h(pw)}</code></div>
      <div class="acct-btns"><button class="btn small" data-x="copy-codes" data-codes="${h(`Benutzer: ${user}\nPasswort: ${pw}\nAdresse: ${location.origin}`)}">Kopieren</button></div></div>`;
  }
  async function adminClick(d, ev) {
    const x = ev.target.closest('[data-x]');
    if (x) {
      ev.preventDefault();
      if (x.dataset.x === 'close') d.close();
      if (x.dataset.x === 'regen') $('input[name=password]', d).value = genPassword();
      if (x.dataset.x === 'copy-codes') copyText(x.dataset.codes);
      return;
    }
    const b = ev.target.closest('[data-u]'); if (!b) return;
    const tr = b.closest('tr'); const id = tr.dataset.id; const name = tr.dataset.name;
    const a = b.dataset.u;
    try {
      if (a === 'password') {
        if (!confirm(`Neues Startpasswort für „${name}“ erzeugen? Der Benutzer wird überall abgemeldet.`)) return;
        const pw = genPassword();
        await call('POST', `/admin/users/${id}/password`, { password: pw });
        adminNote = credNote(name, pw, false);
      }
      if (a === 'reset-totp') {
        if (!confirm(`2FA für „${name}“ zurücksetzen? Der Benutzer kann sich dann nur mit Passwort anmelden und 2FA neu einrichten.`)) return;
        await call('POST', `/admin/users/${id}/reset-totp`); toast('2FA zurückgesetzt');
      }
      if (a === 'role') {
        const toAdmin = b.textContent.includes('Admin');
        await call('POST', `/admin/users/${id}/role`, { role: toAdmin ? 'admin' : 'user' }); toast('Rolle geändert');
      }
      if (a === 'freshrss') {
        if (!confirm(`FreshRSS-Verbindung von „${name}“ trennen?`)) return;
        await call('DELETE', `/admin/users/${id}/freshrss`); toast('Verbindung getrennt');
      }
      if (a === 'delete') {
        if (!confirm(`Benutzer „${name}“ endgültig löschen?`)) return;
        await call('DELETE', `/admin/users/${id}`); toast('Benutzer gelöscht');
      }
      await renderAdmin();
    } catch (e) { toast(e.message, true); }
  }
  async function adminSubmit(d, ev) {
    const f = ev.target.closest('form[data-form="create"]'); if (!f) return;
    ev.preventDefault();
    try {
      const username = f.username.value.trim(); const password = f.password.value;
      await call('POST', '/admin/users', { username, password, role: f.role.value });
      adminNote = credNote(username, password, true);
      await renderAdmin();
    } catch (e) { toast(e.message, true); }
  }

  function bind() {
    const ad = $('#account-dialog'); const md = $('#admin-dialog');
    ad.addEventListener('click', (ev) => accountAction(ad, ev).catch((e) => toast(e.message, true)));
    ad.addEventListener('submit', (ev) => accountSubmit(ad, ev));
    md.addEventListener('click', (ev) => adminClick(md, ev));
    md.addEventListener('submit', (ev) => adminSubmit(md, ev));
    ad.addEventListener('close', () => { if (state.serverMode) { const acct = $('#acct'); const s = settingsHtml(); if (acct && s) acct.innerHTML = s; } });
  }

  return { boot, bind, logout, unauthorized, queuePrefs, settingsHtml, openAccount, openAdmin, get me() { return me; } };
})();
