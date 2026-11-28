# MediSaathi

Expo app (Expo Router, TypeScript, NativeWind, React Native Paper).

## Setup

These commands are the same in macOS Terminal and Windows PowerShell.

1. Install Node.js (LTS) and Git.
2. Install dependencies:

   ```powershell
   npm install
   ```

3. Create your local settings file:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   On macOS: `cp .env.example .env.local`

   `EXPO_PUBLIC_WEB_URL` is only needed for preview/production builds: set it to the hosted web URL. In development the History screen uses the dev server the app is connected to (LAN or `--tunnel`), so leave it empty.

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
npm run check
npx expo export -p web
```

`npm run check` runs the type check, ESLint and Prettier. `npm run format` fixes formatting.

## Team workflow

Read [ANTIGRAVITY_TEAM_RULES.md](ANTIGRAVITY_TEAM_RULES.md) and your own page in [docs/members/](docs/members/) before you start.

### First-time setup

Windows (PowerShell). Keep the repo at a short path outside OneDrive:

```powershell
New-Item -ItemType Directory -Force C:\dev
Set-Location C:\dev
git clone https://github.com/GITHUBTANMAY2003/medisaathi.git medisaathi
Set-Location medisaathi
npm ci
Copy-Item .env.example .env.local
```

macOS (Terminal):

```bash
mkdir -p ~/dev && cd ~/dev
git clone https://github.com/GITHUBTANMAY2003/medisaathi.git medisaathi
cd medisaathi
npm ci
cp .env.example .env.local
```

### Start of every session

The same commands work in PowerShell and Terminal. Replace `feature/your-branch` with your branch from your member page.

```powershell
git switch main
git pull
git switch feature/your-branch
git merge main
npm ci
```

### Before every push and PR

- Run `npm run check` before every push. CI runs the same check on every pull request.
- Open a pull request into `main` and fill in the template. Only Member 1 merges.
