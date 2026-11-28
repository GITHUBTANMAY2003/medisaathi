# MediSaathi Backend: Team Guide (Member 4)

Read this first if you are building the app screens (mobile) or the AI agent (Member 5).
It explains what the backend does, how to run it, how to call it, and the rules everyone follows.

---

## 1. What this backend does

The backend is a small Express API sitting on **Firebase Authentication** and **Cloud Firestore**. It owns:

- **Who you are:** sign-in tokens, patient or caregiver role.
- **The data:** medicines, dose logs, caregiver links. Firestore is the single source of truth.
- **Who may see what:** a patient sees only their own data. A caregiver sees a patient only after the patient approves.

It does **not** do AI. Gemini (voice, care plans) is Member 5's job and plugs in through `src/routes/agentRoutes.ts`.

```
Mobile app ──(Firebase sign-in)──> Firebase Auth ──> idToken
Mobile app ──(idToken in header)──> Backend API ──> Firestore
Member 5's AI agent lives inside the Backend API (Gemini key stays on the server)
```

---

## 2. Run it on your laptop (no Firebase account needed)

You need **Node 22** and **Java 21+** (the Firestore emulator needs Java).

```bash
cd backend
npm install
```

Create `server/.env` with exactly these lines:

```
PORT=5000
FIREBASE_PROJECT_ID=demo-medisaathi
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
```

Then use two terminals:

| Terminal | Command | You should see |
| --- | --- | --- |
| 1 | `npm run emulators` | "All emulators ready" |
| 2 | `npm run dev` | `listening on http://localhost:5000` and `project=demo-medisaathi` |

**Quick health check:** open http://localhost:5000/health. You should see `{"status":"ok"}`.

**Run all automated tests (starts its own emulators):** `npm test`. Expect 54 passing.

**Click-through API walkthrough:** install the VS Code extension **REST Client**, open `server/api-requests.http`, and click "Send Request" above each block, top to bottom.

### Common problems

| Symptom | Cause and fix |
| --- | --- |
| Every request returns 401 "sign-in has expired" | The server's project name does not match the emulator. The startup line must say `project=demo-medisaathi`. Check `.env`, and check that a Windows variable `FIREBASE_PROJECT_ID` is not overriding it (`echo $env:FIREBASE_PROJECT_ID`). Then restart both terminals. |
| Sign-up returns `EMAIL_EXISTS` | The emulator already has that user. Restart `npm run emulators` to wipe it. |
| Emulator will not start | Java is missing or too old. Run `java -version`. |
| Port already in use | An old `npm run dev` is still running. Close it. |

---

## 3. How a request works (mobile developers)

1. The user signs in with the **Firebase client SDK** (email/password or similar) and gets an **ID token**.
2. Every API call sends it as a header: `Authorization: Bearer <idToken>`.
3. The backend verifies the token and takes the user id **from the token**. It never trusts an id from the body or URL for who you are.
4. First time only: call `POST /auth/register` to create the profile (name, role).

```ts
// Example only: call the API with the signed-in user's token.
const idToken = await auth.currentUser!.getIdToken();
const res = await fetch(`${API_URL}/medicines`, {
  headers: { Authorization: `Bearer ${idToken}` },
});
const { items } = await res.json();
```

Notes:
- The mobile Firebase initialisation (`src/lib/firebase.ts`) is **not written yet**. Use the same Firebase project as the backend and keep one initialisation in the whole app.
- On the Android emulator, `localhost` means the phone itself. Use `http://10.0.2.2:5000` to reach the backend on your laptop.
- Error format is always `{ "error": { "code": "...", "message": "...", "details": [...] } }`. Lists come back as `{ "items": [...] }`.

---

## 4. Who can do what

| Action | Patient | Caregiver (approved) | Caregiver (not approved) |
| --- | --- | --- | --- |
| Read own profile | Yes | Yes | Yes |
| Add / edit / delete medicines | Yes (own only) | **No** | No |
| Log a dose | Yes (own only) | **No** | No |
| Read a patient's medicines and dose logs | Own | Yes | No (403) |
| Create invite code | Yes | No | No |
| Redeem invite code | No | Yes | Yes |
| Approve a link | Yes (their own) | No | No |
| Revoke a link | Yes | Yes | n/a |

The role is stored in Firestore and checked on every request. Sending `"role"` or `"userId"` in a request never grants access.

---

## 5. Caregiver linking flow

```
1. Patient    POST /caregiver/invitations          -> { code: "483920", expiresAt }
2. Caregiver  POST /caregiver/redeem {code}        -> link status PENDING
3. Patient    GET  /caregiver/links                -> sees the waiting request with the caregiver's name
4. Patient    POST /caregiver/links/:id/approve    -> status APPROVED
5. Caregiver  GET  /caregiver/patients             -> now lists the patient
              GET  /patients/:patientId/medicines  -> allowed
              GET  /patients/:patientId/dose-logs  -> allowed
Anytime       POST /caregiver/links/:id/revoke     -> access ends immediately (either side)
```

The code is 6 digits, works once, and expires after 10 minutes. A new code replaces the old one. A caregiver gets 5 wrong tries per 10 minutes. **Pending is not enough:** the caregiver sees nothing until the patient approves.

---

## 6. API cheat sheet

All routes except `/health` need `Authorization: Bearer <idToken>`.

| Method and path | Who | Body or query | Returns |
| --- | --- | --- | --- |
| `GET /health` | anyone | none | `{status:"ok"}` |
| `POST /auth/register` | signed-in, once | `{name, role: "patient"\|"caregiver", language?}` | `201` profile |
| `GET /auth/me` | signed-in | none | profile, or `404 PROFILE_NOT_FOUND` if not registered yet |
| `PATCH /auth/me` | registered | `{name?, language?}` | profile |
| `GET /medicines` | patient | none | `{items: Medicine[]}` |
| `POST /medicines` | patient | Medicine fields (below) | `201` medicine |
| `PATCH /medicines/:id` | patient | any medicine fields | medicine |
| `DELETE /medicines/:id` | patient | none | `204` |
| `POST /dose-logs` | patient | `{medicineId, scheduledTime, status, takenAt?}` | `201 {log, stock}` |
| `GET /dose-logs` | patient | `?from&to&limit` | `{items: DoseLog[]}` newest first |
| `GET /patients/:patientId/medicines` | that patient, or approved caregiver | none | `{items}` |
| `GET /patients/:patientId/dose-logs` | that patient, or approved caregiver | `?from&to&limit` | `{items}` |
| `POST /caregiver/invitations` | patient | none | `201 {code, expiresAt}` |
| `POST /caregiver/redeem` | caregiver | `{code}` | `201` link (PENDING) + `patientName` |
| `GET /caregiver/links` | signed-in | none | `{items}` with `counterpartName` |
| `GET /caregiver/patients` | caregiver | none | `{items}` approved patients only |
| `POST /caregiver/links/:id/approve` | patient | none | link (APPROVED) |
| `POST /caregiver/links/:id/revoke` | patient or caregiver | none | link (REVOKED) |
| `/api/agent/*` (also `/agent/*`) | signed-in | patient, or caregiver with an APPROVED link | AI agent chat, approve, reject (`agent/INTEGRATION_NOTES.md` §3) |

### Example bodies

Add a medicine:
```json
{ "name": "Metformin", "dosage": "500 mg", "frequency": "Twice daily",
  "prescribedTimes": ["08:00", "20:00"], "stock": 10, "instructions": "After food" }
```

Log a dose:
```json
{ "medicineId": "<id>", "scheduledTime": "2026-11-28T08:00:00Z", "status": "TAKEN" }
```
Response: `{ "log": { "id": "...", "status": "TAKEN", "takenAt": "..." }, "stock": 9 }`

### Dose log rules

- `status` is one of `PENDING`, `TAKEN`, `MISSED`, `SKIPPED`, `SNOOZED`.
- `scheduledTime` must include a time zone (`Z` or `+04:00`). It is stored in UTC.
- **Safe to retry.** The same medicine and scheduled time always updates one log, so a retry after a bad connection never duplicates.
- `TAKEN` lowers `stock` by 1. Changing a `TAKEN` dose to another status gives the unit back. Stock never goes below 0.
- `takenAt` is only allowed with `TAKEN`. If you leave it out, the server uses the current time.
- `prescribedTimes` are 24-hour `HH:mm` strings.

### Status codes you will see

| Code | Meaning |
| --- | --- |
| 400 `BAD_JSON` | Body is not valid JSON |
| 401 `UNAUTHENTICATED` | Missing, invalid or expired token. Sign in again |
| 403 `FORBIDDEN` | Wrong role, not registered yet, or not linked to that patient |
| 404 `*_NOT_FOUND`, `INVITE_INVALID` | Not found. Another person's medicine also looks like 404 on purpose |
| 409 `PROFILE_EXISTS`, `ALREADY_LINKED`, `LINK_NOT_PENDING`, `LINK_REVOKED` | Action does not fit the current state |
| 422 `VALIDATION_ERROR` | Bad or unknown field. `details` lists each problem |
| 429 `RATE_LIMITED` | Too many code attempts. Wait a few minutes |

---

## 7. Data model (Firestore)

Collection names are final. **Do not rename them.** Types live in `src/types/medisaathi.ts` and are shared by the app and the backend: import them, do not copy them.

| Collection | Document id | Key fields | Who writes it |
| --- | --- | --- | --- |
| `users` | the user's uid | name, role, language?, linkedPatientId? | backend |
| `medicines` | auto | userId, name, dosage, frequency, prescribedTimes, stock, instructions? | backend |
| `doseLogs` | `medicineId_scheduledTimeIso` | userId, medicineId, scheduledTime, status, takenAt? | backend only |
| `caregiverLinks` | `patientId_caregiverId` | patientId, caregiverId, status, createdAt | backend only |
| `caregiverInvites` | the 6-digit code | patientId, expiresAt, usedAt? | backend only (invisible to the app) |
| `carePlans` | auto | userId, createdAt, plus whatever Member 5 adds | backend only |

Security rules in `firestore.rules` repeat the same access checks, so the database refuses unauthorised reads and writes even if someone bypasses the API.

---

## 8. For Member 5 (AI agent)

The agent is integrated: the module lives in `agent/`, wired up in `src/routes/agentRoutes.ts` and `src/agentIntegration/` (see `../INTEGRATION.md`). Rules:

- Keep every Gemini call **in the backend**. The key goes in `server/.env` as `GEMINI_API_KEY`, never in the app.
- `requireProfile` is already applied to `/agent`. It sets `req.profile = { uid, role, name }`, with the role read from Firestore.
- Before reading any patient's data, call the access check, then use the service functions. Do not query Firestore directly.

```ts
import { authorizePatientAccess, listMedicines, listDoseLogs } from '../services/firestoreService';

await authorizePatientAccess(req.profile!, patientId); // throws 403 unless self or approved caregiver
const medicines = await listMedicines(patientId);
const logs = await listDoseLogs(patientId, { limit: 50 });
```

- Save care plans in `COLLECTIONS.carePlans` with a `userId` field.
- AI output must never silently change a prescription. Show it to the patient for confirmation first, then save it through the normal `POST /medicines`.

---

## 9. Rules for the whole team

1. Never put the user id or role in a request and expect the backend to trust it. It reads both from the token and Firestore.
2. Never expose Firebase Admin credentials or the Gemini key in the app or in git. Secrets live in `server/.env` only (git-ignored).
3. Caregivers are read-only. Do not add endpoints that let them change prescriptions.
4. One Firebase configuration for everyone. No second `initializeApp`, no duplicate collections.
5. Do not change collection names or the shared types without telling the team.
6. Medicines and dose logs have **one** source of truth: Firestore through this backend.

---

## 10. Before the demo (project owner)

1. Deploy the security rules and the dose-log index to the real Firebase project: `cd backend && npx firebase login && npx firebase use <project-id> && npm run deploy:rules`.
2. For a real project, remove the two `*_EMULATOR_HOST` lines from `.env` and add a service account key (`FIREBASE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS`). See `server/.env.example`.
3. Host the backend somewhere the phone can reach, then set the app's `API_URL` to it.

## 11. Known limits

- Rate limiting is in memory (one server process). Fine for a demo.
- The dose statuses and the `carePlans` shape are team assumptions. Tell Member 4 if they need to change.
- Dose logs are written only through `POST /dose-logs`, never straight from the app to Firestore, so stock stays correct.