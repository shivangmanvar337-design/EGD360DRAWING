# GTU STUDY SEM 1 — EGD `PYQ SOLUTION` Restructure Patch (`BE01000061`)

## 1. Summary of Changes
- Reorganizes **only** the EGD PYQ section into **`GTU STUDY SEM 1 → ENGINEERING GRAPHICS & DESIGN → CHAPTER-WISE → PYQ SOLUTION`** with **exact 7 chapter subfolders** and **25 non-empty exam session folders** (`96` total official PYQs: `71` drawing, `25` theory).
- Removes duplicate student-facing EGD PYQ listings (`PYQ Bank` pill in `renderEgdSubjectPage()` and `PYQs (N)` tab / `chPyqs` inside `renderEgdChapterContent()`), replacing them with clean navigation into `PYQ SOLUTION`.
- Preserves **100%** of legacy PYQ records (`backups/egd_pyq_legacy_backup_94.json`), written answers (merged via `legacyQuestionId`), EGD `Sheet Questions` / `Assignment Questions` / `Theory & Notes`, all other subjects (`PPS`, `PHYSICS`, `IPDC`, `BEE`, `MATHS`), package IDs (`com.egd.app`, `com.egd360.app`), version numbers (`4.8.4`), Firebase config, and Pro policy gates.
- Official GTU syllabus code verified as **`BE01000061`** (`BE01000061-o8pnee.pdf`, w.e.f. 2024-25). `BE01R00061` is kept only as a legacy alias in `altCodes` / `legacyAltCodes`.
- Fixes a swapped-argument bug in `egd_pyq_step_engine_v521.js` (`makeOperation(x.el, srcStage, phase, x.op, q, x.title)`).
- Keeps newer repo `egd_pyq_diagrams_v414.js` (`SHEET_CH3_Q015` wall-face fix) and `egd_interactive_sheet_v408.js` (`v4.2.3`).

## 2. Files Included in Patch
- `website/BE01000061_pyq_question_bank_v520.js` (+ 3-way copies in `android/` & `android-developer/` assets)
- `website/egd_pyq_step_engine_v521.js` (+ 3-way copies in `android/` & `android-developer/` assets)
- `website/pyq/BE01000061_Professional_Chapter_Wise_PYQ.pdf` (+ 3-way copies in `android/` & `android-developer/` assets)
- `website/gtu_subjects_hub_v480.js` (+ 3-way copies in `android/` & `android-developer/` assets)
- `website/index.html`, `website/404.html`, `android/app/src/main/assets/index.html`, `android-developer/app/src/main/assets/index.html`
- `scripts/migrate-egd-pyq-solution-firestore.mjs`
- `backups/egd_pyq_legacy_backup_94.json`
- `reports/PYQ_96_QUESTION_MAPPING.csv`
- `reports/PYQ_7_CHAPTER_INVENTORY.json` & `.md`
- `reports/PYQ_MIGRATION_REPORT.md`
- `reports/PYQ_ANSWER_VERIFICATION_REPORT.md`

## 3. Website & Android Installation
1. Extract the patch ZIP into the root of `EGD360DRAWING`.
2. Verify 3-way parity and syntax:
   ```bash
   node --check website/gtu_subjects_hub_v480.js
   node --check website/egd_pyq_step_engine_v521.js
   node scripts/validate-website.mjs
   node scripts/validate-android.mjs
   node scripts/validate-android-developer.mjs
   ```
3. Commit and push to `main` to trigger automatic Website deploy (`egd360drawing.web.app`) and Android APK workflows (no version bumps required).

## 4. Optional Live Firebase Metadata Migration (Run in Google Cloud Shell)
This script is **idempotent**, **additive only** (never deletes legacy docs, PDFs, answers, or student progress), and uses deterministic IDs (`egd_pyq_solution_root`, `egd_pyq_sol_ch1..ch7`, 25 `egd_pyq_sol_ch{c}_{session_slug}`, and 96 `egd_pyq_solution_items`).

```bash
# 1. Dry-run preview (writes nothing)
node scripts/migrate-egd-pyq-solution-firestore.mjs --dry-run

# 2. Apply live in Google Cloud Shell (automatically saves pre-migration backup in /tmp)
export GOOGLE_OAUTH_ACCESS_TOKEN="$(gcloud auth print-access-token)"
node scripts/migrate-egd-pyq-solution-firestore.mjs --apply
```

## 5. Rollback Instructions
- **Firebase Rollback** (using the backup JSON path printed by `--apply`):
  ```bash
  export GOOGLE_OAUTH_ACCESS_TOKEN="$(gcloud auth print-access-token)"
  node scripts/migrate-egd-pyq-solution-firestore.mjs --rollback /tmp/egd_pyq_sol_backup_<TIMESTAMP>.json
  ```
- **Code Rollback**:
  ```bash
  git revert <COMMIT_SHA>
  git push origin main
  ```
- All original 94 legacy PYQ records remain safely preserved in `backups/egd_pyq_legacy_backup_94.json` and inside `window.GTU_PYQ_BANK_2018_2026`.
