// Setzt die Versionsnummer (aus dem Release-Tag) in tauri.conf.json und Cargo.toml.
// Aufruf: node scripts/set-version.mjs 1.8.0
import fs from 'node:fs';
const v = String(process.argv[2] || '').replace(/^v/, '');
if (!/^\d+\.\d+\.\d+$/.test(v)) { console.error('Ungültige Version: ' + v); process.exit(1); }
const conf = 'src-tauri/tauri.conf.json';
const c = JSON.parse(fs.readFileSync(conf, 'utf8')); c.version = v; fs.writeFileSync(conf, JSON.stringify(c, null, 2) + '\n');
const cargo = 'src-tauri/Cargo.toml';
fs.writeFileSync(cargo, fs.readFileSync(cargo, 'utf8').replace(/^version = "[^"]*"/m, `version = "${v}"`));
console.log('Version ' + v);
