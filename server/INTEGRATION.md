# MediSaathi backend + AI agent: integrated in `server/`

`server/` is one Express server running both Member 4's CRUD backend and Member 5's Gemini agent. Every
existing route works as before. The agent answers at `/api/agent/*` (and `/agent/*`, the old placeholder
path), using real Firebase sign-in and real Firestore data. It listens on **port 5000**, which is what the
app's `.env.example` (`EXPO_PUBLIC_API_URL=http://10.0.2.2:5000`) already expects.

## Where everything is

```
medisaathi/                          (repo root, Expo app)
├── tsconfig.json                    + "exclude": ["node_modules", "server"]  (only app-side change)
├── src/types/
│   ├── index.ts                     unchanged, FROZEN app contract. The agent imports this, as before
│   └── medisaathi.ts                NEW in the repo: Member 4's backend data contract (stored shapes)
└── server/                          Member 4 (backend) + Member 5 (agent). One npm install
    ├── package.json                 merged: backend deps + @google/genai; agent and integration scripts
    ├── .env.example                 backend + agent variables (copy to server/.env)
    ├── src/
    │   ├── app.ts                   mounts the agent before the global JSON parser (see below)
    │   ├── server.ts                default port 5000
    │   ├── routes/agentRoutes.ts    501 placeholder → builds the real agent module
    │   ├── services/firestoreService.ts   + listApprovedPatientIds, getCarePlan, saveCarePlanIfAbsent (additive only)
    │   └── agentIntegration/
    │       ├── agentAuth.ts                      integration point 2: Firebase token → AuthContext
    │       ├── firestoreAgentContextService.ts   integration point 1: Firestore → agent data + carePlans write
    │       └── __tests__/                        offline contract, parity and HTTP tests
    ├── tests/api.test.ts            placeholder test → real agent tests (Firebase emulator)
    └── agent/                       Member 5's module. Code byte-identical to the committed server/agent/
        └── .env.example             standalone dev server only (npm run agent:dev, port 5001)
```

The repo rules (`ANTIGRAVITY_TEAM_RULES.md` §0) map the backend to `server/` and the agent to
`server/agent/`, so that is where it lives. `server/agent/package.json` and its lockfile were removed:
the agent now installs with the server.

## What changed, and why

| Change | Why |
| --- | --- |
| Member 4's backend placed in `server/` (was `backend/` in their folder) | Repo map §0. Same folder depth, so every relative import is unchanged |
| Backend types in `server/src/shared/types.ts` | Moved from `src/types/medisaathi.ts` so the app no longer carries backend types. The backend imports it by relative path (for example `./shared/types`). `src/types/index.ts` is untouched |
| Root `tsconfig.json` excludes `server` | `npm run typecheck` at the root **already failed with 22 errors** before this change, all from `server/agent` (Node/Express code under Expo settings). With the full server it would be 125. With the exclude: **0**. The server typechecks itself (`cd server && npm run typecheck`) |
| Server port 4000 → 5000 (default, `.env.example`, TeamGuide, README, `api-requests.http`) | Matches the app's `EXPO_PUBLIC_API_URL`. The agent's standalone dev server moved to 5001 so the two never clash |
| `FirestoreAgentContextService` | Reads through `listMedicines`/`listDoseLogs` and computes with the agent's own `domain/*` calculators. The single write is `carePlans/{idempotencyKey}`, create-if-absent in a transaction |
| `createAgentAuthMiddleware` | `requireProfile` (verified token + role from Firestore) → `req.user = { userId, role, linkedPatientIds: APPROVED links only, authSource: 'firebase' }`. The backend keeps `req.auth`/`req.profile`; the agent owns `req.user` |
| Auth errors translated | The agent's error handler only knows `AgentError`; a missing token would have been a 500. Now 401 `UNAUTHENTICATED`, and the backend's 403 `FORBIDDEN` for "finish registration" |
| Agent mounted **before** `express.json()` | The global 100 KB parser would otherwise run first, and the agent's 16 KB limit and its JSON errors would silently never apply |
| Unknown statuses → `PENDING` in the adapter | `SNOOZED` was removed from `DOSE_STATUSES`; an old `SNOOZED` log (or any unknown status) is not confirmed, so it is never counted as taken or missed |
| Mock auth never mounted | A real `authMiddleware` is always passed, so `X-Mock-User-Id` is ignored by the server |

## Run it

Server (macOS/Linux shown; PowerShell in brackets):

```bash
cd server
npm install
cp .env.example .env          # [Copy-Item .env.example .env]  then fill in Firebase, GEMINI_API_KEY, GEMINI_MODEL
npm run dev                   # http://localhost:5000  (CRUD + /api/agent/*)
npm run typecheck             # server + agent
npm run test:offline          # agent tests + integration tests (no emulator, no network)
npm test                      # backend suite on the Firebase emulators
npm run agent:dev             # agent's standalone mock server on :5001 (reads agent/.env)
```

App: unchanged (`npx expo start`); point `EXPO_PUBLIC_API_URL` at the server (`http://10.0.2.2:5000` on the
emulator, `http://<laptop-LAN-IP>:5000` on a phone).

No Gemini key? Set `AGENT_LLM_MODE=scripted` in `server/.env` for an offline demo model. Without either,
chat returns 503 `LLM_NOT_CONFIGURED`.

## Test results (Node 22.23, 28 Nov 2026, run in place in this repo)

| Check | Result |
| --- | --- |
| App `npm run typecheck` (root) | 0 errors (was 22 before this change) |
| `server`: `npm run typecheck` (backend + agent) | 0 errors |
| `server`: `npm run test:agent` | 200 pass, 0 fail, 5 cancelled (the same 5 are cancelled in the committed `server/agent`; see below) |
| `server`: `npm run test:integration` (adapter contract, parity with mock adapter, merged-app HTTP) | 19/19 pass |
| `npm start` from `server/`, no keys: `/health`, `/api/agent/chat` | 200 on :5000, 401 |
| **Firebase emulator suite** (`npm test`, incl. 3 new agent tests against real Firestore) | **Not run**: the emulator download was blocked in my environment. Run it before merging |
| Metro / app bundling with `server/` present | Not run. App code never imports from `server/`. If Metro is slow to start, ask Member 1 to add `server/` to Metro's `blockList` |

**The 5 cancelled tests** are in `server/agent/__tests__/geminiClient.test.ts`. The Gemini timeout uses
`AbortSignal.timeout`, whose timer does not keep Node's event loop alive. In those tests nothing else does,
so the test runner stops early. The running server is fine, because its HTTP listener keeps the loop alive.

## Follow-ups for the owners (not done here)

1. **Member 5, `src/services/agentService.ts`:** still the mock. The real endpoints are
   `POST /api/agent/chat`, `POST /api/agent/actions/:actionId/approve` and `/reject`, with
   `Authorization: Bearer <Firebase ID token>` (contract: `server/agent/INTEGRATION_NOTES.md` §3).
2. **Members 1 + 4, two type files:** `src/types/index.ts` (app, frozen) and `server/src/shared/types.ts`
   (backend) differ. Dose statuses now match (`PENDING | TAKEN | MISSED | SKIPPED`). The backend has required `stock`, no `active`/`refillThreshold`, and no
   `id` on stored records. The adapter bridges this today; agree on one contract after the hackathon.
3. **Refill thresholds:** the backend does not store `refillThreshold`, so refill status is
   `THRESHOLD_NOT_SET` (stock 0 still shows `OUT`). The adapter already reads the field if present. To add
   it, change three files together: `server/src/shared/types.ts`, `server/src/validation.ts` (medicine schemas)
   and `server/firestore.rules` (`validMedicine()` `hasOnly` list). Changing only one blocks direct app edits.
4. **In-memory drafts:** pending drafts and conversations are lost on server restart. Approved plans are
   durable in Firestore.
5. **Caregiver approvals:** `requiresPatientDeviceSync: true` means the patient's phone must read
   `carePlans` and schedule the reminders (the rules already allow that read). This is Member 6's to build.
6. **Root `package.json`** still lists `@google/genai` and `zod`, which the app itself does not need
   (Member 1's call, per the agent's notes).
