# Integration notes — AI agent module

For **Member 4** (backend/auth), **Member 1** (integration), **Member 2/6** (app, reminders).
Status: standalone, on synthetic data and DEV-ONLY mock auth. No shared root files were changed.

Search the code for `TODO(member-4-integration)` to find every swap point.

## 1. Mounting in the real Express server (Member 4)

```ts
import { createAgentModule } from './agent/index';

const agent = createAgentModule({
  authMiddleware: [verifyFirebaseIdToken, toAgentAuthContext], // see §3 — omit only in local dev
  contextService: createRealAgentContextService(),             // see §2
});
app.use('/api/agent', agent.router);
```

- The router brings its own `express.json({ limit: '16kb' })`, request ids, 404 and error handler.
  It does not touch other routes.
- If `authMiddleware` is omitted, the module falls back to mock auth. Mock auth **refuses to start**
  when `NODE_ENV=production` or `AGENT_AUTH_MODE` is not `mock`.
- Dependencies live in `server/agent/package.json`. If Member 4 creates `server/package.json`,
  either keep this as a nested package (`npm --prefix server/agent install`) or move these exact
  versions there: `express 5.3.0`, `@google/genai 3.6.1`, `zod 4.6.7`
  (dev: `@types/express 5.0.6`, `@types/node 26.6.11`, `tsx 4.23.15`, `typescript ~6.0.3`).
- Root: `@google/genai` and `zod` were also added (uncommitted) to the **mobile app's** root
  `package.json` before this module existed. The app does not need them. Member 1 can decide to remove them.

## 2. Integration point 1 — `adapters/agentContextService.ts`

Change only `createAgentContextService()` (and add a new implementation file). The interface must
stay the same; the new implementation must pass `__tests__/contract/agentContextService.contract.ts`.

| Method | Backed by (backend/Admin equivalent of today's client mocks) | Notes |
|---|---|---|
| `getMyMedicines(ctx)` | `getMedicines(ctx.patientId)` | active only, return copies |
| `getTodaySchedule(ctx)` | `getMedicines` + `getDoseHistory(patientId, {from,to})` | then `domain/schedule.buildDaySchedule` |
| `getAdherenceSummary(ctx, period)` | `getMedicines` + `getDoseHistory` | then `domain/adherence.summarizeAdherence` |
| `getRefillStatus(ctx)` | `getMedicines` | then `domain/refill.computeRefillStatus` |
| `executeApprovedReminderPlan(ctx, plan)` | **missing**: write `carePlans/{plan.actionId}` | doc id = idempotency key; re-check times = prescribedTimes |

Every method must also call `assertCanActForPatient(ctx.auth, ctx.patientId)` (defence in depth).
Do not expose Firestore types, and do not accept collection names or queries from the model.

**Needed from Member 4:** server-side read functions, the `carePlans` schema, and who sets
`DoseStatus = 'MISSED'`. The agent treats a past `PENDING` (or absent) log as *unconfirmed*, never missed.

## 3. Integration point 2 — `routes/agentRoutes.ts` (authentication)

Replace the mock with Member 4's verified Firebase ID-token middleware, then a small mapper that sets:

```ts
req.user = {
  userId: decodedToken.uid,
  role,                    // from users/{uid}, never from the request or the token claims alone
  linkedPatientIds,        // caregiverLinks where caregiverId == uid AND status == 'APPROVED'
  authSource: 'firebase',
} satisfies AuthContext;
```

- The controller re-validates `req.user` with `AuthContextSchema`. A missing or malformed identity
  returns 401.
- **`req.user` ownership:** `http/expressAugmentation.ts` types `req.user` as `AuthContext`. If
  Member 4's middleware already uses `req.user` for the decoded token, agree on one owner. Either
  the mapper overwrites it, or Member 4 uses `res.locals.firebaseUser` for the raw token.
- The current client `getLinkedPatient()` returns a single patient. The mapper needs all APPROVED links.

## 4. Pending actions

`persistence/inMemoryPendingActionStore.ts` is fine for a single-instance demo. It loses actions
on restart and is not safe across several instances. For production, implement `PendingActionStore`
with atomic transitions (Firestore transaction or Redis) and pass it as `actionStore`.

## 5. Frontend handover (Member 2, Member 6)

- `src/services/agentService.ts` (Member 5) will call `POST /api/agent/chat`,
  `/actions/:id/approve` and `/actions/:id/reject` using `API_BASE_URL`.
  Its `userId` argument goes away: identity comes from the auth token.
- Approval card: show `description`, each `details.items` entry (name, dosage, times,
  instructions), all `warnings`, `reason`, and a countdown from `expiresAt`. Use large Approve and
  Reject buttons.
- After approve: schedule `result.reminders` with `scheduleMedicineReminder()` (Member 6).
  When `requiresPatientDeviceSync` is true (a caregiver approved), the **patient's** phone must
  fetch and schedule the plan. That fetch endpoint or Firestore read is not built yet.
- Handle 401/403, 409 `PLAN_STALE` (ask again), 410 (expired, ask again), 502/503/504 (retry), and
  a loading state of up to ~45 s for chat.
- Caregivers need a route to the assistant. Today `assistant/index` is in the patient-only group.

## 6. Production checklist

- [ ] `AGENT_AUTH_MODE=disabled` and a real `authMiddleware` passed in
- [ ] `NODE_ENV=production`
- [ ] `AGENT_LLM_MODE=gemini` with `GEMINI_API_KEY` and `GEMINI_MODEL` from a secret store
- [ ] Persistent `PendingActionStore`
- [ ] Real `AgentContextService` passes the contract suite
- [ ] `.env` files are git-ignored (verified in root `.gitignore`)
