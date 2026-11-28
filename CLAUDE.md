# MediSaathi

Expo (React Native) app using Expo Router, TypeScript, NativeWind and React Native Paper.
General Expo guidance for AI tools is in AGENTS.md: @AGENTS.md

## Cross-platform rules (required)

The team works on one Mac and six Windows laptops. Everything in this repo must work on both.

- **package.json scripts** must run on macOS and Windows. Use `rimraf` to delete files and `cross-env` to set environment variables. Never write `rm -rf`, `VAR=value command`, `&&`-chained shell tricks that depend on bash, or other bash-only syntax in scripts.
- **README and setup docs** must not have bash-only steps. Give a PowerShell command for Windows wherever a shell command is needed.
- **Line endings:** keep `.gitattributes` with `* text=auto eol=lf`. Don't change it or commit files with CRLF endings.
- **File names:** never rename a file by changing only the letter case (for example `button.tsx` to `Button.tsx`). macOS and Windows ignore case in file names, so Git gets confused. If a case change is really needed, rename in two steps through a different name, and agree it with the team first.
- **Android builds:** use EAS cloud builds (`npx eas-cli@latest build -p android`), not local Gradle, so everyone gets the same APK. Don't add steps that need Android Studio or a local `android/` folder.

## Git (required)

AI tools must never run `git commit` or `git push`, and must never create pull requests. Only edit files and run checks; a human reviews and commits the changes.

## Checks before finishing a task

```bash
npx tsc --noEmit
npx expo export -p web
```
