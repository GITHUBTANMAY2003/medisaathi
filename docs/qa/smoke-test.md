# QA Smoke-Test Checklist

> **Module:** Member 7 — Caregiver UI / QA  
> **Source:** `ANTIGRAVITY_TEAM_RULES.md` (Section 13 — Definition of done and final QA)  
> **Reference Document:** [M7.md](./M7.md)

This checklist tracks the end-to-end verification of MediSaathi across target environments prior to the final demonstration.

---

## How to Record Test Results

1. **Environment Columns:**
   - **Web:** Verified in browser via `npm run export:web` or local web server on Chrome. Primarily applies to Caregiver dashboard, patient linking, and web history flows. Mark `N/A` for mobile/native-only capabilities.
   - **Emulator:** Verified on Android Studio Emulator (e.g. Pixel 7, Android 15, backend host `10.0.2.2`).
   - **Phone:** Verified on a physical Android device running development client / EAS build over LAN or tunnel.

2. **Supported Status Values for Web, Emulator, and Phone:**
   - **Pass:** The test case met all expected behaviors with no errors or unhandled exceptions.
   - **Fail:** The test case failed to produce expected results, encountered an error, or crashed.
   - **N/A (Not Applicable):** The feature is not supported or designed for that environment (e.g., native biometric hardware or notification permissions on web).

3. **Overall Result Column:**
   - Kept **empty** initially.
   - Once all relevant environments are evaluated, record **PASS** (all applicable targets passed) or **FAIL** (one or more targets failed).

4. **Bug ID Column:**
   - Kept **empty** initially.
   - If a test fails in any environment, file a corresponding bug in [bug-log.md](./bug-log.md) using the GitHub issue format (`.github/ISSUE_TEMPLATE/bug.md`) and link its ID here (e.g., `BUG-001`).

---

## End-to-End Demo Checklist

| Test | Web | Emulator | Phone | Result | Bug ID |
|---|---|---|---|---|---|
| Patient can sign up / log in and open the patient dashboard. | | | | | |
| Patient can add at least two synthetic medicines using supplied demo prescription details. | | | | | |
| Medicines appear in today's schedule. | | | | | |
| Patient can mark a dose as taken and see the updated log. | | | | | |
| Reminder permission and at least one scheduled reminder are demonstrated on Android. | N/A | | | | |
| AI can read the authorized medicine list and draft a simple schedule/precautions response. | | | | | |
| AI explains uncertainty and flags professional-confirmation items. | | | | | |
| No AI write action happens before explicit approval. | | | | | |
| Patient can create an invitation and approve a caregiver link. | | | | | |
| Caregiver can sign in and see only the linked patient (browser/emulator/phone). | | | | | |
| Biometric unlock is demonstrated on a supported Android device or emulator; fallback is clear. | N/A | | | | |
| Approved invitation (RAM123) returns existing approved link; caregiver dashboard shows patient immediately. | | | | | |
| Pending invitation (LAK456) creates a pending link; "Waiting for the patient to approve" message is shown. | | | | | |
| Invalid or expired invitation code shows a clear error message. | | | | | |
| Error message after a failed submission is clearly visible to the user. | | | | | |
| After a failed submission the user can correct the code and retry successfully. | | | | | |
| Caregiver can view dose history/adherence and refill information. | | | | | |
| Voice input works on the target Android build, or a clearly labeled manual-text fallback is ready. | N/A | | | | |
| Offline behavior is demonstrated only if the queue/sync path has been tested. | N/A | | | | |
| Open patient History in a web browser (via `/web/history` route). | | N/A | N/A | | |
| Open patient History in Android WebView (from patient History screen). | N/A | | | | |
| A known synthetic dose record renders correctly in Web History (medicine name, status, scheduled time visible). | | | | | |
| App has no exposed secrets, unauthorized data access, or unhandled critical crash. | | | | | |
| Final demo build launches reliably and demo data is reset. | | | | | |
