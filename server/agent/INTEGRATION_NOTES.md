# MediSaathi AI agent — Integration handover

> **Integrated (merged backend).** This module now lives in `server/agent/` and runs inside the main
> backend (`npm run dev` from `server/`, routes at `/api/agent/*`). Run every command from `server/`:
> `npm install`, `npm run test:agent` (agent tests), `npm run test:integration` (adapter + HTTP),
> `npm run typecheck`, and `npm run agent:dev` (this standalone dev server, reads `server/.env`).
> Integration points 1 and 2 are implemented in `server/src/agentIntegration/`. See `../INTEGRATION.md`.

**Module:** `server/agent/` (Member 5).
**For:** Member 4 (Firebase, auth, backend services), Member 2 (app screens), Member 1 (merge and integration),
Member 6 (on-device reminders).

**Status (before integration):** the module works and is tested **standalone**, on synthetic data, a mock data adapter and a
DEVELOPMENT/TEST-ONLY mock login. **It is not yet integrated with Member 4's production services.**
Nothing in `src/` or in Member 4's code was changed.

> Gemini proposes. The backend validates. A person approves. Only then does the backend execute,
> and only through `executeApprovedReminderPlan()`.

---

## 1. Quick start (standalone)

All commands are run from `server/agent/` and work the same in PowerShell and macOS Terminal.

```powershell
npm install
Copy-Item .env.example .env   # run in server/ (one shared .env); macOS: cp .env.example .env
npm test                      # 205 tests, offline, Gemini mocked
npm run typecheck
npm run agent:dev             # http://localhost:5001/api/agent  (AGENT_LLM_MODE=scripted: no key needed)
npm run test:live             # optional: real Gemini; needs GEMINI_API_KEY and GEMINI_MODEL in server/.env
```

---

## 2. Member 4 — the only two files to change

The Core AI Engine (`core/`, `domain/`) must **not** be modified. Every Member 4 dependency is
behind these two files, and both are marked `TODO(member-4-integration)`.

### 2.1 `adapters/agentContextService.ts` (data and the single write)

Keep the exported `AgentContextService` interface **unchanged**. Add a real implementation
(for example `adapters/firebaseAgentContextService.ts`) and return it from `createAgentContextService()`.

Every method receives an `AgentRequestContext`:
`{ auth: AuthContext, patientId, timeZone, now, requestId }`.

The core has already authorized `patientId`. The adapter must check it again, using the same
function the core uses:

```ts
assertCanActForPatient(ctx.auth, ctx.patientId); // from core/authorization.ts
```

**Method mapping.** Today's signatures come from the *client-side mock* services in `src/services/`. Member 4's
backend/Admin versions may differ; do the mapping inside the adapter.

| Adapter method | Member 4 source (today's signature) | Mapping inside the adapter |
|---|---|---|
| `getMyMedicines(ctx): Medicine[]` | `getMedicines(userId): Medicine[]` (active only) | Call it with `ctx.patientId`. Keep only `active === true`. Return the canonical `Medicine` from `src/types` and copy objects. |
| `getTodaySchedule(ctx): TodaySchedule` | `getMedicines` + `getDoseHistory(userId, { from, to })` | `from`/`to` = start and end of `localDateKey(ctx.now, ctx.timeZone)`. Then `buildDaySchedule(...)` from `domain/schedule.ts`. |
| `getAdherenceSummary(ctx, period)` | `getMedicines` + `getDoseHistory` | Load the last 1 or 7 local days, then `summarizeAdherence(...)` from `domain/adherence.ts`. |
| `getRefillStatus(ctx)` | `getMedicines` | `computeRefillStatus(...)` from `domain/refill.ts`. Never default a missing `stock` or `refillThreshold`. |
| `executeApprovedReminderPlan(ctx, plan)` | **No backend reminder service exists yet** (see §2.3) | Idempotent on `plan.idempotencyKey`. Check again that `plan.items[].times` equals the saved `prescribedTimes`; if not, throw `AgentError('PLAN_STALE')`. |

Rules for the real adapter:
- Use the `domain/*` calculators, so the AI's numbers do not change when the data source does.
- Never expose Firestore types such as `Timestamp`, `DocumentSnapshot` or refs. Convert timestamps to ISO strings.
- Throw `AgentError('DATA_SOURCE_UNAVAILABLE')` for outages and `AgentError('PATIENT_NOT_LINKED')` for scope failures.
- Pass the reusable contract suite. Add one line to a test:
  `runAgentContextServiceContract('Firebase', () => createRealService(...))`
  using data seeded to match `adapters/mock/fixtures.ts`.

### 2.2 `routes/agentRoutes.ts` (authentication)

Replace the mock with Member 4's verified Firebase ID-token middleware. Then add a mapper that builds the
**same** `AuthContext` on `req.user`:

```ts
// After verifyIdToken(): build AuthContext from TRUSTED server data only.
req.user = {
  userId: decoded.uid,
  role: profile.role,                        // users/{uid}.role, never from the request body
  linkedPatientIds: approvedLinks.map((l) => l.patientId), // caregiverLinks: caregiverId==uid AND status=='APPROVED'
  authSource: 'firebase',
} satisfies AuthContext;
```

Pass the result into `createAgentModule({ authMiddleware: [verifyFirebaseIdToken, toAgentAuthContext] })`.
Alternatively, replace the fallback line in `createAgentRouter()`.

- **Patients:** `linkedPatientIds` is always `[]`.
- **Caregivers:** it lists all APPROVED links. Today's client `getLinkedPatient()` returns only one.
- **Validation:** the controller checks `req.user` again with `AuthContextSchema`, and sends 401 if it is missing or malformed.
- **Mock auth in production:**
  - It runs only when `NODE_ENV` is explicitly `development` or `test` **and** `AGENT_AUTH_MODE=mock`. An unset `NODE_ENV` is refused.
  - Without a real `authMiddleware`, `createAgentModule()` throws at startup, so no route can run unauthenticated.
  - A production deployment must set `AGENT_AUTH_MODE=disabled` and always pass `authMiddleware`.
- **`req.user` ownership:** `http/expressAugmentation.ts` types `req.user` as `AuthContext`.
  If Member 4 already uses `req.user` for the decoded token, keep the raw token in
  `res.locals.firebaseUser` and let the mapper own `req.user`.

### 2.3 Unresolved Member 4 dependencies

1. Backend (Firebase Admin) read functions for medicines and dose history.
2. The `carePlans` (or agreed) collection, so approved plans persist. Use `plan.idempotencyKey` as the document ID.
3. A "list approved links for caregiver" query.
4. Who sets `DoseStatus = 'MISSED'`. The agent treats a past `PENDING` dose, or one with no log, as *unconfirmed*.
5. Persistent `AgentActionRepository` and `ConversationStore` implementations (§5).
6. A patient time-zone field. Until then `AGENT_DEFAULT_TIMEZONE=Asia/Kolkata` is used.

### 2.4 Mounting

```ts
import { createAgentModule } from './agent/index';
app.use('/api/agent', createAgentModule({ authMiddleware, contextService, actionRepository, conversationStore }).router);
```

The router brings its own JSON parser (16 KB), request IDs, 404 handler and error handler. It touches no
other route.

Dependencies are pinned in `server/agent/package.json`:
- runtime: express 5.3.0, @google/genai 3.6.1, zod 4.6.7
- dev: @types/express 5.0.6, @types/node 26.6.11, tsx 4.23.15, typescript ~6.0.3

---

## 3. Member 2 — API contract for the app

**The app never calls Gemini.** It calls only these endpoints, through `API_BASE_URL`
(`src/constants/config.ts`). The client file is `src/services/agentService.ts`, owned by Member 5;
it will be updated once auth is real. The `userId` argument goes away.

### 3.1 Headers

| Header | When |
|---|---|
| `Content-Type: application/json` | always |
| `Authorization: Bearer <Firebase ID token>` | after Member 4's integration |
| `X-Mock-User-Id: <test id>` | **standalone development only** (see §4) |

Every response includes `X-Request-Id`. Include it in bug reports.

### 3.2 `POST /api/agent/chat`

Request:

```json
{ "message": "Please organise reminders for my medicines", "patientId": "optional", "conversationId": "optional-uuid" }
```

- `message`: 1–1000 characters after trimming.
- `patientId`: only *selects* a patient, and must be inside the verified scope.
  - Patients can omit it.
  - Caregivers with exactly one approved patient can omit it.
  - A caregiver with several approved patients gets 400 `PATIENT_SELECTION_REQUIRED` if it is missing.
- `conversationId`: from the previous response.
  - Send it back to continue the conversation (30 minutes, same user and patient only).
  - On 404 `CONVERSATION_NOT_FOUND`, drop it and resend without it.
- Unknown fields are rejected with 400.

Response 200. This real response from the dev server is shortened; `actions[0]` is identical to `pendingAction`:

```json
{
  "requestId": "a57c18a5-…",
  "conversationId": "690d6f83-…",
  "message": "I prepared a draft reminder plan using your saved times. Please review it and tap Approve if it looks right. …",
  "pendingAction": {
    "actionId": "88fa0f55-8b44-4704-903d-c4d48e0f4b73",
    "actionType": "CREATE_REMINDER_PLAN", "type": "CREATE_REMINDER_PLAN",
    "description": "Daily reminders for Metformin (08:00, 20:00), Amlodipine (08:00), Atorvastatin (21:30), Pantoprazole (07:30)",
    "reviewLines": [
      "Metformin — 500 mg tablet — at 08:00, 20:00 — After food",
      "Amlodipine — 5 mg tablet — at 08:00",
      "Atorvastatin — 10 mg tablet — at 21:30",
      "Pantoprazole — 40 mg tablet — at 07:30 — Before breakfast"
    ],
    "disclaimer": "This is a draft, not a prescription. Please confirm this with your doctor or pharmacist before approving.",
    "status": "PENDING_APPROVAL",
    "patientId": "mock-patient-ramesh",
    "proposedBy": { "userId": "mock-patient-ramesh", "role": "patient" },
    "createdAt": "2026-11-28T11:32:03.379Z",
    "expiresAt": "2026-11-28T11:42:03.379Z",
    "proposedPayload": {
      "patientId": "mock-patient-ramesh", "timeZone": "Asia/Kolkata", "source": "PRESCRIBED_TIMES",
      "items": [{ "medicineId": "med-1", "medicineName": "Metformin", "dosage": "500 mg tablet",
                  "times": ["08:00", "20:00"], "instructions": "After food" }, "…"]
    }
  },
  "pendingActionId": "88fa0f55-8b44-4704-903d-c4d48e0f4b73",
  "reason": "Reminder times are copied exactly from the saved prescription. Nothing changes until it is approved.",
  "actions": ["<same object as pendingAction>"],
  "warnings": ["This is a draft, not a prescription. Please confirm this with your doctor or pharmacist before approving."],
  "requiresApproval": true,
  "toolsUsed": ["get_my_medicines", "propose_reminder_plan"],
  "toolActivity": { "modelRounds": 3, "toolCalls": 2, "calls": [
    { "tool": "get_my_medicines", "outcome": "OK", "resultCount": 4 },
    { "tool": "propose_reminder_plan", "outcome": "OK", "resultCount": 4 } ] }
}
```

`summary` appears when a read tool ran. All of its numbers are computed by the server, so render them
instead of parsing `message`:

```json
"summary": {
  "today":     { "date": "2026-11-28", "timeZone": "Asia/Kolkata",
                 "totals": { "TAKEN": 2, "SKIPPED": 0, "RECORDED_MISSED": 0, "UNCONFIRMED": 1, "UPCOMING": 2 } },
  "adherence": { "period": "last_7_days", "fromDate": "2026-11-22", "toDate": "2026-11-28",
                 "counts": { "taken": 24, "skipped": 2, "recordedMissed": 4, "unconfirmed": 3, "upcoming": 2 },
                 "statusTotals": { "TAKEN": 24, "PENDING": 5, "MISSED": 4, "SKIPPED": 2 }, "confirmedRate": 0.73 },
  "refill":    { "needsAttention": [
                 { "medicineName": "Amlodipine", "state": "LOW", "stock": 6, "refillThreshold": 7 },
                 { "medicineName": "Pantoprazole", "state": "OUT", "stock": 0, "refillThreshold": 5 } ] }
}
```

- **Refill `state` values:**
  - `OK`, `LOW`, `OUT`
  - `UNKNOWN`: stock not recorded
  - `THRESHOLD_NOT_SET`: no refill threshold
- **Adherence:** `PENDING` means "not confirmed". Never label it "missed".

### 3.3 `POST /api/agent/actions/:actionId/approve`

The body is `{}`; any field gets 400. `actionId` must be a UUID.
The patient **or** any caregiver with an APPROVED link to that patient may approve.

Response 200 (real, shortened):

```json
{
  "requestId": "c30dbbaf-…",
  "action": { "actionId": "88fa0f55-…", "status": "COMPLETED",
              "decidedBy": { "userId": "mock-patient-ramesh", "role": "patient" },
              "approvedAt": "2026-11-28T11:32:03.954Z", "executedAt": "2026-11-28T11:32:03.954Z", "…": "…" },
  "result": {
    "planId": "plan-88fa0f55-8b44-4704-903d-c4d48e0f4b73",
    "alreadyExecuted": false,
    "requiresPatientDeviceSync": false,
    "reminders": [{ "medicineId": "med-1", "medicineName": "Metformin", "times": ["08:00", "20:00"] }, "…"]
  }
}
```

- Repeating the call returns the same 200 with `alreadyExecuted: true`. Nothing runs twice.
- After a 200, schedule `result.reminders` on the device with Member 6's `scheduleMedicineReminder()`.
- If `requiresPatientDeviceSync` is true, a caregiver approved. The **patient's** phone must fetch and
  schedule the plan; that fetch is not built yet (§6).

### 3.4 `POST /api/agent/actions/:actionId/reject`

The body is `{ "reason"?: string ≤ 200 }`. Response 200: `{ "requestId", "action": { "status": "REJECTED", … } }`.
Rejecting twice returns the same 200. Rejection never executes anything.

### 3.5 Errors

Every error has the same shape. Messages are plain language and safe to show to users:

```json
{ "error": { "code": "PATIENT_NOT_LINKED", "message": "You do not have access to this patient.", "requestId": "…" } }
```

Validation errors also carry `details`:

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "The request is not valid. Please check it and try again.",
  "requestId": "…", "details": [ { "path": "message", "issue": "message must not be empty" },
                               { "path": "(body)", "issue": "Unrecognized key: \"userId\"" } ] } }
```

| HTTP | `code` | App behaviour |
|---|---|---|
| 400 | `VALIDATION_FAILED`, `PATIENT_SELECTION_REQUIRED` | fix input / ask which patient |
| 401 | `UNAUTHENTICATED` | sign in again |
| 403 | `PATIENT_NOT_LINKED`, `NO_LINKED_PATIENT` | "no access" screen |
| 404 | `ACTION_NOT_FOUND`, `CONVERSATION_NOT_FOUND`, `NOT_FOUND` | for conversations: start a new chat |
| 409 | `ACTION_ALREADY_DECIDED`, `ACTION_IN_PROGRESS`, `PLAN_STALE`, `INVALID_MEDICINE_REFERENCE`, `PAYLOAD_MODIFIED` | refresh; for stale or invalid drafts, ask for a new one |
| 410 | `ACTION_EXPIRED` | "draft expired — ask again" |
| 413 | `PAYLOAD_TOO_LARGE` | shorten message |
| 429 | `RATE_LIMITED` (has `Retry-After`), `TOO_MANY_PENDING_ACTIONS` | wait and retry / approve or reject open drafts first |
| 500 | `INTERNAL_ERROR`, `RESPONSE_INVALID` | generic retry |
| 502 | `LLM_FAILED`, `LLM_LOOP_LIMIT` | retry or simplify the question |
| 503 | `LLM_NOT_CONFIGURED`, `LLM_UNAVAILABLE`, `DATA_SOURCE_UNAVAILABLE`, `ACTION_STORE_UNAVAILABLE`, `MOCK_AUTH_DISABLED` | retry later |
| 504 | `LLM_TIMEOUT` | retry |

### 3.6 UI guidance

- **Loading:** a chat can take up to **45 s**. Show a large "Thinking…" indicator, disable Send, and allow
  cancelling. Approve and reject are usually fast. Disable the buttons while waiting, so a second tap
  cannot fire (a second request is harmless anyway).
- **Pending-action card** (`pendingAction`):
  - heading from `description`
  - one large line per `reviewLines` item
  - `disclaimer` and `reason`
  - every entry in `warnings`
  - a countdown to `expiresAt`
  - big **Approve** and **Reject** buttons with text labels (not colour alone)
- **After approve:**
  - Show success only on 200 with `action.status === "COMPLETED"`.
  - On 409 `PLAN_STALE` or `INVALID_MEDICINE_REFERENCE`, or 410, say "please ask for a new draft".
- **Warnings:** always display them. The server writes them from verified data.
- **`conversationId`:** keep it in screen state, not in storage, and clear it on logout.
- **Caregivers** need a route to the assistant. Today `assistant/index` is in the patient-only group.

---

## 4. Mock authentication (standalone only)

Send `X-Mock-User-Id: <id>`. Only these synthetic identities are accepted; any other ID gets 401.
Mock auth never reads identity from the request body.

| ID | Role | Access |
|---|---|---|
| `mock-patient-ramesh` | patient | own record. 4 active medicines: Amlodipine LOW, Pantoprazole OUT |
| `mock-patient-lakshmi` | patient | own record. 3 active and 1 inactive; Calcium has no stock recorded, Levothyroxine has no threshold |
| `mock-patient-gopal` | patient | own record. **No medicines** |
| `mock-caregiver-priya` | caregiver | **Ramesh (APPROVED)**; the link to Lakshmi is only PENDING |
| `mock-caregiver-arjun` | caregiver | **Lakshmi (APPROVED)**; the link to Ramesh is REVOKED |
| `mock-caregiver-meera` | caregiver | nobody (unlinked) |

All people and medicines are fictional. Mock auth needs `AGENT_AUTH_MODE=mock` and refuses `NODE_ENV=production`.

### cURL (bash; PowerShell users run `curl.exe` or use `Invoke-RestMethod`)

```bash
B=http://localhost:5001/api/agent; H='Content-Type: application/json'

# Workflow 1 — patient reminder draft → approve (or reject)
curl -s -X POST $B/chat -H "$H" -H "X-Mock-User-Id: mock-patient-ramesh" -d '{"message":"Please organise reminders for my medicines"}'
curl -s -X POST $B/actions/<actionId>/approve -H "$H" -H "X-Mock-User-Id: mock-patient-ramesh" -d '{}'
curl -s -X POST $B/actions/<actionId>/reject  -H "$H" -H "X-Mock-User-Id: mock-patient-ramesh" -d '{"reason":"Not now"}'

# Workflow 2 — caregiver adherence summary
curl -s -X POST $B/chat -H "$H" -H "X-Mock-User-Id: mock-caregiver-priya" -d "{\"message\":\"How was my father's adherence over the last 7 days?\"}"

# Workflow 3 — refill alert
curl -s -X POST $B/chat -H "$H" -H "X-Mock-User-Id: mock-patient-ramesh" -d '{"message":"Do I need to refill any medicines?"}'

# Errors
curl -s -X POST $B/chat -H "$H" -d '{"message":"hi"}'                                                                   # 401
curl -s -X POST $B/chat -H "$H" -H "X-Mock-User-Id: mock-caregiver-priya" -d '{"message":"hi","patientId":"mock-patient-lakshmi"}'  # 403
curl -s -X POST $B/chat -H "$H" -H "X-Mock-User-Id: mock-caregiver-meera" -d '{"message":"hi"}'                         # 403 NO_LINKED_PATIENT
curl -s -X POST $B/actions/abc/approve -H "$H" -H "X-Mock-User-Id: mock-patient-ramesh" -d '{}'                         # 400
```

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:5001/api/agent/chat `
  -Headers @{ 'X-Mock-User-Id' = 'mock-patient-ramesh' } -ContentType 'application/json' `
  -Body '{"message":"Please organise reminders for my medicines"}'
```

---

## 5. Persistence — not production-ready

| Port | Standalone implementation | Limits |
|---|---|---|
| `persistence/agentActionRepository.ts` | `InMemoryAgentActionRepository` | lost on restart; not shared between instances; atomic only inside one process |
| `persistence/conversationStore.ts` | `InMemoryConversationStore` | same; keeps only user text and final replies, 30-minute TTL |

Production needs:
- a shared, durable store with **conditional/transactional** status transitions, for example a Firestore
  transaction on `agentActions/{actionId}` or SQL `UPDATE … WHERE status IN (…)`
- a unique index on `idempotencyKey`

Pass the implementations via `createAgentModule({ actionRepository, conversationStore })`.

**Action lifecycle:**

`PENDING_APPROVAL → APPROVED (executing) → COMPLETED | FAILED`, and `PENDING_APPROVAL → REJECTED | EXPIRED`.

- A FAILED action may be approved again, and reuses the same idempotency key.
- REJECTED, EXPIRED and COMPLETED actions never execute.
- A stored proposal that was edited is detected with a SHA-256 hash, marked FAILED and never executed.

---

## 5b. Limits and timeouts

| Limit | Default | Notes |
|---|---|---|
| Chat requests per user | 20 / min | `AGENT_CHAT_RATE_LIMIT_PER_MIN`; in-memory per instance; use a shared limiter or gateway limits in production |
| Approve/reject per user | 30 / min | `AGENT_ACTION_RATE_LIMIT_PER_MIN` |
| Chat deadline | 45 s | covers Gemini **and** adapter calls (preflight and tools) |
| Adapter call during approval | 15 s | if execution times out the action stays APPROVED (outcome unknown); a retry after 60 s resumes with the same idempotency key |
| Free text sent to Gemini | name/dosage/frequency 100, instructions 300 chars | control, invisible and bidi characters removed |
| Approvable drafts | never truncated | over-long or empty records are excluded (`RECORD_UNREADABLE`) |

The real adapter must make `executeApprovedReminderPlan` idempotent **under concurrency** on `idempotencyKey` (for example a transaction or create-if-absent on `carePlans/{idempotencyKey}`). A resumed execution can overlap a slow original one.

## 6. Open dependencies (blocking production, not standalone work)

| Owner | Item |
|---|---|
| Member 4 | real adapter + auth mapper (§2), `carePlans` schema, approved-links query, persistent stores, `MISSED` semantics, time-zone field |
| Member 2 | assistant UI against §3; caregiver assistant route (with Member 1) |
| Member 6 | schedule `result.reminders` on device; patient-device sync when a caregiver approves |
| Member 5 | switch `src/services/agentService.ts` from mock to HTTP once Firebase ID tokens exist; run `npm run test:live` with a real key |
| Member 1 | approve the pinned deps in `server/agent/package.json`; decide on removing `@google/genai`/`zod` from the root `package.json` (the app does not need them) |

---

## 7. Architectural invariants (enforced by `__tests__/architecture.test.ts`)

- `core/` and `domain/` import no Firebase, Firestore, React Native, mocks, fixtures or `src/services`.
- Tools reach data only through `deps.contextService`. They contain no hardcoded patient IDs and read no identity from model arguments.
- `executeApprovedReminderPlan()` is called from exactly one place: `core/agentActionService.ts`.
- The controller takes identity only from `req.user`, never from headers or body fields.
- Core depends only on the `AgentActionRepository` interface, never on an implementation.
- Mock auth is only a fallback, and refuses `NODE_ENV=production` or any `AGENT_AUTH_MODE` other than `mock`.
