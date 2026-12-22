/**
 * EGD Drafting Studio — Module 2: A2 Drawing Sheet & College Lab Sketchbook Builder (v4.5.0)
 * - A2 Mode: 594x420mm Landscape (1188x840 px @ 2 px/mm), margins 40/10/10/10 mm, inner 544x400 mm,
 *   Title Block 185x65 mm at X=399mm, Y=345mm (flush bottom-right), safe diagram bounding box.
 * - Sketchbook Mode: 275x347mm Portrait (550x694 px @ 2 px/mm), margins 15/10/10/10 mm, 25mm header strip.
 * - Native Encrypted PDF Save via window.EgdSheetBridge.saveSheetPngAsEncryptedPdf(...)
 */
(function initEgdSheetBuilder() {
  'use strict';

  const STORAGE_KEY = 'egd_sheet_student_details_v450';

  function loadStudentDetails() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch (_) {
      return {};
    }
  }

  function saveStudentDetails(obj) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch (_) {}
  }

  function todayDDMMYYYY() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  function openSheetBuilderModal(initialTitle = '') {
    const old = document.getElementById('egd-sheet-builder-modal');
    if (old) old.remove();

    const saved = loadStudentDetails();
    const state = {
      mode: 'A2', // A2 | SKETCHBOOK
      scaleMode: 'AUTO-FIT', // 1:1 | 1:2 | AUTO-FIT
      show2H: true,
      panX: 0,
      panY: 0,
      details: {
        studentName: saved.studentName || '',
        enrollment: saved.enrollment || '',
        college: saved.college || 'GEC RAJKOT',
        branchSem: saved.branchSem || 'B.E. SEM-1 (EGD)',
        sheetNo: saved.sheetNo || 'SHEET-01',
        title: initialTitle || saved.title || 'ORTHOGRAPHIC PROJECTION',
        date: saved.date || todayDDMMYYYY(),
        scale: saved.scale || '1:1'
      }
    };

    const ov = document.createElement('div');
    ov.id = 'egd-sheet-builder-modal';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483644;background:rgba(15,23,42,0.82);display:flex;align-items:center;justify-content:center;padding:10px;font-family:system-ui,-apple-system,sans-serif;';
    const box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:780px;max-height:94vh;overflow-y:auto;background:#FFFFFF;color:#0F172A;border-radius:18px;padding:16px;';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div>
          <div style="font-size:16px;font-weight:900;color:#0B3EA8;">📐 A2 Sheet &amp; Sketchbook Builder</div>
          <div style="font-size:11.5px;color:#475569;">A2 (594×420mm Landscape) • College Sketchbook (275×347mm Portrait) • Encrypted Vault PDF</div>
        </div>
        <button id="sbClose" style="border:0;background:#DC2626;color:#fff;border-radius:10px;padding:7px 13px;font-weight:800;cursor:pointer;">✕</button>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
        <button id="sbModeA2" style="border:0;border-radius:8px;padding:7px 12px;background:#0B3EA8;color:#fff;font-size:12px;font-weight:800;cursor:pointer;">A2 Sheet (594×420mm)</button>
        <button id="sbModeSketch" style="border:1px solid #CBD5E1;border-radius:8px;padding:7px 12px;background:#F8FAFC;font-size:12px;font-weight:700;cursor:pointer;">Sketchbook (275×347mm)</button>
        <button id="sbScale11" style="border:1px solid #CBD5E1;border-radius:8px;padding:7px 10px;background:#F8FAFC;font-size:11.5px;font-weight:700;cursor:pointer;">SCALE 1:1</button>
        <button id="sbScale12" style="border:1px solid #CBD5E1;border-radius:8px;padding:7px 10px;background:#F8FAFC;font-size:11.5px;font-weight:700;cursor:pointer;">SCALE 1:2</button>
        <button id="sbScaleFit" style="border:0;border-radius:8px;padding:7px 10px;background:#0F766E;color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;">AUTO-FIT</button>
        <button id="sb2HToggle" style="border:1px solid #CBD5E1;border-radius:8px;padding:7px 10px;background:#F8FAFC;font-size:11.5px;font-weight:700;cursor:pointer;">2H + HB</button>
        <button id="sbSavePdf" style="border:0;border-radius:8px;padding:7px 14px;background:#15803D;color:#fff;font-size:12px;font-weight:800;cursor:pointer;">🔒 Create &amp; Save Sheet PDF</button>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:6px;margin-bottom:10px;">
        <input id="sbName" placeholder="Student Name" value="${state.details.studentName}" style="padding:7px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;">
        <input id="sbEnroll" placeholder="Enrollment No." value="${state.details.enrollment}" style="padding:7px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;">
        <input id="sbCollege" placeholder="College" value="${state.details.college}" style="padding:7px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;">
        <input id="sbBranch" placeholder="Branch & Sem" value="${state.details.branchSem}" style="padding:7px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;">
        <input id="sbSheetNo" placeholder="Sheet No." value="${state.details.sheetNo}" style="padding:7px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;">
        <input id="sbTitle" placeholder="Problem Title" value="${state.details.title}" style="padding:7px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;">
        <input id="sbDate" placeholder="DD/MM/YYYY" value="${state.details.date}" style="padding:7px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;">
      </div>

      <canvas id="sbCanvas" width="1188" height="840" style="width:100%;height:auto;border:1.5px solid #94A3B8;border-radius:10px;background:#FFFFFF;"></canvas>
    `;
    ov.appendChild(box);
    document.body.appendChild(ov);

    const canvas = document.getElementById('sbCanvas');
    const ctx = canvas.getContext('2d');

    function syncInputs() {
      const up = (id) => String(document.getElementById(id).value || '').trim().toUpperCase();
      state.details = {
        studentName: up('sbName') || 'STUDENT NAME',
        enrollment: up('sbEnroll') || 'ENROLLMENT NO',
        college: up('sbCollege') || 'GEC RAJKOT',
        branchSem: up('sbBranch') || 'B.E. SEM-1 (EGD)',
        sheetNo: up('sbSheetNo') || 'SHEET-01',
        title: up('sbTitle') || 'ENGINEERING DRAWING',
        date: up('sbDate') || todayDDMMYYYY(),
        scale: state.scaleMode === 'AUTO-FIT' ? '1:1' : state.scaleMode
      };
      saveStudentDetails(state.details);
    }

    function renderSheet() {
      syncInputs();
      const pxPerMm = 2;
      const isA2 = state.mode === 'A2';
      canvas.width = isA2 ? 594 * pxPerMm : 275 * pxPerMm;   // 1188 or 550
      canvas.height = isA2 ? 420 * pxPerMm : 347 * pxPerMm;  // 840 or 694

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Outer sheet edge
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1;
      ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

      if (isA2) {
        // Margins: Left 40mm, Top 10mm, Right 10mm, Bottom 10mm -> Inner 544x400 mm
        const bx = 40 * pxPerMm, by = 10 * pxPerMm, bw = 544 * pxPerMm, bh = 400 * pxPerMm;
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.8;
        ctx.strokeRect(bx, by, bw, bh);

        // Title Block: 185x65 mm at X=399mm, Y=345mm (flush bottom-right of inner border)
        const tx = 399 * pxPerMm, ty = 345 * pxPerMm, tw = 185 * pxPerMm, th = 65 * pxPerMm;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(tx, ty, tw, th);
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(tx, ty, tw, th);

        // Title Block internal cells
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(tx, ty + 32); ctx.lineTo(tx + tw, ty + 32);
        ctx.moveTo(tx, ty + 64); ctx.lineTo(tx + tw, ty + 64);
        ctx.moveTo(tx, ty + 96); ctx.lineTo(tx + tw, ty + 96);
        ctx.moveTo(tx + 210, ty + 32); ctx.lineTo(tx + 210, ty + th);
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(state.details.college + ' — ' + state.details.branchSem, tx + 10, ty + 22);
        ctx.font = 'bold 13px monospace';
        ctx.fillText('TITLE: ' + state.details.title.slice(0, 26), tx + 10, ty + 53);
        ctx.font = '12px monospace';
        ctx.fillText('DRAWN BY: ' + state.details.studentName.slice(0, 18), tx + 10, ty + 84);
        ctx.fillText('ENROLL: ' + state.details.enrollment.slice(0, 18), tx + 10, ty + 116);
        ctx.fillText('SHEET: ' + state.details.sheetNo, tx + 218, ty + 53);
        ctx.fillText('SCALE: ' + state.details.scale, tx + 218, ty + 84);
        ctx.fillText('CHECKED: PROF.  DATE: ' + state.details.date, tx + 218, ty + 116);

        // Safe Drawing Bounding Box (strictly above Title Block Y=345mm so ZERO overlap)
        const safeW = bw - 60;
        const safeH = (345 - 10) * pxPerMm - 40;
        drawDiagramInsideSafeBox(bx + 30, by + 20, safeW, safeH);
      } else {
        // Sketchbook Portrait: 275x347mm, Margins Left 15, Top/Right/Bottom 10 -> Header 25mm
        const bx = 15 * pxPerMm, by = 10 * pxPerMm, bw = 250 * pxPerMm, bh = 327 * pxPerMm;
        const hh = 25 * pxPerMm;
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(bx, by + hh); ctx.lineTo(bx + bw, by + hh); ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(`${state.details.studentName} | ${state.details.enrollment}`, bx + 8, by + 18);
        ctx.fillText(`${state.details.sheetNo} | ${state.details.title.slice(0, 28)} | ${state.details.date} | SCALE ${state.details.scale}`, bx + 8, by + 38);

        drawDiagramInsideSafeBox(bx + 16, by + hh + 16, bw - 32, bh - hh - 32);
      }
    }

    function drawDiagramInsideSafeBox(x, y, w, h) {
      const factor = state.scaleMode === '1:2' ? 0.65 : 1.0;
      const cx = x + w / 2 + state.panX;
      const cy = y + h / 2 + state.panY;
      const dw = Math.min(w * 0.72, 460) * factor;
      const dh = Math.min(h * 0.68, 280) * factor;

      if (state.show2H) {
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx - dw / 2 - 30, cy); ctx.lineTo(cx + dw / 2 + 30, cy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy - dh / 2 - 20); ctx.lineTo(cx, cy + dh / 2 + 20); ctx.stroke();
      }
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(cx - dw * 0.42, cy - dh * 0.42, dw * 0.36, dh * 0.34);
      ctx.strokeRect(cx - dw * 0.42, cy + dh * 0.08, dw * 0.36, dh * 0.3);
      ctx.strokeRect(cx + dw * 0.08, cy - dh * 0.42, dw * 0.3, dh * 0.34);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('ALL DIMENSIONS ARE IN MM', x + 10, y + h - 8);
    }

    document.getElementById('sbClose').onclick = () => ov.remove();
    document.getElementById('sbModeA2').onclick = () => { state.mode = 'A2'; renderSheet(); };
    document.getElementById('sbModeSketch').onclick = () => { state.mode = 'SKETCHBOOK'; renderSheet(); };
    document.getElementById('sbScale11').onclick = () => { state.scaleMode = '1:1'; renderSheet(); };
    document.getElementById('sbScale12').onclick = () => { state.scaleMode = '1:2'; renderSheet(); };
    document.getElementById('sbScaleFit').onclick = () => { state.scaleMode = 'AUTO-FIT'; renderSheet(); };
    document.getElementById('sb2HToggle').onclick = (e) => { state.show2H = !state.show2H; e.target.textContent = state.show2H ? '2H + HB' : 'HB Only'; renderSheet(); };
    ['sbName', 'sbEnroll', 'sbCollege', 'sbBranch', 'sbSheetNo', 'sbTitle', 'sbDate'].forEach((id) => {
      document.getElementById(id).oninput = renderSheet;
    });

    document.getElementById('sbSavePdf').onclick = () => {
      renderSheet();
      const pngDataUrl = canvas.toDataURL('image/png');
      if (window.EgdSheetBridge && typeof window.EgdSheetBridge.saveSheetPngAsEncryptedPdf === 'function') {
        window.EgdSheetBridge.saveSheetPngAsEncryptedPdf(pngDataUrl, `${state.details.sheetNo}_${state.details.title}`, state.mode);
      } else {
        alert('Encrypted A2/Sketchbook PDF Vault saving is available inside the official EGD Drafting Studio Android App.');
      }
    };

    renderSheet();
  }

  window.EGD_SHEET_BUILDER = {
    version: '4.5.0',
    open: openSheetBuilderModal
  };
})();
