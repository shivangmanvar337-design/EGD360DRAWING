/**
 * EGD Drafting Studio — Modules 3 & 4: Exam Night Passing Package, 4-in-1 Tools & Free Practice Zone (v4.5.0)
 * - Exam Night Revision (Last 3 Days), GTU BE01000061 70-Marks Blueprint (recommended study priorities),
 *   Offline Starred Vault (Free items only), and 1 Explicit Free Demo Interactive Sheet.
 * - 4-in-1 Calculators: Scale & RF, Isometric Scale (0.8165xTL), Cone Sector Angle (R/L*360°), Projection of Lines Verifier.
 * - Free Practice Zone: Top 50 GTU Viva Flashcards, Missing Orthographic View Quiz, Top 20 AutoCAD Commands.
 */
(function initEgdExamAndTools() {
  'use strict';

  const STARRED_KEY = 'egd_offline_starred_v450';

  const AUTOCAD_TOP_20 = [
    { cmd: 'LINE (L)', desc: 'Draw straight line segments between points' },
    { cmd: 'PLINE (PL)', desc: 'Create continuous 2D polylines with unified width' },
    { cmd: 'OFFSET (O)', desc: 'Create parallel lines, concentric circles, or offset curves' },
    { cmd: 'TRIM (TR)', desc: 'Cut objects precisely at cutting edges' },
    { cmd: 'EXTEND (EX)', desc: 'Extend lines/arcs to meet boundary edges' },
    { cmd: 'ARRAY (AR)', desc: 'Create rectangular, polar, or path copies of geometry' },
    { cmd: 'HATCH (H)', desc: 'Fill closed sectional areas with engineering hatch patterns' },
    { cmd: 'DIMSTYLE (D)', desc: 'Configure arrow sizes (1:3), text height, and units' },
    { cmd: 'LAYER (LA)', desc: 'Manage 2H construction, H hidden/center, and HB outline layers' },
    { cmd: '@length<angle', desc: 'Relative polar coordinate entry (e.g., @50<30)' },
    { cmd: 'CIRCLE (C)', desc: 'Draw circle by center-radius, diameter, 2P, 3P, or TTR' },
    { cmd: 'ARC (A)', desc: 'Construct circular arcs using 3 points or start-center-end' },
    { cmd: 'FILLET (F)', desc: 'Round sharp corners with a specified arc radius' },
    { cmd: 'CHAMFER (CHA)', desc: 'Bevel edges at specified distances or angles' },
    { cmd: 'MIRROR (MI)', desc: 'Create symmetrical mirrored copies across an axis' },
    { cmd: 'ROTATE (RO)', desc: 'Rotate selected geometry around a base point' },
    { cmd: 'MOVE (M)', desc: 'Displace geometry by displacement vector' },
    { cmd: 'COPY (CO)', desc: 'Duplicate objects at specified base/target points' },
    { cmd: 'OSNAP (F3)', desc: 'Toggle precision object snaps (Endpoint, Midpoint, Center)' },
    { cmd: 'ORTHO (F8)', desc: 'Constrain cursor strictly to horizontal/vertical axes' }
  ];

  const VIVA_FLASHCARDS = [
    { q: 'What is Representative Fraction (RF)?', a: 'RF = Length of drawing / Actual length of object (dimensionless ratio).' },
    { q: 'In First-Angle Projection, where is the Top View placed?', a: 'Below the Front View (below XY line), because HP rotates 90° clockwise.' },
    { q: 'What is the ratio of Isometric Length to True Length?', a: '√(2/3) ≈ 0.8165 (81.65% of True Length).' },
    { q: 'What is the angle between isometric axes?', a: '120° between each pair of isometric axes (30° above horizontal for X and Z).' },
    { q: 'Which pencil grade is used for construction and projection lines?', a: '2H pencil (thin, light continuous lines).' },
    { q: 'Which pencil grade is used for final visible outlines?', a: 'HB pencil (thick, dark continuous lines).' },
    { q: 'What is the standard arrowhead proportion in BIS/GTU?', a: '1:3 ratio (width : length), closed and filled.' },
    { q: 'Define an Involute.', a: 'Curve traced by a point on a taut string as it unwinds from a circle or polygon without slipping.' },
    { q: 'Define a Cycloid.', a: 'Curve traced by a point on the circumference of a circle rolling along a straight line without slipping.' },
    { q: 'What is the eccentricity of an Ellipse, Parabola, and Hyperbola?', a: 'Ellipse: e < 1, Parabola: e = 1, Hyperbola: e > 1.' },
    { q: 'What is the sector angle formula for development of a cone?', a: 'θ = (Base Radius R / Slant Height L) × 360°.' },
    { q: 'What is the difference between Diagonal Scale and Plain Scale?', a: 'Plain scale measures 2 consecutive units; Diagonal scale measures 3 units (e.g., m, dm, cm).' }
  ];

  function calcScaleRF(drawingLen, actualLen, maxActual) {
    const d = Number(drawingLen);
    const a = Number(actualLen);
    const m = Number(maxActual);
    if (!Number.isFinite(d) || !Number.isFinite(a) || d <= 0 || a <= 0) {
      return { ok: false, error: 'Drawing length and actual length must be positive numbers.' };
    }
    const rf = d / a;
    const los = Number.isFinite(m) && m > 0 ? rf * m : 0;
    return { ok: true, rf: +rf.toFixed(6), los: +los.toFixed(3) };
  }

  function calcIsometric(trueLength) {
    const tl = Number(trueLength);
    if (!Number.isFinite(tl) || tl <= 0) return { ok: false, error: 'Enter a positive true length.' };
    return { ok: true, isometricLength: +(0.8165 * tl).toFixed(3) };
  }

  function calcConeSectorAngle(radius, slantHeight) {
    const r = Number(radius);
    const l = Number(slantHeight);
    if (!Number.isFinite(r) || !Number.isFinite(l) || r <= 0 || l <= 0 || r >= l) {
      return { ok: false, error: 'Base radius must be > 0 and strictly less than slant height.' };
    }
    return { ok: true, thetaDeg: +((r / l) * 360).toFixed(2) };
  }

  function verifyProjectionOfLines(tl, thetaDeg, phiDeg) {
    const L = Number(tl);
    const th = Number(thetaDeg);
    const ph = Number(phiDeg);
    if (!Number.isFinite(L) || L <= 0 || !Number.isFinite(th) || !Number.isFinite(ph) || th < 0 || ph < 0 || (th + ph) > 90) {
      return { ok: false, error: 'Ensure TL > 0 and θ + φ ≤ 90°.' };
    }
    const rad = Math.PI / 180;
    const planLen = +(L * Math.cos(th * rad)).toFixed(2);
    const elevLen = +(L * Math.cos(ph * rad)).toFixed(2);
    return { ok: true, trueLength: L, thetaDeg: th, phiDeg: ph, planLength: planLen, elevationLength: elevLen };
  }

  function getStarredItems() {
    try { return JSON.parse(localStorage.getItem(STARRED_KEY) || '[]'); } catch (_) { return []; }
  }

  function toggleStarredFreeItem(item) {
    if (!item || !item.id || item.isProOnly === true) return false; // Never star/cache Pro-only payloads for Free users
    const list = getStarredItems();
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) list.splice(idx, 1);
    else list.unshift({ id: item.id, title: item.title || item.id, statement: item.statement || '', textSolution: item.textSolution || '', savedAt: new Date().toISOString() });
    try { localStorage.setItem(STARRED_KEY, JSON.stringify(list.slice(0, 100))); } catch (_) {}
    return true;
  }

  function openToolsAndExamHub() {
    const old = document.getElementById('egd-tools-exam-modal');
    if (old) old.remove();
    let vivaIdx = 0;

    const ov = document.createElement('div');
    ov.id = 'egd-tools-exam-modal';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483644;background:rgba(15,23,42,0.82);display:flex;align-items:center;justify-content:center;padding:10px;font-family:system-ui,-apple-system,sans-serif;';
    const box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:720px;max-height:92vh;overflow-y:auto;background:#FFFFFF;color:#0F172A;border-radius:18px;padding:16px;';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div style="font-size:16px;font-weight:900;color:#0B3EA8;">🛠️ EGD Tools, Practice Zone &amp; Exam Night Hub</div>
        <button id="teClose" style="border:0;background:#DC2626;color:#fff;border-radius:10px;padding:7px 13px;font-weight:800;cursor:pointer;">✕</button>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
        
        <button id="openSheetBtn" style="border:0;border-radius:10px;padding:9px 12px;background:#0F766E;color:#fff;font-size:12px;font-weight:800;cursor:pointer;">📄 A2 / Sketchbook Builder</button>
      </div>

      <div style="background:#FEF3C7;border:1px solid #FDE68A;border-radius:12px;padding:12px;margin-bottom:12px;">
        <div style="font-size:13.5px;font-weight:900;color:#92400E;">⚡ Exam Night Revision — Last 3 Days (BE01000061 Recommended Study Strategy)</div>
        <div style="font-size:12px;color:#78350F;margin-top:4px;line-height:1.5;">
          <strong>Top 4 Chapters First (Recommended Study Priority):</strong> 1) Orthographic Projections • 2) Projection of Lines &amp; Planes • 3) Engineering Curves (Ellipse/Cycloid/Involute) • 4) Isometric Projections.<br>
          <em>Note: Recommended study blueprint based on past GTU exam trends — verify official GTU syllabus for exact semester weightage.</em>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-bottom:12px;">
        <div style="border:1px solid #E2E8F0;border-radius:12px;padding:10px;">
          <div style="font-weight:800;font-size:13px;color:#0B3EA8;">1. Scale &amp; RF Calculator</div>
          <div style="display:flex;gap:4px;margin-top:6px;">
            <input id="rfD" type="number" placeholder="Draw" value="5" style="width:33%;padding:6px;border:1px solid #CBD5E1;border-radius:6px;">
            <input id="rfA" type="number" placeholder="Actual" value="100" style="width:33%;padding:6px;border:1px solid #CBD5E1;border-radius:6px;">
            <input id="rfM" type="number" placeholder="Max" value="400" style="width:33%;padding:6px;border:1px solid #CBD5E1;border-radius:6px;">
          </div>
          <div id="rfOut" style="font-size:12px;margin-top:6px;font-weight:700;"></div>
        </div>

        <div style="border:1px solid #E2E8F0;border-radius:12px;padding:10px;">
          <div style="font-weight:800;font-size:13px;color:#059669;">2. Isometric Scale (0.8165 × TL)</div>
          <input id="isoTL" type="number" value="60" placeholder="True Length (mm)" style="width:100%;margin-top:6px;padding:6px;border:1px solid #CBD5E1;border-radius:6px;">
          <div id="isoOut" style="font-size:12px;margin-top:6px;font-weight:700;"></div>
        </div>

        <div style="border:1px solid #E2E8F0;border-radius:12px;padding:10px;">
          <div style="font-weight:800;font-size:13px;color:#D97706;">3. Cone Sector Angle θ = (R/L)×360°</div>
          <div style="display:flex;gap:6px;margin-top:6px;">
            <input id="coneR" type="number" value="25" placeholder="Radius R" style="width:50%;padding:6px;border:1px solid #CBD5E1;border-radius:6px;">
            <input id="coneL" type="number" value="75" placeholder="Slant L" style="width:50%;padding:6px;border:1px solid #CBD5E1;border-radius:6px;">
          </div>
          <div id="coneOut" style="font-size:12px;margin-top:6px;font-weight:700;"></div>
        </div>

        <div style="border:1px solid #E2E8F0;border-radius:12px;padding:10px;">
          <div style="font-weight:800;font-size:13px;color:#7C3AED;">4. Projection of Lines Verifier</div>
          <div style="display:flex;gap:4px;margin-top:6px;">
            <input id="lnTL" type="number" value="80" placeholder="TL" style="width:33%;padding:6px;border:1px solid #CBD5E1;border-radius:6px;">
            <input id="lnTh" type="number" value="30" placeholder="θ°" style="width:33%;padding:6px;border:1px solid #CBD5E1;border-radius:6px;">
            <input id="lnPh" type="number" value="45" placeholder="φ°" style="width:33%;padding:6px;border:1px solid #CBD5E1;border-radius:6px;">
          </div>
          <div id="lnOut" style="font-size:12px;margin-top:6px;font-weight:700;"></div>
        </div>
      </div>

      <div style="border:1px solid #BFDBFE;background:#EFF6FF;border-radius:12px;padding:12px;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:13px;color:#1E3A8A;">🎓 Free GTU Viva Flashcards</strong>
          <button id="vivaNext" style="border:0;border-radius:8px;padding:5px 10px;background:#0B3EA8;color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;">Next Card ▶</button>
        </div>
        <div id="vivaQ" style="font-size:13px;font-weight:800;margin-top:6px;"></div>
        <div id="vivaA" style="font-size:12.5px;color:#334155;margin-top:4px;"></div>
      </div>

      <details style="border:1px solid #E2E8F0;border-radius:12px;padding:10px;">
        <summary style="font-size:13px;font-weight:800;color:#0F172A;cursor:pointer;">💻 Top 20 GTU AutoCAD Commands Cheat-Sheet (FREE)</summary>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;margin-top:8px;">
          ${AUTOCAD_TOP_20.map((c) => `<div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:6px 8px;font-size:11.5px;"><strong>${c.cmd}</strong>: ${c.desc}</div>`).join('')}
        </div>
      </details>
    `;
    ov.appendChild(box);
    document.body.appendChild(ov);

    const refreshCalcs = () => {
      const r1 = calcScaleRF(document.getElementById('rfD').value, document.getElementById('rfA').value, document.getElementById('rfM').value);
      document.getElementById('rfOut').textContent = r1.ok ? `RF = ${r1.rf} | LOS = ${r1.los}` : r1.error;
      const r2 = calcIsometric(document.getElementById('isoTL').value);
      document.getElementById('isoOut').textContent = r2.ok ? `Isometric Length = ${r2.isometricLength} mm` : r2.error;
      const r3 = calcConeSectorAngle(document.getElementById('coneR').value, document.getElementById('coneL').value);
      document.getElementById('coneOut').textContent = r3.ok ? `Sector Angle θ = ${r3.thetaDeg}°` : r3.error;
      const r4 = verifyProjectionOfLines(document.getElementById('lnTL').value, document.getElementById('lnTh').value, document.getElementById('lnPh').value);
      document.getElementById('lnOut').textContent = r4.ok ? `Plan = ${r4.planLength} mm | Elevation = ${r4.elevationLength} mm` : r4.error;
    };

    const showViva = () => {
      const c = VIVA_FLASHCARDS[vivaIdx % VIVA_FLASHCARDS.length];
      document.getElementById('vivaQ').textContent = `Q${vivaIdx + 1}: ${c.q}`;
      document.getElementById('vivaA').textContent = c.a;
    };

    document.getElementById('teClose').onclick = () => ov.remove();
    const _ob = document.getElementById('openOrthoBtn'); if (_ob) _ob.onclick = () => { ov.remove(); window.EGD_ORTHO_STUDIO?.open(); };
    document.getElementById('openSheetBtn').onclick = () => { ov.remove(); window.EGD_SHEET_BUILDER?.open(); };
    document.getElementById('vivaNext').onclick = () => { vivaIdx = (vivaIdx + 1) % VIVA_FLASHCARDS.length; showViva(); };
    ['rfD', 'rfA', 'rfM', 'isoTL', 'coneR', 'coneL', 'lnTL', 'lnTh', 'lnPh'].forEach((id) => {
      document.getElementById(id).oninput = refreshCalcs;
    });

    refreshCalcs();
    showViva();
  }

  function isSignedInOrPublicWebsite() {
    try {
      const isAndroid = Boolean(window.AndroidDrmBridge || window.AndroidFileBridge || window.AndroidProBridge || window.AndroidAdminProBridge);
      if (!isAndroid) return true; // Public website is Free educational portal
      if (window.STATE && window.STATE.isAuthenticated === true) return true;
      if (typeof localStorage !== 'undefined' && localStorage.getItem('egd_auth_active') === '1') return true;
      return Boolean(window.firebase?.auth?.()?.currentUser);
    } catch (_) {
      return true;
    }
  }

  function mountV450LauncherButton() {
    // v4.6.2: Duplicate floating Studio & Tools button disabled (preserved inside Chapter-wise Drawing).
    const dup = document.getElementById('egd-v450-studio-fab'); if (dup) dup.remove(); return;
    if (!document.body) return;
    const existing = document.getElementById('egd-v450-studio-fab');
    const visible = isSignedInOrPublicWebsite();
    if (!visible) {
      if (existing) existing.style.display = 'none';
      return;
    }
    if (existing) {
      existing.style.display = '';
      return;
    }
    const btn = document.createElement('button');
    btn.id = 'egd-v450-studio-fab';
    btn.type = 'button';
    btn.textContent = '📐 Studio & Tools';
    btn.title = 'Open Orthographic Super-Studio, A2 Sheet Builder, Exam Night & 4-in-1 Tools';
    btn.style.cssText = 'position:fixed !important;left:14px !important;bottom:168px !important;z-index:2147483600 !important;border:0;border-radius:999px;padding:9px 14px;background:linear-gradient(135deg,#059669,#0B3EA8);color:#FFFFFF;font-size:12px;font-weight:800;box-shadow:0 6px 16px rgba(11,62,168,0.35);cursor:pointer;';
    btn.onclick = openToolsAndExamHub;
    document.body.appendChild(btn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountV450LauncherButton);
  } else {
    mountV450LauncherButton();
  }
  setInterval(mountV450LauncherButton, 1500);

  window.EGD_EXAM_TOOLS = {
    version: '4.5.0',
    open: openToolsAndExamHub,
    calcScaleRF,
    calcIsometric,
    calcConeSectorAngle,
    verifyProjectionOfLines,
    getStarredItems,
    toggleStarredFreeItem,
    AUTOCAD_TOP_20,
    VIVA_FLASHCARDS
  };
})();
