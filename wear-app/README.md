# FreshReader – Watch app (Wear OS)

Standalone app for Wear OS watches (e.g. Galaxy Watch). It talks to your FreshReader server directly over Wi-Fi/LTE;
no phone is needed.

**Features**

- **Unread / Favorites** switch at the top
- View picker for the overview: **All unread** (all articles as one list), **Categories** or **Feeds**
  (alphabetical with counts, e.g. "ComputerBase Pro 6", "heise 4")
- Tap a category or feed → article list (newest first)
- Tap an article → it is **marked as read** and shows the feed's **short text**
  - **☆/★** = favorite on/off
  - **AI** = short summary (if an AI is set up in the reader; the same summary as in the reader, created only once)
- **Mark all as read** – in the overview for everything, inside a feed only for that feed (tap twice to confirm)
- Back = swipe from the left edge to the right; scroll the list with the bezel/crown
- At the bottom of the overview: **Refresh**, **Sign out**, **Language** (German/English) and **Check for update**

**Sign-in:** the watch shows a code (e.g. `K7QM-3FXA`). Enter it in the reader under
**Account & security → Connect watch** – done. There you also see all connected watches and can disconnect them
individually.

---

## One-time setup

### 1. Workflow

The workflow is already in `.github/workflows/wear.yml` and runs on every push and every release.

### 2. Signing key (recommended before installing the watch app)

Without a key, GitHub only builds a debug APK, which gets **a different signature on every build**. Updates can then
not be installed over it (uninstall first, pair again afterwards). With a key this works without problems.
Instructions: `android-app/README.md`, steps 3 and 4 (shared by the phone and watch app).

### 3. Prepare the watch (developer options)

Menu names may differ slightly depending on the watch.

1. Watch: **Settings → About watch → Software information** → tap **Software version** 5 times
   → "Developer mode turned on".
2. **Settings → Developer options**:
   - turn on **ADB debugging**
   - turn on **Wireless debugging** (watch and PC must be on the **same Wi-Fi**; turn on Wi-Fi on the watch)

### 4. Prepare the PC (once)

Open PowerShell:
```powershell
winget install Google.PlatformTools
```
Then **close and reopen** PowerShell. Test: `adb version`.

---

## Installing or updating the app

1. Download the APK: GitHub → **Actions → Wear-OS-App bauen** → latest green run → **Artifacts** → download and extract
   the ZIP (or, for a release, under **Assets**). Signed: `FreshReader-WearOS-X.Y.Z.apk`, otherwise `…-debug.apk`.
2. Watch: open **Developer options → Wireless debugging**.
3. **First time only – pair:** tap **Pair new device**. The watch shows *IP address:port* and a *pairing code*.
   On the PC:
   ```powershell
   adb pair 192.168.178.50:41234
   ```
   (copy IP and port from the watch) → enter the pairing code.
4. **Connect:** the "Wireless debugging" screen shows *IP address and port* at the top (a different port than for pairing!):
   ```powershell
   adb connect 192.168.178.50:37555
   adb devices
   ```
   The watch must be listed as `device`. Tap "Allow" on the watch if asked.
5. **Install** (adjust the path to the APK; tip: dragging the file into the PowerShell window inserts the path):
   ```powershell
   adb install -r "C:\Users\YOURNAME\Downloads\FreshReader-WearOS-1.0.0.apk"
   ```
   `Success` = done. The app is called **FreshReader** on the watch.
6. Turn **Wireless debugging** off again afterwards (saves battery).

#### Updates directly on the watch (experimental)

At most every 12 hours the watch app asks your FreshReader server for a new version. If there is one, the overview
shows "Update to X.Y.Z"; at the very bottom there is "Check for update". Tapping it downloads the APK and starts the
installation. Whether Wear OS allows this depends on the watch – if it reports "This watch doesn't allow app updates",
install via `adb` as described above. For a private repository, a GitHub token must be set in the reader under
*Account & security → App updates*.

## First start on the watch

1. Tap **Server address** → enter the address (e.g. `freshreader.example.com`; leaving out `https://` works too).
2. **Connect** → the watch shows a code.
3. In the reader on your phone or PC: **Settings → Account & security → Connect watch** → enter the code → **Connect**.
4. After a few seconds your feeds appear on the watch.

## Troubleshooting

| Problem | Solution |
|---|---|
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | Different signature (e.g. debug ↔ signed): `adb uninstall io.github.hyper22022.freshreader`, then install again and pair again |
| `adb` can't find the watch | Same Wi-Fi? Keep "Wireless debugging" open; the port changes after a restart → read it again |
| "Watch no longer connected" | The watch was disconnected in the reader → connect it again on the watch |
| AI button missing | Set up an AI (Gemini key or local model) in the reader under "Account & security" |
| Build on GitHub fails | Open the run, expand the red step and check the error message |

## Technical notes

- Kotlin + Compose for Wear OS, minSdk 30 (Wear OS 3+), package `io.github.hyper22022.freshreader`
- Server interface: `/auth/device/start|poll|approve` (pairing), `/watch/feeds|items|item|read|star|read-all|ai|logout`
  with `Authorization: Bearer <device token>`; the server stores the token only as SHA-256
- Built with Gradle 8.11 / AGP 8.7 via `.github/workflows/wear.yml`
