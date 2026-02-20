# App Store & Google Play Submission Guide

This guide walks you through getting **MusicInvestor** ready for the Apple App Store and Google Play Store using Expo EAS (Expo Application Services).

---

## 1. Prerequisites

- **Expo account**: Sign up at [expo.dev](https://expo.dev)
- **Apple Developer Program** ($99/year): [developer.apple.com](https://developer.apple.com/programs/)
- **Google Play Developer account** ($25 one-time): [play.google.com/console](https://play.google.com/console)
- **EAS CLI** installed: `npm install -g eas-cli`
- Log in: `eas login`

---

## 2. Project configuration (already done)

- **app.json**
  - `ios.bundleIdentifier`: `com.musicinvestor.app`
  - `android.package`: `com.musicinvestor.app`
  - Version and name are set
- **eas.json**
  - Build profiles: `development`, `preview`, `production`
  - Submit profile: `production` (update `ascAppId` for iOS when you have it)

---

## 3. Before you build

### 3.1 Icons and splash screen

Your `assets/` folder must contain **real** app icons and splash image (not placeholders):

- **icon.png** – 1024×1024 px (iOS App Store)
- **adaptive-icon.png** – 1024×1024 px (Android; foreground only, no transparency for store)
- **splash-icon.png** – recommended 1284×2778 px or similar high-res

If you only have placeholders, replace them before submitting or the app may be rejected.

### 3.2 Environment variables and secrets

For production builds, **do not** rely on default keys in `app.config.js`. Use environment variables and EAS Secrets:

1. Set secrets (used at build time):
   ```bash
   eas secret:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://..."
   eas secret:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "..."
   eas secret:create --name SPOTIFY_CLIENT_ID --value "..."
   eas secret:create --name SPOTIFY_CLIENT_SECRET --value "..."
   ```
2. In `app.config.js`, use `process.env.*` only (no hardcoded fallbacks for production), or use different config for dev vs production.

### 3.3 EAS project link

From the project root:

```bash
eas build:configure
```

Then link to your Expo account if prompted:

```bash
eas init
```

---

## 4. Opening in Xcode (local iOS build)

To generate the native `ios/` folder and open the project in Xcode:

1. **Generate native project** (first time or after changing app.json/plugins):
   ```bash
   npm run prebuild:ios
   ```
   Or for both platforms: `npm run prebuild`

2. **Open in Xcode**:
   - Open `ios/MusicInvestor.xcworkspace` in Xcode (use the `.xcworkspace` file, not `.xcodeproj`).
   - Select your development team in **Signing & Capabilities**.
   - Choose a simulator or a connected device and run (▶).

3. **Archive for App Store** (when ready):
   - In Xcode: **Product → Archive**.
   - Then **Distribute App** → App Store Connect.

You can use **EAS Build** instead (no local Xcode required): run `npm run build:ios` and use the cloud-built `.ipa`.

---

## 5. Building for the stores

### iOS (App Store / EAS)

1. Create the app in [App Store Connect](https://appstoreconnect.apple.com):
   - App name, primary language, bundle ID `com.musicinvestor.app`, SKU.
   - Note the **App Store Connect App ID** (numeric, e.g. `1234567890`).

2. In **eas.json**, under `submit.production.ios`, set:
   ```json
   "ascAppId": "YOUR_APP_STORE_CONNECT_APP_ID"
   ```
   (Replace the placeholder with your actual ID.)

3. Build a production iOS binary:
   ```bash
   eas build --platform ios --profile production
   ```

4. After the build finishes, submit to TestFlight (or App Store):
   ```bash
   eas submit --platform ios --profile production --latest
   ```
   Or build and submit in one step:
   ```bash
   eas build --platform ios --profile production --auto-submit
   ```

5. In App Store Connect: complete metadata (description, screenshots, keywords, category, privacy policy URL, etc.) and submit for review.

### Android (Google Play)

1. Create the app in [Google Play Console](https://play.google.com/console):
   - App name, default language, create the app.
   - Under “Release” → “Production” (or “Internal testing” first), you’ll upload an AAB.

2. Build a production Android App Bundle:
   ```bash
   eas build --platform android --profile production
   ```

3. After the build finishes, submit:
   ```bash
   eas submit --platform android --profile production --latest
   ```
   Or:
   ```bash
   eas build --platform android --profile production --auto-submit
   ```

4. In **eas.json**, under `submit.production.android`, you can set the track:
   - `internal` – internal testing
   - `alpha` – closed testing
   - `beta` – open testing
   - `production` – production release

5. In Play Console: complete store listing (short description, full description, graphics, privacy policy, content rating, etc.) and roll out the release.

---

## 6. Store listing checklist

### Both stores

- [ ] App name and short description
- [ ] Full description
- [ ] Privacy policy URL (required; host a page and put the URL in both stores)
- [ ] Category
- [ ] Screenshots (phone + tablet if supporting tablet)
- [ ] High-quality app icon (no placeholders)

### Apple App Store

- [ ] Keywords
- [ ] Support URL
- [ ] Age rating (questionnaire)
- [ ] Export compliance / encryption (if you use HTTPS only, often “No” for encryption)
- [ ] App Store Connect App ID set in `eas.json` → `submit.production.ios.ascAppId`

### Google Play

- [ ] Content rating questionnaire
- [ ] Target audience / age group
- [ ] Data safety form (what data you collect and how it’s used)
- [ ] Release track (internal → production as you’re ready)

---

## 7. Useful commands

| Task | Command |
|------|--------|
| Generate `ios/` for Xcode | `npm run prebuild:ios` |
| Build iOS production | `eas build --platform ios --profile production` |
| Build Android production | `eas build --platform android --profile production` |
| Build both | `eas build --platform all --profile production` |
| Submit latest iOS build | `eas submit --platform ios --profile production --latest` |
| Submit latest Android build | `eas submit --platform android --profile production --latest` |
| Build + submit iOS | `eas build --platform ios --profile production --auto-submit` |
| List builds | `eas build:list` |
| View project in Expo dashboard | Open [expo.dev](https://expo.dev) and select your project |

---

## 8. Changing bundle ID or package name

If you need a different identifier:

1. **app.json**
   - `expo.ios.bundleIdentifier` (e.g. `com.yourcompany.musicinvestor`)
   - `expo.android.package` (same value recommended)
2. Create a **new** app in App Store Connect and Google Play Console with that ID; you cannot change it after the first release.
3. Run `eas build` again with the updated config.

---

## 9. Version and build numbers

- **app.json** → `expo.version` (e.g. `1.0.0`): user-visible version.
- iOS build number and Android version code are managed by EAS by default (auto-increment).
- To set them explicitly, use [EAS Build version configuration](https://docs.expo.dev/build-reference/app-versions/).

After you complete the steps above (icons, env/secrets, App Store Connect and Play Console setup, and listing details), you’re ready to upload and submit MusicInvestor to both app stores.
