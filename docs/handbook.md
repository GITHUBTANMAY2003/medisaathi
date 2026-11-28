> **Rulebook wins:** `ANTIGRAVITY_TEAM_RULES.md` in the repository root is the team's final rulebook. Wherever this handbook and that file differ, follow `ANTIGRAVITY_TEAM_RULES.md`.
>
> **Note:** our Expo Router root is `src/app/`. Wherever this handbook says `app/`, use `src/app/`. Never commit with Claude/AI co-author lines; humans commit.
>
> **Code locations:** types live in `src/types`, services in `src/services` (mock data in `src/services/mock`). Wherever this handbook says `types/` or `services/`, use these.

MediSaathi — Complete team development handbook for all 7 members
The biggest risk in your hackathon is not writing the code. It is integrating seven different people's code into one Android application without breaking the working features.

Since everyone will be developing on their own laptop using Antigravity, you need a strict development process.

I recommend sharing the instructions below with all seven members before coding starts. Each member should receive:
- The overall project context.
- Their exact responsibilities.
- The files they are allowed to modify.
- The files they must not modify.
- The interfaces they must follow.
- The expected output.
- Testing instructions.
- Common mistakes to avoid.
The instructions are designed around your chosen stack:
Locked project technology stack
Layer	Technology
Android application	React Native + Expo
Language	TypeScript
Navigation	Expo Router
UI	React Native Paper + NativeWind
Backend	Node.js + Express
Authentication	Firebase Authentication
Database	Firebase Firestore
AI	Gemini API + Function Calling
Notifications	Expo Notifications
Biometrics	Expo Local Authentication
Voice input	Native speech-recognition module
Offline storage	Expo SQLite
IDE	Antigravity
Android testing	Android Studio Emulator
Version control	GitHub


The product we are building

MediSaathi is an Android medicine companion for elderly patients and their caregivers.

It has two roles:
1. Patient: Adds medicines, manages daily schedules, receives notifications, marks doses taken and uses the AI assistant.
2. Caregiver: Links to an authorized patient, unlocks the caregiver dashboard using device biometrics, monitors adherence, receives alerts and checks refill status.
The AI agent retrieves patient medicine information, proposes a schedule, explains warnings and waits for user approval before executing actions.

The Microland brief specifically requires medicine tracking, dose timing, missed-dose alerts, refill reminders, agentic AI, notifications, caregiver biometrics, offline support and mobile voice input. 1795838388661.pptx
 1795838388661.pptx


Part 1 — Rules that all seven members MUST follow
These rules are more important than individual feature implementation.
Rule 1. One GitHub repository, not seven independent projects
Everyone must work on the same repository.
GitHub branch structure
main
Always contains the integrated working application

feature/app-shell


feature/patient-ui


feature/medicine


feature/firebase


feature/ai-agent


feature/native


feature/caregiver-qa




Each person should:
1. Clone the same repository.
2. Create their own feature branch.
3. Work only on their assigned module.
4. Commit and push changes regularly.
5. Create a Pull Request.
6. Let Member 1 integrate and merge it into main.
Commands:
git clone <YOUR_REPOSITORY_URL>
cd medisaathi

git checkout -b feature/your-module

# After development
git add .
git commit -m "Implement patient dashboard"
git push origin feature/your-module


Do not push directly to main.
Rule 2. Never modify another member's files without coordination
This is especially important when using Antigravity.

For example:
Member	Owns
1	App navigation, shared integration
2	Patient onboarding and dashboard
3	Medicine forms and dose tracking
4	Firebase and backend foundation
5	AI agent
6	Notifications, biometrics, voice, offline
7	Caregiver UI and QA

If Member 2 needs a function from Member 4, Member 2 should use the agreed function interface rather than rewriting Firebase code.
Rule 3. Never change shared interfaces independently
All members must use the same data structures.

For example, the medicine status must be consistent everywhere.
export type DoseStatus =
  | "PENDING"
  | "TAKEN"
  | "MISSED"
  | "SKIPPED";


Do not let one member use COMPLETED, another use DONE, and another use TAKEN.

Otherwise:
- Dashboard calculations will fail.
- Caregiver status may display incorrectly.
- AI summaries may misunderstand dose logs.
- Database queries may return incomplete data.
Member 1 and Member 4 must approve changes to shared interfaces.
Rule 4. Use mock data only until the backend is ready
Members 2, 3 and 7 should not wait for Firebase to be completely implemented.

They can initially use temporary data:
const mockMedicines = [
  {
    id: "med-1",
    name: "BP Medicine",
    dosage: "As prescribed",
    prescribedTimes: ["08:00"],
    stock: 10
  }
];


But all mock data must be placed in clearly named mock files.

For example:
services/
  mock/
    mockMedicines.ts


When Member 4 finishes Firebase integration, replace the mock service with the real service. Do not scatter hardcoded medicine records throughout components.
Rule 5. Every feature must have loading, error and empty states
Every member should handle three situations:
- Loading: Data is being fetched.
- Error: Database/API request failed.
- Empty: No medicine, no dose logs or no linked caregiver.
For example, the caregiver dashboard should not crash if a patient has not added any medicines.
Rule 6. Every feature must be tested independently before integration
Before pushing code, each member must verify:
- Does the screen/component render?
- Does the main action work?
- Does navigation work?
- Does it work with empty data?
- Does it handle API failures?
- Does it break any existing screen?
Rule 7. Never commit secrets
Do not put:
- Gemini API keys
- Firebase service account private keys
- Passwords
- Access tokens
inside source code or GitHub.

The Gemini key belongs on the backend, not in the Android app.

Use environment variables and .gitignore.

Part 2 — Individual development instructions
The following sections are the actual handoff briefs. You can share each section separately with the corresponding team member.
Member 1 — Team lead, project setup and integration
Integration owner
Your primary responsibility: Make sure all seven modules work together as one application.

A. Context you need to understand
MediSaathi is one React Native application with two roles. You are responsible for the common project foundation, not for implementing every screen.

You should create the application shell first so other members can build their features inside a known structure.
B. Your responsibilities
1. Create the Expo application.
2. Configure TypeScript.
3. Configure Expo Router.
4. Set up the GitHub repository.
5. Create shared folders.
6. Define shared data types with Member 4.
7. Create common navigation and route protection.
8. Integrate each member's work.
9. Resolve merge conflicts.
10. Ensure the final Android build runs.
C. Initial project setup
npx create-expo-app@latest medisaathi
cd medisaathi

npx expo install expo-router
npx expo install expo-dev-client

npm install firebase
npm install react-native-paper
npm install lucide-react-native


Do not install every package on the first attempt. Coordinate package versions with Member 6, especially native modules.
D. Required folder structure
Create this structure and communicate it to everyone:
medisaathi/
│
├── app/
│   ├── (auth)/
│   │   ├── index.tsx
│   │   ├── role.tsx
│   │   └── profile.tsx
│   │
│   ├── (patient)/
│   │   ├── index.tsx
│   │   ├── medicines.tsx
│   │   └── settings.tsx
│   │
│   ├── (caregiver)/
│   │   ├── index.tsx
│   │   └── patient.tsx
│   │
│   └── assistant/
│       └── index.tsx
│
├── components/
│
├── services/
│
├── hooks/
│
├── types/
│
├── constants/
│
├── backend/
│
└── assets/


The route names are an agreed starting point. Members should not independently rename them.
E. Navigation flow
Your navigation must support:
Welcome
  |
Login / Signup
  |
Select Role
  |
  |---- Patient
  |       |
  |       Patient Dashboard
  |          |
  |          Medicines
  |          AI Assistant
  |          Settings
  |
  |---- Caregiver
          |
          Caregiver Authentication
          |
          Caregiver Dashboard
              |
              Patient Details
              Adherence
              Refill Status


F. Your most important precautions
- Do not put all application logic in app/index.tsx.
- Do not let every member install their own different navigation package.
- Do not change route names after other members have started using them.
- Do not accept a merge without running the application.
- Do not delete another member's files to resolve a conflict.
- Keep a known working version of main.
- Integrate modules in small batches rather than merging seven branches at once.
G. Your testing responsibility
Test these transitions:
- Welcome → Patient onboarding.
- Welcome → Caregiver onboarding.
- Patient dashboard → Medicines.
- Patient dashboard → AI assistant.
- Caregiver authentication → Caregiver dashboard.
- Logout → Welcome.
Definition of done: The application starts, both roles can navigate to their respective dashboards, and integrating another member's feature does not break existing navigation.
H. Antigravity prompt for Member 1
You are the integration lead for MediSaathi, an Android medicine companion built using React Native, Expo, TypeScript and Expo Router.

Your responsibility is to establish the project foundation and integrate modules developed by six other team members.

Create the shared project structure, configure Expo Router, set up role-based navigation for Patient and Caregiver, and define common TypeScript interfaces in the types directory.

Important constraints:
- Do not implement the entire application yourself.
- Do not create duplicate screens or services.
- Do not modify another member's module without coordination.
- Keep route names stable.
- Do not replace the agreed technology stack.
- Keep main branch runnable.
- Do not commit secrets.
Create reusable navigation and layout components. Make sure patient and caregiver screens can be integrated independently.

Before finishing, run the Android application and verify that all initial routes render correctly.




Member 2 — Patient onboarding and dashboard
Patient UI owner
Your primary responsibility: Build the complete first-time experience and home screen for the elderly patient.

A. Context you need to understand
The patient may be elderly and may not be comfortable with complicated mobile applications.

Your UI should have:
- Large readable text.
- Large buttons.
- Clear labels.
- Minimal steps.
- Simple language.
- High contrast.
- Easy navigation.
Do not create a complex medical dashboard full of graphs and technical terms.
B. Screens you must develop
1. Welcome screen
- MediSaathi branding.
- Short introduction.
- Get Started button.
- Login/Create Account.
2. Role selection
- Patient.
- Caregiver.
The Patient option should lead to patient profile setup.

3. Patient profile

Collect:
- Name.
- Age.
- Preferred language.
- Contact information (optional).
4. Preferences
- Language.
- Text size.
- Sound.
- Vibration.
- Caregiver updates.
5. Patient dashboard








dribbble.com


Dashboard sections:
Section	Data
Greeting	Patient name
Today's schedule	Medicines due today
Next dose	Next scheduled medicine
Taken	Confirmed doses
Pending	Unconfirmed doses
Refill	Low-stock medicines
AI assistant	Open AI chat

C. Your file ownership
app/
  (auth)/
    index.tsx
    role.tsx
    profile.tsx

  (patient)/
    index.tsx
    settings.tsx

components/
  patient/
    GreetingCard.tsx
    MedicineCard.tsx
    NextDoseCard.tsx
    AdherenceCard.tsx


Coordinate with Member 1 before adding or renaming routes.
D. Data integration rules
Do not create your own medicine data model.

Use the shared Medicine, DoseLog and User interfaces.

Your dashboard should consume data through services or hooks, not directly embed Firestore queries in every component.

Example:
const medicines = await getMedicines(userId);
const logs = await getDoseHistory(userId);


Member 4 owns the implementation of these service functions.

Until they are ready, use mock services with the same function signatures.
E. Important precautions
1. Never assume every patient has already added medicines.
2. Display an empty state with an Add Medicine button.
3. Never display hardcoded adherence percentages.
4. Do not independently calculate medicine timing differently from Member 3.
5. Keep AI chat navigation connected to Member 5's agreed route.
6. Do not implement biometric authentication here.
7. Do not create your own login system.
8. Never ask the patient to provide medical details that aren't needed for the workflow.
F. Definition of done
- Patient can navigate through onboarding.
- Profile details can be saved.
- Preferences can be selected.
- Dashboard renders medicine data.
- Empty dashboard works.
- Navigation to medicines and AI assistant works.
- Text is readable on an Android phone.
G. Antigravity prompt for Member 2
You are developing the Patient Onboarding and Dashboard module of MediSaathi.

Project context:
MediSaathi is an elderly-friendly Android medicine companion built using React Native, Expo, TypeScript and Expo Router.

Your scope:
1. Welcome screen.
2. Patient/Caregiver role-selection screen.
3. Patient profile setup screen.
4. Patient preferences screen.
5. Patient dashboard.
The patient dashboard must show:
- Patient greeting.
- Today's medicine schedule.
- Next upcoming dose.
- Taken and pending dose counts.
- Refill warnings.
- Navigation to AI assistant.
- Navigation to medicine management.
Design requirements:
- Elderly-friendly UI.
- Large fonts and buttons.
- Simple language.
- Accessible contrast.
- Minimal clutter.
- Loading, error and empty states.
Integration constraints:
- Use the shared types from the types folder.
- Use service functions rather than directly creating Firestore queries.
- Do not implement medicine CRUD; Member 3 owns it.
- Do not implement authentication; Member 4 owns it.
- Do not implement AI chat logic; Member 5 owns it.
- Do not rename existing routes.
- Do not modify files outside your assigned scope without permission.
Use mock service functions if backend functions are not yet ready, but preserve the agreed interfaces.

Test all screens independently on Android before committing.




Member 3 — Medicine management and dose tracking
Medicine workflow owner
Your primary responsibility: Build the actual medicine-management workflow.

A. Context you need to understand
This is one of the most important parts of MediSaathi.

The patient must be able to add existing medicines, view their schedule, mark doses as taken and see dose history.

The medicine information should follow the patient's actual prescription. The application must not generate or change dosage instructions by itself.
B. Screens and components
1. Medicine list

Display:
- Medicine name.
- Prescribed dosage.
- Frequency.
- Prescribed timings.
- Stock quantity.
- Edit button.
2. Add medicine form

Fields:
Field	Example
Name	BP medicine
Dosage	As prescribed
Frequency	Once daily
Timing	08:00 AM
Stock	10 tablets
Instructions	As per prescription

3. Medicine details
- Complete medicine information.
- Next scheduled dose.
- Stock information.
- Edit/delete options.
4. Dose tracking
- Mark as Taken.
- Mark as Skipped.
- View dose history.
C. Dose status logic
Use one shared enum:
type DoseStatus =
  | "PENDING"
  | "TAKEN"
  | "MISSED"
  | "SKIPPED";


Meaning:
Status	Meaning
PENDING	Dose not yet confirmed
TAKEN	Patient confirmed taking it
MISSED	Marked missed according to app policy
SKIPPED	Patient explicitly marked skipped

Do not mark a dose as missed immediately when the scheduled time passes.

Use a configured grace period and retain the distinction between an unconfirmed dose and a confirmed missed dose.
D. File ownership
app/
  (patient)/
    medicines.tsx
    add-medicine.tsx
    medicine-details.tsx

components/
  medicine/
    MedicineForm.tsx
    MedicineCard.tsx
    DoseStatusBadge.tsx
    DoseHistory.tsx

services/
  medicineService.ts
  doseService.ts


Member 4 owns the underlying Firebase service implementation. Coordinate if these service files are created by Member 4.
E. Integration requirements
Use functions such as:
addMedicine(data)
getMedicines(userId)
updateMedicine(id, data)
deleteMedicine(id)
logDose(data)
getDoseHistory(userId)


Member 4 should implement these against Firestore.

You own the medicine workflow UI and its interactions.
F. Important precautions
- Never invent default dosages.
- Never assume all medicines are taken before or after meals.
- Do not automatically create a medicine schedule from a medicine name alone.
- Don't decrement stock until the dose is confirmed according to your agreed stock policy.
- Prevent duplicate dose logs.
- Ensure each medicine belongs to the correct patient.
- Store dates consistently and preserve the relevant local timezone.
- Do not hardcode user IDs.
- Do not directly write to Firestore from multiple components using different field names.
- Confirm before deleting a medicine.
G. Definition of done
A patient can:
1. Open the medicine list.
2. Add a medicine.
3. See it in the list.
4. Edit its details.
5. View its schedule.
6. Mark a dose as taken.
7. View the updated dose history.
H. Antigravity prompt for Member 3
You are developing the Medicine Management and Dose Tracking module for MediSaathi, an elderly-friendly Android medicine companion.

Stack:
React Native, Expo, TypeScript, Expo Router and Firebase Firestore through shared service functions.

Implement:
1. Medicine list.
2. Add medicine form.
3. Edit medicine.
4. Medicine details.
5. Dose logging.
6. Dose history.
7. Stock quantity and refill threshold display.
Use the agreed shared Medicine and DoseLog interfaces.

Dose statuses must be:
PENDING, TAKEN, MISSED, SKIPPED.

Important medical safety rules:
- Never invent dosages or prescribed timings.
- Never automatically modify a prescription.
- Do not recommend double doses.
- A dose without confirmation is not automatically proof that it was missed.
- Preserve the prescribed medicine instructions.
- Require confirmation for destructive operations.
Integration rules:
- Use the shared medicineService and doseService interfaces.
- Do not create another Firebase initialization.
- Do not implement authentication.
- Do not modify patient dashboard or caregiver screens.
- Do not hardcode patient IDs.
- Support loading, error and empty states.
Build reusable components and test the full add-edit-log workflow on Android.




Member 4 — Firebase, authentication and backend foundation
Data and security owner
Your primary responsibility: Provide the common data foundation for the entire application.

A. Context you need to understand
All three major interfaces—patient, caregiver and AI—need consistent access to the same patient data.

You are responsible for ensuring that:
- Each user has a valid account.
- Each user has a role.
- Patient records are linked correctly.
- Medicines belong to the right patient.
- Dose logs belong to the right patient.
- Caregivers can only see patients they are authorized to access.
B. Database structure
Use these collections:
users/
  userId/

medicines/
  medicineId/

doseLogs/
  logId/

caregiverLinks/
  linkId/

carePlans/
  planId/


Suggested fields:

Users
{
  name: string;
  role: "patient" | "caregiver";
  language?: string;
  linkedPatientId?: string;
}


Medicines
{
  userId: string;
  name: string;
  dosage: string;
  frequency: string;
  prescribedTimes: string[];
  stock: number;
  instructions?: string;
}


Dose logs
{
  userId: string;
  medicineId: string;
  scheduledTime: string;
  status: DoseStatus;
  takenAt?: string;
}


Caregiver links
{
  patientId: string;
  caregiverId: string;
  status: "PENDING" | "APPROVED" | "REVOKED";
  createdAt: string;
}


C. Authentication
For the demo:
- Firebase Authentication for account identity.
- User role stored in Firestore.
- Patient profile created after registration.
- Caregiver profile created after registration.
- Caregiver linking through invitation code.
Never use a user-supplied role or patient ID as proof of authorization.
D. Backend structure
backend/
  src/
    server.ts
    routes/
      authRoutes.ts
      medicineRoutes.ts
      caregiverRoutes.ts
      agentRoutes.ts

    middleware/
      authMiddleware.ts

    services/
      firestoreService.ts


One important architecture decision:
- The mobile app can use Firebase's client SDK with properly configured Firestore security rules for ordinary patient operations.
- The Express backend should verify Firebase ID tokens and perform privileged operations using Firebase Admin.
- Gemini calls must go through the backend.
- Do not create two competing sources of truth for medicines and dose logs.
E. Caregiver linking process
1. Patient requests an invitation code.
2. Backend creates a short-lived, single-use code.
3. Caregiver enters the code.
4. Backend validates it and creates a pending relationship.
5. Patient approves the request.
6. Backend activates the relationship.
7. Caregiver can now access authorized patient information.
For the five-hour demo, use a simplified code-entry flow, but keep the patient authorization step.
F. Critical precautions
- Never expose Firebase Admin credentials.
- Never put the Gemini API key in the mobile app.
- Do not allow arbitrary users to read all medicines.
- Do not trust patient IDs sent by the frontend.
- Verify the authenticated user's role on protected endpoints.
- Check the caregiver-patient relationship before returning patient data.
- Do not let a caregiver modify prescriptions by default.
- Create Firestore security rules, not just frontend checks.
- Keep all members using the same Firebase configuration.
- Avoid changing collection names after integration begins.
G. Definition of done
- Patient can authenticate.
- Patient profile can be saved.
- Medicines can be stored and retrieved.
- Dose logs can be saved.
- Caregiver invitation can be generated and validated.
- Unauthorized caregiver requests are rejected.
- Backend authentication works with valid Firebase ID tokens.
H. Antigravity prompt for Member 4
You are responsible for Firebase, authentication, database structure and the Express backend foundation for MediSaathi.

MediSaathi is an Android medicine companion with Patient and Caregiver roles.

Stack:
Firebase Authentication, Cloud Firestore, Firebase Admin SDK, Node.js, Express and TypeScript.

Your responsibilities:
1. Configure Firebase.
2. Implement user authentication.
3. Implement patient and caregiver profiles.
4. Define Firestore collections.
5. Implement medicine CRUD service functions.
6. Implement dose-log service functions.
7. Implement caregiver invitation and approval.
8. Implement backend authentication middleware.
9. Enforce role-based access control.
Use shared TypeScript interfaces. Publish the service function signatures early so frontend developers can work in parallel.

Security requirements:
- Never expose service account credentials.
- Never trust client-supplied patient IDs without checking authorization.
- Verify Firebase ID tokens in backend endpoints.
- Caregivers can access only linked and approved patients.
- Do not allow unauthorized prescription changes.
- Do not put API keys in source code.
- Implement Firestore security rules.
Do not implement Gemini orchestration; Member 5 owns it.

Do not create duplicate Firebase initialization or duplicate collections.

Ensure loading, error and empty data scenarios are handled by consumers of your services.

Provide a working test for patient registration, medicine creation, dose logging and caregiver linking.




Member 5 — Agentic AI and Gemini integration
AI owner
Your primary responsibility: Build an AI agent that performs real application tasks, not just a chatbot.

A. Context you need to understand
The hackathon specifically asks for agentic AI.

A normal chatbot that answers:

"Here are some tips for managing your medicines."

is not enough to demonstrate the intended agentic workflow.

Your agent should:
1. Understand the user's request.
2. Retrieve relevant patient information.
3. Decide which application tools to use.
4. Generate a proposed action.
5. Explain why it is proposing that action.
6. Ask for approval.
7. Execute the approved action through backend services.
B. Implement one orchestrator, not multiple agents
Use one Gemini-powered orchestrator with four tools.
Tool	Function
get_patient_medicines	Retrieve verified medicine information
generate_care_plan	Generate a proposed schedule
check_medication_safety	Identify missing information and flag concerns
create_reminders	Save approved reminder configuration

Optional if time permits:

get_adherence_summary
C. Agent workflow
Patient request

"Create a simple schedule for my medicines."


Gemini orchestrator
Understands intent and chooses tools

Read medicine data → Check information → Draft care plan


Approval card
Show schedule, explanations and warnings

Approved action
Backend saves the plan and schedules reminders

D. Second workflow: Caregiver AI summary
Caregiver asks:

"Summarize my father's medicine adherence today."

Your agent should:
1. Verify caregiver authorization.
2. Retrieve today's dose logs.
3. Calculate confirmed and unconfirmed doses.
4. Generate a simple summary.
5. Highlight issues that need follow-up.
It should not claim that a medicine was missed if there is only a lack of confirmation.
E. Backend file ownership
backend/src/
  agent/
    orchestrator.ts
    prompts.ts
    toolDefinitions.ts

  tools/
    medicineTools.ts
    scheduleTools.ts
    safetyTools.ts
    caregiverTools.ts

  routes/
    agentRoutes.ts


Coordinate the exact file locations with Member 4 before creating the backend structure.
F. API contracts
POST /api/agent/chat
POST /api/agent/approve
GET  /api/patient/:id/summary


Suggested response:
interface AgentResponse {
  message: string;
  actions: {
    actionId: string;
    type: string;
    description: string;
    status:
      | "PENDING_APPROVAL"
      | "APPROVED"
      | "REJECTED";
  }[];
  warnings: string[];
  requiresApproval: boolean;
}


G. Very important security and safety precautions
- Never expose the Gemini API key in the frontend.
- Never allow the model to write directly to Firestore.
- Validate every tool argument on the backend.
- Verify patient ownership and caregiver permissions before tool execution.
- Never let the model decide a dosage.
- Never change prescribed timings without verified instructions and user approval.
- Never recommend doubling a dose.
- Treat potential drug interactions as professional-review warnings.
- Do not execute an action merely because Gemini returned a tool call.
- Use a server-side pending-action record with an expiry.
- Verify the authenticated user and action ownership again during approval.
- Prevent duplicate reminder creation if the same action is submitted twice.
Most important: Gemini proposes. Your backend validates. The user approves. Your backend executes.
H. Definition of done
- Patient can send a text request.
- Gemini can retrieve actual patient medicines.
- Gemini can generate a structured schedule draft.
- The app displays warnings and reasons.
- Patient can approve or reject.
- Only approved actions are persisted.
- Caregiver can request an adherence summary.
I. Antigravity prompt for Member 5
You are developing the Agentic AI module for MediSaathi, an Android medicine companion for elderly patients and caregivers.

Stack:
Node.js, Express, TypeScript, Gemini API and Gemini Function Calling.

Build ONE AI orchestrator with the following tools:
1. get_patient_medicines
2. generate_care_plan
3. check_medication_safety
4. create_reminders
5. Optionally get_adherence_summary
Patient workflow:
- Receive a text request.
- Retrieve the patient's verified medicines.
- Read prescribed dosage and timings.
- Identify missing information.
- Generate a structured draft schedule.
- Explain why it proposes the schedule.
- Return warnings.
- Require patient approval before saving and scheduling reminders.
Caregiver workflow:
- Verify caregiver authorization.
- Retrieve patient dose logs.
- Generate adherence summary.
- Clearly distinguish confirmed, pending and potentially missed doses.
Backend APIs:
POST /api/agent/chat
POST /api/agent/approve
GET /api/patient/:id/summary

Important safety rules:
- Never invent medicine dosage or timings.
- Never prescribe or modify medication.
- Never recommend double dosing.
- Flag potential conflicts for doctor/pharmacist review.
- Never execute a tool action without backend validation.
- Never let the Gemini model write directly to Firestore.
- Verify the authenticated user and permissions on every protected action.
- Require explicit approval for schedule and reminder creation.
- Prevent duplicate execution.
Keep all Gemini API keys on the backend.

Coordinate with Member 4 for Firestore service functions and Member 2 for the AI screen interface.

Deliver a working end-to-end patient care-plan workflow and a caregiver adherence-summary workflow.




Member 6 — Native Android capabilities
Android native owner
Your primary responsibility: Implement the features that make MediSaathi behave like a real Android application.

You own four important capabilities:
1. Notifications.
2. Caregiver biometric authentication.
3. Mobile voice input.
4. Basic offline functionality.
These are the most integration-sensitive features, so you should test them early.
A. Notifications
Use Expo Notifications.

The expected workflow:
1. Patient has an approved medicine schedule.
2. The app schedules local Android notifications.
3. Android shows a notification at the configured time.
4. Patient opens the app or taps an appropriate notification action.
5. Patient confirms the dose.
6. Dose log is updated.
Example:
MediSaathi

8:00 AM
Medicine reminder

It is time for your scheduled medicine.
Taken

Remind me



Precautions:
- Request notification permissions at the right time.
- Do not schedule duplicate reminders.
- Cancel or update old notifications when a schedule changes.
- Test after closing the app.
- Test after restarting the emulator.
- Handle Android notification permission denial gracefully.
- Do not assume notification delivery is guaranteed under all Android battery restrictions.
- Don't use remote push notifications unless required; local reminders are enough for the initial demo.
B. Caregiver biometric authentication
Use:
npx expo install expo-local-authentication


Your task is to provide a reusable service:
authenticateCaregiver()


The service should:
1. Check biometric hardware.
2. Check whether biometrics are enrolled.
3. Display the native Android authentication prompt.
4. Return whether authentication succeeded.
5. Let Member 1/7 control navigation after successful authentication.
Precautions:
- Do not store fingerprints or biometric templates.
- Do not implement fingerprint matching yourself.
- Never treat biometric success as proof of caregiver authorization.
- The caregiver must already be authenticated and linked to the patient.
- Lock the caregiver screen when the app is backgrounded for an agreed period.
- Don't expose patient data in notification previews unnecessarily.
- If biometrics are unavailable, use a secure fallback account-authentication flow or explain that protected access cannot be enabled.
C. Voice input
Use a speech-recognition module that supports Android native speech recognition and works with your Expo development build.

Your UI should provide a microphone button.

Workflow:
User taps microphone
       |
Request microphone permission
       |
Start speech recognition
       |
Convert speech to text
       |
Show recognized text
       |
User confirms or edits
       |
Send text to Gemini backend


Precautions:
- Don't send unconfirmed speech directly into an action-execution workflow.
- Show the recognized text before executing any AI request that changes data.
- Handle microphone permission denial.
- Handle background/no-speech situations.
- Keep a manual text input alternative.
- Test the native module in the actual Android development build.
D. Offline functionality
Use Expo SQLite for a focused local cache.

Cache:
- Patient profile.
- Medicine list.
- Today's schedule.
- Recent dose logs.
When offline:
- Show saved medicine data.
- Allow a dose confirmation to be stored locally.
- Mark the change as pending synchronization.
- Show a clear offline indicator.
When online again:
- Synchronize pending dose records.
- Prevent duplicate log creation.
- Refresh the dashboard.
Do not build a sophisticated distributed synchronization engine in five hours.
E. File ownership
services/
  notificationService.ts
  biometricService.ts
  speechService.ts
  offlineService.ts

hooks/
  useNotifications.ts
  useBiometricAuth.ts
  useSpeechRecognition.ts
  useNetworkStatus.ts


Agree on these names with Member 1 before implementation.
F. Definition of done
- A scheduled local notification appears on Android.
- Caregiver can authenticate with the device's biometric prompt.
- Voice input produces editable text.
- Existing medicine data is accessible offline.
- A dose action can be queued offline and synchronized later.
G. Antigravity prompt for Member 6
You are responsible for Android native capabilities in MediSaathi.

Stack:
React Native, Expo, TypeScript, Expo Notifications, Expo Local Authentication, Android speech recognition and Expo SQLite.

Implement four independent services:
1. notificationService
- Request notification permissions.
- Schedule local medicine reminders.
- Cancel/update existing reminders.
- Prevent duplicate schedules.
2. biometricService
- Check biometric hardware and enrollment.
- Display Android native biometric authentication.
- Return authentication result.
- Never store biometric information.
- Never treat biometric success as caregiver authorization.
3. speechService
- Start and stop speech recognition.
- Return recognized text.
- Handle microphone permission denial and errors.
- Provide manual text fallback.
4. offlineService
- Store patient profile and medicine schedule locally.
- Queue dose confirmations while offline.
- Synchronize pending logs when connectivity returns.
- Avoid duplicate dose records.
Important constraints:
- Do not create a second Expo application.
- Do not independently modify navigation.
- Do not create a separate Firebase initialization.
- Do not expose patient data in notification previews.
- Do not assume Expo Go supports every native module.
- Use a native development build for speech-recognition testing.
- Do not implement a complicated custom alarm engine.
- Coordinate function signatures with other members.
Test native functionality on Android Studio Emulator as early as possible.

Deliver working notification, biometric, voice and offline services with clear function signatures and error handling.




Member 7 — Caregiver interface and quality assurance
Caregiver UI + QA owner
Your primary responsibility: Build the caregiver's experience and continuously test the integrated Android application.

This member has two responsibilities, so their development scope should be kept deliberately small.
A. Context you need to understand
The caregiver is usually a family member who helps an elderly patient follow their prescribed medicine schedule.

They should not be able to modify the patient's prescription or freely access unrelated patient data.

Their role is primarily:
- Monitoring.
- Receiving alerts.
- Viewing medicine information.
- Checking adherence.
- Checking refill status.
- Reviewing AI summaries.
B. Caregiver screens
1. Caregiver profile setup
- Name.
- Contact information.
- Relationship with patient.
2. Link patient
- Enter invitation code.
- Show pending request.
- Show connection status.
3. Caregiver dashboard








aws.amazon.com


Display:
- Patient name.
- Medicine list.
- Today's confirmed doses.
- Unconfirmed doses.
- Potentially missed doses.
- Low-stock medicines.
- Last synchronized time.
- AI summary.
4. Patient details
- Medicine name.
- Prescribed schedule.
- Dose history.
- Stock status.
C. File ownership
app/
  (caregiver)/
    index.tsx
    patient.tsx
    link-patient.tsx

components/
  caregiver/
    PatientCard.tsx
    AdherenceSummary.tsx
    RefillWarning.tsx
    CaregiverMedicineList.tsx


Biometric authentication itself belongs to Member 6. You should integrate the service provided by Member 6, not write another biometric implementation.
D. Your QA responsibility
You should maintain a bug tracker and test the integrated app after each major merge.

Test the following:
Test	Expected result
New patient registration	Profile created
Add medicine	Medicine appears
Mark dose taken	Dose log updated
Patient requests caregiver link	Invitation generated
Caregiver enters invitation	Request validated
Unlinked caregiver tries to access patient	Access denied
Caregiver authenticates	Dashboard opens if authorized
Notification scheduled	Android notification appears
Internet disconnected	Cached medicine data remains visible
Internet restored	Pending changes synchronize
Gemini schedule requested	Draft is shown
AI action not approved	No schedule is saved

E. Important precautions
- Never modify the database schema independently.
- Do not create your own caregiver linking logic.
- Never display information for an unlinked patient.
- Do not mark pending doses as definitely missed.
- Do not calculate adherence using hardcoded values.
- Test with empty data.
- Test on different Android screen sizes if possible.
- Report exact reproduction steps for every bug.
- Avoid fixing other members' code without coordinating.
- Do not leave testing until the final 30 minutes.
F. Definition of done
- Caregiver can create their profile.
- Caregiver can enter a valid patient invitation code.
- Caregiver can see the linked patient's dashboard after authentication.
- Unauthorized access is denied.
- Adherence and refill information are accurate.
- The integrated app has passed the essential Android test cases.
G. Antigravity prompt for Member 7
You are developing the Caregiver UI and handling Android quality assurance for MediSaathi.

Stack:
React Native, Expo, TypeScript, Expo Router and Firestore through shared service functions.

Build:
1. Caregiver profile screen.
2. Patient invitation-code screen.
3. Connection-status screen.
4. Caregiver dashboard.
5. Patient medicine details.
6. Adherence summary.
7. Refill warning display.
8. AI-generated summary display.
Caregiver permissions:
- Can view authorized patient information.
- Can view medicine schedules and dose history.
- Can view refill status.
- Can request an AI adherence summary.
- Cannot independently modify prescriptions.
- Cannot access unlinked patients.
Biometric authentication is provided by Member 6. Integrate the shared biometric service rather than implementing another one.

QA responsibilities:
- Test each integrated feature on Android.
- Test patient and caregiver role navigation.
- Test database integration.
- Test unauthorized access.
- Test notification behaviour.
- Test offline access and synchronization.
- Test AI approval workflow.
- Maintain a list of bugs with reproduction steps.
Do not modify shared interfaces or database schema without Member 1 and Member 4's approval.

Keep caregiver screens simple, readable and elderly-family friendly.




Part 3 — Shared contracts that prevent integration failures
This section is mandatory for Members 1, 2, 3, 4, 5 and 7.
1. Freeze the shared TypeScript interfaces
Create one shared file:
types/
  index.ts


Member 1 and Member 4 should jointly approve it before everyone starts implementing their features.

Use a common contract like this:
export type UserRole =
  | "patient"
  | "caregiver";

export type DoseStatus =
  | "PENDING"
  | "TAKEN"
  | "MISSED"
  | "SKIPPED";

export interface User {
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


Why this matters: If Member 3 changes prescribedTimes into medicineTimings, Member 2's dashboard and Member 5's AI tools may stop working. Changes must be communicated and reviewed.
2. Freeze the service function names
All frontend modules should communicate through these service contracts.
Service	Function	Owner
User	createUserProfile()	Member 4
User	getUserProfile()	Member 4
Medicine	addMedicine()	Member 4
Medicine	getMedicines()	Member 4
Medicine	updateMedicine()	Member 4
Medicine	deleteMedicine()	Member 4
Dose	logDose()	Member 4
Dose	getDoseHistory()	Member 4
Caregiver	createInvitation()	Member 4
Caregiver	approveCaregiver()	Member 4
Caregiver	getLinkedPatient()	Member 4
AI	sendAgentMessage()	Member 5
AI	approveAgentAction()	Member 5
Native	scheduleMedicineReminder()	Member 6
Native	authenticateCaregiver()	Member 6
Native	startSpeechRecognition()	Member 6
Native	saveOfflineDose()	Member 6

The exact parameters and return types should be documented in the service files.

Nobody should independently invent another function name for the same operation.
3. Establish one common Firebase configuration
Member 4 should initialize Firebase once.
services/
  firebase.ts


Other members import the shared Firebase instance or call the shared service functions.

Never initialize Firebase independently inside:
- Patient dashboard.
- Medicine screen.
- Caregiver dashboard.
- AI chat screen.
This can lead to inconsistent configuration and authentication state.
4. Establish the backend URL for everyone
This is an easy integration mistake.

If the Express backend runs on Member 4's laptop, other devices cannot necessarily reach it using localhost.

For example:
- Android Emulator accessing the host machine: http://10.0.2.2:5000
- Physical Android device: use the host laptop's reachable LAN IP, such as http://192.168.1.10:5000, with both devices on the same network.
- Hosted backend: use its HTTPS URL.
Put this in one configuration file:
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL;


Do not hardcode a different API URL in each component.

For a demo, ensure the host firewall allows the backend connection. Never expose the backend publicly without authentication and appropriate access controls.
5. Native module changes require a rebuild
This is especially important for Member 6.

When adding a native module or changing its Expo config plugin:
1. Update the package.
2. Update the Expo app configuration.
3. Rebuild the Android development client.
4. Install the new build.
5. Test on Android Studio.
A JavaScript reload does not install new native code.

Do not wait until the last hour to add speech recognition or biometric packages.

Part 4 — Development checkpoints and integration protocol
The following process should be followed by everyone, not just the team lead.
Checkpoint 1 — First 30 minutes
Foundation freeze
Expected output:
- [ ] Member 1 has created the repository and Expo application.
- [ ] Member 4 has created the Firebase project.
- [ ] Member 1 has published shared types.
- [ ] All seven members have cloned the repository.
- [ ] Everyone has created their own branch.
- [ ] Android application launches successfully.
- [ ] Member 6 has checked native module requirements.
- [ ] Member 7 has installed the Android test build.
Do not begin independent feature development until everyone knows the folder structure and shared interfaces.
Checkpoint 2 — After 90 minutes
Expected output:
Member	Must have completed
1	Navigation and common app shell
2	Patient onboarding and dashboard UI
3	Medicine CRUD UI
4	Firebase configuration and basic services
5	Gemini connection and agent skeleton
6	Biometric and notification proof of concept
7	Caregiver screen skeleton and initial Android testing

At this stage, mock data is acceptable.
Checkpoint 3 — After 150 minutes
Core integration milestone
Expected output:
- Patient profile can be saved.
- Medicine can be added and retrieved.
- Dose can be marked as taken.
- Caregiver can be linked to a patient.
- AI can retrieve real patient medicine data.
- All main screens navigate correctly.
If these aren't working, stop adding new features and fix integration first.
Checkpoint 4 — After 210 minutes
Expected output:
- AI care-plan generation.
- AI approval workflow.
- Caregiver adherence summary.
- Caregiver biometric access.
- Local notification scheduling.
- Voice input proof of concept.
Checkpoint 5 — After 255 minutes
Feature freeze
No new feature development unless something essential is missing.

Only:
- Fix crashes.
- Fix broken navigation.
- Fix database integration.
- Test native capabilities.
- Verify approval and authorization.
- Test offline behaviour.
- Prepare demo data.
Checkpoint 6 — Final 30 minutes
The team lead should only accept critical bug fixes.

Run the full application from a fresh launch, not just from a screen that is already open.

Part 5 — Common mistakes that can break the entire application
Share this table with everyone.
Mistake	What can happen	Prevention
Changing shared interfaces	Other screens stop receiving data	Get Member 1/4 approval
Installing different package versions	Build or dependency conflicts	Agree on package versions
Multiple Firebase initializations	Authentication/data inconsistencies	Use one Firebase service
Hardcoding patient IDs	Wrong patient data displayed	Use authenticated user context
Direct Gemini calls from frontend	API key exposed	Use Express backend
Direct AI database writes	Unapproved actions executed	Approval-gated backend actions
Renaming navigation routes	Broken navigation	Freeze route names
Pushing directly to main	Working app overwritten	Use feature branches
Adding native packages late	Android build failure	Test native modules early
Using localhost incorrectly	App cannot reach backend	Use correct emulator/device address
No empty-state handling	App crashes for new patients	Handle empty data
Multiple reminder scheduling	Duplicate notifications	Track and cancel scheduled IDs
No authorization checks	Caregiver sees unauthorized records	Verify access on backend and Firestore rules
No offline synchronization policy	Duplicate or lost dose logs	Use unique log IDs and pending sync status

Part 6 — The complete end-to-end testing scenario
Member 7 should execute this scenario after integration. All members should be present when the first full test is performed.
MediSaathi end-to-end test
1. Create patient account
   
   Create a patient named Ramesh and complete profile setup.
   Expected: Profile saved
2. Add medicines
   
   Add two demo medicines using verified sample prescription instructions.
   Expected: Medicines visible on dashboard
3. Generate an AI plan
   
   Ask the AI to organize the existing medicine timings.
   Expected: Draft with reasons and warnings
4. Approve the plan
   
   Approve the proposed reminder configuration.
   Expected: Approved plan saved and reminders scheduled
5. Test notification
   
   Trigger a near-future test reminder.
   Expected: Android notification appears
6. Mark dose as taken
   
   Confirm the medicine.
   Expected: Firestore dose log updates
7. Link caregiver
   
   Create an invitation and connect a caregiver account.
   Expected: Approved patient-caregiver link
8. Biometric authentication
   
   Open caregiver dashboard and authenticate.
   Expected: Authorized caregiver dashboard unlocks
9. Check adherence
   
   View the patient's medicine activity.
   Expected: Correct taken and unconfirmed status
10. Test offline mode
    
    Disconnect internet, view cached medicine information and record a test dose.
    Expected: Pending local record, then successful synchronization

Part 7 — Team communication rules
Because everyone is working on their own device, communication needs to be structured.

I recommend creating one WhatsApp/Discord group and using these exact message formats.

When starting work:
MEMBER: 3
MODULE: Medicine Management
BRANCH: feature/medicine
WORKING ON:
- Add medicine form
- Medicine list
- Dose tracking


When a module is ready:
MODULE: Medicine Management
STATUS: READY FOR INTEGRATION

FILES:
- MedicineForm.tsx
- MedicineCard.tsx
- medicineService.ts

DEPENDENCIES:
- Shared Medicine interface

TESTED:
- Add medicine
- Edit medicine
- Mark dose taken

PENDING:
- Live Firestore integration


When reporting a bug:
BUG ID: 004
MODULE: Caregiver Dashboard

PROBLEM:
Dashboard crashes when patient has no medicines.

EXPECTED:
Display empty state.

ACTUAL:
Application crashes.

STEPS TO REPRODUCE:
1. Create new patient.
2. Link caregiver.
3. Open caregiver dashboard.


This avoids messages such as "my code is done" without explaining what is actually working.

Part 8 — Final team agreement
I strongly recommend that Member 1 shares these rules as a pinned message.
MediSaathi development agreement
Team checklist
0/10 agreed
[ ] We will use one shared GitHub repository.
[ ] We will work only on our assigned feature branches.
[ ] We will not change shared interfaces without approval.
[ ] We will not create duplicate Firebase or API services.
[ ] We will use the same package versions and project configuration.
[ ] We will not commit API keys, credentials or private data.
[ ] We will test our modules before submitting them.
[ ] We will communicate breaking changes immediately.
[ ] We will keep the main branch runnable.
[ ] We will freeze new features before the final 45 minutes.
 Copy team agreement
My three most important recommendations as your integration strategy
1. Member 1 and Member 4 must act as the technical gatekeepers. Nobody changes the shared data model, Firebase configuration or navigation structure without their approval.

2. Member 6 must test native features immediately. Biometric authentication, notifications and speech recognition are not ordinary React components. They can require native Android configuration and rebuilds.

3. Member 7 must test continuously, not just at the end. A feature is not complete simply because it works on the developer's laptop. It must work in the integrated Android application.

One more thing: because MediSaathi handles medication-related information, use synthetic demo patients and sample records, never real patient medical records during hackathon testing.

The principle I want all seven members to follow is: build your feature independently, but build it according to the shared system's contract. The goal is not seven completed modules; the goal is one stable, working Android application.

If you want, I can:
- Create seven copy-ready handoff prompts
- Make a dependency-aware build order
- Draft integration checklists and bug templates