# EGD Interactive Sheet Master Coverage Report (v5.1.0)

Generated: 2027-01-02T05:49:14.628Z
Router: `egd_parametric_step_router_v500.js` (`v5.1.0`) | Viewer: `egd_interactive_sheet_v408.js` (`v4.2.2`) | Object Engine: `v4.0.12`

## Executive Summary (Strictly Verified — Zero Unverified 100% Claims)

| Scope | Total | Eligible Drawing | PASSED | VALIDATION_PENDING | NOT_APPLICABLE | MISSING / FAILED |
|---|---:|---:|---:|---:|---:|---:|
| Unique Generators (`v400` + `PYQ` + `BC`) | 123 | 123 | 116 | 7 | 0 | 0 |
| Study Hub (`egd_study_hub_data.json`) | 51 | 51 | 45 | 6 | 0 | 0 |
| GTU PYQ Bank (`GTU_PYQ_BANK_2018_2026`) | 94 | 72 | 71 | 1 | 22 | 0 |
| Maths 1 Quiz Bank (`maths1_quiz_data_v482.js`) | 233 | 0 | 0 | 0 | 233 | 0 |
| Live Cloud Firestore (`published_content`) | Unknown | Unknown | — | PENDING_LIVE_DB_ACCESS | — | Auth-gated (use signed-in **Audit Sheets** button) |

**Total Atomic Single-Stroke Steps:** 6,813 (min 11, max 292)
**Integrity:** Duplicate geometries: 0 | Non-finite coords: 0 | Missing EN/GU: 0 | Wrong 2H/H construction grade: 0 | Mount failures: 0 | `[object Object]` metrics: 0 | Post-cleanup leaks: `{"mouseup":0,"resize":0,"orientationchange":0,"keydown":0}`

## Models Marked `VALIDATION_PENDING` (Honest Source-Geometry Audit)

| Generator ID | Steps | Reason |
|---|---:|---|
| `CH6-Q1` | 53 | Source object figure for CH6-Q1 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification. |
| `CH6-Q2` | 28 | Source object figure for CH6-Q2 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification. |
| `CH6-Q3` | 34 | Source object figure for CH6-Q3 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification. |
| `CH6-Q4` | 63 | Source object figure for CH6-Q4 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification. |
| `CH6-Q5` | 33 | Source object figure for CH6-Q5 was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification. |
| `CH7-Q4` | 26 | Outer 60×60×60 mm envelope for CH7-Q4 matches specification; internal step/ramp details remain illustrative pending verification against original Fig. 8.2. |
| `SHEET_CH3_Q015` | 49 | SHEET_CH3_Q015 is calculated accurately (TL = 1.7385 m ≈ 1.74 m) using the explicit wall-face offset assumption. |

## Study Hub Questions (51/51 Mapped)

| Question ID | Ch | Category | Diagram ID | Atomic Steps | Status |
|---|---:|---|---|---:|---|
| `BC-P1` | 0 | Basic Concepts | `BC-P1` | 51 | `PASSED` |
| `BC-P2` | 0 | Basic Concepts | `BC-P2` | 36 | `PASSED` |
| `SH1-Q1` | 0 | Sheet Questions | `SH1-Q1` | 52 | `PASSED` |
| `SH1-Q2` | 0 | Sheet Questions | `SH1-Q2` | 106 | `PASSED` |
| `SH1-Q3` | 0 | Sheet Questions | `SH1-Q3` | 40 | `PASSED` |
| `SH1-Q4` | 0 | Sheet Questions | `SH1-Q4` | 82 | `PASSED` |
| `CH1-Q1` | 1 | Sheet Questions | `CH1-Q1` | 49 | `PASSED` |
| `CH1-Q2` | 1 | Assignment Questions | `CH1-Q2` | 52 | `PASSED` |
| `CH1-Q3` | 1 | Sheet Questions | `CH1-Q3` | 42 | `PASSED` |
| `CH1-Q4` | 1 | Sheet Questions | `CH1-Q4` | 45 | `PASSED` |
| `CH1-Q5` | 1 | Assignment Questions | `CH1-Q5` | 60 | `PASSED` |
| `CH1-Q6` | 1 | Sheet Questions | `CH1-Q6` | 52 | `PASSED` |
| `CH2-Q1` | 2 | Assignment Questions | `CH2-Q1` | 202 | `PASSED` |
| `CH2-Q2` | 2 | Assignment Questions | `CH2-Q2` | 292 | `PASSED` |
| `CH2-Q3` | 2 | Sheet Questions | `CH2-Q3` | 97 | `PASSED` |
| `CH2-Q4` | 2 | Assignment Questions | `CH2-Q4` | 238 | `PASSED` |
| `CH2-Q5` | 2 | Sheet Questions | `CH2-Q5` | 121 | `PASSED` |
| `CH2-Q6` | 2 | Assignment Questions | `CH2-Q6` | 127 | `PASSED` |
| `CH2-Q7` | 2 | Sheet Questions | `CH2-Q7` | 230 | `PASSED` |
| `CH3-Q1` | 3 | Assignment Questions | `CH3-Q1` | 20 | `PASSED` |
| `CH3-Q2` | 3 | Sheet Questions | `CH3-Q2` | 33 | `PASSED` |
| `CH3-Q3` | 3 | Assignment Questions | `CH3-Q3` | 19 | `PASSED` |
| `CH3-Q4` | 3 | Assignment Questions | `CH3-Q4` | 23 | `PASSED` |
| `CH3-Q5` | 3 | Sheet Questions | `CH3-Q5` | 26 | `PASSED` |
| `CH3-Q6` | 3 | Sheet Questions | `CH3-Q6` | 27 | `PASSED` |
| `CH3-Q7` | 3 | Assignment Questions | `CH3-Q7` | 25 | `PASSED` |
| `CH3-Q8` | 3 | Assignment Questions | `CH3-Q8` | 27 | `PASSED` |
| `CH4-Q0` | 4 | Assignment Questions | `CH4-Q0` | 42 | `PASSED` |
| `CH4-Q1` | 4 | Assignment Questions | `CH4-Q1` | 24 | `PASSED` |
| `CH4-Q2` | 4 | Assignment Questions | `CH4-Q2` | 45 | `PASSED` |
| `CH4-Q3` | 4 | Assignment Questions | `CH4-Q3` | 38 | `PASSED` |
| `CH4-Q4` | 4 | Sheet Questions | `CH4-Q4` | 44 | `PASSED` |
| `CH4-Q5` | 4 | Sheet Questions | `CH4-Q5` | 39 | `PASSED` |
| `CH4-Q6` | 4 | Sheet Questions | `CH4-Q6` | 162 | `PASSED` |
| `CH5-Q1` | 5 | Assignment Questions | `CH5-Q1` | 156 | `PASSED` |
| `CH5-Q2` | 5 | Sheet Questions | `CH5-Q2` | 72 | `PASSED` |
| `CH5-Q3` | 5 | Assignment Questions | `CH5-Q3` | 86 | `PASSED` |
| `CH5-Q4` | 5 | Sheet Questions | `CH5-Q4` | 74 | `PASSED` |
| `CH5-Q5` | 5 | Assignment Questions | `CH5-Q5` | 36 | `PASSED` |
| `CH5-Q6` | 5 | Assignment Questions | `CH5-Q6` | 28 | `PASSED` |
| `CH5-Q7` | 5 | Sheet Questions | `CH5-Q7` | 179 | `PASSED` |
| `CH6-Q1` | 6 | Sheet Questions | `CH6-Q1` | 53 | `VALIDATION_PENDING` |
| `CH6-Q2` | 6 | Assignment Questions | `CH6-Q2` | 28 | `VALIDATION_PENDING` |
| `CH6-Q3` | 6 | Assignment Questions | `CH6-Q3` | 34 | `VALIDATION_PENDING` |
| `CH6-Q4` | 6 | Sheet Questions | `CH6-Q4` | 63 | `VALIDATION_PENDING` |
| `CH6-Q5` | 6 | Assignment Questions | `CH6-Q5` | 33 | `VALIDATION_PENDING` |
| `CH7-Q1` | 7 | Assignment Questions | `CH7-Q1` | 81 | `PASSED` |
| `CH7-Q2` | 7 | Assignment Questions | `CH7-Q2` | 65 | `PASSED` |
| `CH7-Q3` | 7 | Sheet Questions | `CH7-Q3` | 51 | `PASSED` |
| `CH7-Q4` | 7 | Sheet Questions | `CH7-Q4` | 26 | `VALIDATION_PENDING` |
| `CH4-P8` | 4 | Assignment Questions | `CH4-P8` | 53 | `PASSED` |

## GTU PYQ Bank (94 Total: 72 Drawing Mapped, 22 Theory `NOT_APPLICABLE`)

| PYQ ID | Unit | Session / Q | Diagram ID | Atomic Steps | Status |
|---|---:|---|---|---:|---|
| `PYQ-CH1-Q001` | 1 | PYQ (Summer 2026 Q.1(c)) | `SHEET_CH1_Q001` | 47 | `PASSED` |
| `PYQ-CH1-Q002` | 1 | PYQ (Winter 2025 Q.1(a)) | `SHEET_CH1_Q002` | 43 | `PASSED` |
| `PYQ-CH1-Q003` | 1 | PYQ (Winter 2025 Q.1(c)) | `SHEET_CH1_Q003` | 47 | `PASSED` |
| `PYQ-CH1-Q004` | 1 | PYQ (Summer 2025 Q.1(a)) | `SHEET_CH1_Q004` | 54 | `PASSED` |
| `PYQ-CH1-Q005` | 1 | PYQ (Summer 2025 Q.1(b)) | `SHEET_CH1_Q005` | 48 | `PASSED` |
| `PYQ-CH1-Q006` | 1 | PYQ (Summer 2025 Q.3(a)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH1-Q007` | 1 | PYQ (Summer 2025 Q.4(b)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH1-Q008` | 1 | PYQ (Summer 2025 Q.5(a)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH1-Q009` | 1 | PYQ (Winter 2024 Q.1(a)) | `SHEET_CH1_Q009` | 54 | `PASSED` |
| `PYQ-CH1-Q010` | 1 | PYQ (Winter 2024 Q.1(c)) | `SHEET_CH1_Q010` | 49 | `PASSED` |
| `PYQ-CH1-Q011` | 1 | PYQ (Winter 2024 Q.2(b)) | `SHEET_CH1_Q011` | 48 | `PASSED` |
| `PYQ-CH2-Q001` | 2 | PYQ (Summer 2026 Q.1(a)) | `SHEET_CH2_Q001` | 51 | `PASSED` |
| `PYQ-CH2-Q002` | 2 | PYQ (Summer 2026 Q.1(b)) | `SHEET_CH2_Q002` | 117 | `PASSED` |
| `PYQ-CH2-Q003` | 2 | PYQ (Winter 2025 Q.1(b)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH2-Q004` | 2 | PYQ (Winter 2025 Q.2(c)) | `SHEET_CH2_Q004` | 104 | `PASSED` |
| `PYQ-CH2-Q005` | 2 | PYQ (Winter 2025 Q.2(c) — OR) | `SHEET_CH2_Q005` | 108 | `PASSED` |
| `PYQ-CH2-Q006` | 2 | PYQ (Summer 2025 Q.1(c)) | `SHEET_CH2_Q006` | 131 | `PASSED` |
| `PYQ-CH2-Q007` | 2 | PYQ (Summer 2025 Q.3(a) — OR) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH2-Q008` | 2 | PYQ (Summer 2025 Q.5(a) — OR) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH2-Q009` | 2 | PYQ (Winter 2024 Q.2(c)) | `SHEET_CH2_Q009` | 61 | `PASSED` |
| `PYQ-CH2-Q010` | 2 | PYQ (Winter 2024 Q.3(b)) | `SHEET_CH2_Q010` | 78 | `PASSED` |
| `PYQ-CH2-Q011` | 2 | PYQ (Winter 2024 Q.3(a) — OR) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH3-Q001` | 3 | PYQ (Summer 2026 & Winter 2025 Q.2(a) [S2026 & W2025]) | `SHEET_CH3_Q001` | 25 | `PASSED` |
| `PYQ-CH3-Q002` | 3 | PYQ (Summer 2026 Q.2(b)) | `SHEET_CH3_Q002` | 25 | `PASSED` |
| `PYQ-CH3-Q003` | 3 | PYQ (Summer 2026 Q.2(c)) | `SHEET_CH3_Q003` | 25 | `PASSED` |
| `PYQ-CH3-Q004` | 3 | PYQ (Summer 2026 Q.2(c) — OR) | `SHEET_CH3_Q004` | 25 | `PASSED` |
| `PYQ-CH3-Q005` | 3 | PYQ (Winter 2025 Q.2(b)) | `SHEET_CH3_Q005` | 25 | `PASSED` |
| `PYQ-CH3-Q006` | 3 | PYQ (Winter 2025 Q.3(a)) | `SHEET_CH3_Q006` | 25 | `PASSED` |
| `PYQ-CH3-Q007` | 3 | PYQ (Winter 2025 Q.3(a) — OR) | `SHEET_CH3_Q007` | 11 | `PASSED` |
| `PYQ-CH3-Q008` | 3 | PYQ (Summer 2025 Q.2(a)) | `SHEET_CH3_Q008` | 26 | `PASSED` |
| `PYQ-CH3-Q009` | 3 | PYQ (Summer 2025 Q.2(b)) | `SHEET_CH3_Q009` | 24 | `PASSED` |
| `PYQ-CH3-Q010` | 3 | PYQ (Summer 2025 Q.2(c)) | `SHEET_CH3_Q010` | 25 | `PASSED` |
| `PYQ-CH3-Q011` | 3 | PYQ (Summer 2025 Q.2(c) — OR) | `SHEET_CH3_Q011` | 25 | `PASSED` |
| `PYQ-CH3-Q012` | 3 | PYQ (Winter 2024 Q.1(b)) | `SHEET_CH3_Q012` | 24 | `PASSED` |
| `PYQ-CH3-Q013` | 3 | PYQ (Winter 2024 Q.2(c) — OR) | `SHEET_CH3_Q013` | 29 | `PASSED` |
| `PYQ-CH3-Q014` | 3 | PYQ (Winter 2024 Q.3(a)) | `SHEET_CH3_Q014` | 26 | `PASSED` |
| `PYQ-CH3-Q015` | 3 | PYQ (Winter 2024 Q.4(c) — OR) | `SHEET_CH3_Q015` | 49 | `VALIDATION_PENDING` |
| `PYQ-CH4-Q001` | 4 | PYQ (Summer 2026 Q.3(a)) | `SHEET_CH4_Q001` | 19 | `PASSED` |
| `PYQ-CH4-Q002` | 4 | PYQ (Summer 2026 Q.3(b)) | `SHEET_CH4_Q002` | 15 | `PASSED` |
| `PYQ-CH4-Q003` | 4 | PYQ (Summer 2026 Q.3(c)) | `SHEET_CH4_Q003` | 44 | `PASSED` |
| `PYQ-CH4-Q004` | 4 | PYQ (Summer 2026 Q.3(a) — OR) | `SHEET_CH4_Q004` | 43 | `PASSED` |
| `PYQ-CH4-Q005` | 4 | PYQ (Summer 2026 Q.3(b) — OR) | `SHEET_CH4_Q005` | 14 | `PASSED` |
| `PYQ-CH4-Q006` | 4 | PYQ (Summer 2026 Q.3(c) — OR) | `SHEET_CH4_Q006` | 69 | `PASSED` |
| `PYQ-CH4-Q007` | 4 | PYQ (Winter 2025 Q.3(b)) | `SHEET_CH4_Q007` | 21 | `PASSED` |
| `PYQ-CH4-Q008` | 4 | PYQ (Winter 2025 Q.3(c)) | `SHEET_CH4_Q008` | 37 | `PASSED` |
| `PYQ-CH4-Q009` | 4 | PYQ (Winter 2025 Q.3(b) — OR) | `SHEET_CH4_Q009` | 36 | `PASSED` |
| `PYQ-CH4-Q010` | 4 | PYQ (Winter 2025 Q.3(c) — OR) | `SHEET_CH4_Q010` | 37 | `PASSED` |
| `PYQ-CH4-Q011` | 4 | PYQ (Summer 2025 Q.3(b)) | `SHEET_CH4_Q011` | 17 | `PASSED` |
| `PYQ-CH4-Q012` | 4 | PYQ (Summer 2025 Q.3(c)) | `SHEET_CH4_Q012` | 44 | `PASSED` |
| `PYQ-CH4-Q013` | 4 | PYQ (Summer 2025 Q.3(b) — OR) | `SHEET_CH4_Q013` | 26 | `PASSED` |
| `PYQ-CH4-Q014` | 4 | PYQ (Summer 2025 Q.3(c) — OR) | `SHEET_CH4_Q014` | 69 | `PASSED` |
| `PYQ-CH4-Q015` | 4 | PYQ (Winter 2024 Q.2(a)) | `SHEET_CH4_Q015` | 17 | `PASSED` |
| `PYQ-CH4-Q016` | 4 | PYQ (Winter 2024 Q.3(c)) | `SHEET_CH4_Q016` | 30 | `PASSED` |
| `PYQ-CH4-Q017` | 4 | PYQ (Winter 2024 Q.4(b)) | `SHEET_CH4_Q017` | 20 | `PASSED` |
| `PYQ-CH4-Q018` | 4 | PYQ (Winter 2024 Q.4(b) — OR) | `SHEET_CH4_Q018` | 20 | `PASSED` |
| `PYQ-CH4-Q019` | 4 | PYQ (Winter 2024 Q.5(a)) | `SHEET_CH4_Q019` | 32 | `PASSED` |
| `PYQ-CH5-Q001` | 5 | PYQ (Summer 2026 & Winter 2025 Q.4(a) [S2026 & W2025]) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH5-Q002` | 5 | PYQ (Summer 2026 Q.4(b)) | `SHEET_CH5_Q002` | 15 | `PASSED` |
| `PYQ-CH5-Q003` | 5 | PYQ (Summer 2026 Q.4(c)) | `SHEET_CH5_Q003` | 70 | `PASSED` |
| `PYQ-CH5-Q004` | 5 | PYQ (Summer 2026 Q.4(a) — OR) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH5-Q005` | 5 | PYQ (Summer 2026 Q.4(b) — OR) | `SHEET_CH5_Q005` | 24 | `PASSED` |
| `PYQ-CH5-Q006` | 5 | PYQ (Summer 2026 Q.4(c) — OR) | `SHEET_CH5_Q006` | 34 | `PASSED` |
| `PYQ-CH5-Q007` | 5 | PYQ (Winter 2025 Q.4(c)) | `SHEET_CH5_Q007` | 48 | `PASSED` |
| `PYQ-CH5-Q008` | 5 | PYQ (Winter 2025 Q.4(a) — OR) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH5-Q009` | 5 | PYQ (Winter 2025 Q.4(c) — OR) | `SHEET_CH5_Q009` | 50 | `PASSED` |
| `PYQ-CH5-Q010` | 5 | PYQ (Summer 2025 Q.4(a)) | `SHEET_CH5_Q010` | 150 | `PASSED` |
| `PYQ-CH5-Q011` | 5 | PYQ (Summer 2025 Q.4(c)) | `SHEET_CH5_Q011` | 38 | `PASSED` |
| `PYQ-CH5-Q012` | 5 | PYQ (Summer 2025 Q.4(a) — OR) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH5-Q013` | 5 | PYQ (Summer 2025 Q.4(b) — OR) | `SHEET_CH5_Q013` | 36 | `PASSED` |
| `PYQ-CH5-Q014` | 5 | PYQ (Summer 2025 Q.4(c) — OR) | `SHEET_CH5_Q014` | 20 | `PASSED` |
| `PYQ-CH5-Q015` | 5 | PYQ (Summer 2025 Q.5(b)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH5-Q016` | 5 | PYQ (Winter 2024 Q.3(b) — OR) | `SHEET_CH5_Q016` | 46 | `PASSED` |
| `PYQ-CH5-Q017` | 5 | PYQ (Winter 2024 Q.3(c) — OR) | `SHEET_CH5_Q017` | 70 | `PASSED` |
| `PYQ-CH5-Q018` | 5 | PYQ (Winter 2024 Q.4(a)) | `SHEET_CH5_Q018` | 154 | `PASSED` |
| `PYQ-CH5-Q019` | 5 | PYQ (Winter 2024 Q.4(c)) | `SHEET_CH5_Q019` | 34 | `PASSED` |
| `PYQ-CH5-Q020` | 5 | PYQ (Winter 2024 Q.4(a) — OR) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH6-Q001` | 6 | PYQ (Summer 2026 Q.5(a)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH6-Q002` | 6 | PYQ (Summer 2026 Q.5(b)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH6-Q003` | 6 | PYQ (Summer 2026 Q.5(c)) | `SHEET_CH6_Q003` | 31 | `PASSED` |
| `PYQ-CH6-Q004` | 6 | PYQ (Summer 2026, Winter 2025 & Summer 2025 Q.5(a) OR [S2026] • Q.4(b) OR [W2025] • Q.5(b) OR [S2025]) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH6-Q005` | 6 | PYQ (Summer 2026 Q.5(b) — OR) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH6-Q006` | 6 | PYQ (Summer 2026 Q.5(c) — OR) | `SHEET_CH6_Q006` | 46 | `PASSED` |
| `PYQ-CH6-Q007` | 6 | PYQ (Winter 2025 Q.4(b)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH6-Q008` | 6 | PYQ (Winter 2025 Q.5(b)) | `SHEET_CH6_Q008` | 17 | `PASSED` |
| `PYQ-CH6-Q009` | 6 | PYQ (Winter 2025 Q.5(b) — OR) | `SHEET_CH6_Q009` | 28 | `PASSED` |
| `PYQ-CH6-Q010` | 6 | PYQ (Summer 2025 Q.5(c)) | `SHEET_CH6_Q010` | 60 | `PASSED` |
| `PYQ-CH6-Q011` | 6 | PYQ (Summer 2025 Q.5(c) — OR) | `SHEET_CH6_Q011` | 21 | `PASSED` |
| `PYQ-CH6-Q012` | 6 | PYQ (Winter 2024 Q.5(b)) | `SHEET_CH6_Q012` | 25 | `PASSED` |
| `PYQ-CH6-Q013` | 6 | PYQ (Winter 2024 Q.5(a) — OR) | `SHEET_CH6_Q013` | 27 | `PASSED` |
| `PYQ-CH6-Q014` | 6 | PYQ (Winter 2024 Q.5(b) — OR) | `SHEET_CH6_Q014` | 44 | `PASSED` |
| `PYQ-CH7-Q001` | 7 | PYQ (Winter 2025 Q.5(a)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH7-Q002` | 7 | PYQ (Winter 2025 Q.5(c)) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH7-Q003` | 7 | PYQ (Winter 2025 Q.5(a) — OR) | — | 0 | `NOT_APPLICABLE` |
| `PYQ-CH7-Q004` | 7 | PYQ (Winter 2025 Q.5(c) — OR) | — | 0 | `NOT_APPLICABLE` |
