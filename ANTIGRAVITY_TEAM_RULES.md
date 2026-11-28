# MediSaathi --- Team Development & Antigravity Instructions

> **Purpose:** This is the shared source of truth for all seven team
> members. Keep this file in the **root of the GitHub repository**.
> Before planning, editing, generating, refactoring, or debugging any
> feature, every team member must instruct Antigravity to read this file
> and follow it.
>
> **Project:** MediSaathi --- Android medicine companion for elderly
> people\
> **Working rule:** Build only your assigned module, respect shared
> contracts, and keep the application runnable.

------------------------------------------------------------------------

## 0. Actual repository map (overrides the illustration in Section 10)

-   **Expo Router root is `src/app/`.** NEVER create a root-level `app/`
    folder --- Expo Router would switch to it and break navigation.
-   **Shared types:** `src/types/index.ts`.
-   **Services:** `src/services/*.ts` (`userService`, `medicineService`,
    `doseService`, `caregiverService`, `agentService`,
    `notificationService`, `biometricService`, `speechService`,
    `offlineService`).
-   **Mocks:** `src/services/mock/` (only services import them).
-   **Firebase init:** `src/services/firebase.ts`.
-   **API URL:** `src/constants/config.ts`.
-   **Auth state:** `src/context/AuthContext.tsx`.
-   **Theme:** `src/theme/`.
-   **Backend:** `server/` (Member 4; `server/agent/` is Member 5).
-   **Caregiver web experience:** the caregiver screens in
    `src/app/(caregiver)` and `src/app/web/` also run in a browser via
    `npm run export:web` (Member 7). There is no separate `web/` project.
-   **Hybrid requirement:** `src/app/(patient)/history.tsx` shows
    `src/app/web/history` in a WebView (Member 1 owns the WebView host;
    Member 7 owns the web screen).
-   **Screen/API design reference:** "Medicine Companion App Screens and
    API Map.html" in the repository root (if present).
-   **AI tools must never run `git commit`/`git push` or add
    `Co-Authored-By` or any AI attribution.** Humans commit.

### Cross-platform (lead on macOS, members on Windows)

-   `package.json` scripts must work on both: use `rimraf` / `cross-env`,
    never `rm -rf` or `VAR=value` syntax.
-   Give PowerShell commands for Windows members.
-   Keep `.gitattributes` with `eol=lf`.
-   Never rename a file by changing only its letter case.
-   Keep the repository at a short path outside OneDrive, such as
    `C:\dev\medisaathi`.
-   Build Android with EAS cloud builds, not local Gradle.
-   Use `npx expo install` for any package (only after Member 1
    approves).
-   If a phone can't reach Metro on campus Wi-Fi, use
    `npx expo start --dev-client --tunnel`.

------------------------------------------------------------------------

## 1. Mandatory instructions for Antigravity

At the beginning of every task, Antigravity must:

1.  Read this entire `ANTIGRAVITY_TEAM_RULES.md` file.
2.  Inspect the existing repository structure, current branch, relevant
    source files, package versions, and current implementation before
    proposing changes.
3.  Identify the feature owner's responsibility and the files that the
    task is allowed to modify.
4.  Reuse existing components, services, types, naming conventions, and
    patterns. Do not create a second implementation of something that
    already exists.
5.  Check whether the requested change affects shared contracts,
    navigation, Firebase setup, native configuration, or another
    member's owned files.
6.  If the task conflicts with this document or existing code, **stop
    before editing** and explain the conflict, affected files, and
    safest resolution. Do not silently make an architectural decision.
7.  Make the smallest complete change possible. Do not rewrite unrelated
    files, reformat the whole project, or replace working
    implementations just because another approach is preferred.
8.  Run the relevant checks and report exactly what was changed, what
    was tested, what failed, and what remains.

### Required prompt for every member

Paste this at the start of each Antigravity task:

``` text
Before doing anything, read the complete ANTIGRAVITY_TEAM_RULES.md file in the repository root. If Medicine Companion App Screens and API Map.html exists, inspect the relevant screen/API reference too. Treat the Markdown as mandatory project instructions and the HTML as the screen/API design reference.

Inspect the current repository, branch, existing implementation, shared types, service contracts, and package configuration before editing. I am working on: [YOUR ASSIGNED MODULE].

Only modify files owned by my module unless the team lead explicitly approves a shared-file change. Reuse existing contracts and components. Do not invent fields, APIs, routes, database collections, dependencies, or business rules. Do not overwrite another member's work. If a change requires a shared contract or another owner's file, stop and report the proposed change instead of editing it.

Implement the requested feature in the smallest compatible way. Keep the app buildable, use mock adapters only where the agreed contract permits them, and do not commit secrets. Run relevant tests/type checks and give me a handover summary listing changed files, dependencies, tests, limitations, and integration steps.
```

------------------------------------------------------------------------

## 2. Product scope and non-negotiable behavior

MediSaathi is an Android-first medicine companion for elderly patients
and their caregivers.

### MVP journeys

**Patient** - Sign up / log in and create a patient profile. - Add and
view medicines. - See today's schedule and upcoming doses. - Mark a dose
as taken, skipped, or leave it unconfirmed. - Receive medicine
reminders. - See stock and refill warnings when stock information is
available. - Ask the AI assistant questions using text or supported
voice input.

**Caregiver** - Sign up / log in with a caregiver account. - Link to a
patient through an invitation flow that the patient approves. - Unlock
the protected caregiver area using device biometrics when available. -
View the linked patient's medicine schedule, dose history, adherence
summary, and refill warnings. - Ask for an AI-generated summary.

**AI workflow** - Read authorized medicine/context data. - Draft a
simple schedule or summary and explain its reasoning. - Flag missing
information or possible concerns for a doctor/pharmacist. - Show the
proposed action to the user. - Execute a write action only after
explicit user approval and server-side validation.

### Elderly-friendly UI

-   Use readable text, large touch targets, clear labels, strong
    contrast, and simple language.
-   Avoid dense screens, tiny icons without labels, and unnecessary
    steps.
-   Provide loading, empty, error, and permission-denied states.
-   Never rely on color alone to communicate dose status.

### Medical safety rules --- must never be bypassed

-   Never invent a medicine, dose, frequency, timing, duration, or
    instruction.
-   Never change a prescribed dose or tell a user to double a dose.
-   Do not diagnose, claim a drug combination is safe/unsafe as a
    definitive medical conclusion, or replace professional advice.
-   If required information is missing or a possible
    interaction/contraindication is raised, show a cautious warning such
    as **"Please confirm this with your doctor or pharmacist."**
-   An AI-generated schedule is a **draft**, not a prescription. Require
    user review and approval before creating or changing reminders.
-   A dose that has not been confirmed is **unconfirmed**, not
    automatically proof that it was missed.
-   Use synthetic demo users and medicines only. Do not use real patient
    medical records in the hackathon demo.

------------------------------------------------------------------------

## 3. Agreed technology and architecture

Use the existing installed versions in the repository. Do not upgrade or
replace dependencies without approval.

-   **Mobile:** React Native + Expo + TypeScript
-   **Navigation:** Expo Router
-   **UI:** React Native Paper; NativeWind only if already configured
    and agreed
-   **Authentication / database:** Firebase Authentication + Cloud
    Firestore
-   **Backend:** Node.js + Express
-   **AI:** Gemini API through the backend, using function/tool calling
-   **Notifications:** Expo Notifications
-   **Biometrics:** Expo Local Authentication
-   **Voice:** Android speech-to-text package compatible with the
    project's Expo SDK and native build
-   **Offline support:** Expo SQLite for local cache / pending actions,
    with explicit sync logic
-   **Testing:** Android Studio Emulator and, where possible, a physical
    Android device
-   **Collaboration:** One GitHub repository with feature branches and
    pull requests

### Architecture rules

1.  The mobile app must not contain the Gemini API key, Firebase Admin
    credentials, or other server secrets.
2.  Keep Gemini calls on the Express backend.
3.  The backend must verify the Firebase ID token for protected
    endpoints.
4.  The backend must verify role, ownership, and caregiver-patient
    authorization for every protected operation. Never trust a `userId`,
    `patientId`, or role supplied only by the client.
5.  Use Firebase Client SDK for ordinary authenticated client operations
    only where Firestore Security Rules enforce the same access
    boundaries.
6.  Use Firebase Admin on the backend for privileged operations. Never
    expose Admin credentials to the app.
7.  Do not create duplicate sources of truth. Firestore is the shared
    cloud source of truth; SQLite is a local cache / pending-action
    store.
8.  Do not assume the Firestore JavaScript SDK provides full persistent
    offline behavior in React Native. Implement and test the agreed
    SQLite cache and sync behavior explicitly.
9.  Keep API base URLs in one configuration module. Do not scatter URLs
    through screens.
10. Android Emulator reaches the host machine using `10.0.2.2`, not
    `localhost`. A physical device should use the host LAN IP on the
    same network or a deployed HTTPS backend.
11. Native package/configuration changes may require a new development
    build. Do not assume a JavaScript reload is enough. Coordinate and
    test native changes early.
12. `expo-speech` is text-to-speech; it is not speech-to-text. Do not
    use it as the voice recognition implementation.

------------------------------------------------------------------------

## 4. Team roles and file ownership

These are the default owners. A member may read and integrate another
module, but must not independently edit its owned files without
coordination.

  ------------------------------------------------------------------------------
  Member                  Main responsibility     Primary ownership
  ----------------------- ----------------------- ------------------------------
  **1 --- Team Lead /     App scaffold,           App shell, Expo
  Integrator**            navigation, shared      Router/navigation, root
                          integration, builds,    configuration, integration
                          merges                  

  **2 --- Patient         Patient onboarding,     Patient
  Experience**            profile, preferences,   onboarding/profile/dashboard
                          patient dashboard       screens and their UI
                                                  components

  **3 --- Medicine & Dose Medicine CRUD, dose     Medicine screens, dose-history
  Tracking**              history/status,         screens, medicine-specific UI
                          stock/refill UI         

  **4 --- Firebase /      Auth, Firestore,        Firebase initialization,
  Backend Foundation**    security rules, shared  backend foundation, Firestore
                          data services,          rules, shared types/contracts,
                          caregiver linking       data service layer

  **5 --- AI Agent**      Gemini orchestration,   AI backend module, agent
                          tool calls, approval    tools, AI response/approval UI
                          flow, AI summary        components if separately
                                                  coordinated

  **6 --- Android Native  Notifications,          Native capability service
  Features**              biometrics, speech      modules and their required
                          recognition,            native configuration changes
                          SQLite/offline          

  **7 --- Caregiver UI /  Caregiver screens,      Caregiver UI
  QA**                    linking UI, continuous  screens/components, QA
                          Android testing         checklist and bug log
  ------------------------------------------------------------------------------

### Ownership boundaries

-   **Member 1** is the only person who merges pull requests into `main`
    and resolves cross-module integration conflicts.
-   **Member 4** owns shared TypeScript interfaces, Firestore schema,
    API/service contracts, Firebase initialization, and security rules.
    Changes require coordination with Member 1 and affected members.
-   **Member 6** owns native capability services and coordinates any
    changes to `app.json`, Expo plugins, Android native configuration,
    or native dependencies with Member 1.
-   **Member 7** owns caregiver UI and QA records. Member 7 reports bugs
    with reproduction steps; do not directly rewrite another member's
    implementation to fix them.
-   **Member 2** and **Member 3** should consume shared service
    functions. They must not initialize Firebase independently or create
    competing database logic.
-   **Member 5** must use backend services and validated tools. The AI
    agent must not write directly to Firestore from the client or bypass
    approval.
-   If a file does not clearly belong to one owner, ask Member 1 before
    editing it.

------------------------------------------------------------------------

## 5. Shared data contract

Member 4 maintains the canonical definitions. All members must import
and use them. Do not redefine these types locally with different field
names or status strings.

``` ts
export type UserRole = "patient" | "caregiver";

export type DoseStatus =
  | "PENDING"
  | "TAKEN"
  | "MISSED"
  | "SKIPPED";

export interface UserProfile {
  id: string;
  name: string;
  age?: number;
  role: UserRole;
  language?: string;
}

export interface Medicine {
  id: string;
  userId: string;
  name: string;
  dosage: string;
  frequency: string;
  prescribedTimes: string[];
  stock?: number;
  refillThreshold?: number;
  instructions?: string;
  active: boolean;
}

export interface DoseLog {
  id: string;
  userId: string;
  medicineId: string;
  scheduledTime: string;
  status: DoseStatus;
  takenAt?: string;
}

export interface CaregiverLink {
  id: string;
  patientId: string;
  caregiverId: string;
  status: "PENDING" | "APPROVED" | "REVOKED";
}
```

These are the initial agreed shapes, not permission to add fields
independently. If a feature needs another field: 1. Describe the use
case and proposed field to Member 4 and Member 1. 2. Identify which
screens, services, backend endpoints, and existing records are affected.
3. Agree on the field name, type, optionality, validation, and
migration/default behavior. 4. Member 4 updates the canonical type and
contract. 5. Affected members update their modules against the agreed
contract.

### Initial Firestore collection plan

-   `users/{userId}`
-   `medicines/{medicineId}`
-   `doseLogs/{logId}`
-   `caregiverLinks/{linkId}`
-   `carePlans/{planId}`

Member 4 must define actual document ownership, indexes, validation, and
Security Rules. Other members must not invent new collection names or
query patterns.

### Shared service contract

Member 4 publishes the final function names and signatures. The intended
service responsibilities are:

-   `createUserProfile()`
-   `getUserProfile()`
-   `addMedicine()`
-   `getMedicines()`
-   `updateMedicine()`
-   `deleteMedicine()`
-   `logDose()`
-   `getDoseHistory()`
-   `createInvitation()`
-   `approveCaregiver()`
-   `getLinkedPatient()`
-   `sendAgentMessage()`
-   `approveAgentAction()`
-   `scheduleMedicineReminder()`
-   `authenticateCaregiver()`
-   `startSpeechRecognition()`
-   `saveOfflineDose()`

Do not assume argument shapes or return types from these names alone.
Read the actual implementation/type declarations and ask Member 4 if
they are not yet published.

------------------------------------------------------------------------

## 6. Feature integration rules

### Mock data

-   A member may use mock data while the real service is being built.
-   Keep mocks in clearly named files such as `*.mock.ts` or a dedicated
    `mocks/` folder.
-   Match the agreed interfaces and function signatures exactly.
-   Do not hardcode fake data inside production service modules.
-   Make the switch from mock to real service explicit and tell Member 1
    when the module is ready.

### UI and service separation

-   Screens should call service functions or hooks, not contain
    Firestore queries, Gemini calls, or native APIs directly.
-   Keep business logic in service/hooks modules.
-   Keep reusable UI components in the appropriate shared or feature
    folder.
-   Avoid duplicate components. Search the repository before creating a
    new button, card, status badge, modal, or form pattern.

### Error handling

Every asynchronous feature should handle: - loading state; - success
state; - empty state; - network/server failure; - invalid input; -
permission denial where relevant; - unauthorized access; - retry or safe
fallback where appropriate.

Never show a success message before the operation actually succeeds.

------------------------------------------------------------------------

## 7. AI agent implementation rules

Use one Gemini orchestrator on the backend. Do not create multiple
agents unless Member 1 explicitly approves an architecture change.

Potential tools (use only those implemented and authorized by the
backend): 1. `get_patient_medicines` --- read authorized medicine data.
2. `generate_care_plan` --- create a draft from verified user-provided
prescription data. 3. `check_medication_safety` --- identify missing
information or potential concerns and recommend professional
confirmation; not a diagnosis. 4. `create_reminders` --- create
reminders only after explicit user approval. 5. `get_adherence_summary`
--- calculate and summarize authorized dose-log data.

### AI action flow

1.  User submits a text or transcribed voice request.
2.  Backend authenticates the user and checks patient/caregiver
    permissions.
3.  Gemini receives only the minimum relevant context.
4.  Read-only tools retrieve verified data.
5.  Backend validates tool arguments and creates a structured draft.
6.  App displays the proposed action, details, and explanation.
7.  User can approve, edit, or reject.
8.  On approval, backend rechecks authorization and validates the
    pending action.
9.  Backend performs the action and returns the actual result.

### Approval and security

-   A model tool call is a proposal, not authorization.
-   Store pending actions server-side with an expiry and an unguessable
    ID.
-   On approval, verify the authenticated user owns the pending action
    and is still authorized for the patient.
-   Make approval execution idempotent so repeated taps/retries do not
    create duplicate reminders or writes.
-   Do not accept arbitrary collection names, document paths, or
    unrestricted database queries from Gemini.
-   Return structured responses with fields such as `message`,
    `requiresApproval`, `pendingActionId`, `warnings`, and `reason`
    where appropriate. Member 5 must publish the exact response type
    before UI integration.
-   Do not log API keys, tokens, or sensitive medical information.

------------------------------------------------------------------------

## 8. Native Android feature rules

### Notifications --- Member 6

-   Request notification permission in context, after explaining why it
    is needed.
-   Schedule reminders from the confirmed prescribed time only.
-   Prevent duplicate notifications when a medicine is edited or a
    reminder is rescheduled.
-   Cancel obsolete reminders when a medicine is deactivated/deleted or
    its schedule changes.
-   Handle denied permissions and provide a clear manual fallback.
-   Test on the Android development build, not only in a web preview.

### Biometrics --- Member 6

-   Biometrics protect the caregiver screen on the device; they do not
    prove backend authorization.
-   Require a signed-in caregiver account and an approved
    patient-caregiver link as well.
-   Provide a fallback when biometrics are unavailable or fail, subject
    to the agreed app security design.
-   Never store fingerprint/face templates or claim to access them.

### Speech-to-text --- Member 6

-   Verify compatibility with the current Expo SDK and Android
    development build before integrating.
-   Handle microphone permission denial, recognition errors, no speech,
    and unsupported devices.
-   Always allow manual text entry.
-   Do not send voice recordings to a service unless the implementation
    and user consent explicitly require it.
-   Do not confuse text-to-speech with speech-to-text.

### Offline support --- Member 6

-   SQLite is a local cache and pending-action queue, not the shared
    cloud source of truth.
-   Store the minimum data needed for the demo.
-   Mark locally queued actions as pending sync.
-   Sync safely after connectivity returns; prevent duplicate dose logs
    using stable IDs/idempotency.
-   Do not silently overwrite newer cloud data. Define conflict behavior
    with Member 4.

------------------------------------------------------------------------

## 9. Git and collaboration workflow

### Branches

Use one branch per member/module:

-   `feature/app-shell`
-   `feature/patient-ui`
-   `feature/medicine`
-   `feature/firebase`
-   `feature/ai-agent`
-   `feature/native`
-   `feature/caregiver-qa`

If the repository already uses a different branch naming convention,
follow the existing convention rather than creating a second one.

### Required workflow

1.  Start from the latest `main`.
2.  Work only on your assigned feature branch.
3.  Before editing, inspect `git status` and existing changes. Never
    discard another person's uncommitted work.
4.  Make focused commits with clear messages.
5.  Run relevant checks locally.
6.  Push your branch and open a pull request.
7.  Describe changed files, tests, dependencies, and integration
    requirements.
8.  Member 1 reviews and merges.
9.  Member 7 runs the integrated Android test and records any
    regression.
10. Fix issues on the owning feature branch and submit another PR.

### Shared files --- do not edit independently

The following files are high-conflict files. Only their designated owner
may change them:

-   `package.json` and lockfile --- Member 1 coordinates; dependency
    additions require approval.
-   `app.json` / Expo configuration / native plugin configuration ---
    Member 1 + Member 6 coordinate.
-   `tsconfig.json`, Babel and Metro configuration --- Member 1.
-   shared `types/` or canonical schema files --- Member 4, with Member
    1 and affected members consulted.
-   Firebase initialization and Firestore rules --- Member 4.
-   root navigation / Expo Router layout --- Member 1.
-   shared API configuration and service contracts --- Member 4,
    coordinated with Member 1.
-   `.env.example` --- Member 1 coordinates; never put real secrets in
    it.

If you need a change in a shared file, do not make it yourself. Send the
owner: - exact file and proposed change; - reason; - affected modules; -
required dependency/config change; - expected impact.

Wait for approval and use the updated shared version.

### Never

-   Push directly to `main`.
-   Force-push shared branches.
-   overwrite, reset, or delete another member's work.
-   commit `.env`, API keys, service-account files, tokens, or
    credentials.
-   install or upgrade packages without coordination.
-   rename shared fields, functions, routes, collections, or status
    values independently.
-   merge a branch that breaks the Android build.

------------------------------------------------------------------------

## 10. Recommended folder structure

This is a target guide, not permission to reorganize an existing working
repository. Member 1 decides the final structure and announces it before
parallel development.

``` text
medisaathi/
├── app/                         # Expo Router routes (Member 1 coordinates)
│   ├── (auth)/
│   ├── (patient)/
│   └── (caregiver)/
├── src/
│   ├── components/              # Shared reusable UI
│   ├── features/
│   │   ├── patient/             # Member 2
│   │   ├── medicines/           # Member 3
│   │   ├── caregiver/           # Member 7
│   │   └── assistant/           # Member 5 coordinates UI with Member 1
│   ├── services/
│   │   ├── firebase/            # Member 4
│   │   ├── api/                 # Member 4
│   │   ├── notifications/       # Member 6
│   │   ├── biometrics/          # Member 6
│   │   ├── speech/              # Member 6
│   │   └── offline/             # Member 6
│   ├── hooks/
│   ├── types/                   # Canonical types: Member 4
│   ├── config/                  # Member 1 coordinates
│   └── utils/
├── web/                         # Responsive caregiver web dashboard (Member 7; shared contracts from Member 4)
├── server/                      # Express backend
│   ├── routes/
│   ├── middleware/
│   ├── services/
│   └── agent/                   # Member 5
├── mocks/
├── docs/
├── .env.example
└── ANTIGRAVITY_TEAM_RULES.md
```

Do not move or rename existing files just to match this illustration. If
the current project structure differs, preserve it and ask Member 1
before a structural migration.

------------------------------------------------------------------------

## 11. Work sequence and integration checkpoints

### Who starts first

**At project start, these happen in parallel:**

-   **Member 1:** create/verify the Expo app, GitHub repository, branch
    policy, app shell, and navigation skeleton.
-   **Member 4:** set up Firebase/backend foundation and publish the
    first shared types and service contracts.
-   **Member 6:** immediately verify native package compatibility and
    produce a tiny Android proof of concept for
    notifications/biometrics/speech. Report any required native rebuild.
-   **Member 7:** launch the app on Android Studio Emulator, establish a
    smoke-test checklist, and start caregiver UI using agreed mock
    contracts.

**After Member 4 publishes the first contract:**

-   Member 2 builds patient onboarding/dashboard against the contract.
-   Member 3 builds medicine and dose-tracking UI against the contract.
-   Member 5 builds the backend AI endpoint and tools against the
    contract, initially using mock data if needed.
-   Members 2, 3, 5, 6, and 7 must not wait for every backend feature;
    use contract-compatible mocks and integrate progressively.

### Five-hour hackathon execution guide

  -----------------------------------------------------------------------
  Time                                Expected outcome
  ----------------------------------- -----------------------------------
  0--30 min                           Repo/app shell, Firebase
                                      foundation, shared types, Android
                                      build smoke test, native
                                      compatibility check

  30--90 min                          Patient UI, medicine UI, caregiver
                                      UI, CRUD foundation, AI endpoint
                                      skeleton, native proof of concept

  90--150 min                         First integrated flow: patient
                                      profile → add medicine → database →
                                      dashboard → dose log

  150--210 min                        Caregiver link/dashboard, AI
                                      draft + approval,
                                      reminder/biometric integration

  210--255 min                        Voice/offline polish if stable,
                                      end-to-end testing, critical bug
                                      fixes

  255--300 min                        Feature freeze, demo data reset,
                                      final build, demo rehearsal
  -----------------------------------------------------------------------

**Feature freeze:** At minute 255, stop adding features. Fix only
blockers and demo-breaking bugs.

### Integration gate

A feature is not "done" just because its screen works with mock data. It
is done only when: - it uses the agreed shared contract; - it is
integrated with the real service or explicitly documented mock; - it
handles errors/loading/empty states; - it passes its relevant test; -
Member 7 has tested it in the integrated Android app; - Member 1 has
accepted the integration.

------------------------------------------------------------------------

## 12. Communication and handover format

When a member needs a shared change, send:

``` text
SHARED CHANGE REQUEST
Owner:
Feature:
File(s) affected:
Current contract:
Proposed change:
Why it is needed:
Other modules affected:
Dependency/native config impact:
Can this be avoided with the current contract?:
```

When handing off a feature, send:

``` text
FEATURE HANDOVER
Member / module:
Branch:
Summary:
Files created or changed:
Shared contracts used:
Dependencies added (and approval):
Environment/config required:
How to run:
Tests performed and results:
Known bugs / limitations:
Mock data still present?:
Integration steps:
Files that another member must not edit:
```

### Task board states

Use one shared board with these states:

-   `NOT STARTED`
-   `IN PROGRESS`
-   `READY FOR INTEGRATION`
-   `INTEGRATED`
-   `TESTED`
-   `BLOCKED`

A task is `BLOCKED` when it depends on an unpublished contract, another
member's file, an unapproved dependency, or a native build issue. Record
the blocker and owner rather than creating a workaround that changes the
architecture.

------------------------------------------------------------------------

## 13. Definition of done and final QA

### Hackathon/PPT coverage checklist

The selected challenge is **Medicine Companion for Elderly (Adherence + Safety)**. The deliverable must demonstrate:
- Android mobile app with backend/database integration.
- Mobile voice input.
- Medicine tracking, dose timing, missed-dose visibility, and refill reminders.
- Native Android capability: notifications, caregiver biometric lock, and offline behavior.
- Bounded agentic AI that takes goal + context and completes one or two tasks using app tools (draft schedule, explain/recommend, summarize, and create reminders only after approval).
- Explainability (“why”) and explicit user approval before any action.
- A companion web experience for the caregiver, as requested in the hackathon's ultimate deliverable.
- Application/database architecture explanation plus a concise explanation of performance, scalability, and security.
- A live demo focused on 2–3 key flows, one native capability, and one complete AI workflow. Keep slides minimal; prioritize the working app.

### End-to-end demo checklist

-   [ ] Patient can sign up / log in and open the patient dashboard.
-   [ ] Patient can add at least two synthetic medicines using supplied
    demo prescription details.
-   [ ] Medicines appear in today's schedule.
-   [ ] Patient can mark a dose as taken and see the updated log.
-   [ ] Reminder permission and at least one scheduled reminder are
    demonstrated on Android.
-   [ ] AI can read the authorized medicine list and draft a simple
    schedule/precautions response.
-   [ ] AI explains uncertainty and flags professional-confirmation
    items.
-   [ ] No AI write action happens before explicit approval.
-   [ ] Patient can create an invitation and approve a caregiver link.
-   [ ] Caregiver can sign in, unlock the protected area, and see only
    the linked patient.
-   [ ] Caregiver can view dose history/adherence and refill
    information.
-   [ ] Biometrics are tested on a supported Android device/emulator;
    fallback is clear.
-   [ ] Voice input works on the target Android build, or a clearly
    labeled manual-text fallback is ready.
-   [ ] Offline behavior is demonstrated only if the queue/sync path has
    been tested.
-   [ ] App has no exposed secrets, unauthorized data access, or
    unhandled critical crash.
-   [ ] Final demo build launches reliably and demo data is reset.

### Final instruction to Antigravity

Do not optimize for writing the most code. Optimize for a stable,
integrated, safe, demonstrable Android application. Preserve other
members' work, keep shared contracts consistent, and ask before changing
architecture or shared files.
