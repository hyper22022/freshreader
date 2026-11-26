# FreshReader – Android app

Standalone Android app (Capacitor) for FreshReader. The app only contains a small start page and loads the reader
**directly from your FreshReader server**. New reader features therefore keep arriving through a simple Docker update;
a new APK is only needed when something in this folder changes.

**What the app does differently from the PWA**

- "Open original" and links in the article text open in the **device's default browser** as a normal tab, with its
  add-ons (e.g. Firefox with uBlock Origin). Alternatively, under *Settings → In the app: original source* →
  **open in the app**, the page opens inside the app (without browser add-ons); Back returns to the feed, and the
  top bar offers "✕" and "Browser".
- **Back button/gesture:** close dialog → close article → open sidebar → minimize app.
- On first start the app asks for the **server address** (e.g. `https://freshreader.example.com`).
  To change it: *Settings → App → Change server address*. If the server can't be reached, the start page appears
  with "Reconnect".
- **Unread count on the app icon** and **background refresh:** enable under *Settings → App*, interval 5 min to 4 h.
  Android only shows numbers on the icon for notifications, so a **silent** notification "… unread articles" appears
  (no sound, no status bar icon). The first time, Android asks whether the app may send notifications → **Allow**.
  Samsung shows the number on the icon; some launchers (e.g. Pixel) only show a dot. On Samsung you may need to set
  *Settings → Notifications → App icon badges* to "Show number". In battery saver mode Android may delay the refresh;
  set FreshReader to "Unrestricted" in the battery settings to keep the interval.
- **Language:** German or English, selectable in the reader settings; the app's own texts follow that setting.
- Android has no background tabs: the browser comes to the front; return to the app with the Back gesture or the app switcher.

## Folder contents

| File | Purpose |
|---|---|
| `package.json`, `capacitor.config.json` | Capacitor project (app name, package ID `io.github.hyper22022.freshreader`) |
| `www/` | The app's start page (ask for, check and store the server address) |
| `native/MainActivity.java` | Native parts: links in the default browser, sharing, Back button, status bar |
| `native/UnreadBadge.java`, `native/UnreadWorker.java` | Unread count on the app icon, background refresh |
| `native/AppUpdater.java` | Update function (download and install new versions through your own server) |
| `native/L.java` | App texts in German and English |
| `res/` | App icon and splash screen |
| `scripts/patch-android.mjs` | Adjusts the automatically generated Android project |

The actual Android project (`android/`) is **not** stored in the repository; GitHub Actions generates it fresh for
every build. Building only happens there, so you don't need Android Studio on your PC.

---

## One-time setup

### 1. Workflow

The workflow is already in `.github/workflows/android.yml` and runs on every push and every release.

### 2. First test APK (debug, without signing key)

1. GitHub → **Actions** → **Android-App bauen** on the left → **Run workflow** on the right → **Run workflow**.
2. After about 5–10 minutes the run is green. Open the run → download the ZIP file under **Artifacts** and extract
   it → `FreshReader-…-debug.apk`.
3. Copy the APK to the phone (e.g. Quick Share, USB cable or Google Drive) and tap it there.
   Android asks once whether the app (e.g. "My Files" or Firefox) may **install unknown apps** → allow.

> The debug APK is for trying things out only. For everyday use, take the signed release APK (steps 3–4).
> Switching from debug to release: **uninstall** the debug app first (different signature) and sign in again afterwards.

### 3. Create the signing key (keystore) – only once, keep it safe!

All future versions are signed with this key. **If it is lost, updates can no longer be installed over the existing
app** (only uninstall + reinstall). Never put it into the repository!

1. Open **PowerShell** and install Java (if not already installed):
   ```powershell
   winget install EclipseAdoptium.Temurin.21.JDK
   ```
   Then **close and reopen** PowerShell.
2. Create a folder **outside** the project folder and generate the key:
   ```powershell
   mkdir C:\keystore
   cd C:\keystore
   keytool -genkeypair -v -keystore freshreader.jks -storetype PKCS12 -alias freshreader -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=FreshReader"
   ```
   You'll be asked for a password twice (input stays invisible). Store the password in your password manager.
3. Back up the file `freshreader.jks` as well (e.g. USB stick or password manager attachment).

### 4. Add the key as GitHub secrets

1. Copy the key as text to the clipboard (PowerShell):
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\keystore\freshreader.jks")) | Set-Clipboard
   ```
2. GitHub → repository → **Settings → Secrets and variables → Actions → New repository secret**:
   - Name `ANDROID_KEYSTORE_BASE64` → paste the content (Ctrl+V) → **Add secret**
   - Name `ANDROID_KEYSTORE_PASSWORD` → your keystore password → **Add secret**

From now on the workflow also builds the signed `FreshReader-X.Y.Z.apk`.

---

## Publishing a new version

1. Commit and push your changes.
2. GitHub → **Releases → Draft a new release** → tag e.g. `v1.1.0` → **Publish release**.
3. The Docker image and the APK are built automatically; after a few minutes the APK is attached to the release
   (**Assets**).
4. The app updates itself: when opened (at most every 6 hours) it asks your FreshReader server for a new version and
   offers to install it. Manually: *Settings → App → Check for app update*. The first time, Android asks whether
   FreshReader may install apps → **Allow**.
   For a private repository, an admin must add a GitHub token under *Account & security → App updates*
   (fine-grained token, this repository only, permission *Contents: Read-only*).

The app's version number comes from the tag; the internal version code increases automatically.

## Important: update the server first

The app features inside the reader (default browser, Back button, "App" settings) live in `app.js`/`index.html` on
the **server**. After changes there, run `docker compose pull && docker compose up -d` on the Docker host as usual.

## Troubleshooting

| Problem | Solution |
|---|---|
| "App not installed" during an update | Different signature (debug ↔ release) → uninstall the old app, install again |
| Links open in the wrong app | Android settings → Apps → Default apps → set the browser app to Firefox |
| Wrong server address saved | Settings → App → Change server address (or clear the app's storage) |
| White border / status bar doesn't match | The color follows the reader's theme; close and reopen the app once |
| Build on GitHub fails | Open the run, expand the red step and check the error message |
