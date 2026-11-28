# MediSaathi AI agent (`server/agent/`) — Member 5

One Gemini orchestrator behind a small REST API. It runs **standalone** on synthetic data and a
**DEVELOPMENT/TEST-ONLY** mock login until Member 4's services and auth are wired in
(see [INTEGRATION_NOTES.md](INTEGRATION_NOTES.md)).

> Gemini proposes. The backend validates. A person approves. Only then does the backend execute.

## Run it

All commands are run from `server/agent/` and are the same in PowerShell and macOS Terminal.

```powershell
npm install
Copy-Item .env.example .env      # macOS: cp .env.example .env   (.env is git-ignored)
npm test                         # 81 tests, no network, no API key
npm run typecheck
npm run dev                      # http://localhost:5000/api/agent
```

`AGENT_LLM_MODE=scripted` (the example default) uses an offline demo model, so no key is needed.
For real Gemini, set `AGENT_LLM_MODE=gemini`, `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`.
The key stays on the backend; never put it in the app or in an `EXPO_PUBLIC_*` variable.

## Test identities (mock auth, header `X-Mock-User-Id`)

| Id | Role | Can see |
|---|---|---|
| `mock-patient-ramesh` | patient | self (4 medicines) |
| `mock-patient-lakshmi` | patient | self (3 active + 1 inactive) |
| `mock-patient-gopal` | patient | self (no medicines) |
| `mock-caregiver-priya` | caregiver | Ramesh (APPROVED); Lakshmi link is only PENDING |
| `mock-caregiver-arjun` | caregiver | Lakshmi (APPROVED); Ramesh link is REVOKED |
| `mock-caregiver-meera` | caregiver | nobody (unlinked) |

All people and medicines are fictional.

## API

All bodies are JSON (max 16 KB). Every response has an `X-Request-Id` header.

| Method | Path | Body |
|---|---|---|
| POST | `/api/agent/chat` | `{ "message": string (1–1000), "patientId"?: string }` |
| POST | `/api/agent/actions/:actionId/approve` | `{}` |
| POST | `/api/agent/actions/:actionId/reject` | `{ "reason"?: string (≤200) }` |

`patientId` only *selects* a patient. It must be the caller themself (patient) or a patient with an
APPROVED link (caregiver). A caregiver with exactly one linked patient can omit it.

### Chat response

```json
{
  "requestId": "…",
  "message": "I prepared a draft reminder plan…",
  "actions": [{
    "actionId": "uuid", "type": "CREATE_REMINDER_PLAN", "status": "PENDING_APPROVAL",
    "description": "Daily reminders for Metformin (08:00, 20:00), …",
    "patientId": "mock-patient-ramesh",
    "proposedBy": { "userId": "mock-caregiver-priya", "role": "caregiver" },
    "createdAt": "…", "expiresAt": "…",
    "details": { "patientId": "…", "timeZone": "Asia/Kolkata", "source": "PRESCRIBED_TIMES",
                 "items": [{ "medicineId": "med-1", "medicineName": "Metformin", "dosage": "500 mg tablet",
                             "times": ["08:00", "20:00"], "instructions": "After food" }] }
  }],
  "warnings": ["This is a draft, not a prescription. Please confirm this with your doctor or pharmacist before approving."],
  "requiresApproval": true,
  "pendingActionId": "uuid",
  "reason": "Reminder times are copied exactly from the saved prescription. Nothing changes until it is approved.",
  "toolsUsed": ["get_my_medicines", "propose_reminder_plan"]
}
```

### Approve response

`{ requestId, action (status APPROVED, decidedBy), result: { planId, alreadyExecuted, requiresPatientDeviceSync, reminders: [{ medicineId, medicineName, times }] } }`.
Approving again returns the same result with `alreadyExecuted: true`.

### Reject response

`{ requestId, action (status REJECTED) }`. Rejecting again returns the same response.

### Action lifecycle

`PENDING_APPROVAL → APPROVED | REJECTED | EXPIRED (10 min) | EXECUTION_FAILED (approve can retry)`.
The patient or any caregiver with an APPROVED link to that patient may approve or reject. Both the
proposer and the decider are recorded.

### Errors

`{ "error": { "code", "message", "requestId", "details"? } }`. Messages are safe to show to users.

| HTTP | code |
|---|---|
| 400 | `VALIDATION_FAILED`, `PATIENT_SELECTION_REQUIRED` |
| 401 | `UNAUTHENTICATED` |
| 403 | `PATIENT_NOT_LINKED`, `NO_LINKED_PATIENT` |
| 404 | `ACTION_NOT_FOUND`, `NOT_FOUND` |
| 409 | `ACTION_ALREADY_DECIDED`, `ACTION_IN_PROGRESS`, `PLAN_STALE` |
| 410 | `ACTION_EXPIRED` |
| 413 | `PAYLOAD_TOO_LARGE` |
| 429 | `TOO_MANY_PENDING_ACTIONS` |
| 500 | `INTERNAL_ERROR`, `RESPONSE_INVALID` |
| 502 | `LLM_FAILED`, `LLM_LOOP_LIMIT` |
| 503 | `LLM_NOT_CONFIGURED`, `LLM_UNAVAILABLE`, `DATA_SOURCE_UNAVAILABLE`, `MOCK_AUTH_DISABLED` |
| 504 | `LLM_TIMEOUT` |

## cURL

```bash
B=http://localhost:5000/api/agent
curl -s -X POST $B/chat -H "Content-Type: application/json" -H "X-Mock-User-Id: mock-patient-ramesh" \
  -d '{"message":"What is my schedule today?"}'
curl -s -X POST $B/chat -H "Content-Type: application/json" -H "X-Mock-User-Id: mock-caregiver-priya" \
  -d '{"message":"Set up reminders for his medicines"}'
curl -s -X POST $B/actions/<actionId>/approve -H "Content-Type: application/json" -H "X-Mock-User-Id: mock-caregiver-priya" -d '{}'
curl -s -X POST $B/actions/<actionId>/reject  -H "Content-Type: application/json" -H "X-Mock-User-Id: mock-patient-ramesh" -d '{"reason":"Not now"}'
```

PowerShell:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/agent/chat `
  -Headers @{ 'X-Mock-User-Id' = 'mock-patient-ramesh' } -ContentType 'application/json' `
  -Body '{"message":"What is my schedule today?"}'
```

## Layout

| Layer | Files |
|---|---|
| **Core AI Engine** (no Firebase / React Native / Member 4 code) | `core/*` — `orchestrator`, `geminiClient`, `scriptedLlmClient`, `systemPrompt`, `toolDefinitions`, `toolRegistry`, `toolExecutor`, `responseSchema`, `agent.types`, `agentActionService`, `authorization`, `safetyGuards`, `errors`; plus pure `domain/*` calculators |
| **External Adapter Layer** (swapped at integration) | `adapters/agentContextService.ts` (port + factory), `adapters/mock/*` (fixtures + mock provider), `adapters/mockAgentAuth.ts` |
| Persistence | `persistence/pendingActionStore.ts` (port), `persistence/inMemoryPendingActionStore.ts` |
| HTTP | `controllers/agentController.ts`, `routes/agentRoutes.ts`, `http/*`, `index.ts`, `dev/devServer.ts` |
| Config | `config/env.ts`, `.env.example`, `tsconfig.json`, `package.json` |
