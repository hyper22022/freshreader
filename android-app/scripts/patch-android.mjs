// Passt das von „npx cap add android“ erzeugte Android-Projekt an:
//  - eigene MainActivity (Links im Standardbrowser, Zurück-Taste, Statusleiste)
//  - App-Symbole und Startbildschirm
//  - Versionsnummer (Umgebungsvariablen APP_VERSION_NAME / APP_VERSION_CODE)
// Aufruf (im Ordner android-app):  node scripts/patch-android.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const android = path.join(root, 'android');
const main = path.join(android, 'app', 'src', 'main');
if (!fs.existsSync(main)) { console.error('Android-Projekt fehlt – zuerst „npx cap add android“ ausführen.'); process.exit(1); }

const cfg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
const log = (m) => console.log('• ' + m);

// 1) Eigene Java-Klassen (MainActivity, Ungelesen-Zähler, Hintergrund-Aktualisierung)
const pkgDir = path.join(main, 'java', ...cfg.appId.split('.'));
fs.mkdirSync(pkgDir, { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'native')).filter((n) => n.endsWith('.java'))) {
  let src = fs.readFileSync(path.join(root, 'native', f), 'utf8');
  src = src.replace(/^package [\w.]+;/m, `package ${cfg.appId};`);
  fs.writeFileSync(path.join(pkgDir, f), src);
  log(f + ' → ' + path.relative(root, pkgDir));
}

// 2) Ressourcen (Symbole, Farben) kopieren
const resSrc = path.join(root, 'res');
const resDst = path.join(main, 'res');
function copyDir(src, dst) {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copyDir(s, d); } else fs.copyFileSync(s, d);
  }
}
copyDir(resSrc, resDst);
log('App-Symbole kopiert');

// 3) Startbildschirm: Capacitor-Logo (splash.png) durch Logo auf dunklem Grund ersetzen
for (const dir of fs.readdirSync(resDst)) {
  if (!dir.startsWith('drawable')) continue;
  const f = path.join(resDst, dir, 'splash.png');
  if (fs.existsSync(f)) fs.rmSync(f);
}
fs.mkdirSync(path.join(resDst, 'drawable'), { recursive: true });
fs.writeFileSync(path.join(resDst, 'drawable', 'splash.xml'), `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/ic_launcher_background" />
    <item><bitmap android:gravity="center" android:src="@drawable/splash_logo" /></item>
</layer-list>
`);
const stylesFile = path.join(resDst, 'values', 'styles.xml');
if (fs.existsSync(stylesFile)) {
  let st = fs.readFileSync(stylesFile, 'utf8');
  const m = /<style name="AppTheme\.NoActionBarLaunch" parent="Theme\.SplashScreen">([\s\S]*?)<\/style>/.exec(st);
  if (m && !m[1].includes('windowSplashScreenBackground')) {
    st = st.replace(m[0], m[0].replace('</style>', '    <item name="windowSplashScreenBackground">@color/ic_launcher_background</item>\n    </style>'));
    fs.writeFileSync(stylesFile, st);
  }
}
log('Startbildschirm angepasst');

// 4) Versionsnummer
const gradleFile = path.join(android, 'app', 'build.gradle');
let g = fs.readFileSync(gradleFile, 'utf8');
const vName = (process.env.APP_VERSION_NAME || '').replace(/^v/, '') || JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const vCode = parseInt(process.env.APP_VERSION_CODE || '1', 10) || 1;
g = g.replace(/versionCode\s+\d+/, `versionCode ${vCode}`).replace(/versionName\s+"[^"]*"/, `versionName "${vName.replace(/"/g, '')}"`);
// 5) WorkManager für die Hintergrund-Aktualisierung
if (!g.includes('androidx.work:work-runtime')) {
  g = g.replace(/dependencies\s*\{/, (m) => `${m}\n    implementation "androidx.work:work-runtime:2.10.0"`);
}
fs.writeFileSync(gradleFile, g);
log(`Version ${vName} (Code ${vCode}), WorkManager eingebunden`);

// 6) Berechtigung für die Zähler-Benachrichtigung (Android 13+)
const manifestFile = path.join(main, 'AndroidManifest.xml');
let mf = fs.readFileSync(manifestFile, 'utf8');
for (const perm of ['android.permission.POST_NOTIFICATIONS', 'android.permission.REQUEST_INSTALL_PACKAGES']) {
  if (!mf.includes(perm)) mf = mf.replace(/(<manifest[^>]*>)/, `$1\n    <uses-permission android:name="${perm}" />`);
}
fs.writeFileSync(manifestFile, mf);
log('Berechtigungen eingetragen (Benachrichtigungen, App-Updates installieren)');
