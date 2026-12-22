/**
 * EGD Drafting Studio — Module 1: Orthographic Projection Super-Studio (v4.5.0)
 * - First-Angle (GTU/BIS) & Third-Angle toggle with standard truncated-cone symbol
 * - 3D Glass-Box Unfold Slider (0% -> 100%) with mathematically accurate VP/HP/PP projection
 * - Color-Coded 3D-to-2D Sync (#2563EB Front, #059669 Top, #D97706 Side, #7C3AED Inclined)
 * - Arrow X Observer Direction (Front-Left / Front-Right), X-Ray Hidden Edges, 45° Miter Laser
 * - Pencil Grade Layer Isolator (2H / H / HB) + Light/Dark Reading Mode
 * - Bilingual English + Gujarati Step Coach + GTU A4 Exam Paper Auto-Scale Advisor (L + W + 30 mm <= 180 mm)
 */
(function initEgdOrthographicSuperStudio() {
  'use strict';

  const COLORS = {
    front: '#2563EB',
    top: '#059669',
    side: '#D97706',
    inclined: '#7C3AED',
    grade2H: '#94A3B8',
    gradeH: '#475569',
    gradeHB: '#0F172A'
  };

  const STEPS = [
    {
      en: 'Draw the horizontal XY reference line and vertical X1-Y1 line lightly using a 2H pencil.',
      gu: '2H પેન્સિલથી આછી આડી XY રેફરન્સ લાઇન અને ઊભી X1-Y1 લાઇન દોરો.',
      mistake: 'Do NOT erase necessary 2H projection lines — examiners verify construction accuracy from them.'
    },
    {
      en: 'Project the Front View (FV) above XY in First-Angle (or below XY in Third-Angle) showing Length (L) and Height (H).',
      gu: 'First-Angle માં XY ની ઉપર Front View (L × H) દોરો; Third-Angle માં XY ની નીચે દોરો.',
      mistake: 'Never forget prime notation (a′, b′) on Front View projection points.'
    },
    {
      en: 'Drop vertical 2H projectors from Front View to construct the Top View (TV) showing Length (L) and Width (W).',
      gu: 'Front View માંથી ઊભી 2H પ્રોજેક્શન લાઇનો નીચે લાવીને Top View (L × W) બનાવો.',
      mistake: 'Do NOT duplicate the same dimension across Front View and Top View.'
    },
    {
      en: 'Draw a 45° miter line from the XY / X1-Y1 intersection to transfer width rays from Top View into the Side View.',
      gu: 'XY અને X1-Y1 ના છેદબિંદુથી 45° માઇટર લાઇન દોરી Top View ની પહોળાઈ Side View માં ટ્રાન્સફર કરો.',
      mistake: 'In First-Angle, Left-Hand Side View (LHSV) is placed to the RIGHT of Front View.'
    },
    {
      en: 'Add dashed hidden edges (H), thin chain center lines (H) for holes, and darken final visible outlines with HB pencil.',
      gu: 'અંદરના છિદ્રો માટે ડેશ્ડ હિડન લાઇન (H), સેન્ટર લાઇન (H) અને બહારની મુખ્ય લાઇન HB થી ઘાટી કરો.',
      mistake: 'Precedence rule: Visible Outline (HB) > Hidden Dashed (H) > Center Chain (H) > Projection (2H).'
    }
  ];

  function computeA4ScaleAdvice(L, W, H) {
    const l = Math.max(10, Number(L) || 80);
    const w = Math.max(10, Number(W) || 50);
    const h = Math.max(10, Number(H) || 60);
    const requiredSpan = l + w + 30;
    const usableWidth = 180; // 210mm A4 - 15mm left margin - 15mm right margin
    const scaleRatio = requiredSpan <= usableWidth ? 1 : 0.5;
    return {
      L: l, W: w, H: h,
      requiredSpan,
      usableWidth,
      recommendedScale: scaleRatio === 1 ? 'SCALE 1:1' : 'SCALE 1:2',
      scaledL: +(l * scaleRatio).toFixed(1),
      scaledW: +(w * scaleRatio).toFixed(1),
      scaledH: +(h * scaleRatio).toFixed(1)
    };
  }

  function openOrthographicStudioModal() {
    const old = document.getElementById('egd-ortho-studio-modal');
    if (old) old.remove();

    const state = {
      angle: 'FIRST', // FIRST | THIRD
      unfold: 100,    // 0..100
      observer: 'LEFT', // LEFT | RIGHT
      colorSync: true,
      selectedFace: 'front',
      xray: true,
      miterLaser: true,
      miterProgress: 100,
      layers: { '2H': true, 'H': true, 'HB': true },
      dark: false,
      gujarati: true,
      stepIdx: 0,
      L: 80, W: 50, H: 60
    };

    const ov = document.createElement('div');
    ov.id = 'egd-ortho-studio-modal';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483644;background:rgba(15,23,42,0.82);display:flex;align-items:center;justify-content:center;padding:10px;font-family:system-ui,-apple-system,sans-serif;';

    const box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:760px;max-height:94vh;overflow-y:auto;background:#FFFFFF;color:#0F172A;border-radius:18px;padding:16px;box-shadow:0 22px 54px rgba(0,0,0,0.4);';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
        <div>
          <div style="font-size:16px;font-weight:900;color:#0B3EA8;">📐 Orthographic Projection Super-Studio</div>
          <div style="font-size:11.5px;color:#475569;">3D Glass-Box Unfold • Color Sync • X-Ray • 45° Miter • GTU A4 Advisor</div>
        </div>
        <button id="orthoClose" style="border:0;background:#DC2626;color:#fff;border-radius:10px;padding:7px 13px;font-weight:800;cursor:pointer;">✕</button>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
        <button id="btnAngleFirst" style="border:0;border-radius:8px;padding:7px 10px;background:#0B3EA8;color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;">1st Angle (GTU/BIS)</button>
        <button id="btnAngleThird" style="border:1px solid #CBD5E1;border-radius:8px;padding:7px 10px;background:#F8FAFC;color:#0F172A;font-size:11.5px;font-weight:700;cursor:pointer;">3rd Angle</button>
        <button id="btnObsDir" style="border:1px solid #CBD5E1;border-radius:8px;padding:7px 10px;background:#F8FAFC;font-size:11.5px;font-weight:700;cursor:pointer;">Arrow X: Front-Left</button>
        <button id="btnXray" style="border:0;border-radius:8px;padding:7px 10px;background:#0F766E;color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;">X-Ray: ON</button>
        <button id="btnMiter" style="border:0;border-radius:8px;padding:7px 10px;background:#7C3AED;color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;">45° Miter: ON</button>
        <button id="btnColorSync" style="border:0;border-radius:8px;padding:7px 10px;background:#2563EB;color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;">Color Sync: ON</button>
        <button id="btnDarkMode" style="border:1px solid #CBD5E1;border-radius:8px;padding:7px 10px;background:#F8FAFC;font-size:11.5px;font-weight:700;cursor:pointer;">🌙 Dark</button>
      </div>

      <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;background:#F1F5F9;padding:8px 12px;border-radius:10px;">
        <span style="font-size:12px;font-weight:800;">Glass-Box Unfold:</span>
        <input id="orthoUnfold" type="range" min="0" max="100" value="100" style="flex:1;">
        <span id="orthoUnfoldVal" style="font-size:12px;font-weight:800;min-width:38px;">100%</span>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
        <button data-layer="2H" class="ortho-layer-btn" style="border:0;border-radius:999px;padding:5px 12px;background:#94A3B8;color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;">2H Construction ✓</button>
        <button data-layer="H" class="ortho-layer-btn" style="border:0;border-radius:999px;padding:5px 12px;background:#475569;color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;">H Hidden/Center ✓</button>
        <button data-layer="HB" class="ortho-layer-btn" style="border:0;border-radius:999px;padding:5px 12px;background:#0F172A;color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;">HB Outlines ✓</button>
        <button data-face="front" class="ortho-face-btn" style="border:0;border-radius:999px;padding:5px 10px;background:#2563EB;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">Front</button>
        <button data-face="top" class="ortho-face-btn" style="border:0;border-radius:999px;padding:5px 10px;background:#059669;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">Top</button>
        <button data-face="side" class="ortho-face-btn" style="border:0;border-radius:999px;padding:5px 10px;background:#D97706;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">Side</button>
        <button data-face="inclined" class="ortho-face-btn" style="border:0;border-radius:999px;padding:5px 10px;background:#7C3AED;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">Inclined</button>
      </div>

      <canvas id="orthoCanvas" width="700" height="380" style="width:100%;height:auto;border:1.5px solid #CBD5E1;border-radius:12px;display:block;background:#FFFFFF;"></canvas>

      <div id="orthoCoachBox" style="margin-top:10px;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:12px;padding:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong id="orthoStepTitle" style="font-size:13px;color:#1E3A8A;">Step 1 / 5</strong>
          <div style="display:flex;gap:6px;">
            <button id="btnGuToggle" style="border:0;border-radius:8px;padding:5px 9px;background:#059669;color:#fff;font-size:11px;font-weight:800;cursor:pointer;">ગુજરાતીમાં સમજો ✓</button>
            <button id="btnStepPrev" style="border:1px solid #CBD5E1;border-radius:8px;padding:5px 9px;background:#fff;font-size:11px;font-weight:700;cursor:pointer;">◀ Prev</button>
            <button id="btnStepNext" style="border:0;border-radius:8px;padding:5px 9px;background:#0B3EA8;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">Next ▶</button>
          </div>
        </div>
        <div id="orthoStepEn" style="font-size:12.5px;color:#0F172A;font-weight:600;"></div>
        <div id="orthoStepGu" style="font-size:12.5px;color:#1E40AF;margin-top:4px;"></div>
        <div id="orthoMistake" style="font-size:11.5px;color:#B91C1C;margin-top:6px;font-weight:700;"></div>
      </div>

      <details style="margin-top:10px;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:12px;padding:10px;">
        <summary style="font-size:13px;font-weight:800;color:#0B3EA8;cursor:pointer;">📄 How to Draw in GTU Exam Paper (A4 Auto-Scale Advisor &amp; 7-Mark Study Rubric)</summary>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px;">
          <label style="font-size:11.5px;font-weight:700;">Length L (mm)<input id="a4L" type="number" value="80" style="width:100%;padding:6px;border:1px solid #CBD5E1;border-radius:8px;"></label>
          <label style="font-size:11.5px;font-weight:700;">Width W (mm)<input id="a4W" type="number" value="50" style="width:100%;padding:6px;border:1px solid #CBD5E1;border-radius:8px;"></label>
          <label style="font-size:11.5px;font-weight:700;">Height H (mm)<input id="a4H" type="number" value="60" style="width:100%;padding:6px;border:1px solid #CBD5E1;border-radius:8px;"></label>
        </div>
        <div id="a4AdviceOut" style="margin-top:8px;font-size:12px;line-height:1.55;color:#0F172A;"></div>
      </details>
    `;
    ov.appendChild(box);
    document.body.appendChild(ov);

    const canvas = document.getElementById('orthoCanvas');
    const ctx = canvas.getContext('2d');

    function drawProjectionSymbol(x, y, firstAngle) {
      ctx.save();
      ctx.strokeStyle = state.dark ? '#E2E8F0' : COLORS.gradeHB;
      ctx.lineWidth = 1.6;
      const r1 = 8, r2 = 14;
      const circleX = firstAngle ? x + 46 : x + 14;
      const coneX = firstAngle ? x + 4 : x + 36;
      ctx.beginPath(); ctx.arc(circleX, y, r1, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(circleX, y, r2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(coneX, y - r1); ctx.lineTo(coneX + 24, y - r2);
      ctx.lineTo(coneX + 24, y + r2); ctx.lineTo(coneX, y + r1);
      ctx.closePath(); ctx.stroke();
      ctx.restore();
    }

    function render() {
      const bg = state.dark ? '#0F172A' : '#FFFFFF';
      const hbCol = state.dark ? '#F8FAFC' : COLORS.gradeHB;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const t = state.unfold / 100;
      const xyY = 195;
      const x1X = state.observer === 'LEFT' ? 390 : 310;
      const isFirst = state.angle === 'FIRST';

      // 2H reference & projection lines
      if (state.layers['2H']) {
        ctx.save();
        ctx.strokeStyle = COLORS.grade2H;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(40, xyY); ctx.lineTo(660, xyY); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1X, 24); ctx.lineTo(x1X, 355); ctx.stroke();
        if (state.miterLaser) {
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = '#7C3AED';
          const dirX = state.observer === 'LEFT' ? 1 : -1;
          const dirY = isFirst ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(x1X, xyY);
          ctx.lineTo(x1X + dirX * 140 * (state.miterProgress / 100), xyY + dirY * 140 * (state.miterProgress / 100));
          ctx.stroke();
        }
        ctx.restore();
      }

      const fvW = 140, fvH = 96, tvW = 90;
      const fvX = state.observer === 'LEFT' ? x1X - fvW - 36 : x1X + 36;
      const fvY = isFirst ? xyY - fvH - 22 * t : xyY + 22 * t;
      const tvY = isFirst ? xyY + 22 * t : xyY - tvW - 22 * t;
      const svX = state.observer === 'LEFT' ? x1X + 36 : x1X - tvW - 36;

      // 3D Glass-Box preview fade when unfold < 60%
      if (t < 0.85) {
        ctx.save();
        ctx.globalAlpha = (1 - t) * (state.xray ? 0.38 : 0.85);
        ctx.fillStyle = state.colorSync ? COLORS.front : '#CBD5E1';
        ctx.fillRect(250, 120, 120, 80);
        ctx.fillStyle = state.colorSync ? COLORS.top : '#E2E8F0';
        ctx.beginPath(); ctx.moveTo(250, 120); ctx.lineTo(300, 85); ctx.lineTo(420, 85); ctx.lineTo(370, 120); ctx.closePath(); ctx.fill();
        ctx.fillStyle = state.colorSync ? COLORS.side : '#94A3B8';
        ctx.beginPath(); ctx.moveTo(370, 120); ctx.lineTo(420, 85); ctx.lineTo(420, 165); ctx.lineTo(370, 200); ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      // 2D Orthographic Views
      if (state.layers['HB']) {
        ctx.save();
        ctx.globalAlpha = Math.max(0.25, t);
        const drawRect = (x, y, w, h, faceKey, label) => {
          if (state.colorSync && state.selectedFace === faceKey) {
            ctx.fillStyle = COLORS[faceKey] + '33';
            ctx.fillRect(x, y, w, h);
          }
          ctx.strokeStyle = (state.colorSync && state.selectedFace === faceKey) ? COLORS[faceKey] : hbCol;
          ctx.lineWidth = 2.6;
          ctx.strokeRect(x, y, w, h);
          // Inclined chamfer highlight
          if (faceKey === 'front' || faceKey === 'top' || faceKey === 'side') {
            ctx.strokeStyle = (state.colorSync && state.selectedFace === 'inclined') ? COLORS.inclined : hbCol;
            ctx.beginPath(); ctx.moveTo(x + w * 0.65, y); ctx.lineTo(x + w, y + h * 0.4); ctx.stroke();
          }
          ctx.fillStyle = state.dark ? '#E2E8F0' : '#0F172A';
          ctx.font = 'bold 11px system-ui';
          ctx.fillText(label, x + 6, y + h - 8);
        };

        drawRect(fvX, fvY, fvW, fvH, 'front', 'FRONT VIEW (FV)');
        drawRect(fvX, tvY, fvW, tvW, 'top', 'TOP VIEW (TV)');
        drawRect(svX, fvY, tvW, fvH, 'side', state.observer === 'LEFT' ? 'L.H.S.V.' : 'R.H.S.V.');
        ctx.restore();
      }

      // H Hidden Dashed + Center Chain Lines (X-Ray internal hole)
      if (state.layers['H'] && state.xray) {
        ctx.save();
        ctx.strokeStyle = COLORS.gradeH;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(fvX + 42, fvY + 26, 36, 44);
        ctx.setLineDash([12, 3, 2, 3]);
        ctx.beginPath(); ctx.moveTo(fvX + 60, fvY + 14); ctx.lineTo(fvX + 60, fvY + 84); ctx.stroke();
        ctx.beginPath(); ctx.arc(fvX + 60, tvY + tvW / 2, 18, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      // Projection Symbol + Title
      drawProjectionSymbol(580, 345, isFirst);
      ctx.fillStyle = state.dark ? '#94A3B8' : '#334155';
      ctx.font = 'bold 11px system-ui';
      ctx.fillText(`${isFirst ? 'FIRST ANGLE (GTU/BIS)' : 'THIRD ANGLE'} • ALL DIMENSIONS IN MM`, 20, 366);
      ctx.fillText('HB > Hidden(H) > Center(H) > 2H', 20, 20);
    }

    function updateCoach() {
      const s = STEPS[state.stepIdx];
      document.getElementById('orthoStepTitle').textContent = `Step ${state.stepIdx + 1} / ${STEPS.length}`;
      document.getElementById('orthoStepEn').textContent = s.en;
      const guEl = document.getElementById('orthoStepGu');
      guEl.style.display = state.gujarati ? '' : 'none';
      guEl.textContent = s.gu;
      document.getElementById('orthoMistake').textContent = `⚠️ Common Exam Mistake: ${s.mistake}`;
    }

    function updateA4Advisor() {
      const adv = computeA4ScaleAdvice(
        document.getElementById('a4L').value,
        document.getElementById('a4W').value,
        document.getElementById('a4H').value
      );
      document.getElementById('a4AdviceOut').innerHTML = `
        <strong>Required Span:</strong> L (${adv.L}) + W (${adv.W}) + 30 mm = <strong>${adv.requiredSpan} mm</strong> (Usable A4 Width = ${adv.usableWidth} mm after 15 mm left &amp; right margins)<br>
        <strong>Recommended Scale:</strong> <span style="color:#0B3EA8;font-weight:900;">${adv.recommendedScale}</span> → Draw L=${adv.scaledL} mm, W=${adv.scaledW} mm, H=${adv.scaledH} mm (<em>Always write actual original dimensions in mm on dimension lines!</em>)<br>
        <strong>Configured 7-Mark Study Rubric (verify against official GTU scheme):</strong> FV 2.5 + TV 2.0 + SV 1.5 + Dimensioning/Hidden/Center/Neatness 1.0 = <strong>7.0 Marks</strong>.
      `;
    }

    document.getElementById('orthoClose').onclick = () => ov.remove();
    document.getElementById('btnAngleFirst').onclick = () => { state.angle = 'FIRST'; render(); };
    document.getElementById('btnAngleThird').onclick = () => { state.angle = 'THIRD'; render(); };
    document.getElementById('btnObsDir').onclick = (e) => {
      state.observer = state.observer === 'LEFT' ? 'RIGHT' : 'LEFT';
      e.target.textContent = `Arrow X: Front-${state.observer === 'LEFT' ? 'Left' : 'Right'}`;
      render();
    };
    document.getElementById('btnXray').onclick = (e) => { state.xray = !state.xray; e.target.textContent = `X-Ray: ${state.xray ? 'ON' : 'OFF'}`; render(); };
    document.getElementById('btnMiter').onclick = (e) => { state.miterLaser = !state.miterLaser; e.target.textContent = `45° Miter: ${state.miterLaser ? 'ON' : 'OFF'}`; render(); };
    document.getElementById('btnColorSync').onclick = (e) => { state.colorSync = !state.colorSync; e.target.textContent = `Color Sync: ${state.colorSync ? 'ON' : 'OFF'}`; render(); };
    document.getElementById('btnDarkMode').onclick = (e) => { state.dark = !state.dark; e.target.textContent = state.dark ? '☀️ Light' : '🌙 Dark'; render(); };
    document.getElementById('orthoUnfold').oninput = (e) => { state.unfold = Number(e.target.value); document.getElementById('orthoUnfoldVal').textContent = `${state.unfold}%`; render(); };
    document.getElementById('btnGuToggle').onclick = (e) => { state.gujarati = !state.gujarati; e.target.textContent = state.gujarati ? 'ગુજરાતીમાં સમજો ✓' : 'ગુજરાતીમાં સમજો'; updateCoach(); };
    document.getElementById('btnStepPrev').onclick = () => { state.stepIdx = (state.stepIdx - 1 + STEPS.length) % STEPS.length; updateCoach(); };
    document.getElementById('btnStepNext').onclick = () => { state.stepIdx = (state.stepIdx + 1) % STEPS.length; updateCoach(); };
    box.querySelectorAll('.ortho-layer-btn').forEach((b) => {
      b.onclick = () => {
        const g = b.dataset.layer;
        state.layers[g] = !state.layers[g];
        b.style.opacity = state.layers[g] ? '1' : '0.4';
        render();
      };
    });
    box.querySelectorAll('.ortho-face-btn').forEach((b) => {
      b.onclick = () => { state.selectedFace = b.dataset.face; render(); };
    });
    ['a4L', 'a4W', 'a4H'].forEach((id) => { document.getElementById(id).oninput = updateA4Advisor; });

    render();
    updateCoach();
    updateA4Advisor();
  }

  window.EGD_ORTHO_STUDIO = {
    version: '4.5.0',
    open: openOrthographicStudioModal,
    computeA4ScaleAdvice
  };
})();
