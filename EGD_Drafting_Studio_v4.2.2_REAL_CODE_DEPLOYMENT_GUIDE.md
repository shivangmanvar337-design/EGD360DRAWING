# EGD Drafting Studio v4.2.2 — Deployment Guide

## Included

- Android source with the single PLUS controller and Android-only QUESTIONS folder module.
- Website source using the same PLUS controller, without the Android-only QUESTIONS module.
- Existing Cloudflare Worker source, Firebase rules/configuration and test files.
- `EGD_Drafting_Studio_v4.2.2_REAL_CODE_UPDATE_REPORT.md`.

## Safe deployment order

1. Keep a backup of the current Android assets, Website Hosting files, Worker source and Firebase rules.
2. Deploy the updated Cloudflare Worker only if its source/configuration changed independently; the PLUS UI patch itself does not require a Worker schema migration.
3. Deploy `website/` with the existing Firebase project/site using the existing deployment workflow. Do not create a new Firebase project.
4. Build Android from `android/` using the original signing keystore. Confirm `applicationId=com.egd.app`, `versionName=4.2.2`, `versionCode=416` before distributing.
5. Test with the authorized Developer account and at least one Student account on a physical Android device and a mobile browser.

## Manual acceptance checklist

### Developer

- Chapters and Chapter Detail show one header PLUS only.
- Sheet, Assignment, PYQ, Theory and QUESTIONS content screens show one header PLUS only.
- Each managed custom-folder card has one PLUS and one three-dot menu.
- Folder PLUS opens the category picker; choosing a category opens the content form with that folder's chapter and folder ID preselected.
- PLUS does not navigate to the Developer Dashboard.

### Student

- No PLUS is visible on the supported screens.
- No three-dot folder-management menu is visible.
- Published/unlocked folder visibility and existing access restrictions remain enforced.

### Android-only QUESTIONS view

- Every Chapter 1–7 Sheet and Assignment question is shown in one QUESTIONS folder.
- All / Sheet / Assignment filters and search work.
- Existing solution, step-by-step and drawing actions still open for original bundled questions.
- Website continues showing separate Sheet Questions and Assignment Questions folders.

## Important

The source update does not itself deploy the Website or produce a signed APK. Do not distribute an unsigned or differently signed APK. Perform the physical-device acceptance checklist before calling the update production-ready.
