# DUO DINER — Android Build & Release Guide

DUO DINER ships with a complete Capacitor Android project (`android/`) and an automated GitHub Actions build workflow (`.github/workflows/android-apk.yml`).

> **Note:** Cloud build environments without Java/Android SDK cannot compile `.apk`/`.aab` binaries directly. Use the GitHub Actions workflow below or a local machine with Android Studio.

---

## 1. Configure the Multiplayer Server Endpoint (Required for Online Co-op)

The Android app loads its frontend locally inside the Capacitor WebView (`https://localhost`), so online co-op must point to your deployed HTTPS/WSS DUO DINER backend:

1. Deploy the Node.js server (`node server.ts` after `npm run build`) to an HTTPS host (e.g., Cloud Run).
2. In your GitHub repository, go to **Settings → Secrets and variables → Actions → Variables** and add:
   - Name: `VITE_SERVER_URL`
   - Value: `https://your-production-server.example.com` (no trailing slash)

For local web builds served directly from Express, leave `VITE_SERVER_URL` unset.

---

## 2. Build a Debug APK via GitHub Actions

1. Push this repository to GitHub (branch `main`).
2. Open the **Actions** tab and run **Android APK Build** (triggers automatically on relevant pushes or manually via **Run workflow**).
3. Download the `duo-diner-debug-apk` artifact and extract `app-debug.apk`.
4. Transfer to an Android phone (Android 8.0+ recommended), enable *Install unknown apps* for your browser/files app, and install.

---

## 3. Build a Signed Release APK or Play Store AAB (Locally)

Prerequisites:
- Node.js 22+
- Java 21 (Temurin / OpenJDK)
- Android Studio (with Android SDK Platform 34+ & Build Tools)

Steps:

```bash
npm ci
VITE_SERVER_URL="https://your-production-server.example.com" npm run build
npx cap sync android
```

Open `android/` in Android Studio:

```bash
npx cap open android
```

### Generate an Upload Keystore (never commit this file!)

```bash
keytool -genkeypair -v \
  -keystore duo-diner-upload.jks \
  -alias duo-diner \
  -keyalg RSA -keysize 2048 -validity 10000
```

Store `duo-diner-upload.jks` and its passwords outside the repository. In Android Studio, select **Build → Generate Signed App Bundle / APK...** and choose:
- **Android App Bundle (.aab)** for Google Play Console
- **APK** for direct sideloading

### Command-line Release Build (Optional)

Add an untracked `android/keystore.properties` (already ignored by `.gitignore`) and configure `signingConfigs.release` in `android/app/build.gradle`:

```properties
storeFile=/absolute/path/to/duo-diner-upload.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=duo-diner
keyPassword=YOUR_KEY_PASSWORD
```

Then run:

```bash
cd android
./gradlew assembleRelease   # app/build/outputs/apk/release/app-release.apk
./gradlew bundleRelease     # app/build/outputs/bundle/release/app-release.aab
```

---

## 4. Real-Device Android QA Checklist

Before publishing, verify on at least one physical Android smartphone in landscape orientation:
- [ ] Splash screen & app icon display cleanly without stretching.
- [ ] App locks to landscape and stays immersive fullscreen (notches/cutouts respected).
- [ ] Virtual joystick & Action button feel responsive with zero accidental pull-to-refresh or text selection.
- [ ] Audio starts after first tap, Music/SFX sliders persist after restart, and sound pauses when backgrounded.
- [ ] Hardware Back button closes Settings → Shop → leaves room cleanly.
- [ ] Two devices on separate networks (Wi-Fi + 4G/5G) can create/join a 6-character room, cook, serve, and persist upgrades.
- [ ] Backgrounding and resuming mid-shift reconnects seamlessly to the active room.
- [ ] Frame rate stays smooth under `Auto` quality and `Low`/`Balanced`/`High` toggles behave correctly.
