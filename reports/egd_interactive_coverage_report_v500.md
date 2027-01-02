# EGD Interactive Sheet Patch v5.2.0 — QA Verification Report

- **Router:** `egd_parametric_step_router_v500.js` (`v5.2.0`, fail-closed exact routing)
- **Viewer:** `egd_interactive_sheet_v408.js` (`v4.2.3`, First/Prev/Next/Last/Play/Pause/Restart/Zoom/Pan/Reset + Progress Bar + 2H/H/Dashed/Axis + EN/GU)
- **Object Engine:** `egd_object_step_engine_v407.js` (`v4.0.12`, unchanged)
- **Package IDs & Versions (Unchanged):** Student `com.egd.app` `v4.8.4 (444)`, Developer `com.egd360.app` `v4.8.4 (448)`

## Coverage Summary (Zero False 100% Claims)
- Unique Generators: **123** (`45` `v400` + `72` `PYQ` + `6` `BC-P1/P2, SH1-Q1..Q4`)
- Unique Geometries: **123/123** (`0` duplicates)
- Total Atomic Steps: **6,813** (`0` bad schema, `0` bad `Step X of Y` titles, `0` non-finite coords)
- `XY` / `X₁Y₁` Datum Steps Detected: **53** models
- Status Breakdown: **116 PASSED** | **7 VALIDATION_PENDING** | **0 FAILED**
- Non-drawing items marked `NOT_APPLICABLE`: **22** theory PYQs + **233** Maths 1 MCQs
- Live Cloud Firestore `published_content`: **Auth-gated (`HTTP 401/404`)** — run the signed-in **Audit Sheets** button inside EGD Admin toolbar.

## Pending Source-Geometry Verification (7 Models)
- `CH6-Q1` (53 steps): Source object figure for CH6-Q1 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH6-Q2` (28 steps): Source object figure for CH6-Q2 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH6-Q3` (34 steps): Source object figure for CH6-Q3 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH6-Q4` (63 steps): Source object figure for CH6-Q4 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH6-Q5` (33 steps): Source object figure for CH6-Q5 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.
- `CH7-Q4` (26 steps): Outer 60×60×60 mm envelope for CH7-Q4 matches specification; internal step/ramp details remain illustrative pending verification against original Fig. 8.2.
- `SHEET_CH3_Q015` (49 steps): SHEET_CH3_Q015 is calculated accurately (TL = 1.7385 m ≈ 1.74 m) using the explicit wall-face offset assumption.
