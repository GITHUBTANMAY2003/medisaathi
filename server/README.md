# MediSaathi backend (Member 4: Firebase, auth and data foundation)

Express + TypeScript API on top of Firebase Authentication and Cloud Firestore.
Member 5 (Gemini agent) plugs into `src/routes/agentRoutes.ts` and the service functions below.

## Run it

```bash
cd backend
npm install
cp .env.example .env        # fill FIREBASE_PROJECT_ID and ONE credential option
npm run dev                 # http://localhost:5000
```

Credentials never go in source code. Use `FIREBASE_SERVICE_ACCOUNT_JSON` (whole key file on one line) or
`GOOGLE_APPLICATION_CREDENTIALS` (path to the key file). Both `.env` and key files are git-ignored.

## Test it (no real Firebase project needed)

```bash
npm run typecheck
npm test     # starts the Auth + Firestore emulators, runs 54 tests, shuts them down
```

Needs Java 21+ (for the Firestore emulator). Tests cover: patient registration, medicine create/update/delete,
dose logging (idempotency, stock), caregiver invite, redeem, approve, revoke, role checks, real Firebase ID tokens,
and every Firestore security rule.

## Deploy rules and index (once, by whoever owns the Firebase project)

```bash
npx firebase login
npx firebase use <project-id>
npm run deploy:rules        # firestore.rules + firestore.indexes.json
```

The dose-log query needs the composite index in `firestore.indexes.json` (userId asc, scheduledTime desc).

## Collections (names are final, do not rename)

| Collection | Written by | Read by |
| --- | --- | --- |
| `users/{uid}` (name, role, language?, linkedPatientId?) | backend | owner, approved caregiver |
| `medicines/{id}` (userId, name, dosage, frequency, prescribedTimes, stock, instructions?) | backend, or patient owner via rules | owner, approved caregiver |
| `doseLogs/{medicineId_scheduledTimeIso}` | backend only | owner, approved caregiver |
| `caregiverLinks/{patientId_caregiverId}` (status PENDING / APPROVED / REVOKED) | backend only | the two people in it |
| `caregiverInvites/{code}` | backend only | nobody (Admin SDK only) |
| `carePlans/{id}` (userId, ...) | backend only (Member 5) | owner, approved caregiver |

Shared TypeScript types: `../src/types/medisaathi.ts` (used by both the app and the backend).

## API

All routes except `/health` need `Authorization: Bearer <Firebase ID token>`. Errors look like
`{ "error": { "code": "...", "message": "...", "details": [...] } }`. Lists return `{ "items": [...] }`.

| Method and path | Who | What |
| --- | --- | --- |
| `POST /auth/register` `{name, role, language?}` | any signed-in user, once | Creates the profile for the token's uid |
| `GET /auth/me` | signed in | Own profile (404 `PROFILE_NOT_FOUND` before registering) |
| `PATCH /auth/me` `{name?, language?}` | registered | Role cannot be changed |
| `GET/POST /medicines`, `PATCH/DELETE /medicines/:id` | patient | Own medicines only |
| `POST /dose-logs` `{medicineId, scheduledTime, status, takenAt?}` | patient | Idempotent. TAKEN lowers stock, undoing it restores stock |
| `GET /dose-logs?from&to&limit` | patient | Own logs, newest first |
| `GET /patients/:patientId/medicines`, `/dose-logs` | the patient, or an APPROVED caregiver | 403 otherwise |
| `POST /caregiver/invitations` | patient | 6-digit single-use code, valid `INVITE_TTL_MINUTES` (default 10) |
| `POST /caregiver/redeem` `{code}` | caregiver | Creates a PENDING link (5 tries per 10 min) |
| `GET /caregiver/links`, `GET /caregiver/patients` | signed in / caregiver | Links with the other person's name |
| `POST /caregiver/links/:id/approve` | the patient on the link | PENDING to APPROVED |
| `POST /caregiver/links/:id/revoke` | either person | Access ends immediately |
| `/api/agent/*` (also `/agent/*`) | signed in | AI agent: `POST /chat`, `POST /actions/:id/approve`, `POST /actions/:id/reject` (see `agent/INTEGRATION_NOTES.md` §3 and `../INTEGRATION.md`) |

## Security rules this code follows

- The user id always comes from the verified token, never from the request body or URL. Unknown body fields are rejected (422).
- The role is read from Firestore on every protected request. `role` at registration only picks the account type.
- A caregiver sees a patient only through an APPROVED `caregiverLinks` document. The same check exists in Express and in `firestore.rules`.
- Caregivers are read-only: they cannot create, edit or delete medicines or dose logs.
- Someone else's medicine looks like "not found" (404), not "forbidden", so ids cannot be probed.
- Dose logs, links and invites can only be written by the backend, so stock and approvals cannot be faked from the app.
- Firebase Admin credentials and the Gemini key stay in `server/.env` only. Nothing secret goes in the mobile app.

## For Member 5 (agent)

```ts
import { authorizePatientAccess, listMedicines, listDoseLogs } from './services/firestoreService';

await authorizePatientAccess(req.profile!, patientId); // throws 403 unless self or approved caregiver
const medicines = await listMedicines(patientId);
```

Use `requireProfile` (already applied to `/agent`) to get `req.profile = { uid, role, name }`. Use
`COLLECTIONS.carePlans` with a `userId` field when saving plans. Do not query Firestore directly.

## Assumptions to confirm with the team

1. Dose statuses: `PENDING | TAKEN | MISSED | SKIPPED | SNOOZED` (in `src/types/medisaathi.ts`).
2. `carePlans` only needs `userId` and `createdAt`; Member 5 can add fields.
3. The app writes dose logs through `POST /dose-logs`, not straight to Firestore.
4. Rate limiting is in memory (one server process), which is fine for the demo.
