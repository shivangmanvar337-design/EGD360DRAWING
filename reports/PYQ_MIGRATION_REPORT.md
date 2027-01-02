# EGD PYQ SOLUTION — Migration Report

## 1. Official Subject Code Verification
- Verified directly against the attached official GTU syllabus PDF (`BE01000061-o8pnee.pdf`, pages 1–3, w.e.f. 2024-25): the official subject code for Engineering Graphics & Design is **`BE01000061`**.
- The requested string `BE01R00061` is NOT printed on the official syllabus PDF; it is preserved strictly in `altCodes` / `legacyAltCodes` for backward compatibility rather than silently substituting one code for the other.

## 2. Legacy Backup & Non-Destructive Handling
- Full legacy backup saved to `backups/egd_pyq_legacy_backup_94.json` (94 records).
- Zero Firestore documents, RTDB nodes, PDFs, answers, diagrams, student progress, or favourites were deleted.
- Student-facing duplicate PYQ listings were removed from:
  - `PYQ Bank (...)` pill in `renderEgdSubjectPage()` (replaced with `📂 PYQ SOLUTION (96)` folder shortcut)
  - `PYQs (N)` tab and `chPyqs` cards inside `renderEgdChapterContent()` (replaced with compact redirect banner to `PYQ SOLUTION`)
- `Sheet Questions`, `Assignment Questions`, `Theory & Notes`, and `Files / Videos` inside EGD chapters remain untouched.
- Other subjects (`PPS`, `PHYSICS`, `IPDC`, `BEE`, `MATHS`) remain untouched.

## 3. Reconciliation: 94 Legacy Records vs 96 Official PDF PYQs
- All **96/96** PDF entries match a `legacyQuestionId` in `GTU_PYQ_BANK_2018_2026` and inherit complete legacy written answers (`steps` + `result`).
- **Repeated legacy IDs across multiple exam papers (explaining +4 rows):**
  - `PYQ-CH3-Q001` → 2 PDF entries: BE01000061-CH3-Q32-WINTER-2025-Q2A (Winter 2025 Q.2 (a)); BE01000061-CH3-Q36-SUMMER-2026-Q2A (Summer 2026 Q.2 (a))
  - `PYQ-CH5-Q001` → 2 PDF entries: BE01000061-CH5-Q67-WINTER-2025-Q4A (Winter 2025 Q.4 (a)); BE01000061-CH5-Q71-SUMMER-2026-Q4A (Summer 2026 Q.4 (a))
  - `PYQ-CH6-Q004` → 3 PDF entries: BE01000061-CH6-Q81-SUMMER-2025-Q5BOR (Summer 2025 Q.5 (b) OR); BE01000061-CH6-Q84-WINTER-2025-Q4BOR (Winter 2025 Q.4 (b) OR); BE01000061-CH6-Q90-SUMMER-2026-Q5AOR (Summer 2026 Q.5 (a) OR)
- **Legacy records not mapped into the 96-question PDF (preserved safely in backup & legacy bank, not deleted):**
  - `PYQ-CH3-Q015 (CH 3, Winter 2024 Q.4(c) — OR)`
  - `PYQ-CH4-Q004 (CH 4, Summer 2026 Q.3(a) — OR)`
- Math check: `94 + 4 (repeated occurrences) - 2 (unmapped legacy records) = 96`.

## 4. Repeated Drawing Generator Note
- `SHEET_CH3_Q001` serves 2 distinct exam paper entries with separate `questionId` and `diagramId`: BE01000061-CH3-Q32-WINTER-2025-Q2A, BE01000061-CH3-Q36-SUMMER-2026-Q2A (same GTU point-projection question repeated in Winter 2025 & Summer 2026).

## 5. Firebase Live Migration Status (Honest Limit)
- **Not executed live from this VM:** The VM does not have Firebase Admin OAuth credentials (`GOOGLE_OAUTH_ACCESS_TOKEN`).
- Idempotent Cloud Shell script provided and dry-run verified: `scripts/migrate-egd-pyq-solution-firestore.mjs` (`--dry-run` default, `--apply`, `--rollback <backup.json>`).
- Deterministic IDs: `egd_pyq_solution_root`, `egd_pyq_sol_ch1`..`ch7`, 25 non-empty `egd_pyq_sol_ch{c}_{session_slug}` folders, and 96 `egd_pyq_solution_items` docs.

## 6. Bug Fixed in Supplied `egd_pyq_step_engine_v521.js`
- Line 241 (original line 240) passed swapped arguments `makeOperation(x.el, srcStage, phase, q, x.op, x.title)` instead of `makeOperation(x.el, srcStage, phase, x.op, q, x.title)`. Fixed across `website/`, `android/`, and `android-developer/` assets so every one of the 3,839 atomic ops carries its correct `operationType` string.
- Preserved newer repository `website/egd_pyq_diagrams_v414.js` (`SHEET_CH3_Q015` wall-face fix) and `website/egd_interactive_sheet_v408.js` (`v4.2.3`) instead of downgrading to older ZIP copies.
