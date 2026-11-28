# MediSaathi AI agent (`server/agent/`) — Member 5

> **Integrated (merged backend).** This module now lives in `server/agent/` and runs inside the main
> backend (`npm run dev` from `server/`, routes at `/api/agent/*`). Run every command from `server/`:
> `npm install`, `npm run test:agent` (agent tests), `npm run test:integration` (adapter + HTTP),
> `npm run typecheck`, and `npm run agent:dev` (this standalone dev server, reads `server/.env`).
> Integration points 1 and 2 are implemented in `server/src/agentIntegration/`. See `../INTEGRATION.md`.

One Gemini function-calling orchestrator behind three REST endpoints. It runs **standalone** on
synthetic data and a **DEVELOPMENT/TEST-ONLY** mock login. It is not yet integrated with Member 4's
production services.

> Gemini proposes. The backend validates. A person approves. Only then does the backend execute.

**Full API contract, test identities, cURL examples and integration steps:
[INTEGRATION_NOTES.md](INTEGRATION_NOTES.md).**

## Run

All commands are run from `server/agent/`.

```powershell
npm install
Copy-Item .env.example .env      # run in server/ (one shared .env); macOS: cp .env.example .env
npm test                         # 205 tests, offline (Gemini mocked)
npm run typecheck
npm run agent:dev                # http://localhost:5001/api/agent
npm run test:live                # optional, real Gemini (needs GEMINI_API_KEY + GEMINI_MODEL)
```

## Endpoints

| Method | Path |
|---|---|
| POST | `/api/agent/chat` |
| POST | `/api/agent/actions/:actionId/approve` |
| POST | `/api/agent/actions/:actionId/reject` |

## Layout

| Layer | Files |
|---|---|
| **Core AI Engine** (no Firebase / React Native / Member 4 code) | `core/orchestrator`, `core/geminiClient`, `core/scriptedLlmClient`, `core/systemPrompt`, `core/toolDefinitions`, `core/toolRegistry`, `core/toolExecutor`, `core/tools/*`, `core/responseSchema`, `core/agent.types`, `core/agentActionService`, `core/authorization`, `core/safetyGuards`, `core/errors`; pure calculators in `domain/*` |
| **External Adapter Layer** (swapped at integration) | `adapters/agentContextService.ts` (port + factory), `adapters/mock/*` (fixtures + mock provider), `adapters/mockAgentAuth.ts` |
| Persistence ports | `persistence/agentActionRepository.ts`, `persistence/conversationStore.ts`, plus in-memory implementations |
| HTTP | `controllers/agentController.ts`, `routes/agentRoutes.ts` (auth wiring), `http/*`, `index.ts`, `dev/devServer.ts` |
| Config | `config/env.ts`, `.env.example`, `tsconfig.json`, `package.json` |
