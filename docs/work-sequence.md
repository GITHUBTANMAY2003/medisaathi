> **Note:** our Expo Router root is `src/app/`. Wherever this says `app/`, use `src/app/`.

MediSaathi — Exact 7-member work sequence to avoid conflicts
My recommendation is not to let all seven members start coding simultaneously.

You should follow a dependency-based workflow: some members establish the foundation first, while others start parallel work using agreed interfaces and mock data.

The key is to decide who creates what, who waits for whom, and when each module gets integrated.

For your team, I would use this sequence:
Development dependency flow
Member 1 + Member 4

Project setup + shared contracts + Firebase foundation


Member 2
Patient onboarding and dashboard

Member 3
Medicine management and dose tracking

Member 5
AI agent and backend integration

Member 6
Native Android features

Member 7
Caregiver interface + continuous Android testing



Member 1 integrates everything

Member 7 verifies the complete Android application


1. Who should start first?
There are two people who must start the foundation work immediately.
First: Member 1 — Project setup
Starts immediately
Member 1 should be the first person to create the project.

First 10–15 minutes:
1. Create the Expo project.
2. Create the GitHub repository.
3. Configure TypeScript and Expo Router.
4. Create the folder structure.
5. Create the main branch.
6. Push the initial working application.
7. Invite all six members to the repository.
Important: Member 1 should not start building the patient dashboard or medicine screens yet.

The first task is to establish a working foundation that everyone can clone.
At the same time: Member 4 — Database and shared contracts
Starts immediately
Member 4 should begin setting up Firebase.

First 15–20 minutes:
1. Create the Firebase project.
2. Enable Authentication.
3. Create Firestore.
4. Decide the collections.
5. Define the shared TypeScript interfaces with Member 1.
6. Publish the Firebase configuration and service function signatures.
Member 4 should not wait for the frontend to be completed.

Why these two start first: Every other member depends on the project structure and the common data contract.

2. Exact sequence for each member
Member 1 — Team lead and integration
Starts first
Work sequence
1. 0–20 minutes: Foundation
   
   Create Expo project, GitHub repository, folder structure and navigation shell.
2. 20–40 minutes: Shared integration
   
   Finalize routes, shared types and service names with Members 2, 3 and 4.
3. 40–90 minutes: Integration support
   
   Review branches, check imports and resolve shared dependency problems.
4. 90–210 minutes: Progressive integration
   
   Integrate patient, medicine, caregiver and AI modules as soon as they are ready.
5. 210–300 minutes: Stabilization
   
   Control feature freeze, fix integration problems and produce the final Android build.

Your rule: Don't become another feature developer. Your primary job is to keep the application running.
Member 4 — Firebase and backend
Starts alongside Member 1
Work sequence
1. 0–30 minutes
   
   Firebase project, authentication, Firestore collections and shared interfaces.
2. 30–60 minutes
   
   Implement medicine CRUD and user profile services.
3. 60–90 minutes
   
   Implement dose-log services and publish them for Members 2 and 3.
4. 90–150 minutes
   
   Implement caregiver invitation, patient approval and role-based access.
5. 150–210 minutes
   
   Integrate with Member 5's AI backend and verify permissions.
6. 210–300 minutes
   
   Fix database integration, security rules and data synchronization issues.

Dependency: Member 4 must publish the data structures and function signatures by minute 30. The implementation can continue afterward.
Member 2 — Patient onboarding and dashboard
Starts after initial structure
Work sequence
1. 0–30 minutes
   
   Discuss screen structure and data requirements with Members 1 and 4. Don't create a separate project.
2. 30–75 minutes
   
   Build welcome, role selection, patient profile and preferences.
3. 75–120 minutes
   
   Build patient dashboard using mock medicine data.
4. 120–150 minutes
   
   Connect dashboard to Member 4's services and Member 3's dose data.
5. 150–210 minutes
   
   Integrate medicine navigation, AI assistant entry and reminders display.
6. 210–300 minutes
   
   Test patient onboarding and complete patient journey.

Dependency: Member 1 provides navigation routes; Member 4 provides user and medicine service contracts.
Member 3 — Medicine management and dose tracking
Starts after data contract
Work sequence
1. 0–30 minutes
   
   Review the Medicine and DoseLog interfaces with Member 4.
2. 30–90 minutes
   
   Build medicine list, add medicine form and edit form.
3. 90–120 minutes
   
   Build dose logging and history components using mock services if necessary.
4. 120–150 minutes
   
   Connect the actual Firestore services from Member 4.
5. 150–210 minutes
   
   Connect dose status with Member 2's dashboard and stock data with Member 7's caregiver view.
6. 210–300 minutes
   
   Test medicine creation, editing, dose logging and adherence calculations.

Dependency: Member 4's shared interfaces must be stable. Member 2 must use your dose status and medicine data rather than independently calculating them.
Member 5 — Agentic AI
Starts after data contracts, in parallel with UI
Work sequence
1. 0–30 minutes
   
   Agree with Members 1 and 4 on backend folder structure, request formats and authentication.
2. 30–75 minutes
   
   Connect Gemini API and implement the basic Express agent endpoint.
3. 75–120 minutes
   
   Implement medicine retrieval and care-plan generation tools using a temporary mock service.
4. 120–150 minutes
   
   Connect the actual medicine retrieval function from Member 4.
5. 150–210 minutes
   
   Implement approval, validation, reminder action and caregiver summary.
6. 210–300 minutes
   
   Test patient AI workflow and caregiver summary with real seeded data.

Dependency: Member 4 provides verified patient data access. Member 2 provides the AI entry point and Member 1 helps integrate the AI route.

Do not wait for Member 2's final UI before implementing the backend. Return structured JSON so the UI can be built independently.
Member 6 — Android native features
Starts native testing immediately
Work sequence
1. 0–30 minutes
   
   Review the Expo version, install native dependencies and check Android development build requirements.
2. 30–75 minutes
   
   Prove that biometric authentication and local notifications work on Android.
3. 75–120 minutes
   
   Build reusable notification and biometric services.
4. 120–165 minutes
   
   Implement voice input and test recognized text.
5. 165–210 minutes
   
   Implement basic SQLite medicine cache and offline dose queue.
6. 210–300 minutes
   
   Integrate services with Members 2, 3 and 7, then test on Android.

Important: Member 6 is the exception to the normal sequence. Native module compatibility must be tested from the beginning, not at the end.
Member 7 — Caregiver UI and QA
Starts in parallel with patient UI
Work sequence
1. 0–30 minutes
   
   Set up Android Studio and run Member 1's initial application. Prepare the test checklist.
2. 30–90 minutes
   
   Build caregiver profile, invitation-code entry and dashboard UI using mock data.
3. 90–150 minutes
   
   Connect patient linking and real caregiver data from Member 4.
4. 150–180 minutes
   
   Integrate Member 6's biometric authentication service.
5. 180–210 minutes
   
   Integrate adherence, refill and AI summary components.
6. 210–300 minutes
   
   Test the complete application, report bugs and verify fixes.

Dependency: Member 4 provides patient linking; Member 6 provides biometric authentication; Member 3 provides dose status.

3. The most important part: How members should hand over work
This is where most conflicts happen.

Don't let members simply say, "My feature is completed." Require them to follow a specific handover process.
Example: Member 3 needs to connect medicine data to Member 4's Firebase
Step 1 — Member 4 publishes the contract
addMedicine(data)
getMedicines(userId)
updateMedicine(id, data)




Step 2 — Member 3 develops against the contract

Initially uses mock data but preserves the same function names and return types.


Step 3 — Member 4 completes the real service

The mock implementation is replaced with the actual Firestore implementation.


Step 4 — Member 1 integrates and Member 7 tests

Medicine creation and retrieval are verified in the Android application.


This same approach should be followed for every module.
4. GitHub integration protocol
I recommend having only Member 1 merge pull requests into main.

The process should be:
Member creates feature branch
          |
          v
Develops assigned module
          |
          v
Tests module locally
          |
          v
Commits and pushes changes
          |
          v
Creates Pull Request
          |
          v
Member 1 reviews changes
          |
          v
Merge into main
          |
          v
Member 7 tests integrated app
          |
          v
Report and fix any regression


Important Git rule
Before merging, Member 1 should check whether the feature branch is based on the latest main.

For each member:
git checkout main
git pull origin main

git checkout feature/medicine
git merge main


Resolve conflicts on the feature branch, test, then push it.

After Member 1 merges a feature:
git checkout main
git pull origin main


Other members should update their branches before continuing.

Do not have two people simultaneously change package.json, app.json, tsconfig.json, types/index.ts or the same navigation file. These should have designated owners.

5. Your exact first 60 minutes — minute-by-minute
This is the sequence I would actually follow on hackathon day.
Time	Member 1	Member 4	Members 2 & 3	Member 5	Member 6	Member 7
0–10	Create Expo project	Create Firebase project	Review feature scope	Prepare Gemini setup	Check Android SDK	Start Android Studio
10–20	Push repository	Define collections	Review shared types	Define agent tools	Check native dependencies	Run initial app
20–30	Publish folder/routes	Publish data contracts	Prepare components	Prepare backend skeleton	Test biometric/notification packages	Prepare QA checklist
30–45	Verify branches	Implement Firebase services	Start UI development	Connect Gemini	Implement native proof of concept	Build caregiver UI
45–60	Review integration	Test services	Continue UI	Implement mock tool calls	Test Android modules	Test latest build

At minute 60, hold a short team meeting. Every member must explain what is working, what is blocked and which dependencies they need.

6. The integration milestones you should enforce
Do not wait until the final hour to combine the application.
Five-hour milestone tracker
1. 30 min
   Foundation ready
   
   Everyone has the same repository, shared types and folder structure. Android build launches.
2. 90 min
   UI and services ready
   
   Patient screens, medicine forms, caregiver screens and backend skeleton exist. Native modules have been tested.
3. 150 min
   First complete data flow
   
   Patient adds medicine → Firestore saves it → Dashboard displays it → Dose can be logged.
4. 210 min
   AI and caregiver flow integrated
   
   AI proposes a schedule → User approves → Reminder is created. Caregiver can access linked patient data using biometrics.
5. 255 min
   Feature freeze
   
   Only bug fixes and integration. Test voice, notifications and offline functionality.
6. 300 min
   Demo-ready Android app
   
   Full patient and caregiver flows tested from a fresh launch.

7. Three rules I would make non-negotiable
Rule A — One person owns one file.

For shared files, establish a single owner. For example, only Member 1 changes navigation and only Member 4 changes Firebase initialization.

Rule B — No feature is considered complete until integrated.

A screen working with mock data on someone's laptop is not a completed feature. It must work with the shared application and the actual service contract.

Rule C — Keep main runnable at all times.

Never merge untested code just because the deadline is approaching. Keep a known-good commit that can be restored if an integration breaks.

My final recommendation
The best working arrangement for your team is:
- Member 1 and Member 4 start first and establish the foundation.
- Members 2, 3, 5, 6 and 7 start parallel development as soon as the shared contracts are published.
- Member 1 integrates every 30–45 minutes.
- Member 7 tests every integrated build.
- All seven members stop feature development at minute 255.
One final suggestion: create a shared Google Sheet or GitHub Project board with four columns: Not Started, In Progress, Ready for Integration, and Integrated & Tested. Each member should update their task status. This will make it immediately clear who is blocking whom.

Your objective is to have the first integrated patient-to-database flow working by minute 150. Once that works, the rest of the team can build on a stable application instead of trying to assemble seven separate projects at the last minute.

If you want, I can:
- Create the shared task board
- Draft the team kickoff message
- Build the first-hour execution checklist