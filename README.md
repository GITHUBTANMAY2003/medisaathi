# MediSaathi

Expo app (Expo Router, TypeScript, NativeWind, React Native Paper).

## Setup

These commands are the same in macOS Terminal and Windows PowerShell.

1. Install Node.js (LTS) and Git.
2. Install dependencies:

   ```powershell
   npm install
   ```

3. Create your local settings file, then edit `EXPO_PUBLIC_WEB_URL` in it if needed:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   On macOS: `cp .env.example .env.local`

4. Start the dev server:

   ```powershell
   npx expo start
   ```

The app uses native modules that Expo Go doesn't include, so open it in a **development build** on your phone, not in Expo Go.

## Android builds

We build Android in the cloud with EAS so everyone gets the same APK. Don't build with local Gradle.

```powershell
npx eas-cli@latest build -p android
```

## Checks before you push

```powershell
npx tsc --noEmit
npx expo export -p web
```

Team rules for scripts, line endings and file names are in [CLAUDE.md](CLAUDE.md).
