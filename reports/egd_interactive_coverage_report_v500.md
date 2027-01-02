# EGD Interactive Sheet Patch v5.2.0 + Share-Pack QA Fixes

- **Router:** `egd_parametric_step_router_v500.js` (`v5.2.0`, fail-closed exact routing)
- **Viewer:** `egd_interactive_sheet_v408.js` (`v4.2.3`, First/Prev/Next/Last/Play/Pause/Restart/Zoom/Pan/Reset + Progress Bar + 2H/H/Dashed/Axis + EN/GU)
- **Teacher-QA Corrections Merged:**
  - `CH1-Q5`: Primary follows scan statement `9 km²` (`R.F. = 1/25,000`, `L.O.S. = 40 cm / 400 mm`); alternate printed working (`36 km²` → `1/50,000`, `20 cm`) noted; flagged `VALIDATION_PENDING`.
  - `CH2-Q3`: Clarified `V (75 mm)` is true curve vertex and `O (150 mm)` is auxiliary tangent-intersection point.
  - `CH2-Q7`: Clarified `R+r = 120 mm` is centre-locus radius (120° arc length = `251.33 mm`).
  - `CH5-Q2`: Stated conventional assumption (cutting plane perpendicular to VP); flagged `VALIDATION_PENDING`.
  - `CH7-Q3`: Flagged `VALIDATION_PENDING` for visual figure check alongside `CH7-Q4` and `CH6-Q1..Q5`.
- **Unchanged Versions & Packages:** Student `com.egd.app v4.8.4 (444)`, Developer `com.egd360.app v4.8.4 (448)`

## Coverage Summary (Honest — Zero False 100% Claim)
- Unique Generators: **123/123** (`45` `v400` + `72` `PYQ` + `6` `BC-P1/P2, SH1-Q1..Q4`)
- Atomic Single-Stroke Steps: **6,813** (`0` bad schema, `0` non-finite coords, `0` duplicates)
- Status: **113 PASSED** | **10 VALIDATION_PENDING** | **0 FAILED**
- Non-drawing: **22** theory PYQs + **233** Maths 1 MCQs (`NOT_APPLICABLE`)
- Live Cloud Firestore: **Auth-gated (`HTTP 401/404`)** — run signed-in **Audit Sheets** button inside EGD Admin toolbar.

## `VALIDATION_PENDING` Models (10)
- `CH1-Q5` (60 steps): CH1-Q5 has a source statement conflict (9 km² -> R.F. 1/25,000, L.O.S. 40 cm vs printed working 36 km² -> R.F. 1/50,000, L.O.S. 20 cm). Primary model follows the 9 km² statement; confirm with faculty.
- `CH5-Q2` (72 steps): CH5-Q2 assumes cutting plane perpendicular to VP (trace not stated in scan).
- `CH6-Q1` (53 steps): Source object figure for CH6-Q1 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH6-Q2` (28 steps): Source object figure for CH6-Q2 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH6-Q3` (34 steps): Source object figure for CH6-Q3 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH6-Q4` (63 steps): Source object figure for CH6-Q4 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH6-Q5` (33 steps): Source object figure for CH6-Q5 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH7-Q3` (51 steps): Outer 60×60×60 mm envelope for CH7-Q3 matches specification; internal step/ramp details remain illustrative pending verification against original Fig. 8.2.
- `CH7-Q4` (26 steps): Outer 60×60×60 mm envelope for CH7-Q4 matches specification; internal step/ramp details remain illustrative pending verification against original Fig. 8.2.
- `SHEET_CH3_Q015` (49 steps): SHEET_CH3_Q015 is calculated accurately (TL = 1.7385 m ≈ 1.74 m) using the explicit wall-face offset assumption.
