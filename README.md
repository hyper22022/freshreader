# FreshReader

A fast, modern reader for [FreshRSS](https://freshrss.org) with user accounts, two-factor authentication and AI
summaries. It comes with dedicated apps for Android, Wear OS and Windows, all talking to the same self-hosted server.
The interface is available in **English and German** (*Settings → Appearance → Language*); the apps follow that setting,
and the watch app has its own language switch.

> **Disclaimer:** This project, including all of its apps, was developed entirely with the help of AI
> (Anthropic's Claude). The code has been tested, but not reviewed line by line by an experienced developer.
> Use it at your own risk.

| Part | What it is | Folder |
|---|---|---|
| **Server + web reader** | Dependency-free Node.js server (Docker image). Handles accounts, 2FA and the FreshRSS connection and serves the web interface. | `/` |
| **PWA** | The web reader installed as an app on phone or desktop: touch controls, swipe gestures, foldable layout. | `/` |
| **Android app** | Capacitor app: links open in the default browser or in the app, unread badge on the app icon, background refresh, in-app updates. | [`android-app/`](android-app/README.md) |
| **Watch app** | Standalone Wear OS app (LTE/Wi-Fi). Shows unread items and favorites, short text, AI summary, favorite toggle and "mark all as read". Paired with a code. | [`wear-app/`](wear-app/README.md) |
| **Windows app** | Tauri app (`.exe`): unread count on the taskbar icon, tray icon, autostart, global hotkey, links in the default browser, in-app updates. | [`desktop-app/`](desktop-app/README.md) |

## Reader features

- **Unread / Favorites / All feeds / Labels**, grouped by category → feed, with counters. Categories can be collapsed and expanded.
- **Overview** as a board (one column per category or per feed). Scroll sideways by swiping or by dragging with the mouse.
- **Reading:** full text of the original page, labels, favorites, "mark as read on scroll", context menus and keyboard shortcuts (`j`/`k`, `s`, `m`, `v`, `z` …).
- **AI summary** in 3–6 bullet points, using either Google Gemini (your own key) or a local model (LM Studio). Optionally automatic for all articles, for favorites or for selected feeds; new favorites can be summarized in the background right away.
- **Phone, tablet, foldable:** swipe gestures, "mark all as read" button, pull to refresh, split view on unfolded foldables.
- **Themes:** dark, light, AMOLED or follow the system. **Language:** English or German. Settings are synced per user across all devices.

## Installation (Docker)

```bash
cp docker-compose.example.yml docker-compose.yml
docker compose pull && docker compose up -d
```

- Open the reader in a browser **right away** and create the **administrator account**. Whoever opens the page first becomes admin, so don't expose it publicly before that.
- On the internet, only run it behind an **HTTPS reverse proxy** (Nginx Proxy Manager, Traefik, Caddy …) and set `TRUST_PROXY=1`.
- Update: `docker compose pull && docker compose up -d`.
- Back up the `data/` folder. It contains accounts, keys and settings and must **never** be shared or committed.

Environment variables: `PORT` (8080), `HOST`, `DATA_DIR`, `TRUST_PROXY=1`, `SECURE_COOKIE=1`, `SESSION_DAYS` (30),
`FRESHREADER_SECRET` (optional: key instead of `data/secret.key`), `UPDATE_REPO` (source of app updates).

Without Docker: install Node.js 22, then run `node server.js` (default `http://127.0.0.1:8080`).

### Preparing FreshRSS

1. *Administration → Authentication:* enable **"Allow API access"**.
2. *Settings → Profile:* set an **API password**.
3. In the reader, enter the FreshRSS address, user name and API password.

## Accounts & security

- Only admins create users. New users get an initial password that must be changed at first login. After that they connect their own FreshRSS account.
- 2FA (TOTP) is optional for each user and comes with 10 recovery codes.
- Forgotten password or lost 2FA: another admin can reset it in the user management. Without a second admin:
  `docker compose run --rm freshreader node server.js --reset-password <user>` (or `--reset-2fa`).

| Area | Implementation |
|---|---|
| Passwords | scrypt with random salt, at least 10 characters |
| Sessions | random 256-bit token, stored only as a hash. Cookie with `HttpOnly` and `SameSite=Strict`, plus `Secure` and HSTS over HTTPS |
| 2FA | TOTP per RFC 6238, every code valid only once. Recovery codes stored only as hashes |
| Failed attempts | 15-minute lockout after 5 failed attempts. Device pairing is rate-limited as well |
| Secrets | FreshRSS access token, AI keys and GitHub token encrypted with AES-256-GCM. The API password itself is never stored |
| Web protection | CSRF protection (custom header + origin check), strict Content Security Policy, no embedding in other sites, sanitized article HTML |
| Full text | fetches public addresses only. Internal networks, loopback and IPv6 tricks are blocked, and the check happens at connection time (protection against DNS rebinding) |
| Watch | its own device token (stored only as a hash), revocable at any time in the reader |

## AI summary

- **Gemini:** each user adds their own free key under *Account & security* ([aistudio.google.com/apikey](https://aistudio.google.com/apikey)). On the free tier, Google may use the submitted texts to improve its services.
- **Local (LM Studio):** an admin enters `http://PC-IP:1234/v1`, optionally with a token. Article texts then never leave your own network.
  In LM Studio: start the server, enable "Serve on Local Network", load a model with a context of at least 8192 tokens, turn off "Thinking" and allow port 1234 in the firewall.
- Summary language: same as the interface, always German, always English or the language of the article (*Settings → AI summary*). Summaries are cached per user for 30 days.

## App updates

The apps fetch new versions through your own server. For a private repository, the server needs a fine-grained token
with *Contents: Read-only* permission for this repository, set under *Account & security → App updates*. For a public
repository, no token is needed.
