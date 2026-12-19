# GTU Interactive Sheet Mapping & Step-by-Step Drawing Update — v4.2.11

## Scope

This is a source-project update to the supplied `EGD360DRAWING-dev-v4.2.10.zip`. The supplied four GTU Engineering Graphics & Design question-paper PDFs are included under `sources/GTU_PAPERS_ORIGINAL/` and are the reference source for paper/session/question mapping.

The existing UI and CSS design were intentionally left unchanged. The changes target official question-to-sheet mapping, progressive drawing construction, SVG viewport fitting, and the identified involute construction defect.

## Paper audit summary

- 4 original GTU paper PDFs used.
- 98 paper-question occurrences mapped, including OR alternatives.
- 94 canonical question records in `reports/BE01000061_VERIFIED_PYQS.json`.
- 72 records classified as requiring a drawing / supporting illustration and mapped to dedicated sheet IDs.
- 22 theory-only records do not open unrelated CAD sheets.
- The canonical verified-PYQ report is used as the authority when older publisher data has stale CAD flags. Three stale legacy flags are corrected at publish time from the PDF-derived report.

## Code changes

1. `website/egd_gtu_interactive_engine_v428.js`
   - Resolves official GTU questions by exact session, year and question code (including OR variants).
   - Uses the official `sheetId` to load its dedicated drawing model.
   - Fails closed for theory-only questions or missing official drawing mappings; no generic projection fallback is used for official GTU paper questions.
   - Expands drawing primitives into cumulative object-level construction steps through `egd_object_step_engine_v407.js`.
   - Normalizes model metrics and carries question/source identifiers into the sheet model.

2. `website/egd_interactive_sheet_v408.js`
   - Fits the SVG `viewBox` to the combined geometry, dimensions, labels, hatching and construction extent across all steps, with padding.
   - Keeps source coordinates and geometric proportions; it does not distort dimensions to fill the canvas.
   - Normalizes metrics for display.

3. `website/egd_pyq_diagrams_v414.js`
   - Corrects the regular-pentagon involute arc sweep for `SHEET_CH2_Q002` so the five curve segments join continuously in the correct unwinding direction.

4. `website/index.html`, `website/404.html`, `android/app/src/main/assets/index.html`, `android-developer/app/src/main/assets/index.html`
   - Resolve exact official GTU question metadata and pass the authoritative `sheetId`, question type and paper/session information to the Interactive Sheet engine.
   - Use the official drawing/theory classification rather than stale legacy flags.
   - Preserve the existing screen design and card layout.

5. Matching Interactive Sheet JavaScript files were copied identically into both Student and Developer Android asset directories.

6. `scripts/publish-gtu-paper-solutions.mjs`
   - Uses the authoritative report when setting per-question drawing status, sheet ID, verified record ID and type in Firebase.
   - This is a deployment/publishing script; it was not executed as part of this offline ZIP build.

## Regression fixes specifically checked

- GTU Winter 2025 Q.5(a), “Write three industrial applications of AutoCAD”: classified as theory-only and prevented from opening an unrelated projection drawing.
- GTU Summer 2026 Q.1(b), “Draw involute of a regular pentagon of 50 mm side”: mapped to `SHEET_CH2_Q002`; five involute arc segments are checked for endpoint continuity.

## Automated checks run

- JavaScript syntax checks for modified engine, renderer, diagram builder and Firebase publisher.
- `node scripts/test-gtu-interactive-sheet-v4211.mjs`
- `node scripts/test-be01000061-pyq-update.mjs`

Results: all automated checks passed, including 98/98 occurrence mapping, 72/72 dedicated drawing model builds, cumulative construction-step generation (4–43 steps per sheet), finite geometry, fitted viewBoxes, theory/drawing association checks, and identical official script copies across website and both Android asset sets.

## Important verification limitation

Automated tests verify source mapping, model existence, step generation, finite geometry, SVG extents and the specific involute continuity regression. They do **not** establish instructor-level dimensional correctness for every one of the 72 separate engineering drawings. Each drawing still needs a manual comparison of its dimensions, projection orientation, construction method and final shape against the original GTU question before being represented as fully instructor-verified or published to students.

## Deployment / build status

- Source ZIP updated locally.
- Firebase publishing/deployment was not run.
- Website hosting was not deployed.
- Android APKs were not built or signed in this task.
- Because Android uses bundled local assets, these source changes require a new compatible signed APK to reach installed Android apps. Website deployment is separately required to update the live website. No existing app was uninstalled and no user data was changed.
