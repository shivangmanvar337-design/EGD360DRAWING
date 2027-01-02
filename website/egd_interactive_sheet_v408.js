// ============================================================================
// EGD DRAFTING STUDIO v4.2.0 — PATCHED INTERACTIVE ENGINEERING DRAWING SHEET UI
// Reproduces the supplied Gujarati/English warm drafting-paper design verbatim
// with 100% offline scoped CSS, 7-layer cumulative SVG renderer, animated pencil,
// EN/ગુજ live toggle, touch/mouse pan & zoom, and question-specific geometry
// for ALL 51 app questions (zero hardcoded rhombus leakage).
// ============================================================================
(function initEgdInteractiveSheetV408() {
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = (n) => Number.isFinite(Number(n)) ? Number(Number(n).toFixed(2)) : 0;
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // Inject exact scoped stylesheet matching the supplied HTML template (100% offline-safe)
  function injectSheetStylesV408() {
    if (document.getElementById('egd-sheet-v408-styles')) return;
    const style = document.createElement('style');
    style.id = 'egd-sheet-v408-styles';
    style.textContent = `
      .egds408-root {
        font-family: 'Noto Sans Gujarati', 'Inter', system-ui, -apple-system, sans-serif;
        background-color: #f1f5f9;
        color: #0f172a;
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
      }
      .egds408-root *, .egds408-root *::before, .egds408-root *::after { box-sizing: border-box; }
      .egds408-mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace; }
      .egds408-header {
        background: #ffffff;
        border-bottom: 1px solid #e2e8f0;
        position: sticky;
        top: 0;
        z-index: 30;
      }
      .egds408-header-inner {
        max-width: 1440px;
        margin: 0 auto;
        padding: 10px 14px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .egds408-brand { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
      .egds408-back-btn {
        width: 34px; height: 34px; border-radius: 8px; border: 1px solid #e2e8f0;
        background: #f8fafc; color: #334155; font-size: 16px; font-weight: 700;
        display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
      }
      .egds408-back-btn:hover { background: #e2e8f0; }
      .egds408-icon {
        width: 36px; height: 36px; border-radius: 8px; background: #2563eb; color: #fff;
        display: flex; align-items: center; justify-content: center; flex-shrink: 0;
        box-shadow: 0 1px 2px rgba(15,23,42,0.12);
      }
      .egds408-title-wrap { min-width: 0; flex: 1; }
      .egds408-title {
        margin: 0; font-size: 14px; font-weight: 700; color: #0f172a;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .egds408-subtitle {
        margin: 1px 0 0 0; font-size: 11.5px; color: #64748b;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .egds408-qctrl { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .egds408-btn {
        padding: 6px 10px; font-size: 12px; font-weight: 600; border-radius: 8px;
        border: 1px solid #e2e8f0; background: #f8fafc; color: #334155; cursor: pointer;
        transition: background 0.15s, border-color 0.15s;
      }
      .egds408-btn:hover { background: #f1f5f9; }
      .egds408-btn:disabled { opacity: 0.4; cursor: not-allowed; }
      .egds408-btn-blue-on { border-color: #bfdbfe; background: #eff6ff; color: #1d4ed8; }
      .egds408-btn-amber-on { border-color: #fde68a; background: #fffbeb; color: #92400e; }
      .egds408-btn-off { border-color: #e2e8f0; background: #ffffff; color: #64748b; }
      .egds408-btn-dark { border-color: #0f172a; background: #0f172a; color: #ffffff; box-shadow: 0 1px 2px rgba(15,23,42,0.15); }
      .egds408-btn-emerald { border-color: #059669; background: #059669; color: #ffffff; }
      .egds408-btn-rose { border-color: #e11d48; background: #e11d48; color: #ffffff; }
      .egds408-btn-blue-solid { border-color: #2563eb; background: #2563eb; color: #ffffff; box-shadow: 0 1px 2px rgba(37,99,235,0.25); }

      .egds408-main {
        flex: 1;
        max-width: 1440px;
        width: 100%;
        margin: 0 auto;
        padding: 12px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 14px;
      }
      @media (min-width: 1024px) {
        .egds408-main { grid-template-columns: 8fr 4fr; padding: 16px; }
      }
      .egds408-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
      .egds408-card {
        background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0;
        box-shadow: 0 1px 2px rgba(15,23,42,0.05);
      }
      .egds408-stagebar {
        padding: 8px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
      }
      .egds408-stages { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .egds408-stage-btn {
        padding: 6px 10px; border-radius: 8px; font-size: 12px; font-weight: 600;
        border: none; cursor: pointer; background: #f1f5f9; color: #334155;
      }
      .egds408-stage-btn.active { background: #2563eb; color: #ffffff; box-shadow: 0 1px 2px rgba(37,99,235,0.3); }
      .egds408-zoom-wrap { display: flex; align-items: center; gap: 4px; }
      .egds408-zbtn {
        width: 30px; height: 28px; border-radius: 6px; border: 1px solid #e2e8f0;
        background: #ffffff; color: #334155; font-weight: 700; font-size: 14px; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
      }
      .egds408-zbtn-text {
        padding: 0 8px; height: 28px; border-radius: 6px; border: 1px solid #e2e8f0;
        background: #ffffff; color: #475569; font-weight: 600; font-size: 11.5px; cursor: pointer;
      }

      .egds408-paper {
        background-color: #fdfcf7;
        border-radius: 12px;
        box-shadow: inset 0 0 0 1px #e2dcc8, 0 8px 24px -6px rgba(15, 23, 42, 0.12);
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }
      .egds408-legend {
        padding: 6px 12px;
        background: #f5f2e6;
        border-bottom: 1px solid #e2dcc8;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11px;
        color: #475569;
      }
      .egds408-leg-items { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
      .egds408-leg-item { display: inline-flex; align-items: center; gap: 6px; }
      .egds408-hud {
        padding: 8px 12px;
        background: rgba(239, 246, 255, 0.92);
        border-bottom: 1px solid #bfdbfe;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
      }
      .egds408-hud-left { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; }
      .egds408-hud-pill {
        padding: 2px 8px; border-radius: 6px; background: #2563eb; color: #ffffff;
        font-weight: 700; font-size: 11px; flex-shrink: 0;
      }
      .egds408-hud-title { font-weight: 600; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .egds408-hud-right { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .egds408-pencil-h { padding: 2px 8px; border-radius: 6px; background: #0f172a; color: #fff; font-weight: 600; font-size: 11px; }
      .egds408-pencil-2h { padding: 2px 8px; border-radius: 6px; background: #e2e8f0; color: #1e293b; font-weight: 600; font-size: 11px; }
      .egds408-pencil-mix { padding: 2px 8px; border-radius: 6px; background: #1d4ed8; color: #fff; font-weight: 600; font-size: 11px; }
      .egds408-measure-pill {
        padding: 2px 8px; border-radius: 6px; background: #fef3c7; color: #78350f;
        border: 1px solid #fcd34d; font-weight: 600; font-size: 11px;
      }

      .egds408-viewport {
        width: 100%;
        min-height: 340px;
        max-height: 64vh;
        overflow: auto;
        position: relative;
        cursor: grab;
        touch-action: pan-x pan-y;
      }
      .egds408-viewport:active { cursor: grabbing; }
      .egds408-playback {
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        padding: 10px 12px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .egds408-play-btns { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .egds408-slider-wrap { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 140px; max-width: 240px; }
      .egds408-slider { width: 100%; accent-color: #2563eb; cursor: pointer; }
      .egds408-select {
        padding: 6px 8px; border-radius: 8px; border: 1px solid #e2e8f0;
        background: #f8fafc; font-size: 12px; font-weight: 500; color: #334155; cursor: pointer;
      }

      .egds408-metrics {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
      }
      @media (min-width: 640px) { .egds408-metrics { grid-template-columns: repeat(4, 1fr); } }
      .egds408-metric {
        background: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0; padding: 8px 12px;
      }
      .egds408-metric-lbl { font-size: 11px; color: #64748b; }
      .egds408-metric-val { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 2px; }

      .egds408-detail { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
      .egds408-badges { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .egds408-stage-badge {
        padding: 2px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
        background: #dbeafe; color: #1e40af;
      }
      .egds408-pencil-badge {
        padding: 2px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
        background: #f1f5f9; color: #334155;
      }
      .egds408-step-h2 { margin: 0; font-size: 15px; font-weight: 700; color: #0f172a; line-height: 1.35; }
      .egds408-tool-line { margin: 4px 0 0 0; font-size: 12px; font-weight: 600; color: #b45309; }
      .egds408-bullets { margin: 0; padding-left: 18px; font-size: 13px; color: #334155; line-height: 1.55; }
      .egds408-bullets li { margin-bottom: 4px; }
      .egds408-substeps { margin: 6px 0 2px; padding-left: 22px; font-size: 12px; color: #334155; line-height: 1.5; }
      .egds408-substeps li { margin: 0 0 7px; padding-left: 2px; overflow-wrap: anywhere; }
      .egds408-substep-title { display: block; font-weight: 750; color: #0f172a; margin-bottom: 1px; }
      .egds408-substep-instruction { display: block; color: #475569; }
      .egds408-subnav { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; padding: 7px 8px; border: 1px solid #bfdbfe; border-radius: 9px; background: #eff6ff; }
      .egds408-subnav button { border: 1px solid #cbd5e1; border-radius: 7px; background: #fff; color: #1e40af; padding: 6px 9px; font-size: 11px; font-weight: 700; cursor: pointer; }
      .egds408-subnav button:disabled { opacity: .4; cursor: not-allowed; }
      .egds408-subnav-status { flex: 1; min-width: 84px; text-align: center; color: #1e3a8a; font-size: 11px; font-weight: 800; }
      .egds408-calcs { padding: 9px 10px; border: 1px solid #cbd5e1; border-radius: 9px; background: #f8fafc; color: #334155; }
      .egds408-calcs-title { margin: 0 0 5px 0; font-size: 11px; font-weight: 800; color: #1e3a8a; text-transform: uppercase; letter-spacing: .03em; }
      .egds408-source-question { margin: 0 0 8px 0; padding: 7px 8px; border-left: 3px solid #2563eb; border-radius: 5px; background: #ffffff; font-size: 11.5px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
      .egds408-source-question-label { display: block; margin-bottom: 3px; color: #1e40af; font-size: 10px; font-weight: 800; text-transform: uppercase; }
      .egds408-calcs-list { margin: 0; padding-left: 17px; font-size: 11.5px; line-height: 1.5; overflow-wrap: anywhere; }
      .egds408-calcs-list li { margin: 2px 0; }
      .egds408-source-solution { margin-top: 7px; padding-top: 7px; border-top: 1px dashed #cbd5e1; white-space: pre-wrap; font-size: 11.5px; line-height: 1.5; }
      
      .egds408-linespec {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;
        padding: 8px 10px; border-radius: 10px;
        background: #f8fafc; border: 1px solid #e2e8f0; font-size: 11px;
      }
      .egds408-ls-item { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
      .egds408-ls-item.full { grid-column: 1 / -1; }
      .egds408-ls-lbl { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.03em; }
      .egds408-ls-val { font-size: 11.5px; font-weight: 600; color: #0f172a; word-break: break-word; }
      .egds408-ls-seq { display: inline-flex; align-items: center; gap: 4px; font-size: 10.5px; font-weight: 700; color: #1d4ed8; }

      .egds408-tip {
        background: rgba(239, 246, 255, 0.75); border: 1px solid #dbeafe;
        border-radius: 8px; padding: 8px 10px; font-size: 12px; color: #1e3a8a; line-height: 1.45;
      }

      .egds408-list-card { display: flex; flex-direction: column; overflow: hidden; max-height: 410px; }
      .egds408-list-hdr {
        padding: 10px 14px; background: #f8fafc; border-bottom: 1px solid #e2e8f0;
        display: flex; align-items: center; justify-content: space-between;
      }
      .egds408-list-hdr h3 { margin: 0; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; }
      .egds408-list-body { overflow-y: auto; padding: 6px; display: flex; flex-direction: column; gap: 3px; }
      .egds408-list-item {
        width: 100%; text-align: left; padding: 7px 10px; border-radius: 8px; border: none;
        background: transparent; font-size: 12px; display: flex; align-items: center; gap: 8px; cursor: pointer;
        color: #475569;
      }
      .egds408-list-item:hover { background: #f8fafc; }
      .egds408-list-item.current { background: #eff6ff; color: #1e3a8a; font-weight: 600; box-shadow: inset 0 0 0 1px #93c5fd; }
      .egds408-list-num {
        width: 20px; height: 20px; border-radius: 999px; display: flex; align-items: center; justify-content: center;
        font-size: 10px; font-weight: 700; flex-shrink: 0; background: #f1f5f9; color: #64748b;
      }
      .egds408-list-item.current .egds408-list-num { background: #2563eb; color: #fff; }
      .egds408-list-item.done .egds408-list-num { background: #d1fae5; color: #047857; }
      .egds408-list-title { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .egds408-list-pen { font-size: 10px; padding: 1px 6px; border-radius: 4px; background: #f1f5f9; color: #475569; }
      .egds408-list-pen.h { background: #1e293b; color: #ffffff; }
    `;
    document.head.appendChild(style);
  }

  // Gujarati engineering translations for operation types & tools
  function getStepLocalization(st, idx, total) {
    const op = String(st.operationType || '');
    const titleEn = st.title || `Step ${idx + 1}`;
    const instEn = st.instruction || st.en || titleEn;
    let pencil = String(st.grade || st.pencilGrade || 'H');
    const initialLightGrade = /2H|4H/i.test(pencil);
    let toolGu = initialLightGrade ? 'સ્કેલ + 2H પેન્સિલ (લાઈટ)' : 'સ્કેલ + H પેન્સિલ';
    let toolEn = initialLightGrade ? 'Scale + 2H Pencil (Light)' : 'Scale + H Pencil';
    let titleGu = st.titleGu || titleEn;
    let measureText = st.phase || `Step ${idx + 1}`;

    if (op.includes('DATUM_X1Y1')) {
      pencil = 'H'; toolGu = 'રોલર સ્કેલ / મિની-ડ્રાફ્ટર (H)'; toolEn = 'Mini-Drafter / Roller Scale (H)';
      titleGu = st.titleGu || 'X₁Y₁ પ્રોફાઇલ પ્લેન રેફરન્સ લાઈન દોરો'; measureText = 'X₁Y₁ Profile Datum (H)';
    } else if (op.includes('DATUM')) {
      pencil = 'H'; toolGu = 'રોલર સ્કેલ / મિની-ડ્રાફ્ટર (H)'; toolEn = 'Mini-Drafter / Roller Scale (H)';
      titleGu = st.titleGu || 'XY રેફરન્સ લાઈન દોરો'; measureText = 'XY Datum (H Dark)';
    } else if (op.includes('PROJECTOR') || op.includes('CENTRE')) {
      pencil = '2H'; toolGu = 'રોલર સ્કેલ (2H લાઈટ)'; toolEn = 'Roller Scale (2H Light)';
      titleGu = `પ્રોજેક્શન / કન્સ્ટ્રક્શન લાઈન દોરો (${idx + 1}/${total})`;
      measureText = '2H Projector / Construction';
    } else if (op.includes('CIRCLE')) {
      pencil = 'H'; toolGu = 'પરિકર (Compass)'; toolEn = 'Compass';
      titleGu = titleEn.replace(/^Draw circle/i, 'વર્તુળ દોરો');
      measureText = titleEn.replace(/^Draw\s+/i, '');
    } else if (op.includes('ARC')) {
      pencil = '2H'; toolGu = 'પરિકર (Compass Arc)'; toolEn = 'Compass (Arc)';
      titleGu = titleEn.replace(/^Draw compass arc/i, 'પરિકરથી ચાપ (Arc) મારો');
      measureText = titleEn.replace(/^Draw\s+/i, '');
    } else if (op.includes('ELLIPSE')) {
      pencil = 'H'; toolGu = 'ફ્રેન્ચ કર્વ / પરિકર'; toolEn = 'French Curve / Compass';
      titleGu = titleEn.replace(/^Draw ellipse/i, 'ઉપવલય (Ellipse) દોરો');
      measureText = 'Ellipse Projection';
    } else if (op.includes('CURVE')) {
      pencil = 'H'; toolGu = 'ફ્રેન્ચ કર્વ (French Curve)'; toolEn = 'French Curve';
      titleGu = titleEn.replace(/^Draw smooth curve/i, 'સરળ વક્ર (Smooth Curve) જોડો');
      measureText = 'Smooth Curve (H Dark)';
    } else if (op.includes('HATCH')) {
      pencil = '2H'; toolGu = '45° સેટ-સ્ક્વેર + 2H પેન્સિલ'; toolEn = '45° Set-Square + 2H Pencil';
      titleGu = 'સેક્શન ભાગમાં 45° હેચિંગ (Hatching) કરો';
      measureText = '45° Section Hatch (2H)';
    } else if (op.includes('DIMENSION')) {
      pencil = '2H'; toolGu = 'સ્કેલ + 2H પેન્સિલ (3:1 એરોહેડ)'; toolEn = 'Scale + 2H Pencil (3:1 Arrows)';
      titleGu = titleEn.replace(/^Add dimension:/i, 'માપ દર્શાવો:');
      measureText = titleEn.replace(/^Add dimension:\s*/i, '');
    } else if (op.includes('POLYGON') || op.includes('RECT')) {
      pencil = 'H'; toolGu = 'રોલર સ્કેલ + H પેન્સિલ'; toolEn = 'Roller Scale + H Pencil';
      titleGu = titleEn.replace(/^Draw closed polygon/i, 'બંધ આકૃતિ / વ્યુ દોરો').replace(/^Draw rectangle/i, 'લંબચોરસ દોરો');
      measureText = titleEn.replace(/^Draw\s+/i, '');
    } else if (op.includes('HIDDEN_LINE')) {
      pencil = '2H'; toolGu = 'સ્કેલ + 2H પેન્સિલ (તૂટક લાઈન)'; toolEn = 'Scale + 2H Pencil (Dashed)';
      titleGu = st.titleGu || titleEn;
      measureText = '2H Hidden (Dashed)';
    } else if (op.includes('AXIS_LINE')) {
      pencil = '2H'; toolGu = 'રોલર સ્કેલ + 2H પેન્સિલ'; toolEn = 'Roller Scale + 2H Pencil';
      titleGu = st.titleGu || titleEn;
      measureText = '2H Axis / Center';
    } else if (op.includes('CONSTRUCTION_LINE')) {
      pencil = '2H'; toolGu = 'રોલર સ્કેલ + 2H પેન્સિલ (લાઈટ)'; toolEn = 'Roller Scale + 2H Pencil (Light)';
      titleGu = st.titleGu || titleEn;
      measureText = '2H Construction (Light)';
    } else if (op.includes('PROJECTOR_LINE')) {
      pencil = '2H'; toolGu = 'રોલર સ્કેલ + 2H પેન્સિલ'; toolEn = 'Roller Scale + 2H Pencil';
      titleGu = st.titleGu || titleEn;
      measureText = '2H Projector';
    } else if (op.includes('LINE')) {
      pencil = 'H'; toolGu = 'સ્કેલ + H પેન્સિલ'; toolEn = 'Scale + H Pencil';
      titleGu = st.titleGu || titleEn.replace(/^Draw straight line/i, 'સીધી ડાર્ક લાઈન દોરો');
      measureText = titleEn.replace(/^Draw\s+/i, '');
    }

    const instGu = st.gu || st.instructionGu || `${titleGu}. અગાઉની બધી સાચી લાઈનો જાળવી રાખીને આ પગલું પૂર્ણ કરો (${st.phase || ''}).`;
    const tipEn = st.tipEn || st.tip || 'Retain all previous valid construction lines and keep object outlines crisp in H weight.';
    const tipGu = st.tipGu || st.tip || 'અગાઉ દોરેલી બધી સાચી રચનાઓ (Cumulative Geometry) જાળવી રાખો અને ઓબ્જેક્ટ લાઈન ડાર્ક (H) રાખો.';

    return { pencil, toolGu, toolEn, titleGu, titleEn, instGu, instEn, tipGu, tipEn, measureText };
  }

  function makeEl(tag, attrs = {}, parent = null) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null && v !== '') n.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(n);
    return n;
  }

  // Classify each element into one of the exact 7 HTML template SVG layers
  function classifyLayer(el) {
    if (el.type === 'dimension' || el.isDim) return 'dimensions';
    if (el.type === 'point' || el.type === 'text' || el.isLabel) return 'points';
    if (el.type === 'line' && (el.isProjector || (el.isConst && (el.strokeDasharray || el.dash)))) return 'projectors';
    if (el.isConstruction || el.isConst || el.type === 'arc') return 'construction';
    return 'objects';
  }

  // Expand the authored viewBox when any drawing geometry, dimension, or label would be clipped.
  // This is calculated across all cumulative steps so the canvas never jumps between steps.
  function fitViewBoxToModel(model) {
    const original = model.viewBox || { minX: 0, minY: 0, width: 720, height: 420 };
    const originX = Number(original.minX) || 0;
    const originY = Number(original.minY) || 0;
    const originalMaxX = originX + (Number(original.width) || 720);
    const originalMaxY = originY + (Number(original.height) || 420);
    const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    let hasGeometry = false;
    const add = (x, y) => {
      x = Number(x); y = Number(y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      hasGeometry = true;
      bounds.minX = Math.min(bounds.minX, x);
      bounds.minY = Math.min(bounds.minY, y);
      bounds.maxX = Math.max(bounds.maxX, x);
      bounds.maxY = Math.max(bounds.maxY, y);
    };
    const addBox = (x1, y1, x2, y2) => { add(x1, y1); add(x2, y2); };
    const addTextBounds = (text, x, y, fs, anchor = 'start', rotate = 0) => {
      const width = String(text || '').length * fs * 0.62;
      const left = anchor === 'middle' ? x - width / 2 : (anchor === 'end' ? x - width : x);
      const corners = [[left, y - fs * 1.25], [left + width, y - fs * 1.25], [left + width, y + fs * 0.35], [left, y + fs * 0.35]];
      const angle = Number(rotate) * Math.PI / 180;
      if (!angle) { corners.forEach(pt => add(pt[0], pt[1])); return; }
      const cos = Math.cos(angle), sin = Math.sin(angle);
      corners.forEach(([cx, cy]) => {
        const dx = cx - x, dy = cy - y;
        add(x + dx * cos - dy * sin, y + dx * sin + dy * cos);
      });
    };

    (model.steps || []).forEach((step) => {
      (step.elements || []).forEach((el) => {
        if (!el || typeof el !== 'object') return;
        if (el.type === 'line' || el.type === 'dimension') {
          addBox(el.x1, el.y1, el.x2, el.y2);
          if (el.extStart1) add(el.extStart1.x, el.extStart1.y);
          if (el.extStart2) add(el.extStart2.x, el.extStart2.y);
          const dimFs = el.small ? 4.4 : 11;
          addTextBounds(el.text, (Number(el.x1) + Number(el.x2)) / 2,
            (Number(el.y1) + Number(el.y2)) / 2 - (el.small ? 2.2 : 6), dimFs, 'middle', 0);
        } else if (el.type === 'rect') {
          addBox(el.x, el.y, Number(el.x) + Number(el.width), Number(el.y) + Number(el.height));
        } else if (el.type === 'circle' || el.type === 'ellipse') {
          const rx = Number(el.type === 'circle' ? el.r : el.rx) || 0;
          const ry = Number(el.type === 'circle' ? el.r : el.ry) || 0;
          addBox(Number(el.cx) - rx, Number(el.cy) - ry, Number(el.cx) + rx, Number(el.cy) + ry);
        } else if (el.type === 'point') {
          const r = Number(el.r) || 0;
          addBox(Number(el.x) - r, Number(el.y) - r, Number(el.x) + r, Number(el.y) + r);
        } else if (el.type === 'polyline' || el.type === 'polygon' || el.type === 'hatch') {
          (el.points || []).forEach((pt) => { if (Array.isArray(pt)) add(pt[0], pt[1]); });
        } else if (el.type === 'path' && typeof el.d === 'string') {
          const re = /[ML]\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/gi;
          let match;
          while ((match = re.exec(el.d))) add(match[1], match[2]);
        } else if (el.type === 'arc') {
          const cx = Number(el.cx), cy = Number(el.cy), r = Number(el.r) || 0;
          let delta = Number(el.endAngle || 0) - Number(el.startAngle || 0);
          if (Number(el.sweepFlag) === 0) {
            while (delta >= 0) delta -= 360;
            if (Number(el.largeArcFlag) === 0 && Math.abs(delta) > 180) delta += 360;
            if (Number(el.largeArcFlag) === 1 && Math.abs(delta) < 180) delta -= 360;
          } else {
            while (delta <= 0) delta += 360;
            if (Number(el.largeArcFlag) === 0 && Math.abs(delta) > 180) delta -= 360;
            if (Number(el.largeArcFlag) === 1 && Math.abs(delta) < 180) delta += 360;
          }
          const start = Number(el.startAngle || 0);
          const count = Math.max(12, Math.ceil(Math.abs(delta) / 5));
          for (let i = 0; i <= count; i++) {
            const a = (start + delta * i / count) * Math.PI / 180;
            add(cx + r * Math.cos(a), cy + r * Math.sin(a));
          }
        } else if (el.type === 'text') {
          const fs = Number(el.size || el.fontSize || 11);
          const x = Number(el.x) || 0, y = Number(el.y) || 0;
          addTextBounds(el.text, x, y, fs, el.anchor || 'start', el.rotate || 0);
        }
      });
    });

    if (!hasGeometry) return original;
    const pad = 12;
    // Preserve the authored viewBox when content has a safe margin; expand only
    // on sides where geometry or labels approach/cross the current boundary.
    const minX = bounds.minX < originX + pad ? Math.floor(Math.min(originX, bounds.minX - pad)) : originX;
    const minY = bounds.minY < originY + pad ? Math.floor(Math.min(originY, bounds.minY - pad)) : originY;
    const maxX = bounds.maxX > originalMaxX - pad ? Math.ceil(Math.max(originalMaxX, bounds.maxX + pad)) : originalMaxX;
    const maxY = bounds.maxY > originalMaxY - pad ? Math.ceil(Math.max(originalMaxY, bounds.maxY + pad)) : originalMaxY;
    return { minX, minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  }

  function createLayerNode(data, isCurrent, activeStrokes) {
    const activeBlue = '#1d4ed8';
    const activeArc = '#d97706';

    if (data.type === 'point') {
      return makeEl('circle', {
        cx: fmt(data.x), cy: fmt(data.y),
        r: Math.max(1.2, Number(data.r || 2.2)),
        fill: isCurrent ? '#dc2626' : (data.fill || '#0f172a'),
        stroke: '#ffffff', 'stroke-width': 0.5
      });
    }
    if (data.type === 'hatch') {
      const pts = Array.isArray(data.points) ? data.points.filter(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(+p[0]) && Number.isFinite(+p[1])) : [];
      if (pts.length < 3) return null;
      const angle = Number(data.angle == null ? 45 : data.angle) * Math.PI / 180;
      const dir = [Math.cos(angle), Math.sin(angle)];
      const normal = [-dir[1], dir[0]];
      const dot = (p, v) => p[0] * v[0] + p[1] * v[1];
      const projections = pts.map(p => dot(p, normal));
      const min = Math.min(...projections), max = Math.max(...projections);
      const spacing = Math.max(1, Number(data.spacing || 6.5));
      const group = makeEl('g', { 'data-geometry-layer': 'hatch' });
      const color = isCurrent ? activeBlue : (data.stroke || '#64748b');
      const width = isCurrent ? 1.25 : Number(data.strokeWidth || 0.85);
      const eps = 1e-7;
      for (let offset = min + spacing * 0.5; offset < max + eps; offset += spacing) {
        const intersections = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          const da = dot(a, normal) - offset, db = dot(b, normal) - offset;
          if (Math.abs(da) <= eps) intersections.push(a);
          if ((da < -eps && db > eps) || (da > eps && db < -eps)) {
            const t = da / (da - db);
            intersections.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
          }
        }
        const unique = [];
        for (const q of intersections) {
          if (!unique.some(v => Math.hypot(v[0] - q[0], v[1] - q[1]) < 1e-5)) unique.push(q);
        }
        unique.sort((a, b) => dot(a, dir) - dot(b, dir));
        for (let i = 0; i + 1 < unique.length; i += 2) {
          const a = unique[i], b = unique[i + 1];
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5) continue;
          makeEl('line', { x1: fmt(a[0]), y1: fmt(a[1]), x2: fmt(b[0]), y2: fmt(b[1]), stroke: color, 'stroke-width': width, 'stroke-linecap': 'square' }, group);
        }
      }
      return group;
    }
    if (data.type === 'line') {
      const node = makeEl('line', {
        x1: fmt(data.x1), y1: fmt(data.y1), x2: fmt(data.x2), y2: fmt(data.y2),
        stroke: isCurrent ? activeBlue : (data.stroke || '#0f172a'),
        'stroke-width': isCurrent ? Number(data.strokeWidth || 1.2) + 0.7 : (data.strokeWidth || 1.2),
        'stroke-dasharray': data.strokeDasharray || data.dash || null, 'stroke-linecap': 'round'
      });
      if (isCurrent && activeStrokes) {
        activeStrokes.push({ node, p1: { x: +data.x1, y: +data.y1 }, p2: { x: +data.x2, y: +data.y2 } });
      }
      return node;
    }
    if (data.type === 'circle') {
      const filled = data.fill && data.fill !== 'none';
      return makeEl('circle', {
        cx: fmt(data.cx), cy: fmt(data.cy), r: fmt(data.r || 2),
        fill: isCurrent && filled ? activeBlue : (data.fill || 'none'),
        stroke: data.stroke ? (isCurrent ? activeBlue : data.stroke) : null,
        'stroke-width': data.stroke ? (isCurrent ? Number(data.strokeWidth || 1) + 0.6 : (data.strokeWidth || 1)) : null,
        'stroke-dasharray': data.strokeDasharray || data.dash || null
      });
    }
    if (data.type === 'ellipse') {
      return makeEl('ellipse', {
        cx: fmt(data.cx), cy: fmt(data.cy), rx: fmt(data.rx), ry: fmt(data.ry),
        fill: data.fill || 'none',
        stroke: isCurrent ? activeBlue : (data.stroke || '#0f172a'),
        'stroke-width': isCurrent ? Number(data.strokeWidth || 1.1) + 0.6 : (data.strokeWidth || 1.1),
        'stroke-dasharray': data.strokeDasharray || data.dash || null,
        transform: data.transform || null
      });
    }
    if (data.type === 'rect') {
      const filled = data.fill && data.fill !== 'none';
      return makeEl('rect', {
        x: fmt(data.x), y: fmt(data.y), width: fmt(data.width), height: fmt(data.height),
        fill: filled ? (isCurrent ? activeBlue : data.fill) : 'none',
        stroke: data.stroke === 'none' ? 'none' : (isCurrent ? activeBlue : (data.stroke || '#0f172a')),
        'stroke-width': data.stroke === 'none' ? null : (isCurrent ? Number(data.strokeWidth || 1.5) + 0.7 : (data.strokeWidth || 1.5)),
        'stroke-dasharray': data.strokeDasharray || data.dash || null
      });
    }
    if (data.type === 'polyline' || data.type === 'polygon') {
      const pts = (data.points || []).map(pt => `${fmt(pt[0])},${fmt(pt[1])}`).join(' ');
      if (!pts) return null;
      return makeEl(data.type, {
        points: pts,
        fill: (data.fill && data.fill !== 'none') ? data.fill : 'none',
        stroke: isCurrent ? activeBlue : (data.stroke || '#0f172a'),
        'stroke-width': isCurrent ? Number(data.strokeWidth || 1.5) + 0.7 : (data.strokeWidth || 1.5),
        'stroke-dasharray': data.strokeDasharray || data.dash || null
      });
    }
    if (data.type === 'arc') {
      const r = Math.max(0.01, Number(data.r || 10));
      const start = Number(data.startAngle == null ? 0 : data.startAngle);
      const end = Number(data.endAngle == null ? 90 : data.endAngle);
      const a1 = start * Math.PI / 180, a2 = end * Math.PI / 180;
      const x1 = data.cx + r * Math.cos(a1), y1 = data.cy + r * Math.sin(a1);
      const x2 = data.cx + r * Math.cos(a2), y2 = data.cy + r * Math.sin(a2);
      const la = (data.largeArcFlag === 0 || data.largeArcFlag === 1) ? data.largeArcFlag : (Math.abs(end - start) > 180 ? 1 : 0);
      const sw = (data.sweepFlag === 0 || data.sweepFlag === 1) ? data.sweepFlag : 1;
      return makeEl('path', {
        d: `M ${fmt(x1)} ${fmt(y1)} A ${fmt(r)} ${fmt(r)} 0 ${la} ${sw} ${fmt(x2)} ${fmt(y2)}`,
        fill: 'none',
        stroke: isCurrent ? activeArc : (data.stroke || '#b45309'),
        'stroke-width': isCurrent ? Number(data.strokeWidth || 1) + 0.6 : (data.strokeWidth || 1),
        'stroke-dasharray': data.strokeDasharray || data.dash || null
      });
    }
    if (data.type === 'path') {
      if (!data.d || typeof data.d !== 'string') return null;
      return makeEl('path', {
        d: data.d,
        fill: data.fill && data.fill !== 'none' ? (isCurrent ? activeBlue : data.fill) : 'none',
        stroke: isCurrent ? activeBlue : (data.stroke || '#0f172a'),
        'stroke-width': isCurrent ? Number(data.strokeWidth || 1.5) + 0.7 : (data.strokeWidth || 1.5),
        'stroke-dasharray': data.strokeDasharray || data.dash || null,
        'stroke-linecap': data.strokeLinecap || 'round',
        'stroke-linejoin': data.strokeLinejoin || 'round'
      });
    }
    if (data.type === 'text') {
      const el = makeEl('text', {
        x: fmt(data.x), y: fmt(data.y),
        fill: isCurrent ? activeBlue : (data.fill || '#0f172a'),
        'font-size': data.size || data.fontSize || 11,
        'font-weight': isCurrent ? '700' : (data.weight || data.fontWeight || '600'),
        'text-anchor': data.anchor || 'start',
        transform: data.rotate ? `rotate(${data.rotate} ${fmt(data.x)} ${fmt(data.y)})` : null
      });
      el.textContent = data.text;
      return el;
    }
    if (data.type === 'dimension') {
      const g = makeEl('g', {});
      const col = isCurrent ? activeBlue : '#0369a1';
      if (data.extStart1) makeEl('line', { x1: fmt(data.extStart1.x), y1: fmt(data.extStart1.y), x2: fmt(data.x1), y2: fmt(data.y1), stroke: '#64748b', 'stroke-width': 0.85 }, g);
      if (data.extStart2) makeEl('line', { x1: fmt(data.extStart2.x), y1: fmt(data.extStart2.y), x2: fmt(data.x2), y2: fmt(data.y2), stroke: '#64748b', 'stroke-width': 0.85 }, g);
      const lineAttrs = { x1: fmt(data.x1), y1: fmt(data.y1), x2: fmt(data.x2), y2: fmt(data.y2), stroke: col, 'stroke-width': data.small ? 0.65 : 1.4 };
      if (!data.small) {
        lineAttrs['marker-start'] = 'url(#egds408-arrow-dim)';
        lineAttrs['marker-end'] = 'url(#egds408-arrow-dim)';
      }
      makeEl('line', lineAttrs, g);
      const txt = makeEl('text', {
        x: fmt((data.x1 + data.x2) / 2), y: fmt((data.y1 + data.y2) / 2 - (data.small ? 2.2 : 6)),
        'text-anchor': 'middle', fill: col, 'font-size': data.small ? 4.4 : 11, 'font-weight': '700',
        'paint-order': 'stroke', stroke: '#fdfcf7', 'stroke-width': data.small ? 1.2 : 3
      }, g);
      txt.textContent = data.text;
      return g;
    }
    return null;
  }

  // Mount the exact supplied HTML Interactive Drawing Sheet design for any question
  function mountExactSheetV408(q, model, startStep) {
    injectSheetStylesV408();

    const qid = q.questionId || q.id || 'Q1';
    const chId = q.chapterId != null ? q.chapterId : 1;
    const total = model.steps.length;
    const initialStep = (startStep != null && startStep !== '' && !isNaN(parseInt(startStep, 10)))
      ? Math.max(1, Math.min(total, parseInt(startStep, 10)))
      : 1;

    // Build dynamic stage jump tabs from the question's real sourceStage values
    const stageMap = new Map();
    model.steps.forEach((st, i) => {
      const sNum = st.sourceStage || 1;
      if (!stageMap.has(sNum)) stageMap.set(sNum, { stage: sNum, start: i + 1, end: i + 1, phase: st.phase || `Stage ${sNum}` });
      else stageMap.get(sNum).end = i + 1;
    });
    const stages = [...stageMap.values()];

    // Dynamic 4 measurement cards from question's own metrics (zero rhombus hardcoding)
    const rawMetrics = Array.isArray(model.metrics) && model.metrics.length ? model.metrics : [
      ['Question ID', qid],
      ['Total Steps', `${total} ops`],
      ['Chapter', `Ch ${chId}`],
      ['Projection', '1:1 Vector']
    ];
    const fourMetrics = rawMetrics.slice(0, 4).map((m) => {
      if (Array.isArray(m)) return [m[0] ?? 'Metric', m[1] ?? '—'];
      if (m && typeof m === 'object') return [m.label ?? m.key ?? m.k ?? 'Metric', m.value ?? m.val ?? m.v ?? '—'];
      return ['Info', String(m ?? '—')];
    });
    while (fourMetrics.length < 4) {
      fourMetrics.push(['Steps', `${total}`]);
    }

    const vb = fitViewBoxToModel(model);
    const gridMinor = vb.width < 420 ? 5 : 15;
    const gridMajor = gridMinor * 2;

    const sheetState = {
      q,
      model,
      total,
      step: initialStep,
      subActionIndex: 1,
      lang: 'gu',
      showGrid: true,
      showDims: true,
      showTools: true,
      zoom: 1,
      playing: false,
      timer: null,
      speedMs: 2600,
      animFrame: null
    };

    const appView = document.getElementById('appView');
    if (!appView) return;

    if (typeof window.__egds408ActiveCleanup === 'function') {
      try { window.__egds408ActiveCleanup(); } catch (_) {}
      window.__egds408ActiveCleanup = null;
    }
    const renderKey = String((model && model.renderKey) || `${qid}::${total}`);
    appView.innerHTML = '';

    appView.innerHTML = `
      <div class="egds408-root" id="photo4InteractiveSheet" data-active-question-id="${esc(qid)}" data-render-key="${esc(renderKey)}">
        <header class="egds408-header">
          <div class="egds408-header-inner">
            <div class="egds408-brand">
              <button type="button" id="egds408-back" class="egds408-back-btn" title="Back">←</button>
              <div class="egds408-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polygon points="12 3 21 12 12 21 3 12 12 3"></polygon>
                  <line x1="3" y1="12" x2="21" y2="12" stroke-dasharray="2 2"></line>
                  <line x1="12" y1="3" x2="12" y2="21" stroke-dasharray="2 2"></line>
                </svg>
              </div>
              <div class="egds408-title-wrap">
                <h1 id="egds408-title" class="egds408-title">${esc(qid)} — ${esc(q.title || qid)}</h1>
                <p id="egds408-subtitle" class="egds408-subtitle">${esc(q.questionText || model.solutionTitle || '')}</p>
              </div>
            </div>
            <div class="egds408-qctrl">
              <button id="egds408-btn-lang" type="button" class="egds408-btn">EN / ગુજ</button>
              <button id="egds408-btn-grid" type="button" class="egds408-btn egds408-btn-blue-on">ગ્રીડ: ચાલુ</button>
              <button id="egds408-btn-dims" type="button" class="egds408-btn egds408-btn-blue-on">માપ: ચાલુ</button>
              <button id="egds408-btn-tools" type="button" class="egds408-btn egds408-btn-amber-on">સાધનો: ચાલુ</button>
              <button id="egds408-btn-export" type="button" class="egds408-btn">⬇ SVG</button>
            </div>
          </div>
        </header>

        <main class="egds408-main">
          <section class="egds408-col">
            <div class="egds408-card egds408-stagebar">
              <div class="egds408-stages" id="egds408-stage-tabs"></div>
              <div class="egds408-zoom-wrap">
                <button id="egds408-zout" type="button" class="egds408-zbtn" title="Zoom Out">−</button>
                <span id="egds408-zlabel" class="egds408-mono" style="font-size:12px;color:#475569;width:44px;text-align:center;">100%</span>
                <button id="egds408-zin" type="button" class="egds408-zbtn" title="Zoom In">+</button>
                <button id="egds408-zfit" type="button" class="egds408-zbtn-text">Fit</button>
                <button id="egds408-full" type="button" class="egds408-zbtn-text" style="background:#eff6ff;color:#1d4ed8;border-color:#bfdbfe;">Full</button>
              </div>
            </div>

            <div class="egds408-paper">
              <div class="egds408-legend">
                <div class="egds408-leg-items">
                  <span class="egds408-leg-item"><span style="width:16px;height:2.5px;background:#0f172a;border-radius:2px;display:inline-block;"></span><span id="egds408-leg-h">H (ડાર્ક લાઈન)</span></span>
                  <span class="egds408-leg-item"><span style="width:16px;height:1px;background:#64748b;display:inline-block;"></span><span id="egds408-leg-2h">2H/4H (લાઈટ લાઈન)</span></span>
                  <span class="egds408-leg-item"><span style="width:16px;border-top:1.5px dashed #94a3b8;display:inline-block;"></span><span id="egds408-leg-proj">પ્રોજેક્ટર</span></span>
                  <span class="egds408-leg-item"><span style="width:16px;height:2.5px;background:#2563eb;border-radius:2px;display:inline-block;"></span><span id="egds408-leg-act">હાલનું પગલું</span></span>
                </div>
                <span class="egds408-mono" style="color:#64748b;">SCALE 1:1 (mm)</span>
              </div>

              <div class="egds408-hud">
                <div class="egds408-hud-left">
                  <span id="egds408-hud-step" class="egds408-hud-pill egds408-mono">STEP ${initialStep}/${total}</span>
                  <span id="egds408-hud-title" class="egds408-hud-title"></span>
                </div>
                <div class="egds408-hud-right">
                  <span id="egds408-hud-pencil" class="egds408-pencil-h">✏️ H (ડાર્ક)</span>
                  <span id="egds408-hud-measure" class="egds408-measure-pill egds408-mono"></span>
                </div>
              </div>

              <div id="egds408-viewport" class="egds408-viewport">
                <svg id="cumulativeDrawingSvg" viewBox="${vb.minX} ${vb.minY} ${vb.width} ${vb.height}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;display:block;user-select:none;" xmlns="${NS}">
                  <defs>
                    <pattern id="egds408-grid-minor" width="${gridMinor}" height="${gridMinor}" patternUnits="userSpaceOnUse">
                      <path d="M ${gridMinor} 0 L 0 0 0 ${gridMinor}" fill="none" stroke="#e5e0cf" stroke-width="0.45"/>
                    </pattern>
                    <pattern id="egds408-grid-major" width="${gridMajor}" height="${gridMajor}" patternUnits="userSpaceOnUse">
                      <rect width="${gridMajor}" height="${gridMajor}" fill="url(#egds408-grid-minor)"/>
                      <path d="M ${gridMajor} 0 L 0 0 0 ${gridMajor}" fill="none" stroke="#d5ceb8" stroke-width="0.75"/>
                    </pattern>
                    <marker id="egds408-arrow-dim" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#0369a1"/>
                    </marker>
                  </defs>
                  <rect id="egds408-grid-rect" x="${vb.minX - 200}" y="${vb.minY - 200}" width="${vb.width + 400}" height="${vb.height + 400}" fill="url(#egds408-grid-major)"/>
                  <rect x="${vb.minX + 3}" y="${vb.minY + 3}" width="${vb.width - 6}" height="${vb.height - 6}" fill="none" stroke="#cbd5e1" stroke-width="0.8"/>
                  <g id="layer-tools"></g>
                  <g id="layer-construction"></g>
                  <g id="layer-projectors"></g>
                  <g id="layer-objects"></g>
                  <g id="layer-dimensions"></g>
                  <g id="layer-points"></g>
                  <g id="layer-pencil" pointer-events="none"></g>
                </svg>
              </div>

              <div class="egds408-playback">
                <div class="egds408-play-btns">
                  <button id="egds408-reset" type="button" class="egds408-btn">⏮ Step 1</button>
                  <button id="egds408-prev" type="button" class="egds408-btn">← Previous</button>
                  <button id="egds408-next" type="button" class="egds408-btn egds408-btn-dark">Next →</button>
                  <button id="egds408-last" type="button" class="egds408-btn" title="Jump to final completed drawing">Last ⏭</button>
                  <button id="egds408-play" type="button" class="egds408-btn egds408-btn-emerald">▶ Auto</button>
                  <button id="egds408-stop" type="button" class="egds408-btn egds408-btn-rose" disabled>⏹ Stop</button>
                  <button id="egds408-replay" type="button" class="egds408-btn egds408-btn-blue-on">↻ ફરી દોરો</button>
                  <select id="egds408-speed" class="egds408-select">
                    <option value="4000">ધીમું (4s)</option>
                    <option value="2600" selected>સામાન્ય (2.6s)</option>
                    <option value="1400">ઝડપી (1.4s)</option>
                  </select>
                </div>
                <div class="egds408-slider-wrap">
                  <div style="width:100%;display:flex;flex-direction:column;gap:4px;"><div style="width:100%;height:5px;border-radius:99px;background:#e2e8f0;overflow:hidden;"><div id="egds408-prog-fill" style="height:100%;width:${((initialStep/Math.max(1,total))*100).toFixed(1)}%;background:linear-gradient(90deg,#1d4ed8,#2563eb);transition:width .18s ease;"></div></div><input id="egds408-slider" type="range" class="egds408-slider" min="1" max="${total}" value="${initialStep}"/></div>
                  <span id="egds408-counter" class="egds408-mono" style="font-size:12px;font-weight:700;color:#1d4ed8;white-space:nowrap;">${initialStep} / ${total}</span>
                </div>
              </div>
            </div>

            <div class="egds408-metrics">
              ${fourMetrics.map(([k, v], i) => `
                <div class="egds408-metric">
                  <div class="egds408-metric-lbl">${esc(k)}</div>
                  <div class="egds408-metric-val egds408-mono" style="color:${i === 2 ? '#1d4ed8' : (i === 3 ? '#b45309' : '#0f172a')};">${esc(v)}</div>
                </div>
              `).join('')}
            </div>
          </section>

          <aside class="egds408-col">
            <div class="egds408-card egds408-detail">
              <div class="egds408-badges">
                <span id="egds408-stage-badge" class="egds408-stage-badge"></span>
                <span id="egds408-pencil-badge" class="egds408-pencil-badge"></span>
              </div>
              <div>
                <h2 id="egds408-step-title" class="egds408-step-h2"></h2>
                <p id="egds408-tool-line" class="egds408-tool-line"></p>
              </div>
              <div id="egds408-linespec" class="egds408-linespec"></div>
              <div id="egds408-subnav" class="egds408-subnav" style="display:none;"></div>
              <ul id="egds408-bullets" class="egds408-bullets"></ul>
              <div id="egds408-calculations" class="egds408-calcs" style="display:none;"></div>
              <div id="egds408-validation-note" style="display:none;margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid #f59e0b;background:#fffbeb;color:#92400e;font-size:11.5px;line-height:1.45;font-weight:600;"></div>
              <div id="egds408-tip" class="egds408-tip"></div>
            </div>

            <div class="egds408-card egds408-list-card">
              <div class="egds408-list-hdr">
                <h3 id="egds408-list-heading">બધા ${total} પગલાં (Step-by-Step)</h3>
                <span style="font-size:11px;color:#94a3b8;">← / →</span>
              </div>
              <div id="egds408-step-list" class="egds408-list-body"></div>
            </div>
          </aside>
        </main>
      </div>
    `;

    function runPencilAnim(activeStrokes) {
      if (sheetState.animFrame) { cancelAnimationFrame(sheetState.animFrame); sheetState.animFrame = null; }
      const lPencil = document.getElementById('layer-pencil');
      if (!lPencil) return;
      lPencil.innerHTML = '';
      if (!activeStrokes.length || !sheetState.showTools) return;

      const segs = activeStrokes.map(item => {
        const len = Math.hypot(item.p2.x - item.p1.x, item.p2.y - item.p1.y) || 1;
        item.node.style.strokeDasharray = `${len}`;
        item.node.style.strokeDashoffset = `${len}`;
        return { ...item, len };
      });
      const totalLen = segs.reduce((a, b) => a + b.len, 0) || 1;
      const dur = Math.min(1100, Math.max(420, totalLen * 3.5));
      const pScale = Math.max(0.8, vb.width / 380);
      const pg = makeEl('g', {}, lPencil);
      makeEl('polygon', { points: `0,0 ${2.2*pScale},${-4.6*pScale} ${4.6*pScale},${-2.2*pScale}`, fill: '#fde68a', stroke: '#92400e', 'stroke-width': 0.35 * pScale }, pg);
      makeEl('polygon', { points: `0,0 ${0.8*pScale},${-1.7*pScale} ${1.7*pScale},${-0.8*pScale}`, fill: '#0f172a' }, pg);
      makeEl('polygon', { points: `${2.2*pScale},${-4.6*pScale} ${10.5*pScale},${-12.9*pScale} ${12.9*pScale},${-10.5*pScale} ${4.6*pScale},${-2.2*pScale}`, fill: '#2563eb', stroke: '#1e3a8a', 'stroke-width': 0.35 * pScale }, pg);

      const t0 = performance.now();
      function frame(now) {
        const prog = Math.min(1, (now - t0) / dur);
        let dist = prog * totalLen;
        let tx = segs[segs.length - 1].p2.x, ty = segs[segs.length - 1].p2.y;
        for (const seg of segs) {
          if (dist >= seg.len) { seg.node.style.strokeDashoffset = '0'; dist -= seg.len; }
          else if (dist > 0) {
            const f = dist / seg.len;
            seg.node.style.strokeDashoffset = `${(seg.len * (1 - f)).toFixed(2)}`;
            tx = seg.p1.x + (seg.p2.x - seg.p1.x) * f;
            ty = seg.p1.y + (seg.p2.y - seg.p1.y) * f;
            dist = 0;
          } else { seg.node.style.strokeDashoffset = `${seg.len.toFixed(2)}`; }
        }
        pg.setAttribute('transform', `translate(${tx.toFixed(2)}, ${ty.toFixed(2)})`);
        if (prog < 1) sheetState.animFrame = requestAnimationFrame(frame);
        else {
          segs.forEach(s => { s.node.style.strokeDasharray = ''; s.node.style.strokeDashoffset = ''; });
          setTimeout(() => { if (lPencil) lPencil.innerHTML = ''; }, 300);
          sheetState.animFrame = null;
        }
      }
      sheetState.animFrame = requestAnimationFrame(frame);
    }

    function renderDrawing() {
      const layers = {
        tools: document.getElementById('layer-tools'),
        construction: document.getElementById('layer-construction'),
        projectors: document.getElementById('layer-projectors'),
        objects: document.getElementById('layer-objects'),
        dimensions: document.getElementById('layer-dimensions'),
        points: document.getElementById('layer-points')
      };
      if (!layers.objects) return;
      Object.values(layers).forEach(l => { l.innerHTML = ''; });
      const gridRect = document.getElementById('egds408-grid-rect');
      if (gridRect) gridRect.style.display = sheetState.showGrid ? 'block' : 'none';

      // True cumulative active-Map with removedIds support. Compound visible
      // steps retain their atomic geometry and reveal it one operation at a time.
      const active = new Map();
      let seq = 0;
      for (let i = 0; i < sheetState.step; i++) {
        const st = model.steps[i] || {};
        const rem = Array.isArray(st.removedIds) ? new Set(st.removedIds) : null;
        if (rem && rem.size) {
          for (const [k, en] of active.entries()) {
            if (en.element && en.element.id && rem.has(en.element.id)) active.delete(k);
          }
        }
        const nested = Array.isArray(st.subActions) && st.subActions.length > 0;
        const visibleActionCount = nested
          ? (i < sheetState.step - 1 ? st.subActions.length : Math.max(0, Math.min(st.subActions.length, sheetState.subActionIndex)))
          : 0;
        if (nested) {
          for (let a = 0; a < visibleActionCount; a++) {
            const action = st.subActions[a] || {};
            const actionElements = Array.isArray(action.elements) ? action.elements : [];
            for (let j = 0; j < actionElements.length; j++) {
              const el = actionElements[j];
              active.set(el.id ? `id:${el.id}` : `st:${i}:a${a}:${j}`, {
                element: el, stepIndex: i, subActionIndex: a + 1, seq: seq++
              });
            }
          }
        } else {
          for (let j = 0; j < (st.elements || []).length; j++) {
            const el = st.elements[j];
            active.set(el.id ? `id:${el.id}` : `st:${i}:${j}`, { element: el, stepIndex: i, subActionIndex: 0, seq: seq++ });
          }
        }
      }

      const activeStrokes = [];
      const ordered = [...active.values()].sort((a, b) => a.seq - b.seq);
      for (const entry of ordered) {
        const el = entry.element;
        if ((el.type === 'dimension' || el.isDim) && !sheetState.showDims) continue;
        const isCurrent = entry.stepIndex === sheetState.step - 1 &&
          (!entry.subActionIndex || entry.subActionIndex === sheetState.subActionIndex);
        const node = createLayerNode(el, isCurrent, activeStrokes);
        if (!node) continue;
        const targetLayer = layers[classifyLayer(el)] || layers.objects;
        targetLayer.appendChild(node);
      }

      // Subtle start/end point & compass tool hints on current step when Tools ON
      if (sheetState.showTools) {
        const curSt = model.steps[sheetState.step - 1] || {};
        const curAction = Array.isArray(curSt.subActions) ? curSt.subActions[sheetState.subActionIndex - 1] : null;
        const curElems = curAction && Array.isArray(curAction.elements) ? curAction.elements : (curSt.elements || []);
        const ls = curSt.lineSpec;
        const mScale = Math.max(1, vb.width / 420);
        if (ls && ls.startCoord && Number.isFinite(ls.startCoord.x) && Number.isFinite(ls.startCoord.y)) {
          makeEl('circle', { cx: fmt(ls.startCoord.x), cy: fmt(ls.startCoord.y), r: 3.2 * mScale, fill: '#10b981', stroke: '#ffffff', 'stroke-width': 1 * mScale }, layers.tools);
        }
        if (ls && ls.endCoord && Number.isFinite(ls.endCoord.x) && Number.isFinite(ls.endCoord.y)) {
          makeEl('circle', { cx: fmt(ls.endCoord.x), cy: fmt(ls.endCoord.y), r: 2.8 * mScale, fill: '#2563eb', stroke: '#ffffff', 'stroke-width': 0.9 * mScale }, layers.tools);
        }
        for (const el of curElems) {
          if ((el.type === 'circle' || el.type === 'arc') && Number.isFinite(+el.cx) && Number.isFinite(+el.cy)) {
            makeEl('circle', { cx: fmt(el.cx), cy: fmt(el.cy), r: 4 * mScale, fill: 'none', stroke: '#d97706', 'stroke-width': 1 * mScale, 'stroke-dasharray': '2 2' }, layers.tools);
          }
        }
      }
      runPencilAnim(activeStrokes);
    }

    function renderUI() {
      const gu = sheetState.lang === 'gu';
      const st = model.steps[sheetState.step - 1] || {};
      const nestedActions = Array.isArray(st.subActions) ? st.subActions : [];
      const activeSubAction = nestedActions.length ? (nestedActions[sheetState.subActionIndex - 1] || nestedActions[0]) : null;
      const displayStep = activeSubAction ? Object.assign({}, st, activeSubAction, {
        titleGu: activeSubAction.titleGu || activeSubAction.title,
        gu: activeSubAction.instructionGu || activeSubAction.gu || st.gu,
        instructionGu: activeSubAction.instructionGu || activeSubAction.gu || st.gu
      }) : st;
      const loc = getStepLocalization(displayStep, sheetState.step - 1, total);

      document.getElementById('egds408-btn-grid').textContent = (gu ? 'ગ્રીડ: ' : 'Grid: ') + (sheetState.showGrid ? (gu ? 'ચાલુ' : 'ON') : (gu ? 'બંધ' : 'OFF'));
      document.getElementById('egds408-btn-grid').className = 'egds408-btn ' + (sheetState.showGrid ? 'egds408-btn-blue-on' : 'egds408-btn-off');
      document.getElementById('egds408-btn-dims').textContent = (gu ? 'માપ: ' : 'Dims: ') + (sheetState.showDims ? (gu ? 'ચાલુ' : 'ON') : (gu ? 'બંધ' : 'OFF'));
      document.getElementById('egds408-btn-dims').className = 'egds408-btn ' + (sheetState.showDims ? 'egds408-btn-blue-on' : 'egds408-btn-off');
      document.getElementById('egds408-btn-tools').textContent = (gu ? 'સાધનો: ' : 'Tools: ') + (sheetState.showTools ? (gu ? 'ચાલુ' : 'ON') : (gu ? 'બંધ' : 'OFF'));
      document.getElementById('egds408-btn-tools').className = 'egds408-btn ' + (sheetState.showTools ? 'egds408-btn-amber-on' : 'egds408-btn-off');

      document.getElementById('egds408-leg-h').textContent = gu ? 'H (ડાર્ક લાઈન)' : 'H (Dark Object)';
      document.getElementById('egds408-leg-2h').textContent = gu ? '2H/4H (લાઈટ લાઈન)' : '2H/4H (Light)';
      document.getElementById('egds408-leg-proj').textContent = gu ? 'પ્રોજેક્ટર' : 'Projector';
      document.getElementById('egds408-leg-act').textContent = gu ? 'હાલનું પગલું' : 'Current Step';

      document.getElementById('egds408-hud-step').textContent = activeSubAction
        ? `STEP ${sheetState.step}/${total} · LINE ${sheetState.subActionIndex}/${nestedActions.length}`
        : `STEP ${sheetState.step}/${total}`;
      document.getElementById('egds408-hud-title').textContent = gu ? loc.titleGu : loc.titleEn;
      const hp = document.getElementById('egds408-hud-pencil');
      hp.textContent = loc.pencil === 'H' ? (gu ? '✏️ H (ડાર્ક)' : '✏️ H (Dark)') : (gu ? '✏️ 2H (લાઈટ)' : '✏️ 2H (Light)');
      hp.className = loc.pencil === 'H' ? 'egds408-pencil-h' : 'egds408-pencil-2h';
      document.getElementById('egds408-hud-measure').textContent = loc.measureText;

      // Stage tabs
      const stWrap = document.getElementById('egds408-stage-tabs');
      stWrap.innerHTML = '';
      stages.forEach((sg, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        const isAct = (st.sourceStage || 1) === sg.stage;
        b.className = 'egds408-stage-btn' + (isAct ? ' active' : '');
        b.textContent = gu ? `તબક્કો ${idx + 1} (${sg.start}–${sg.end})` : `Stage ${idx + 1} (${sg.start}–${sg.end})`;
        b.onclick = () => { stopAuto(); setStep(sg.end); };
        stWrap.appendChild(b);
      });

      // Right detail card
      document.getElementById('egds408-stage-badge').textContent = st.phase || (gu ? `તબક્કો ${st.sourceStage || 1}` : `Stage ${st.sourceStage || 1}`);
      document.getElementById('egds408-pencil-badge').textContent = loc.pencil === 'H' ? (gu ? '✏️ H પેન્સિલ (ડાર્ક)' : '✏️ H Pencil (Dark)') : (gu ? '✏️ 2H/4H પેન્સિલ (લાઈટ)' : '✏️ 2H/4H Pencil (Light)');
      const linePrefix = activeSubAction
        ? (gu ? `લાઇન ${sheetState.subActionIndex}/${nestedActions.length}: ` : `Line ${sheetState.subActionIndex}/${nestedActions.length}: `)
        : '';
      document.getElementById('egds408-step-title').textContent = `${sheetState.step}. ${linePrefix}${gu ? loc.titleGu : loc.titleEn}`;
      const ls = st.lineSpec || null;
      const instrText = ls ? (gu ? ls.instrumentGu : ls.instrumentEn) : (gu ? loc.toolGu : loc.toolEn);
      document.getElementById('egds408-tool-line').textContent = (gu ? 'સાધન: ' : 'Instrument: ') + instrText;

      const lsBox = document.getElementById('egds408-linespec');
      if (lsBox && ls) {
        lsBox.style.display = 'grid';
        lsBox.innerHTML = `
          <div class="egds408-ls-item full">
            <span class="egds408-ls-seq">📐 ${gu ? `લાઈન ${ls.lineNumber} / ${total}` : `Line ${ls.lineNumber} of ${total}`} • ${esc(gu ? ls.sequenceGu : ls.sequenceEn)}</span>
          </div>
          <div class="egds408-ls-item">
            <span class="egds408-ls-lbl">${gu ? 'શરૂઆત (Start)' : 'Start Point'}</span>
            <span class="egds408-ls-val egds408-mono">${esc(ls.startPoint)}</span>
          </div>
          <div class="egds408-ls-item">
            <span class="egds408-ls-lbl">${gu ? 'અંત (End)' : 'End Point'}</span>
            <span class="egds408-ls-val egds408-mono">${esc(ls.endPoint)}</span>
          </div>
          <div class="egds408-ls-item">
            <span class="egds408-ls-lbl">${gu ? 'લંબાઈ / માપ' : 'Length / Size'}</span>
            <span class="egds408-ls-val egds408-mono">${esc(ls.length)}</span>
          </div>
          <div class="egds408-ls-item">
            <span class="egds408-ls-lbl">${gu ? 'ખૂણો / દિશા' : 'Angle / Direction'}</span>
            <span class="egds408-ls-val">${esc(gu ? ls.angleGu : ls.angleEn)}</span>
          </div>
        `;
      } else if (lsBox) {
        lsBox.style.display = 'none';
      }

      const ul = document.getElementById('egds408-bullets');
      ul.innerHTML = '';
      const subnav = document.getElementById('egds408-subnav');
      if (activeSubAction) {
        subnav.style.display = 'flex';
        subnav.replaceChildren();
        const prevLine = document.createElement('button');
        prevLine.type = 'button';
        prevLine.textContent = gu ? '← અગાઉની લાઇન' : '← Previous line';
        prevLine.disabled = sheetState.subActionIndex <= 1;
        prevLine.onclick = () => { stopAuto(); sheetState.subActionIndex = Math.max(1, sheetState.subActionIndex - 1); renderDrawing(); renderUI(); };
        const lineStatus = document.createElement('span');
        lineStatus.className = 'egds408-subnav-status';
        lineStatus.textContent = gu
          ? `ઓપરેશન ${sheetState.subActionIndex} / ${nestedActions.length}`
          : `Operation ${sheetState.subActionIndex} / ${nestedActions.length}`;
        const nextLine = document.createElement('button');
        nextLine.type = 'button';
        nextLine.textContent = gu ? 'આગળની લાઇન →' : 'Next line →';
        nextLine.disabled = sheetState.subActionIndex >= nestedActions.length;
        nextLine.onclick = () => { stopAuto(); sheetState.subActionIndex = Math.min(nestedActions.length, sheetState.subActionIndex + 1); renderDrawing(); renderUI(); };
        subnav.append(prevLine, lineStatus, nextLine);

        const item = document.createElement('li');
        const actionTitle = document.createElement('strong');
        actionTitle.className = 'egds408-substep-title';
        actionTitle.textContent = `${sheetState.subActionIndex}. ${gu ? (activeSubAction.titleGu || activeSubAction.title) : activeSubAction.title}`;
        const actionInstruction = document.createElement('span');
        actionInstruction.className = 'egds408-substep-instruction';
        actionInstruction.textContent = gu
          ? (activeSubAction.instructionGu || activeSubAction.gu || loc.instGu)
          : (activeSubAction.instruction || loc.instEn);
        item.append(actionTitle, actionInstruction);
        ul.appendChild(item);
      } else {
        subnav.style.display = 'none';
        subnav.replaceChildren();
        const li1 = document.createElement('li');
        li1.textContent = gu ? loc.instGu : loc.instEn;
        ul.appendChild(li1);
      }
      const formulaToShow = activeSubAction && activeSubAction.formula ? activeSubAction.formula : st.formula;
      if (formulaToShow) {
        const li2 = document.createElement('li');
        li2.textContent = formulaToShow;
        ul.appendChild(li2);
      }
      const calcBox = document.getElementById('egds408-calculations');
      if (calcBox) {
        calcBox.replaceChildren();
        const calcLines = Array.isArray(model.calcLines) ? model.calcLines.filter(Boolean) : [];
        const sourceQuestion = model.sourceQuestionText || model.questionText || '';
        const sourceSolution = model.sourceSolutionText || model.solutionText || '';
        if (calcLines.length || sourceSolution || sourceQuestion) {
          calcBox.style.display = '';
          if (sourceQuestion) {
            const questionBlock = document.createElement('div');
            questionBlock.className = 'egds408-source-question';
            const questionLabel = document.createElement('span');
            questionLabel.className = 'egds408-source-question-label';
            questionLabel.textContent = gu ? 'પ્રશ્ન' : 'Question';
            questionBlock.appendChild(questionLabel);
            const questionText = document.createElement('span');
            questionText.textContent = String(sourceQuestion);
            questionBlock.appendChild(questionText);
            calcBox.appendChild(questionBlock);
          }
          const calcTitle = document.createElement('div');
          calcTitle.className = 'egds408-calcs-title';
          calcTitle.textContent = gu ? 'ગણતરી અને ઉકેલ' : 'Calculations & Solution';
          calcBox.appendChild(calcTitle);
          if (calcLines.length) {
            const calcList = document.createElement('ol');
            calcList.className = 'egds408-calcs-list';
            calcLines.forEach((line) => {
              const item = document.createElement('li');
              item.textContent = String(line);
              calcList.appendChild(item);
            });
            calcBox.appendChild(calcList);
          }
          if (sourceSolution) {
            const sourceText = document.createElement('div');
            sourceText.className = 'egds408-source-solution';
            sourceText.textContent = String(sourceSolution);
            calcBox.appendChild(sourceText);
          }
        } else {
          calcBox.style.display = 'none';
        }
      }
      const vNoteEl = document.getElementById('egds408-validation-note');
      if (vNoteEl) {
        const vNote = model.validationNote || '';
        if (vNote && model.validationStatus === 'VALIDATION_PENDING') {
          vNoteEl.style.display = 'block';
          vNoteEl.textContent = (gu ? '⚠ ચકાસણી નોંધ: ' : '⚠ Validation Notice: ') + vNote;
        } else {
          vNoteEl.style.display = 'none';
          vNoteEl.textContent = '';
        }
      }
      document.getElementById('egds408-tip').textContent = (gu ? '💡 નોંધ: ' : '💡 Tip: ') + (gu ? loc.tipGu : loc.tipEn);

      // Playback buttons
      document.getElementById('egds408-prev').disabled = sheetState.step <= 1 && (!activeSubAction || sheetState.subActionIndex <= 1);
      document.getElementById('egds408-next').disabled = sheetState.step >= total && (!activeSubAction || sheetState.subActionIndex >= nestedActions.length);
      const _lastBtnEl = document.getElementById('egds408-last');
      if (_lastBtnEl) { _lastBtnEl.disabled = sheetState.step >= total; _lastBtnEl.textContent = gu ? 'છેલ્લું ⏭' : 'Last ⏭'; }
      const _progFill = document.getElementById('egds408-prog-fill');
      if (_progFill) _progFill.style.width = `${Math.max(0, Math.min(100, (sheetState.step / Math.max(1, total)) * 100)).toFixed(1)}%`;
      document.getElementById('egds408-prev').textContent = gu ? '← Previous (પાછળ)' : '← Previous';
      document.getElementById('egds408-next').textContent = gu ? 'Next (આગળ) →' : 'Next →';
      document.getElementById('egds408-play').textContent = sheetState.playing ? (gu ? '▶ ચાલુ છે...' : '▶ Playing...') : '▶ Auto';
      document.getElementById('egds408-stop').disabled = !sheetState.playing;
      document.getElementById('egds408-replay').textContent = gu ? '↻ ફરી દોરો' : '↻ Replay';
      document.getElementById('egds408-slider').value = sheetState.step;
      document.getElementById('egds408-counter').textContent = activeSubAction
        ? `${sheetState.step} / ${total} · ${gu ? `લાઇન ${sheetState.subActionIndex}/${nestedActions.length}` : `Line ${sheetState.subActionIndex}/${nestedActions.length}`}`
        : `${sheetState.step} / ${total}`;
      document.getElementById('egds408-list-heading').textContent = gu ? `બધા ${total} પગલાં (Step-by-Step)` : `All ${total} Steps`;

      // Checklist
      const listEl = document.getElementById('egds408-step-list');
      listEl.innerHTML = '';
      model.steps.forEach((item, i) => {
        const sNum = i + 1;
        const iloc = getStepLocalization(item, i, total);
        const isCur = sNum === sheetState.step;
        const isDone = sNum < sheetState.step;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'egds408-list-item' + (isCur ? ' current' : (isDone ? ' done' : ''));
        btn.innerHTML = `
          <span class="egds408-list-num">${isDone ? '✓' : sNum}</span>
          <span class="egds408-list-title">${esc(gu ? iloc.titleGu : iloc.titleEn)}</span>
          <span class="egds408-list-pen egds408-mono ${iloc.pencil === 'H' ? 'h' : ''}">${iloc.pencil}</span>
        `;
        btn.onclick = () => { stopAuto(); setStep(sNum); };
        listEl.appendChild(btn);
        if (isCur) {
          requestAnimationFrame(() => {
            const top = btn.offsetTop - listEl.offsetTop;
            if (top < listEl.scrollTop) listEl.scrollTop = top - 4;
            else if (top + btn.offsetHeight > listEl.scrollTop + listEl.clientHeight) {
              listEl.scrollTop = top + btn.offsetHeight - listEl.clientHeight + 4;
            }
          });
        }
      });

      const svg = document.getElementById('cumulativeDrawingSvg');
      if (svg) svg.style.width = `${Math.round(sheetState.zoom * 100)}%`;
      document.getElementById('egds408-zlabel').textContent = `${Math.round(sheetState.zoom * 100)}%`;
    }

    function setStep(n, subIndex) {
      sheetState.step = Math.max(1, Math.min(total, Number(n) || 1));
      const current = model.steps[sheetState.step - 1] || {};
      const actionCount = Array.isArray(current.subActions) ? current.subActions.length : 0;
      sheetState.subActionIndex = actionCount
        ? Math.max(1, Math.min(actionCount, Number(subIndex) || 1))
        : 1;
      renderDrawing();
      renderUI();
    }
    function advanceForward() {
      const current = model.steps[sheetState.step - 1] || {};
      const count = Array.isArray(current.subActions) ? current.subActions.length : 0;
      if (count && sheetState.subActionIndex < count) {
        sheetState.subActionIndex++;
        renderDrawing();
        renderUI();
        return true;
      }
      if (sheetState.step < total) { setStep(sheetState.step + 1); return true; }
      return false;
    }
    function advanceBackward() {
      if (sheetState.subActionIndex > 1) {
        sheetState.subActionIndex--;
        renderDrawing();
        renderUI();
        return true;
      }
      if (sheetState.step > 1) {
        const prior = model.steps[sheetState.step - 2] || {};
        const priorCount = Array.isArray(prior.subActions) ? prior.subActions.length : 0;
        setStep(sheetState.step - 1, priorCount || 1);
        return true;
      }
      return false;
    }
    function isAtEnd() {
      const current = model.steps[sheetState.step - 1] || {};
      const count = Array.isArray(current.subActions) ? current.subActions.length : 0;
      return sheetState.step >= total && (!count || sheetState.subActionIndex >= count);
    }
    function stopAuto() {
      if (sheetState.timer) { clearInterval(sheetState.timer); sheetState.timer = null; }
      sheetState.playing = false;
    }
    function startAuto() {
      if (sheetState.playing) return;
      if (isAtEnd()) setStep(1);
      sheetState.playing = true;
      renderUI();
      sheetState.timer = setInterval(() => {
        if (!advanceForward()) { stopAuto(); renderUI(); }
      }, sheetState.speedMs);
    }

    // Bind controls
    document.getElementById('egds408-back').onclick = () => {
      stopAuto();
      if (typeof openQuestionList === 'function') openQuestionList(chId, q.category || 'Sheet Questions');
    };
    document.getElementById('egds408-btn-lang').onclick = () => { sheetState.lang = sheetState.lang === 'gu' ? 'en' : 'gu'; renderUI(); };
    document.getElementById('egds408-btn-grid').onclick = () => { sheetState.showGrid = !sheetState.showGrid; renderDrawing(); renderUI(); };
    document.getElementById('egds408-btn-dims').onclick = () => { sheetState.showDims = !sheetState.showDims; renderDrawing(); renderUI(); };
    document.getElementById('egds408-btn-tools').onclick = () => { sheetState.showTools = !sheetState.showTools; renderDrawing(); renderUI(); };
    document.getElementById('egds408-reset').onclick = () => { stopAuto(); setStep(1); };
    document.getElementById('egds408-prev').onclick = () => { stopAuto(); advanceBackward(); };
    document.getElementById('egds408-next').onclick = () => { stopAuto(); advanceForward(); };
    const _lastBtnBind = document.getElementById('egds408-last');
    if (_lastBtnBind) _lastBtnBind.onclick = () => { stopAuto(); setStep(total); };
    document.getElementById('egds408-play').onclick = startAuto;
    document.getElementById('egds408-stop').onclick = () => { stopAuto(); renderUI(); };
    document.getElementById('egds408-replay').onclick = () => { renderDrawing(); };
    document.getElementById('egds408-full').onclick = () => {
      stopAuto();
      const last = model.steps[total - 1] || {};
      const lastCount = Array.isArray(last.subActions) ? last.subActions.length : 1;
      setStep(total, lastCount);
    };
    document.getElementById('egds408-speed').onchange = (e) => {
      sheetState.speedMs = Number(e.target.value);
      if (sheetState.playing) { stopAuto(); startAuto(); }
    };
    document.getElementById('egds408-slider').oninput = (e) => { stopAuto(); setStep(Number(e.target.value)); };
    document.getElementById('egds408-zin').onclick = () => { sheetState.zoom = Math.min(2.4, +(sheetState.zoom + 0.2).toFixed(1)); renderUI(); };
    document.getElementById('egds408-zout').onclick = () => { sheetState.zoom = Math.max(0.8, +(sheetState.zoom - 0.2).toFixed(1)); renderUI(); };
    document.getElementById('egds408-zfit').onclick = () => { sheetState.zoom = 1; renderUI(); };
    document.getElementById('egds408-btn-export').onclick = () => {
      const svg = document.getElementById('cumulativeDrawingSvg');
      if (!svg) return;
      const clone = svg.cloneNode(true);
      clone.setAttribute('width', String(vb.width * 2));
      clone.setAttribute('height', String(vb.height * 2));
      const src = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
      try {
        const blob = new Blob([src], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `EGD_${qid}_Step${sheetState.step}.svg`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch (_) {}
    };

    // Mouse + Touch pan & two-finger pinch-zoom + resize/orientation Fit recompute + keyboard shortcuts
    const vp = document.getElementById('egds408-viewport');
    let pan = false, sx = 0, sy = 0, sl = 0, st0 = 0, pinchDist = 0;
    vp.onmousedown = (e) => { pan = true; sx = e.pageX - vp.offsetLeft; sy = e.pageY - vp.offsetTop; sl = vp.scrollLeft; st0 = vp.scrollTop; };
    const onMouseUp = () => { pan = false; };
    window.addEventListener('mouseup', onMouseUp);
    vp.onmousemove = (e) => {
      if (!pan) return;
      e.preventDefault();
      vp.scrollLeft = sl - ((e.pageX - vp.offsetLeft) - sx);
      vp.scrollTop = st0 - ((e.pageY - vp.offsetTop) - sy);
    };
    const tDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    vp.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) pinchDist = tDist(e.touches);
    }, { passive: true });
    vp.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchDist > 0) {
        const d = tDist(e.touches);
        const ratio = d / pinchDist;
        if (Math.abs(ratio - 1) > 0.04) {
          sheetState.zoom = Math.max(0.8, Math.min(2.6, +(sheetState.zoom * ratio).toFixed(2)));
          pinchDist = d;
          renderUI();
        }
      }
    }, { passive: true });
    vp.addEventListener('touchend', () => { pinchDist = 0; }, { passive: true });

    const onResizeRefit = () => {
      if (!document.getElementById('egds408-viewport')) return;
      renderUI();
    };
    window.addEventListener('resize', onResizeRefit);
    window.addEventListener('orientationchange', onResizeRefit);

    if (window._egds408KeyHandler) window.removeEventListener('keydown', window._egds408KeyHandler);
    window._egds408KeyHandler = (e) => {
      if (!document.getElementById('egds408-viewport')) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowRight') { stopAuto(); advanceForward(); }
      else if (e.key === 'ArrowLeft') { stopAuto(); advanceBackward(); }
      else if (e.key === ' ') { e.preventDefault(); if (sheetState.playing) { stopAuto(); renderUI(); } else startAuto(); }
    };
    window.addEventListener('keydown', window._egds408KeyHandler);

    window.__egds408ActiveCleanup = () => {
      try { stopAuto(); } catch (_) {}
      try { if (sheetState.animFrame) { cancelAnimationFrame(sheetState.animFrame); sheetState.animFrame = null; } } catch (_) {}
      try { window.removeEventListener('mouseup', onMouseUp); } catch (_) {}
      try { window.removeEventListener('resize', onResizeRefit); } catch (_) {}
      try { window.removeEventListener('orientationchange', onResizeRefit); } catch (_) {}
      try { if (window._egds408KeyHandler) { window.removeEventListener('keydown', window._egds408KeyHandler); window._egds408KeyHandler = null; } } catch (_) {}
      ['layer-tools', 'layer-construction', 'layer-projectors', 'layer-objects', 'layer-dimensions', 'layer-points', 'layer-pencil'].forEach((lid) => {
        const el = document.getElementById(lid);
        if (el) el.innerHTML = '';
      });
    };

    // Keep EGDSheetStudio global compatible with existing app hooks
    window.EGDSheetStudio = Object.assign(window.EGDSheetStudio || {}, {
      q, model, totalSteps: total,
      stopTimer: stopAuto,
      jump: (n) => { stopAuto(); setStep(Number(n) || 1); },
      next: () => { stopAuto(); advanceForward(); },
      prev: () => { stopAuto(); advanceBackward(); },
      reset: () => { stopAuto(); setStep(1); },
      applyViewBox: () => {},
      renderStep: () => { renderDrawing(); renderUI(); }
    });
    Object.defineProperties(window.EGDSheetStudio, {
      currentStep: { configurable: true, enumerable: true, get: () => sheetState.step, set: (v) => { stopAuto(); setStep(Number(v) || 1); } },
      currentSubAction: { configurable: true, enumerable: true, get: () => sheetState.subActionIndex }
    });

    renderDrawing();
    renderUI();
  }

  function cleanupActiveSheet() {
    if (typeof window.__egds408ActiveCleanup === 'function') {
      try { window.__egds408ActiveCleanup(); } catch (_) {}
      window.__egds408ActiveCleanup = null;
    }
  }

  window.EGD_INTERACTIVE_SHEET_V408 = {
    version: '4.2.3',
    mountExactSheetV408,
    cleanupActiveSheet
  };
})();
