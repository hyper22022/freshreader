/*
 * FreshReader – Windows-App: lokale Seiten.
 *  - ohne Parameter / ?change=1 / ?error=…  → Server-Adresse eingeben (Prüfung macht die App)
 *  - ?settings=1&…                          → App-Einstellungen (Autostart, Tastenkürzel, Fenster, Updates)
 * Befehle an die App laufen über Adressen der Form freshreader://aktion?…, die die App abfängt.
 */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const call = (action, params) => {
    const s = new URLSearchParams(params || {}).toString();
    location.href = `freshreader://${action}${s ? '?' + s : ''}`;
  };

  // Sprache: von der App übergeben (?ui=de|en), sonst Systemsprache – beim ersten Start der App melden
  const ui = q.get('ui');
  const EN = ui ? ui === 'en' : !/^de\b/i.test(navigator.language || 'de');
  if (!ui) setTimeout(() => call('lang', { l: EN ? 'en' : 'de', sys: '1' }), 300);
  const EN_TEXT = {
    'Adresse deines FreshReader-Servers': 'Address of your FreshReader server',
    'Abbrechen': 'Cancel',
    'Verbinden': 'Connect',
    'Die Adresse wird nur auf diesem PC gespeichert. Ändern später über das Symbol im Infobereich (Rechtsklick → „Server-Adresse ändern“) oder in den App-Einstellungen.': 'The address is stored on this PC only. Change it later via the tray icon (right-click → "Change server address") or in the app settings.',
    'App-Einstellungen': 'App settings',
    'Start & Fenster': 'Startup & window',
    'Mit Windows starten (im Hintergrund, Symbol im Infobereich)': 'Start with Windows (in the background, tray icon)',
    'Schließen (✕) blendet nur aus – FreshReader läuft im Infobereich weiter': 'Closing (✕) only hides the window – FreshReader keeps running in the tray',
    'Tastenkürzel': 'Hotkey',
    'Blendet FreshReader von überall ein bzw. aus. Ins Feld klicken und die gewünschte Kombination drücken (mit Strg, Alt, Umschalt oder Windows-Taste).': 'Shows or hides FreshReader from anywhere. Click into the field and press the desired combination (with Ctrl, Alt, Shift or the Windows key).',
    'Übernehmen': 'Apply',
    'Kein Kürzel': 'No hotkey',
    'Server': 'Server',
    'Server-Adresse ändern': 'Change server address',
    'Updates': 'Updates',
    'FreshReader prüft beim Start, ob eine neuere Version veröffentlicht ist.': 'FreshReader checks at startup whether a newer version has been published.',
    'Jetzt nach Updates suchen': 'Check for updates now',
    'Zurück zum Reader': 'Back to the reader',
    'Bitte die Adresse eingeben.': 'Please enter the address.',
    'Verbindung wird geprüft …': 'Checking connection …',
    'kein Tastenkürzel': 'no hotkey',
    'Kombination drücken …': 'Press a combination …',
  };
  const T = (de) => (EN && EN_TEXT[de]) || de;
  if (EN) {
    document.documentElement.lang = 'en';
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) { const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (EN_TEXT[t]) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), EN_TEXT[t]); }
  }

  // Anzeige „Ctrl+Alt+KeyR“ → „Strg + Alt + R“ (englisch: „Ctrl + Alt + R“)
  const pretty = (hk) => !hk ? T('kein Tastenkürzel') : hk.split('+').map((p) => ({
    Ctrl: EN ? 'Ctrl' : 'Strg', Alt: 'Alt', Shift: EN ? 'Shift' : 'Umschalt', Super: 'Win',
  }[p] || p.replace(/^Key/, '').replace(/^Digit/, ''))).join(' + ');

  if (q.has('settings')) {
    $('settings').classList.remove('hidden');
    $('ver').textContent = 'Version ' + (q.get('version') || '?');
    $('smsg').textContent = q.get('msg') || '';
    if (q.get('err') === '1') $('smsg').classList.add('err');
    $('lang').value = q.get('lang') || 'auto';
    $('lang').addEventListener('change', (e) => call('set', { lang: e.target.value }));
    $('server').textContent = q.get('server') || '–';
    $('autostart').checked = q.get('autostart') === '1';
    $('close').checked = q.get('close') !== '0';
    let hk = q.get('hotkey') || '';
    $('hotkey').value = pretty(hk);

    $('autostart').addEventListener('change', (e) => call('set', { autostart: e.target.checked ? '1' : '0' }));
    $('close').addEventListener('change', (e) => call('set', { close: e.target.checked ? '1' : '0' }));
    $('hotkey').addEventListener('keydown', (e) => {
      e.preventDefault();
      if (e.key === 'Escape') { e.target.blur(); return; }
      const mods = [];
      if (e.ctrlKey) mods.push('Ctrl');
      if (e.altKey) mods.push('Alt');
      if (e.shiftKey) mods.push('Shift');
      if (e.metaKey) mods.push('Super');
      const isMod = ['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key);
      if (isMod || !mods.length) { $('hotkey').value = mods.length ? pretty(mods.join('+')) + ' + …' : T('Kombination drücken …'); return; }
      hk = mods.concat(e.code).join('+');
      $('hotkey').value = pretty(hk);
    });
    $('hotkey').addEventListener('focus', () => { $('hotkey').value = T('Kombination drücken …'); });
    $('hotkey').addEventListener('blur', () => { $('hotkey').value = pretty(hk); });
    $('hk-save').addEventListener('click', () => call('set', { hotkey: hk }));
    $('hk-clear').addEventListener('click', () => call('set', { hotkey: '' }));
    $('change').addEventListener('click', () => call('change-server'));
    $('update').addEventListener('click', () => call('update'));
    $('back').addEventListener('click', () => call('back'));
    return;
  }

  // Server-Adresse
  $('start').classList.remove('hidden');
  const err = q.get('error');
  if (q.get('url')) $('url').value = q.get('url');
  if (err) { $('msg').textContent = err; $('msg').classList.add('err'); }
  if (q.has('change') || err) {
    $('cancel').classList.remove('hidden');
    $('cancel').addEventListener('click', () => call('back'));
  }
  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('url').value.trim();
    if (!v) { $('msg').textContent = T('Bitte die Adresse eingeben.'); $('msg').classList.add('err'); return; }
    $('msg').classList.remove('err'); $('msg').textContent = T('Verbindung wird geprüft …');
    $('go').disabled = true;
    call('connect', { url: v });
    setTimeout(() => { $('go').disabled = false; }, 4000);
  });
  setTimeout(() => $('url').focus(), 100);
})();
