# QA Bug Log

> **Module:** Member 7 — Caregiver UI / QA  
> **Source:** `.github/ISSUE_TEMPLATE/bug.md` & `ANTIGRAVITY_TEAM_RULES.md` (Section 4, 9, 12)  
> **Reference Document:** [M7.md](./M7.md)

This document tracks bugs discovered during continuous QA and smoke testing. All entries directly align with the project's GitHub Bug Issue Template (`.github/ISSUE_TEMPLATE/bug.md`).

---

## How to Report and Track Bugs

1. **Bug Reporting Workflow:**
   - Member 7 runs continuous testing on Android Studio Emulator, physical Android device, and web preview.
   - When a defect or regression is identified, create a new bug entry following `.github/ISSUE_TEMPLATE/bug.md`.
   - Never directly modify another member's application code to fix a bug. Report the bug here with exact reproduction steps and notify the owning member.
   - The owning member fixes the issue on their feature branch, runs checks, and submits a pull request.
   - Once merged by Member 1, Member 7 re-verifies the fix on the integrated build.

2. **Template Field Mapping:**
   - **Bug ID:** Unique identifier formatted as `BUG-###` (e.g., `BUG-001`), corresponding to `BUG ID:` and `title: 'BUG-000: '`.
   - **Title:** Concise description of the defect, corresponding to `PROBLEM:`.
   - **Environment:** Build and device details, corresponding to `BUILD / DEVICE:` (e.g., `EAS dev build of 28 Nov, Pixel 7 emulator Android 15`, `Web on Chrome`).
   - **Steps to Reproduce:** Numbered, deterministic reproduction steps corresponding to `STEPS TO REPRODUCE:`. Each set of steps must include:
     - The existing caregiver-link status at the start of the test (PENDING / APPROVED / REVOKED / none).
     - Whether the invitation code being tested has been previously redeemed in this session (invitation codes are single-use per app reload; reloading the app resets mock state).
     - Relevant initial application state (e.g., logged in as caregiver, mock data state, reload status).
   - **Expected Result:** Intended application behavior per requirements, corresponding to `EXPECTED:`.
   - **Actual Result:** Observed erroneous behavior or crash details, corresponding to `ACTUAL:`.
   - **Assigned Member:** Owning module and member responsible for fixing the bug, corresponding to `MODULE / OWNER:` (e.g., `Caregiver Dashboard / Member 7`, `Medicine CRUD / Member 3`).

3. **Template Support Note (Severity & Status):**
   - The GitHub issue template (`.github/ISSUE_TEMPLATE/bug.md`) does not define fields for **Severity** or **Status**.
   - Per project instructions, only fields supported by the template are included as tracking columns in the primary table below.
   - Status tracking is managed via GitHub issue lifecycle / labels and the task board states defined in `ANTIGRAVITY_TEAM_RULES.md` Section 12 (`NOT STARTED`, `IN PROGRESS`, `READY FOR INTEGRATION`, `INTEGRATED`, `TESTED`, `BLOCKED`).

---

## Bug Tracking Table

| Bug ID | Title | Environment | Steps to Reproduce | Expected Result | Actual Result | Assigned Member |
|---|---|---|---|---|---|---|
| | | | | | | |

*(Entries are left empty initially for the team to record bugs during test cycles)*
