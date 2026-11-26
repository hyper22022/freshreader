# FreshReader – Windows app

Small Windows app (Tauri 2, about 5–10 MB) for FreshReader. It loads the reader **directly from your FreshReader
server**, so new reader features keep arriving through a Docker update. A new `.exe` is only needed when something in
this folder changes. It uses WebView2, the browser component built into Windows 10/11.

**Features**

- On first start: enter the server address (e.g. `https://freshreader.example.com`), then sign in as usual.
- **Original articles and all links** to other sites open in the **Windows default browser** (e.g. Firefox with uBlock Origin).
- **Unread count:** red circle with a number on the taskbar icon, also in the window title and the tray icon tooltip.
- **Tray icon** (next to the clock): left click = show/hide the window, right click = menu
  (Open, App settings, Change server address, Start with Windows, Check for updates, Quit).
- **Closing (✕)** only hides the window; FreshReader keeps running in the tray (can be turned off).
- **Autostart** with Windows (optional, starts hidden in the tray).
- **Global hotkey** to show/hide, freely configurable (default: `Ctrl + Alt + R`).
- **Language:** German or English. Follows the language set in the reader; can also be chosen in the app settings.
- **Updates:** checks for a new version at startup (and via "Check for updates") and offers to install it. Your own
  FreshReader server is asked first (with your sign-in); it fetches the setup from the GitHub release – for a private
  repository using the token from *Account & security → App updates*. If that fails, the app checks the GitHub
  releases directly (only works for a public repository).
- Window size and position are remembered; starting it a second time just brings the existing window to the front.

Settings: in the reader under **Settings → Windows app → Open app settings**, or via right click on the tray icon.

## One-time setup

The workflow is already in `.github/workflows/desktop.yml` and runs on every push and every release.

The first build takes about 10–15 minutes (Rust is compiled completely); later builds are faster.

## Installing

1. Download one of the files from the release (or under Actions → run → Artifacts):
   - **`FreshReader_X.Y.Z_x64-setup.exe`** – regular installation (Start menu, uninstall via Windows settings,
     required for the update function). No administrator rights needed.
   - **`FreshReader_X.Y.Z_portable.exe`** – no installation, just run it.
2. On first start Windows reports **"Windows protected your PC"** (the app isn't signed with a paid certificate):
   **More info → Run anyway**.
3. Enter the server address → **Connect** → sign in.

Updates: just install the new setup over the old one (settings and sign-in are kept).

## Folder contents

| File | Purpose |
|---|---|
| `src-tauri/src/main.rs` | The app: window, link routing, tray, unread count, autostart, hotkey, updates, texts in German and English |
| `src-tauri/tauri.conf.json`, `Cargo.toml` | Tauri project (name, icons, NSIS setup in English/German, installation without admin rights) |
| `www/` | Local pages: server address and app settings |
| `scripts/set-version.mjs` | Sets the version number from the release tag |

Technical: the reader recognizes the app by the user agent `FreshReaderDesktop/1` and talks to it via
`freshreader://open|unread|settings|lang`; the settings are stored in
`%APPDATA%\io.github.hyper22022.freshreader.desktop\config.json`.
