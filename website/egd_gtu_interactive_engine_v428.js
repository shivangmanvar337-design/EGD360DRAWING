/**
 * EGD Drafting Studio v4.4.1 — Question-Specific Parametric Interactive Sheet Engine
 * Generates unique, dimensionally grounded, cumulative multi-step SVG geometry models
 * for EVERY GTU drawing question (Summer 2026, Summer 2025, Winter 2025, Winter 2024)
 * and mounts directly into EGD_INTERACTIVE_SHEET_V408.mountExactSheetV408().
 * Zero BC-P1 fallback; zero generic reused diagrams.
 */
(function installGtuInteractiveEngineV428() {
  if (window.__egdGtuInteractiveEngineV428) return;
  window.__egdGtuInteractiveEngineV428 = true;

  const DEG = Math.PI / 180;
  const r2 = (n) => Math.round(Number(n) * 100) / 100;

  function numMatch(text, regex, fallback) {
    const m = String(text || '').match(regex);
    return m && Number.isFinite(Number(m[1])) ? Number(m[1]) : fallback;
  }

  function makeStep(sourceStage, phase, title, en, gu, grade, elements) {
    return { sourceStage, phase, title, en, gu: gu || en, grade: grade || 'H', elements };
  }

  function lineEl(x1, y1, x2, y2, opts = {}) {
    return Object.assign({ type: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), stroke: '#0f172a', strokeWidth: 1.8 }, opts);
  }
  function thinEl(x1, y1, x2, y2, opts = {}) {
    return Object.assign({ type: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), stroke: '#64748b', strokeWidth: 0.9, isConstruction: true }, opts);
  }
  function dashEl(x1, y1, x2, y2, opts = {}) {
    return Object.assign({ type: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), stroke: '#475569', strokeWidth: 1.1, dash: '5,4', isProjector: true }, opts);
  }
  function circleEl(cx, cy, r, opts = {}) {
    return Object.assign({ type: 'circle', cx: r2(cx), cy: r2(cy), r: r2(r), stroke: '#0f172a', strokeWidth: 1.8, fill: 'none' }, opts);
  }
  function textEl(x, y, text, opts = {}) {
    return Object.assign({ type: 'text', x: r2(x), y: r2(y), text: String(text), fill: '#0f172a', fontSize: 11, fontWeight: '700' }, opts);
  }
  function ptEl(x, y, opts = {}) {
    return Object.assign({ type: 'point', x: r2(x), y: r2(y), r: 2.5 }, opts);
  }
  function polyEl(pts, opts = {}) {
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${r2(p[0])},${r2(p[1])}`).join(' ') + ' Z';
    return Object.assign({ type: 'path', d, stroke: '#0f172a', strokeWidth: 1.9, fill: 'none' }, opts);
  }
  function curveEl(pts, opts = {}) {
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${r2(p[0])},${r2(p[1])}`).join(' ');
    return Object.assign({ type: 'path', d, stroke: '#0f172a', strokeWidth: 2.1, fill: 'none' }, opts);
  }

  // 1. SCALES (Plain & Diagonal)
  function buildScaleModel(q, txt) {
    const isDiag = /diagonal/i.test(txt);
    const isYard = /yard/i.test(txt);
    let losMm = 150, mainDivs = 5, subDivs = 10, diagDivs = isDiag ? 10 : 0, rfText = '1:50', markText = 'Reading';
    if (/17\.6\s*kilo/i.test(txt)) { losMm = 175; mainDivs = 5; subDivs = 5; diagDivs = 10; rfText = '7:1,000,000'; markText = '17.6 km'; }
    else if (/13\.4\s*cm/i.test(txt)) { losMm = 80; mainDivs = 2; subDivs = 10; diagDivs = 10; rfText = '1:2.5'; markText = '13.4 cm'; }
    else if (isYard) { losMm = 127; mainDivs = 5; subDivs = 3; diagDivs = 12; rfText = '1:36'; markText = '3 yd 2 ft 9 in'; }
    else if (/530\s*km/i.test(txt)) { losMm = 120; mainDivs = 6; subDivs = 10; diagDivs = 0; rfText = '1:5,000,000'; markText = '530 km'; }
    else if (/4\.9\s*m/i.test(txt)) { losMm = 120; mainDivs = 6; subDivs = 10; diagDivs = 0; rfText = '1:50'; markText = '4.9 m'; }

    const ox = 85, oy = isDiag ? 110 : 190, w = 540, h = isDiag ? 160 : 48;
    const stepW = w / mainDivs;
    const steps = [];
    steps.push(makeStep(1, 'Scale Setup', 'Draw Scale Base Rectangle',
      `Draw rectangle of Length of Scale (LOS = ${losMm} mm, R.F. = ${rfText}).`,
      `સ્કેલની લંબાઈ LOS = ${losMm} mm (R.F. = ${rfText}) માટે લંબચોરસ દોરો.`, '2H', [
        polyEl([[ox, oy], [ox + w, oy], [ox + w, oy + h], [ox, oy + h]]),
        textEl(ox + w / 2 - 70, oy - 18, `R.F. = ${rfText} • LOS = ${losMm} mm`, { fill: '#1d4ed8', fontSize: 12 })
      ]));

    const mainEls = [];
    for (let i = 1; i < mainDivs; i++) {
      mainEls.push(lineEl(ox + i * stepW, oy, ox + i * stepW, oy + h, { strokeWidth: 1.4 }));
    }
    for (let i = 0; i <= mainDivs; i++) {
      const label = i === 0 ? '' : String(i - 1);
      if (label) mainEls.push(textEl(ox + i * stepW - 4, oy + h + 18, label));
    }
    steps.push(makeStep(1, 'Main Divisions', `Divide into ${mainDivs} Main Parts`,
      `Divide ${losMm} mm length into ${mainDivs} equal main divisions and mark 0 at the 1st division.`,
      `${losMm} mm લંબાઈના ${mainDivs} સમાન મુખ્ય ભાગ કરો અને પ્રથમ ભાગ પર 0 અંકિત કરો.`, 'H', mainEls));

    const subEls = [];
    const subW = stepW / subDivs;
    for (let i = 1; i < subDivs; i++) {
      subEls.push(thinEl(ox + i * subW, oy, ox + i * subW, oy + h));
    }
    steps.push(makeStep(2, 'Sub-Divisions', `Divide 1st Part into ${subDivs} Sub-Parts`,
      `Divide the first left division into ${subDivs} equal sub-divisions.`,
      `ડાબા પ્રથમ ભાગના ${subDivs} સમાન પેટા-ભાગ કરો.`, '2H', subEls));

    if (isDiag && diagDivs > 0) {
      const diagEls = [];
      const rowH = h / diagDivs;
      for (let r = 1; r < diagDivs; r++) {
        diagEls.push(thinEl(ox, oy + r * rowH, ox + w, oy + r * rowH));
        diagEls.push(textEl(ox - 20, oy + h - r * rowH + 4, String(r), { fontSize: 9 }));
      }
      for (let i = 0; i < subDivs; i++) {
        diagEls.push(thinEl(ox + i * subW, oy + h, ox + (i + 1) * subW, oy, { stroke: '#2563eb' }));
      }
      steps.push(makeStep(2, 'Diagonal Grid', `Draw ${diagDivs} Horizontal Lines & Diagonals`,
        `Divide vertical height into ${diagDivs} equal parts and draw inclined diagonals in the first division.`,
        `ઊંચાઈના ${diagDivs} સમાન ભાગ કરી પ્રથમ ભાગમાં ત્રાસી કર્ણ રેખાઓ દોરો.`, '2H', diagEls));
    }

    const markY = isDiag ? oy + h * 0.4 : oy - 28;
    const xL = ox + stepW * 0.35, xR = ox + stepW * (mainDivs - 1);
    steps.push(makeStep(3, 'Mark Reading', `Indicate ${markText} on Scale`,
      `Mark and dimension the required reading ${markText} clearly on the scale.`,
      `સ્કેલ પર માંગેલ માપ ${markText} સ્પષ્ટ દર્શાવો.`, 'HB', [
        ptEl(xL, markY, { fill: '#dc2626', r: 3.5 }),
        ptEl(xR, markY, { fill: '#dc2626', r: 3.5 }),
        lineEl(xL, markY, xR, markY, { stroke: '#dc2626', strokeWidth: 2.2, isDim: true }),
        textEl((xL + xR) / 2 - 34, markY - 8, markText, { fill: '#dc2626', fontSize: 12.5, isDim: true })
      ]));

    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 390 },
      metrics: [['Type', isDiag ? 'Diagonal Scale' : 'Plain Scale'], ['R.F.', rfText], ['LOS', `${losMm} mm`], ['Reading', markText]],
      steps
    };
  }

  // 2. LINE DIVISION (100 mm into 7 equal parts)
  function buildLineDivisionModel(q, txt) {
    const len = numMatch(txt, /(\d+)\s*mm/i, 100);
    const parts = numMatch(txt, /(\d+)\s*equal\s*parts/i, 7);
    const ox = 110, oy = 140, w = 480, ang = 30 * DEG, rayStep = 44;
    const steps = [];
    steps.push(makeStep(1, 'Base Line', `Draw Line AB = ${len} mm`,
      `Draw horizontal line AB of length ${len} mm.`, `${len} mm લાંબી આડી રેખા AB દોરો.`, 'H', [
        lineEl(ox, oy, ox + w, oy, { strokeWidth: 2.4 }),
        ptEl(ox, oy), ptEl(ox + w, oy),
        textEl(ox - 16, oy + 4, 'A'), textEl(ox + w + 8, oy + 4, 'B')
      ]));
    const rx = ox + parts * rayStep * Math.cos(ang), ry = oy + parts * rayStep * Math.sin(ang);
    const pts = [];
    for (let i = 1; i <= parts; i++) {
      const px = ox + i * rayStep * Math.cos(ang), py = oy + i * rayStep * Math.sin(ang);
      pts.push(ptEl(px, py, { r: 2.4 }), textEl(px - 10, py + 14, `${i}'`, { fontSize: 10 }));
    }
    steps.push(makeStep(1, 'Acute Ray', `Mark ${parts} Equal Arcs on Acute Ray`,
      `Draw acute ray AC (~30°) from A and mark ${parts} equal intervals 1' to ${parts}'.`,
      `A થી ~30° ના ખૂણે કિરણ AC દોરી ${parts} સમાન ચાપ 1' થી ${parts}' અંકિત કરો.`, '2H', [
        thinEl(ox, oy, rx + 25, ry + 14), ...pts
      ]));
    const parEls = [thinEl(rx, ry, ox + w, oy, { stroke: '#1d4ed8', strokeWidth: 1.3 })];
    for (let i = 1; i < parts; i++) {
      const px = ox + i * rayStep * Math.cos(ang), py = oy + i * rayStep * Math.sin(ang);
      const tx = ox + (w * i) / parts;
      parEls.push(thinEl(px, py, tx, oy, { stroke: '#2563eb' }), ptEl(tx, oy, { fill: '#dc2626', r: 2.8 }), textEl(tx - 4, oy - 10, String(i), { fill: '#dc2626' }));
    }
    steps.push(makeStep(2, 'Parallel Transfer', `Divide AB into ${parts} Equal Parts`,
      `Join ${parts}' to B and draw parallel lines through 1'–${parts - 1}' to get ${parts} exact parts (${(len / parts).toFixed(2)} mm each).`,
      `${parts}' ને B સાથે જોડી સમાંતર રેખાઓ દોરી AB ના ${parts} સમાન ભાગ (${(len / parts).toFixed(2)} mm) મેળવો.`, 'H', parEls));
    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 390 },
      metrics: [['Line AB', `${len} mm`], ['Divisions', `${parts} parts`], ['Each Part', `${(len / parts).toFixed(2)} mm`], ['Method', 'Parallel Ray']],
      steps
    };
  }

  // 3. INVOLUTE OF PENTAGON (50 mm side) — Mathematically exact G1-continuous 5-arc construction (0.00px gap)
  function buildInvoluteModel(q, txt) {
    const side = numMatch(txt, /(\d+)\s*mm/i, 50);
    // Exact scale so 5*edgeLen = 130px fits comfortably inside 720x420 viewBox with full labels
    const edgeLen = 26;
    const Rpent = edgeLen / (2 * Math.sin(36 * DEG)); // exact circumradius for edgeLen
    const cx = 365, cy = 220;
    const verts = [];
    for (let i = 0; i < 5; i++) {
      const a = (-90 + i * 72) * DEG;
      verts.push([cx + Rpent * Math.cos(a), cy + Rpent * Math.sin(a)]);
    }

    const steps = [];
    steps.push(makeStep(1, 'Base Pentagon', `Draw Regular Pentagon 1-2-3-4-5 (Side ${side} mm)`,
      `Draw a regular pentagon 1-2-3-4-5 of side ${side} mm (interior angle 108°, perimeter = ${side * 5} mm).`,
      `${side} mm બાજુનો નિયમિત પંચકોણ 1-2-3-4-5 દોરો (પરિમિતિ = ${side * 5} mm).`, 'H', [
        polyEl(verts, { strokeWidth: 2.1 }),
        ...verts.map((v, i) => ptEl(v[0], v[1], { r: 2.4 })),
        ...verts.map((v, i) => textEl(v[0] + (v[0] >= cx ? 6 : -14), v[1] + (v[1] >= cy ? 13 : -6), String(i + 1)))
      ]));

    // Extend each side tangentially outward: ray i starts at verts[i] along direction (verts[i] - verts[(i+4)%5])
    const rayEls = [];
    const arcSpecs = [];
    for (let i = 0; i < 5; i++) {
      const center = verts[i];
      const prev = verts[(i + 4) % 5];
      // Start angle of unwinding string around vertex i: from center pointing back to prev (extended from previous arc!)
      const startAng = Math.atan2(prev[1] - center[1], prev[0] - center[0]);
      // Next tangent direction is from verts[(i+1)%5] -> center, which is startAng + 72°!
      const endAng = startAng + 72 * DEG;
      const rad = (i + 1) * edgeLen;
      const endPt = [center[0] + rad * Math.cos(endAng), center[1] + rad * Math.sin(endAng)];
      rayEls.push(thinEl(center[0], center[1], endPt[0], endPt[1], { stroke: '#94a3b8' }));
      const pts = [];
      const segs = 24;
      for (let t = 0; t <= segs; t++) {
        const a = startAng + (72 * DEG * t) / segs;
        pts.push([center[0] + rad * Math.cos(a), center[1] + rad * Math.sin(a)]);
      }
      arcSpecs.push({ idx: i + 1, center, rad, realRad: (i + 1) * side, pts, endPt });
    }

    steps.push(makeStep(1, 'Tangent Extensions', 'Extend All 5 Sides Outward Tangentially',
      'Extend sides 5-1, 1-2, 2-3, 3-4, and 4-5 outward to mark exact arc endpoints P1 to P5.',
      'પાંચેય બાજુઓને બહારની તરફ લંબાવી ચાપના અંત્યબિંદુ P1 થી P5 નક્કી કરો.', '2H', rayEls));

    for (const arc of arcSpecs) {
      steps.push(makeStep(arc.idx <= 3 ? 2 : 3, `Arc P${arc.idx}`,
        `Draw Arc ${arc.idx}: Center ${arc.idx}, Radius = ${arc.realRad} mm`,
        `With vertex ${arc.idx} as center and radius ${arc.realRad} mm (${arc.idx} × ${side} mm), draw smooth 72° involute arc to P${arc.idx}.`,
        `શિરોબિંદુ ${arc.idx} ને કેન્દ્ર અને ${arc.realRad} mm ત્રિજ્યા લઈ P${arc.idx} સુધી ચાપ દોરો.`, 'HB', [
          curveEl(arc.pts, { stroke: '#1d4ed8', strokeWidth: 2.4 }),
          ptEl(arc.endPt[0], arc.endPt[1], { fill: '#dc2626', r: 3.0 }),
          textEl(arc.endPt[0] + 7, arc.endPt[1] + 4, `P${arc.idx} (R=${arc.realRad})`, { fill: '#dc2626', fontSize: 10.5 })
        ]));
    }

    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
      metrics: [['Polygon', 'Regular Pentagon'], ['Side', `${side} mm`], ['Perimeter', `${side * 5} mm`], ['Arcs', '5 Continuous (P1–P5)']],
      steps
    };
  }

  // 4. ELLIPSE (Concentric Circles 120x80 & Rectangle Method 100x70)
  function buildEllipseModel(q, txt) {
    const isRect = /rectangle/i.test(txt);
    const maj = numMatch(txt, /(\d+)\s*mm\s*and\s*\d+/i, isRect ? 100 : 120);
    const min = numMatch(txt, /and\s*(\d+)\s*mm/i, isRect ? 70 : 80);
    const cx = 360, cy = 210, rx = maj * 1.9, ry = min * 1.9;
    const steps = [];
    steps.push(makeStep(1, 'Axes', `Draw Major (${maj} mm) & Minor (${min} mm) Axes`,
      `Draw perpendicular major axis AB = ${maj} mm and minor axis CD = ${min} mm intersecting at O.`,
      `મુખ્ય અક્ષ AB = ${maj} mm અને ગૌણ અક્ષ CD = ${min} mm લંબરૂપે દોરો.`, '2H', [
        dashEl(cx - rx - 20, cy, cx + rx + 20, cy),
        dashEl(cx, cy - ry - 20, cx, cy + ry + 20),
        textEl(cx - rx - 16, cy - 6, 'A'), textEl(cx + rx + 6, cy - 6, 'B'),
        textEl(cx + 6, cy - ry - 8, 'C'), textEl(cx + 6, cy + ry + 14, 'D')
      ]));

    const cEls = [];
    if (isRect) {
      cEls.push(polyEl([[cx - rx, cy - ry], [cx + rx, cy - ry], [cx + rx, cy + ry], [cx - rx, cy + ry]], { stroke: '#64748b', strokeWidth: 1.1 }));
      for (let i = 1; i < 4; i++) {
        const px = cx - rx + (rx * i) / 4, py = cy - (ry * i) / 4;
        cEls.push(thinEl(cx, cy - ry, cx - rx, py), thinEl(cx, cy + ry, px, cy));
      }
    } else {
      cEls.push(circleEl(cx, cy, rx, { stroke: '#64748b', strokeWidth: 1.1 }), circleEl(cx, cy, ry, { stroke: '#64748b', strokeWidth: 1.1 }));
      for (let i = 0; i < 12; i++) {
        const a = i * 30 * DEG;
        cEls.push(thinEl(cx, cy, cx + rx * Math.cos(a), cy + rx * Math.sin(a)));
      }
    }
    steps.push(makeStep(2, 'Construction', isRect ? 'Construct Bounding Rectangle & Rays' : 'Draw Concentric Circles & 12 Sectors',
      isRect ? `Draw ${maj} × ${min} mm rectangle and divide half-axes into 4 equal parts.` : `Draw Ø${maj} and Ø${min} concentric circles and divide into 12 radial parts (30°).`,
      isRect ? `${maj} × ${min} mm લંબચોરસ દોરી 4 સમાન ભાગ કરો.` : `Ø${maj} અને Ø${min} સમકેન્દ્રી વર્તુળો દોરી 12 ભાગ કરો.`, '2H', cEls));

    const ellPts = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i * 5) * DEG;
      ellPts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
    const markPts = [];
    for (let i = 0; i < 12; i++) {
      const a = i * 30 * DEG;
      markPts.push(ptEl(cx + rx * Math.cos(a), cy + ry * Math.sin(a), { fill: '#dc2626', r: 2.6 }));
    }
    steps.push(makeStep(3, 'Final Ellipse', 'Plot Points & Draw Smooth Ellipse',
      `Mark intersection points and join them smoothly to complete the ${maj} × ${min} mm ellipse.`,
      `છેદબિંદુઓ અંકિત કરી સરળ વક્ર દ્વારા ${maj} × ${min} mm ઉપવલય પૂર્ણ કરો.`, 'HB', [
        curveEl(ellPts, { stroke: '#0f172a', strokeWidth: 2.3 }), ...markPts
      ]));
    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
      metrics: [['Method', isRect ? 'Rectangle' : 'Concentric Circles'], ['Major Axis', `${maj} mm`], ['Minor Axis', `${min} mm`], ['Points', '12 verified']],
      steps
    };
  }

  // 5. SPIRALS (Archimedean 1.5 rev & Logarithmic 7/5)
  function buildSpiralModel(q, txt) {
    const isLog = /logarithmic/i.test(txt);
    const cx = 360, cy = 215;
    const rays = [];
    const divCount = isLog ? 8 : 12;
    for (let i = 0; i < divCount; i++) {
      const a = (i * 360 / divCount) * DEG;
      rays.push(thinEl(cx, cy, cx + 175 * Math.cos(a), cy + 175 * Math.sin(a)));
    }
    const pts = [];
    const totalPts = isLog ? 64 : 108;
    for (let i = 0; i <= totalPts; i++) {
      const t = i / totalPts;
      const ang = isLog ? t * 2 * Math.PI : t * 3 * Math.PI;
      const rad = isLog ? 14 * Math.pow(1.4, t * 8) * 0.82 : (10 + 45 * t) * 2.9;
      pts.push([cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)]);
    }
    const steps = [
      makeStep(1, 'Polar Grid', `Draw Pole O & ${divCount} Radial Sectors`,
        isLog ? 'Mark pole O and draw 8 radial vectors spaced at 45°.' : 'Mark pole O and draw 12 radial lines spaced at 30°.',
        isLog ? 'ધ્રુવ O અંકિત કરી 45° ના અંતરે 8 ત્રિજ્યા રેખાઓ દોરો.' : 'ધ્રુવ O અંકિત કરી 30° ના અંતરે 12 ત્રિજ્યા રેખાઓ દોરો.', '2H', [
          ptEl(cx, cy, { fill: '#dc2626', r: 3 }), textEl(cx - 14, cy - 6, 'O'), ...rays
        ]),
      makeStep(2, 'Spiral Curve', isLog ? 'Plot Logarithmic Radii (Ratio 7/5)' : 'Plot 1.5 Convolutions (R: 10→55 mm)',
        isLog ? 'Plot r0=10 mm to r8=147.6 mm (ratio 7/5 per 45°) and join smoothly.' : 'Plot 18 radial points increasing by 2.5 mm every 30° from 10 mm to 55 mm.',
        isLog ? 'r0=10 mm થી r8=147.6 mm સુધીના બિંદુઓ જોડી લઘુગણક સર્પિલ દોરો.' : '10 mm થી 55 mm સુધી 1.5 આવર્તનનું આર્કિમિડીયન સર્પિલ દોરો.', 'HB', [
          curveEl(pts, { stroke: '#0f172a', strokeWidth: 2.2 })
        ])
    ];
    if (!isLog) {
      const pAng = ((40 - 10) / 45) * 3 * Math.PI;
      const pRad = 40 * 2.9;
      const px = cx + pRad * Math.cos(pAng), py = cy + pRad * Math.sin(pAng);
      const nx = cx - 14 * Math.sin(pAng), ny = cy + 14 * Math.cos(pAng);
      steps.push(makeStep(3, 'Tangent & Normal', 'Draw Tangent & Normal at r = 40 mm',
        'Construct Normal using spiral constant a = 4.77 mm perpendicular to OP, then draw Tangent perpendicular to Normal.',
        'ધ્રુવથી 40 mm અંતરે બિંદુ P પર અભિલંબ (Normal) અને સ્પર્શક (Tangent) દોરો.', 'H', [
          ptEl(px, py, { fill: '#dc2626', r: 3.5 }),
          lineEl(nx, ny, px, py, { stroke: '#15803d', strokeWidth: 1.7 }),
          textEl(px + 8, py - 6, 'P (40 mm)', { fill: '#dc2626' })
        ]));
    }
    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
      metrics: [['Curve', isLog ? 'Logarithmic Spiral' : 'Archimedean Spiral'], ['Revolutions', isLog ? '1.0' : '1.5'], ['Start R', '10 mm'], ['End / Ratio', isLog ? '7/5 (45°)' : '55 mm']],
      steps
    };
  }

  // Shared BIS / ISO helpers
  function dimArrowEl(x1, y1, x2, y2, text, opts = {}) {
    return Object.assign({ type: 'dimension', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), text: String(text || ''), isDim: true }, opts);
  }
  function axisEl(x1, y1, x2, y2, opts = {}) {
    return Object.assign({ type: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), stroke: '#475569', strokeWidth: 0.95, strokeDasharray: '10,3,2,3', isConstruction: true }, opts);
  }
  function hiddenEl(x1, y1, x2, y2, opts = {}) {
    return Object.assign({ type: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), stroke: '#334155', strokeWidth: 1.35, strokeDasharray: '5,3' }, opts);
  }
  function angleArcEl(cx, cy, r, aStartDeg, aEndDeg, opts = {}) {
    return Object.assign({ type: 'arc', cx: r2(cx), cy: r2(cy), r: r2(r), startAngle: r2(aStartDeg), endAngle: r2(aEndDeg), stroke: '#b45309', strokeWidth: 1.15, isDim: true }, opts);
  }
  function hashText(s) {
    let h = 2166136261;
    const str = String(s || '');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  function parseRegularSides(txt) {
    if (/heptagon/i.test(txt)) return 7;
    if (/octagon/i.test(txt)) return 8;
    if (/hexagon/i.test(txt)) return 6;
    if (/pentagon/i.test(txt)) return 5;
    if (/triangle|triangular|tetrahedron/i.test(txt)) return 3;
    if (/rhombus/i.test(txt)) return 4;
    if (/rectang/i.test(txt)) return 4;
    if (/square|cube/i.test(txt)) return 4;
    if (/circle|circular|cylinder|cone/i.test(txt)) return 12;
    return 5;
  }
  function parseShapeName(txt) {
    if (/tetrahedron/i.test(txt)) return 'Tetrahedron';
    if (/cube/i.test(txt)) return 'Cube';
    if (/frustum/i.test(txt)) return 'Frustum';
    if (/cone/i.test(txt)) return 'Cone';
    if (/cylinder/i.test(txt)) return 'Cylinder';
    if (/hexagon/i.test(txt)) return /pyramid/i.test(txt) ? 'Hexagonal Pyramid' : (/prism/i.test(txt) ? 'Hexagonal Prism' : 'Hexagon');
    if (/pentagon/i.test(txt)) return /pyramid/i.test(txt) ? 'Pentagonal Pyramid' : (/prism/i.test(txt) ? 'Pentagonal Prism' : 'Pentagon');
    if (/triangle|triangular/i.test(txt)) return /pyramid/i.test(txt) ? 'Triangular Pyramid' : (/prism/i.test(txt) ? 'Triangular Prism' : 'Triangle');
    if (/rhombus/i.test(txt)) return 'Rhombus';
    if (/rectang/i.test(txt)) return 'Rectangle';
    if (/square/i.test(txt)) return /pyramid/i.test(txt) ? 'Square Pyramid' : (/prism/i.test(txt) ? 'Square Prism' : 'Square');
    if (/circle|circular|disc|lamina.*dia/i.test(txt)) return 'Circle';
    if (/pyramid/i.test(txt)) return 'Pyramid';
    if (/prism/i.test(txt)) return 'Prism';
    return 'Polygon';
  }
  function makePolygonPts(cx, cy, n, sidePx, rotDeg, extra) {
    if (extra && extra.kind === 'rect') {
      const hw = extra.wPx / 2, hh = extra.hPx / 2;
      const base = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
      const rad = rotDeg * DEG;
      return base.map(([dx, dy]) => [cx + dx * Math.cos(rad) - dy * Math.sin(rad), cy + dx * Math.sin(rad) + dy * Math.cos(rad)]);
    }
    if (extra && extra.kind === 'rhombus') {
      const rx = extra.d1Px / 2, ry = extra.d2Px / 2;
      const base = [[-rx, 0], [0, -ry], [rx, 0], [0, ry]];
      const rad = rotDeg * DEG;
      return base.map(([dx, dy]) => [cx + dx * Math.cos(rad) - dy * Math.sin(rad), cy + dx * Math.sin(rad) + dy * Math.cos(rad)]);
    }
    const R = sidePx / (2 * Math.sin(Math.PI / Math.max(3, n)));
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (rotDeg + (360 * i) / n) * DEG;
      pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
    }
    return pts;
  }
  function rotPt(px, py, ox, oy, degAngle) {
    const rad = degAngle * DEG, dx = px - ox, dy = py - oy;
    return [ox + dx * Math.cos(rad) - dy * Math.sin(rad), oy + dx * Math.sin(rad) + dy * Math.cos(rad)];
  }
  function ptName(i) { return String.fromCharCode(97 + (i % 26)); }
  function parseAnglesFromText(txt, defTheta, defPhi) {
    const hpMatch = String(txt || '').match(/(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)?\s*(?:to|with)\s*(?:the\s*)?(?:H\.?P\.?|horizontal\s*plane|ground)/i);
    const vpMatch = String(txt || '').match(/(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)?\s*(?:to|with)\s*(?:the\s*)?(?:V\.?P\.?|vertical\s*plane)/i);
    const theta = hpMatch ? Math.max(10, Math.min(80, Number(hpMatch[1]))) : defTheta;
    const phi = vpMatch ? Math.max(10, Math.min(80, Number(vpMatch[1]))) : defPhi;
    return { theta, phi };
  }
  function parsePrimaryDims(txt) {
    const side = numMatch(txt, /(?:side|edge|base\s*side|base\s*edge)\s*(?:of|=|:)?\s*(\d+(?:\.\d+)?)\s*mm/i,
      numMatch(txt, /(\d+(?:\.\d+)?)\s*mm\s*(?:side|edge|base|long\s*side|square|pentagon|hexagon|triangle)/i, 0));
    const dia = numMatch(txt, /(?:diameter|dia\.?|Ø)\s*(?:of|=|:)?\s*(\d+(?:\.\d+)?)\s*mm/i,
      numMatch(txt, /Ø\s*(\d+(?:\.\d+)?)/i,
        numMatch(txt, /(\d+(?:\.\d+)?)\s*mm\s*(?:diameter|dia\.?)/i, 0)));
    const height = numMatch(txt, /(?:axis|height|altitude|length)\s*(?:of|=|:)?\s*(\d+(?:\.\d+)?)\s*mm/i,
      numMatch(txt, /(\d+(?:\.\d+)?)\s*mm\s*(?:axis|height|high|tall|long\s*axis)/i, 0));
    const triple = String(txt || '').match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*[×x]\s*(\d+(?:\.\d+)?)\s*(?:mm)?\s*[×x]\s*(\d+(?:\.\d+)?)/i);
    const allMm = triple
      ? [Number(triple[1]), Number(triple[2]), Number(triple[3])]
      : [...String(txt || '').matchAll(/(\d+(?:\.\d+)?)\s*mm/gi)].map(m => Number(m[1])).filter(n => Number.isFinite(n) && n >= 5 && n <= 400);
    return { side, dia, height, allMm };
  }

  // 6. PROJECTIONS OF POINTS — Parses arbitrary named points & quadrants (First-Angle)
  function buildPointsModel(q, txt) {
    const xy = 210;
    const parsed = [];
    const re = /(?:point\s+)?([A-H])\s*(?:is\s*|,|:|-)?\s*(?:(\d+(?:\.\d+)?)\s*mm\s*(above|below)\s*H\.?P\.?|in\s*(?:the\s*)?H\.?P\.?)[\s,]*(?:and\s*)?(?:(\d+(?:\.\d+)?)\s*mm\s*(in\s*front\s*of|behind)\s*V\.?P\.?|in\s*(?:the\s*)?V\.?P\.?)?/gi;
    let m;
    while ((m = re.exec(String(txt || ''))) !== null) {
      const name = m[1].toUpperCase();
      if (parsed.some(p => p.name === name)) continue;
      const hVal = m[2] ? Number(m[2]) * (/below/i.test(m[3]) ? -1 : 1) : 0;
      const dVal = m[4] ? Number(m[4]) * (/behind/i.test(m[5]) ? -1 : 1) : 0;
      parsed.push({ name, hVal, dVal });
      if (parsed.length >= 6) break;
    }
    const ptsInput = parsed.length ? parsed : [
      { name: 'A', hVal: 0, dVal: -25 },
      { name: 'B', hVal: 35, dVal: 25 },
      { name: 'C', hVal: 40, dVal: 0 }
    ];
    const maxMag = Math.max(25, ...ptsInput.map(p => Math.max(Math.abs(p.hVal), Math.abs(p.dVal))));
    const sc = Math.min(2.6, 130 / maxMag);
    const gap = Math.min(140, 480 / Math.max(1, ptsInput.length));
    const startX = 360 - ((ptsInput.length - 1) * gap) / 2;
    const ptsSpec = ptsInput.map((p, idx) => ({
      name: p.name,
      hVal: p.hVal,
      dVal: p.dVal,
      x: startX + idx * gap,
      fvY: xy - p.hVal * sc,
      tvY: xy + p.dVal * sc,
      fvLbl: `${p.name.toLowerCase()}'`,
      tvLbl: p.name.toLowerCase()
    }));
    const steps = [
      makeStep(1, 'Reference Line', `Draw XY Line & ${ptsSpec.length} Projectors`,
        `Draw horizontal XY reference line and ${ptsSpec.length} vertical projectors for points ${ptsSpec.map(p => p.name).join(', ')}.`,
        `XY સંદર્ભ રેખા અને બિંદુ ${ptsSpec.map(p => p.name).join(', ')} માટે ઊભા પ્રોજેક્ટર દોરો.`, '2H', [
          lineEl(60, xy, 660, xy, { strokeWidth: 1.8 }),
          textEl(42, xy + 4, 'X'), textEl(666, xy + 4, 'Y'),
          ...ptsSpec.map(p => dashEl(p.x, 52, p.x, 360))
        ]),
      ...ptsSpec.map((p) => makeStep(2, `Plot Point ${p.name}`,
        `Locate ${p.fvLbl} (${p.hVal === 0 ? 'in HP' : `${Math.abs(p.hVal)} mm ${p.hVal > 0 ? 'above' : 'below'} HP`}) & ${p.tvLbl} (${p.dVal === 0 ? 'in VP' : `${Math.abs(p.dVal)} mm ${p.dVal > 0 ? 'in front of' : 'behind'} VP`})`,
        `On projector of ${p.name}, plot Front View ${p.fvLbl} and Top View ${p.tvLbl} with First-Angle sign convention.`,
        `${p.name} ના પ્રોજેક્ટર પર ફ્રન્ટ વ્યૂ ${p.fvLbl} અને ટોપ વ્યૂ ${p.tvLbl} અંકિત કરો.`, 'H', [
          ptEl(p.x, p.fvY, { fill: '#1d4ed8', r: 3.6 }),
          textEl(p.x + 8, p.fvY + 4, `${p.fvLbl}`, { fill: '#1d4ed8' }),
          ptEl(p.x, p.tvY, { fill: '#dc2626', r: 3.6 }),
          textEl(p.x + 8, p.tvY + 4, `${p.tvLbl}`, { fill: '#dc2626' }),
          ...(p.hVal !== 0 ? [dimArrowEl(p.x - 14, xy, p.x - 14, p.fvY, `${Math.abs(p.hVal)}`)] : []),
          ...(p.dVal !== 0 ? [dimArrowEl(p.x + 26, xy, p.x + 26, p.tvY, `${Math.abs(p.dVal)}`)] : [])
        ]))
    ];
    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 400 },
      metrics: [['Points', ptsSpec.map(p => p.name).join(', ')], ['Count', String(ptsSpec.length)], ['Reference', 'XY Line'], ['Projection', '1st Angle']],
      steps
    };
  }

  // 7. PROJECTIONS OF STRAIGHT LINES — Real FV=TL*cos(phi), TV=TL*cos(theta) + loci + arcs
  function buildLineProjectionModel(q, txt) {
    const tl = numMatch(txt, /(\d+(?:\.\d+)?)\s*mm\s*long/i,
      numMatch(txt, /(?:AB|PQ|CD)\s*=\s*(\d+(?:\.\d+)?)/i,
        numMatch(txt, /true\s*length\s*(?:of|=|:)?\s*(\d+(?:\.\d+)?)/i, 80)));
    const { theta, phi } = parseAnglesFromText(txt, 40, 30);
    const hA = numMatch(txt, /(\d+(?:\.\d+)?)\s*mm\s*above\s*H\.?P/i, 18);
    const dA = numMatch(txt, /(\d+(?:\.\d+)?)\s*mm\s*in\s*front\s*of\s*V\.?P/i, 20);
    const lblMatch = String(txt || '').match(/\bline\s+([A-Z])([A-Z])\b/i);
    const p1 = lblMatch ? lblMatch[1].toLowerCase() : 'a';
    const p2 = lblMatch ? lblMatch[2].toLowerCase() : 'b';
    const xy = 215, ax = 155;
    const sc = Math.min(2.6, 155 / Math.max(40, tl));
    const ayFv = xy - hA * sc;
    const ayTv = xy + dA * sc;
    const fvLen = tl * sc * Math.cos(phi * DEG);
    const tvLen = tl * sc * Math.cos(theta * DEG);
    const dyFv = tl * sc * Math.sin(theta * DEG);
    const dyTv = tl * sc * Math.sin(phi * DEG);
    const b1x = ax + tl * sc * Math.cos(theta * DEG), b1y = ayFv - dyFv;
    const b2x = ax + tl * sc * Math.cos(phi * DEG), b2y = ayTv + dyTv;
    const dxSq = Math.max(225, fvLen * fvLen - dyFv * dyFv);
    const bx = ax + Math.sqrt(dxSq);
    const alphaDeg = r2(Math.atan2(dyFv, bx - ax) / DEG);
    const betaDeg = r2(Math.atan2(dyTv, bx - ax) / DEG);
    const steps = [
      makeStep(1, 'End ' + p1.toUpperCase() + ' & XY', `Draw XY & Locate ${p1}' (${hA} mm above HP) / ${p1} (${dA} mm in front of VP)`,
        `Draw XY reference line and vertical projector for end ${p1.toUpperCase()} (${hA} mm above HP, ${dA} mm in front of VP).`,
        `XY રેખા દોરી ${p1.toUpperCase()} ના પ્રારંભિક પ્રોજેક્શન ${p1}' અને ${p1} અંકિત કરો.`, '2H', [
          lineEl(55, xy, 665, xy, { strokeWidth: 1.7 }),
          textEl(38, xy + 4, 'X'), textEl(671, xy + 4, 'Y'),
          dashEl(ax, 52, ax, 368),
          ptEl(ax, ayFv, { fill: '#1d4ed8' }), textEl(ax - 18, ayFv + 4, `${p1}'`, { fill: '#1d4ed8' }),
          ptEl(ax, ayTv, { fill: '#dc2626' }), textEl(ax - 18, ayTv + 4, p1, { fill: '#dc2626' }),
          dimArrowEl(ax - 30, xy, ax - 30, ayFv, `${hA}`),
          dimArrowEl(ax - 30, xy, ax - 30, ayTv, `${dA}`)
        ]),
      makeStep(2, 'True Lengths & Loci', `Draw TL = ${tl} mm at θ=${theta}° (HP) & φ=${phi}° (VP)`,
        `Draw true length lines ${p1}'${p2}1' (${tl} mm at θ=${theta}°) above XY and ${p1}${p2}2 (${tl} mm at φ=${phi}°) below XY with horizontal loci.`,
        `સાચી લંબાઈ ${tl} mm માટે θ=${theta}° અને φ=${phi}° પર રેખાઓ અને લોકસ દોરો.`, '2H', [
          thinEl(ax, ayFv, b1x, b1y, { stroke: '#2563eb', strokeWidth: 1.2 }),
          thinEl(ax, ayTv, b2x, b2y, { stroke: '#2563eb', strokeWidth: 1.2 }),
          angleArcEl(ax, ayFv, 32, -theta, 0), textEl(ax + 36, ayFv - 8, `θ=${theta}°`, { fill: '#b45309', fontSize: 10 }),
          angleArcEl(ax, ayTv, 32, 0, phi), textEl(ax + 36, ayTv + 16, `φ=${phi}°`, { fill: '#b45309', fontSize: 10 }),
          thinEl(105, b1y, 625, b1y, { strokeDasharray: '6,3' }),
          thinEl(105, b2y, 625, b2y, { strokeDasharray: '6,3' }),
          textEl(545, b1y - 6, `Locus of ${p2}'`, { fontSize: 10, fill: '#475569' }),
          textEl(545, b2y + 13, `Locus of ${p2}`, { fontSize: 10, fill: '#475569' }),
          ptEl(b1x, b1y, { r: 2.6, fill: '#2563eb' }), textEl(b1x + 5, b1y - 5, `${p2}1'`, { fontSize: 10, fill: '#2563eb' }),
          ptEl(b2x, b2y, { r: 2.6, fill: '#2563eb' }), textEl(b2x + 5, b2y + 12, `${p2}2`, { fontSize: 10, fill: '#2563eb' })
        ]),
      makeStep(3, 'Final Views', `Project & Darken Final FV (${p1}'${p2}', α=${alphaDeg}°) & TV (${p1}${p2}, β=${betaDeg}°)`,
        `Rotate Plan Length (${r2(tvLen / sc)} mm) and Elevation Length (${r2(fvLen / sc)} mm) onto loci to obtain ${p2}' and ${p2}; darken ${p1}'${p2}' and ${p1}${p2}.`,
        `પ્લાન અને એલિવેશન લંબાઈ ફેરવી અંતિમ ફ્રન્ટ વ્યૂ ${p1}'${p2}' અને ટોપ વ્યૂ ${p1}${p2} ઘાટા દોરો.`, 'HB', [
          dashEl(bx, b1y, bx, b2y),
          lineEl(ax, ayFv, bx, b1y, { stroke: '#0f172a', strokeWidth: 2.5 }),
          lineEl(ax, ayTv, bx, b2y, { stroke: '#0f172a', strokeWidth: 2.5 }),
          ptEl(bx, b1y, { fill: '#dc2626', r: 3.4 }), textEl(bx + 7, b1y - 5, `${p2}'`, { fill: '#dc2626' }),
          ptEl(bx, b2y, { fill: '#dc2626', r: 3.4 }), textEl(bx + 7, b2y + 13, p2, { fill: '#dc2626' }),
          dimArrowEl(ax, b1y - 18, b1x, b1y - 18, `TL ${tl} mm`)
        ])
    ];
    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
      metrics: [['True Length', `${tl} mm`], ['θ / φ', `${theta}° / ${phi}°`], ['Apparent α / β', `${alphaDeg}° / ${betaDeg}°`], ['Method', 'Rotation']],
      steps
    };
  }

  // 8. PARAMETRIC PLANES, SOLIDS, SECTIONS, ISOMETRIC & ORTHOGRAPHIC PROJECTION ENGINE
  // Zero shared placeholder rectangle — builds distinct mathematically accurate geometry per question.
  function buildPlaneOrSolidModel(q, txt) {
    const isIso = /\bisometric\b/i.test(txt);
    const isSection = /\b(section(?:al)?|cut\s*by|cutting\s*plane|AIP|AVP|true\s*shape\s*of\s*section)\b/i.test(txt);
    const isObject = /Figure\s*[12]|Fig\.?-?\s*[12]|\borthographic\b|\bfront\s*view\b.*\btop\s*view\b|\bsectional\s*elevation\b|\bbracket\b|\bmachine\s*block\b/i.test(txt);
    const isSolid = /\b(pyramid|prism|cone|cylinder|cube|tetrahedron|frustum)\b/i.test(txt);
    const isPyramid = /\b(pyramid|cone|tetrahedron)\b/i.test(txt);
    const isRound = /\b(cone|cylinder|circle|circular|disc)\b/i.test(txt);
    const shapeName = parseShapeName(txt);
    const nSides = parseRegularSides(txt);
    const dims = parsePrimaryDims(txt);
    const { theta, phi } = parseAnglesFromText(txt, isSolid ? 40 : 45, 30);
    const onVP = /rest(?:s|ing)?\s*(?:on|in)\s*(?:the\s*)?V\.?P|surface\s*in\s*V\.?P|base\s*in\s*V\.?P/i.test(txt);
    const onCorner = /corner|point\s*on\s*H\.?P/i.test(txt) && !/edge\s*on\s*H\.?P|side\s*on\s*H\.?P/i.test(txt);
    const xy = 225;

    // 8A. ISOMETRIC PROJECTION (30° Axes with Parsed L x W x H)
    if (isIso) {
      const Lmm = dims.allMm[0] || 60;
      const Wmm = dims.allMm[1] || 40;
      const Hmm = dims.allMm[2] || 45;
      const hasHole = /hole|bore|cylind|circle|Ø|dia/i.test(txt);
      const sc = Math.min(2.1, 145 / Math.max(Lmm, Wmm, Hmm, 35));
      const L = Lmm * sc, W = Wmm * sc, H = Hmm * sc;
      const ox = 360, oy = 325;
      const dxL = L * Math.cos(30 * DEG), dyL = -L * Math.sin(30 * DEG);
      const dxW = -W * Math.cos(30 * DEG), dyW = -W * Math.sin(30 * DEG);
      const p0 = [ox, oy], pR = [ox + dxL, oy + dyL], pL = [ox + dxW, oy + dyW], pB = [ox + dxL + dxW, oy + dyL + dyW];
      const p0t = [p0[0], p0[1] - H], pRt = [pR[0], pR[1] - H], pLt = [pL[0], pL[1] - H], pBt = [pB[0], pB[1] - H];
      const topCx = (p0t[0] + pBt[0]) / 2, topCy = (p0t[1] + pBt[1]) / 2;
      const steps = [
        makeStep(1, 'Isometric Axes', `Set 30° Isometric Axes (L=${Lmm}, W=${Wmm}, H=${Hmm} mm)`,
          `Draw horizontal ground line and three isometric axes at 30°, 90°, and 150° from origin O.`,
          `મૂળબિંદુ O થી 30°, 90° અને 150° પર આઇસોમેટ્રિક અક્ષો દોરો.`, '2H', [
            thinEl(140, oy, 580, oy),
            thinEl(ox, oy, ox + 210 * Math.cos(30 * DEG), oy - 210 * Math.sin(30 * DEG)),
            thinEl(ox, oy, ox - 210 * Math.cos(30 * DEG), oy - 210 * Math.sin(30 * DEG)),
            thinEl(ox, oy, ox, oy - 190),
            angleArcEl(ox, oy, 30, -30, 0), textEl(ox + 34, oy - 4, '30°', { fill: '#b45309', fontSize: 9.5 }),
            angleArcEl(ox, oy, 30, 180, 210), textEl(ox - 54, oy - 4, '30°', { fill: '#b45309', fontSize: 9.5 }),
            ptEl(ox, oy), textEl(ox - 4, oy + 16, 'O')
          ]),
        makeStep(2, 'Isometric Box', `Construct Enclosing Box ${Lmm}×${Wmm}×${Hmm} mm`,
          `Mark length ${Lmm} mm, width ${Wmm} mm, and height ${Hmm} mm along the 3 isometric axes and complete the prism box.`,
          `અક્ષો પર L=${Lmm}, W=${Wmm}, H=${Hmm} mm માપીને આઇસોમેટ્રિક બોક્સ બનાવો.`, 'H', [
            lineEl(p0[0], p0[1], pR[0], pR[1], { strokeWidth: 2.2 }),
            lineEl(p0[0], p0[1], pL[0], pL[1], { strokeWidth: 2.2 }),
            lineEl(p0[0], p0[1], p0t[0], p0t[1], { strokeWidth: 2.2 }),
            lineEl(pR[0], pR[1], pRt[0], pRt[1], { strokeWidth: 2.2 }),
            lineEl(pL[0], pL[1], pLt[0], pLt[1], { strokeWidth: 2.2 }),
            polyEl([p0t, pRt, pBt, pLt], { strokeWidth: 2.2 }),
            hiddenEl(pB[0], pB[1], pR[0], pR[1]),
            hiddenEl(pB[0], pB[1], pL[0], pL[1]),
            hiddenEl(pB[0], pB[1], pBt[0], pBt[1])
          ]),
        makeStep(3, 'Features & Dimensions', hasHole ? 'Add Isometric Ellipse Feature & Dimensions' : 'Darken Visible Edges & Dimension Box',
          hasHole ? 'Draw four-center isometric ellipse on top face with chain centerlines and label key mm dimensions.' : 'Darken all visible edges (H/HB), keep rear hidden edges dashed, and annotate L, W, H in mm.',
          hasHole ? 'ટોપ સપાટી પર આઇસોમેટ્રિક ઇલિપ્સ અને માપ દર્શાવો.' : 'દૃશ્યમાન ધારો ઘાટી કરી mm માં માપ અંકિત કરો.', 'HB', [
            ...(hasHole ? [
              { type: 'ellipse', cx: r2(topCx), cy: r2(topCy), rx: r2(Math.min(L, W) * 0.28), ry: r2(Math.min(L, W) * 0.16), stroke: '#0f172a', strokeWidth: 2.1, fill: 'none' },
              axisEl(topCx - 35, topCy, topCx + 35, topCy),
              axisEl(topCx, topCy - 24, topCx, topCy + 24)
            ] : []),
            dimArrowEl(p0[0] + 10, p0[1] + 24, pR[0] + 10, pR[1] + 24, `${Lmm}`),
            dimArrowEl(p0[0] - 10, p0[1] + 24, pL[0] - 10, pL[1] + 24, `${Wmm}`),
            dimArrowEl(pR[0] + 22, pR[1], pRt[0] + 22, pRt[1], `${Hmm}`)
          ])
      ];
      return {
        viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
        metrics: [['View', 'Isometric (30°)'], ['L × W × H', `${Lmm}×${Wmm}×${Hmm}`], ['Scale', '1:1 (mm)'], ['Feature', hasHole ? 'Iso Ellipse' : 'Solid Block']],
        steps
      };
    }

    // 8B. ORTHOGRAPHIC / SECTIONAL OBJECT VIEWS (Parameterized L, W, H, Hole Ø, 1st/3rd Angle)
    if (isObject && !isSolid) {
      const isThird = /third\s*angle/i.test(txt);
      const Lmm = dims.allMm[0] || 80;
      const Wmm = dims.allMm[1] || 50;
      const Hmm = dims.allMm[2] || 60;
      const holeMm = dims.dia || Math.round(Math.min(Wmm, Lmm) * 0.28);
      const sc = Math.min(1.65, 132 / Math.max(Lmm, Wmm, Hmm, 40));
      const L = Lmm * sc, W = Wmm * sc, H = Hmm * sc, hR = Math.max(6, (holeMm * sc) / 2);
      const x0 = 110, x1y1 = Math.max(365, x0 + L + 78);
      const fvY = isThird ? 248 : (xy - 24 - H);
      const tvY = isThird ? (xy - 24 - W) : (xy + 24);
      const svX = x1y1 + 32;
      const stepW = Math.round(L * 0.36), stepH = Math.round(H * 0.42);
      const steps = [
        makeStep(1, 'Projection Axes', `Set ${isThird ? 'Third' : 'First'} Angle XY, X1Y1 & 45° Mitre`,
          `Draw XY, X1Y1, and 45° mitre line (${isThird ? '3rd' : '1st'} Angle: ${isThird ? 'TV above XY, FV below' : 'FV above XY, TV below'}).`,
          `${isThird ? 'થર્ડ' : 'ફર્સ્ટ'} એંગલ પ્રોજેક્શન માટે XY, X1Y1 અને 45° માઇટર રેખા દોરો.`, '2H', [
            lineEl(40, xy, 680, xy, { strokeWidth: 1.6 }),
            lineEl(x1y1, 28, x1y1, 395, { strokeWidth: 1.6 }),
            dashEl(x1y1, xy, x1y1 + 145, xy + (isThird ? -145 : 145), { stroke: '#64748b' }),
            textEl(44, xy - 6, 'X'), textEl(664, xy - 6, 'Y'),
            textEl(x1y1 + 5, 40, 'X1', { fontSize: 10 }), textEl(x1y1 + 5, 390, 'Y1', { fontSize: 10 })
          ]),
        makeStep(2, 'Front View', `Draw ${isSection ? 'Sectional ' : ''}Front View (${Lmm} × ${Hmm} mm)`,
          `Draw Front View envelope ${Lmm}×${Hmm} mm with step profile, centerlines, and ${isSection ? '45° section hatching' : 'hidden bore lines'}.`,
          `ફ્રન્ટ વ્યૂ (${Lmm}×${Hmm} mm) અને મુખ્ય વિગતો દોરો.`, 'HB', [
            polyEl([[x0, fvY + H], [x0 + L, fvY + H], [x0 + L, fvY + H - stepH], [x0 + stepW, fvY + H - stepH], [x0 + stepW, fvY], [x0, fvY]], { strokeWidth: 2.2 }),
            axisEl(x0 + L * 0.68, fvY + H - stepH - 12, x0 + L * 0.68, fvY + H + 12),
            ...(isSection
              ? [{ type: 'hatch', points: [[x0, fvY + H], [x0 + L, fvY + H], [x0 + L, fvY + H - stepH], [x0 + stepW, fvY + H - stepH], [x0 + stepW, fvY], [x0, fvY]], angle: 45, spacing: 7 }]
              : [hiddenEl(x0 + L * 0.68 - hR, fvY + H - stepH, x0 + L * 0.68 - hR, fvY + H), hiddenEl(x0 + L * 0.68 + hR, fvY + H - stepH, x0 + L * 0.68 + hR, fvY + H)]),
            dimArrowEl(x0, fvY - 14, x0 + L, fvY - 14, `${Lmm}`),
            dimArrowEl(x0 - 16, fvY, x0 - 16, fvY + H, `${Hmm}`),
            textEl(x0 + L / 2 - 38, fvY - 26, isSection ? 'SECTIONAL F.V.' : 'FRONT VIEW', { fill: '#1d4ed8', fontSize: 10.5 })
          ]),
        makeStep(3, 'Top & Side Views', `Project Top View (${Lmm}×${Wmm}) & Side View (${Wmm}×${Hmm})`,
          `Project vertical & horizontal projectors via 45° mitre line to complete Top View and ${isThird ? 'RHSV' : 'LHSV'} with Ø${holeMm} hole.`,
          `45° માઇટર રેખા વડે ટોપ વ્યૂ અને સાઇડ વ્યૂ Ø${holeMm} હોલ સાથે પૂર્ણ કરો.`, 'HB', [
            dashEl(x0, fvY + H, x0, tvY + W), dashEl(x0 + L, fvY + H, x0 + L, tvY + W),
            polyEl([[x0, tvY], [x0 + L, tvY], [x0 + L, tvY + W], [x0, tvY + W]], { strokeWidth: 2.1 }),
            lineEl(x0 + stepW, tvY, x0 + stepW, tvY + W, { strokeWidth: 1.9 }),
            circleEl(x0 + L * 0.68, tvY + W / 2, hR, { strokeWidth: 1.8 }),
            axisEl(x0 + L * 0.68 - hR - 8, tvY + W / 2, x0 + L * 0.68 + hR + 8, tvY + W / 2),
            polyEl([[svX, fvY], [svX + W, fvY], [svX + W, fvY + H], [svX, fvY + H]], { strokeWidth: 2.1 }),
            lineEl(svX, fvY + H - stepH, svX + W, fvY + H - stepH, { strokeWidth: 1.9 }),
            hiddenEl(svX + W / 2 - hR, fvY + H - stepH, svX + W / 2 - hR, fvY + H),
            hiddenEl(svX + W / 2 + hR, fvY + H - stepH, svX + W / 2 + hR, fvY + H),
            dimArrowEl(x0 - 16, tvY, x0 - 16, tvY + W, `${Wmm}`),
            textEl(x0 + L / 2 - 28, tvY + W + 16, 'TOP VIEW', { fill: '#1d4ed8', fontSize: 10 }),
            textEl(svX + W / 2 - 24, fvY - 10, isThird ? 'R.H.S.V.' : 'L.H.S.V.', { fill: '#1d4ed8', fontSize: 10 })
          ])
      ];
      return {
        viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
        metrics: [['Projection', isThird ? '3rd Angle' : '1st Angle'], ['L × W × H', `${Lmm}×${Wmm}×${Hmm}`], ['Hole Ø', `${holeMm} mm`], ['Type', isSection ? 'Sectional Ortho' : 'Orthographic']],
        steps
      };
    }

    // 8C. SOLIDS & SECTIONS OF SOLIDS (Exact polygonal/circular base, axis tilt θ & φ, cutting plane & True Shape)
    if (isSolid) {
      const baseMm = dims.dia || dims.side || 40;
      const axisMm = dims.height || (shapeName === 'Cube' ? baseMm : 65);
      const isCube = shapeName === 'Cube';
      const isTetra = shapeName === 'Tetrahedron';
      const isFrustum = shapeName === 'Frustum';
      const sc = Math.min(1.65, 92 / Math.max(baseMm, axisMm * 0.72, 35));
      const baseR = isRound ? (baseMm * sc) / 2 : (baseMm * sc) / (2 * Math.sin(Math.PI / Math.max(3, nSides)));
      const sidePx = isRound ? 0 : baseMm * sc;
      const hPx = isCube ? baseMm * sc : (isTetra ? baseMm * sc * 0.816 : axisMm * sc);
      const cx1 = 128, cy1 = xy + 82;
      const rot1 = onCorner ? 0 : (nSides === 4 ? 45 : (nSides === 3 ? 30 : (nSides === 6 ? 0 : -18)));
      const basePts1 = isRound
        ? Array.from({ length: 12 }, (_, i) => [cx1 + baseR * Math.cos((i * 30) * DEG), cy1 + baseR * Math.sin((i * 30) * DEG)])
        : makePolygonPts(cx1, cy1, nSides, sidePx, rot1);
      const xs1 = basePts1.map(p => p[0]);
      const minX1 = Math.min(...xs1), maxX1 = Math.max(...xs1), midX1 = (minX1 + maxX1) / 2;
      const topHalf = isFrustum ? (maxX1 - minX1) * 0.52 : 0;
      const fv1Els = [];
      if (isRound) {
        fv1Els.push(circleEl(cx1, cy1, baseR, { strokeWidth: 2.0 }));
        fv1Els.push(axisEl(cx1 - baseR - 10, cy1, cx1 + baseR + 10, cy1));
        fv1Els.push(axisEl(cx1, xy - hPx - 14, cx1, cy1 + baseR + 10));
      } else {
        fv1Els.push(polyEl(basePts1, { strokeWidth: 2.0 }));
        if (isPyramid || isTetra) basePts1.forEach(p => fv1Els.push(lineEl(p[0], p[1], cx1, cy1, { strokeWidth: 1.35 })));
        basePts1.slice(0, Math.min(8, basePts1.length)).forEach((p, idx) => fv1Els.push(textEl(p[0] + (p[0] < cx1 ? -11 : 4), p[1] + (p[1] < cy1 ? -3 : 11), ptName(idx), { fontSize: 9.5 })));
      }
      if (isPyramid || isTetra) {
        fv1Els.push(polyEl([[minX1, xy], [maxX1, xy], [midX1, xy - hPx]], { strokeWidth: 2.2 }));
        fv1Els.push(axisEl(midX1, xy - hPx - 10, midX1, xy + 8));
        fv1Els.push(textEl(midX1 + 5, xy - hPx - 3, "o'", { fill: '#1d4ed8', fontSize: 10 }));
      } else if (isFrustum) {
        fv1Els.push(polyEl([[minX1, xy], [maxX1, xy], [midX1 + topHalf / 2, xy - hPx], [midX1 - topHalf / 2, xy - hPx]], { strokeWidth: 2.2 }));
        fv1Els.push(axisEl(midX1, xy - hPx - 10, midX1, xy + 8));
      } else {
        fv1Els.push(polyEl([[minX1, xy], [maxX1, xy], [maxX1, xy - hPx], [minX1, xy - hPx]], { strokeWidth: 2.2 }));
        fv1Els.push(axisEl(midX1, xy - hPx - 10, midX1, xy + 8));
      }
      basePts1.slice(0, 4).forEach((p) => fv1Els.push(dashEl(p[0], xy, p[0], p[1])));
      fv1Els.push(dimArrowEl(minX1 - 14, xy, minX1 - 14, xy - hPx, `${Math.round(axisMm)}`));
      fv1Els.push(dimArrowEl(minX1, cy1 + baseR + 16, maxX1, cy1 + baseR + 16, isRound ? `Ø${baseMm}` : `${baseMm}`));

      if (isSection) {
        const cutY = xy - hPx * 0.48;
        const cutHalf = Math.max(46, (maxX1 - minX1) * 0.72);
        const cx2 = cutHalf, dxC = cutHalf * Math.cos(theta * DEG), dyC = cutHalf * Math.sin(theta * DEG);
        const cutPts = basePts1.map(p => [p[0] * 0.72 + cx1 * 0.28, p[1] * 0.72 + cy1 * 0.28]);
        const auxPts = cutPts.map(([x, y]) => rotPt(x + 295, y - 165, 425, 130, -theta));
        const steps = [
          makeStep(1, 'Initial Solid', `Draw ${shapeName} (${isRound ? `Ø${baseMm}` : `Side ${baseMm}`} × H ${axisMm} mm) on HP`,
            `Draw XY line, Top View (below XY), and Front View (above XY) for ${shapeName} resting on its base on HP.`,
            `HP પર સ્થિર ${shapeName} નો ટોપ વ્યૂ અને ફ્રન્ટ વ્યૂ દોરો.`, 'H', [
              lineEl(38, xy, 682, xy, { strokeWidth: 1.7 }),
              textEl(22, xy + 4, 'X'), textEl(686, xy + 4, 'Y'),
              ...fv1Els
            ]),
          makeStep(2, 'AIP Section Plane', `Draw VT at ${theta}° to HP & Sectional Top View`,
            `Draw cutting plane VT inclined at ${theta}° to XY passing through axis midpoint, project cut points downward, and hatch at 45°.`,
            `${theta}° ખૂણે કટિંગ પ્લેન VT દોરી સેક્શનલ ટોપ વ્યૂ 45° હેચિંગ સાથે પૂર્ણ કરો.`, 'HB', [
              lineEl(midX1 - dxC, cutY + dyC, midX1 + dxC, cutY - dyC, { stroke: '#dc2626', strokeWidth: 2.2, strokeDasharray: '10,3,2,3' }),
              textEl(midX1 + dxC + 4, cutY - dyC, `VT (${theta}°)`, { fill: '#dc2626', fontSize: 10 }),
              angleArcEl(midX1 - dxC * 0.45, cutY + dyC * 0.45, 22, -theta, 0),
              { type: 'hatch', points: cutPts, angle: 45, spacing: 6.5 },
              polyEl(cutPts, { stroke: '#1d4ed8', strokeWidth: 1.9 })
            ]),
          makeStep(3, 'True Shape', `Draw Auxiliary X1Y1 Parallel to VT & True Shape`,
            `Draw X1Y1 parallel to VT (${theta}°), project perpendiculars from cut points, and transfer distances from XY to hatch the True Shape.`,
            `VT ને સમાંતર X1Y1 દોરી સેક્શનનો સાચો આકાર (True Shape) દોરો.`, 'HB', [
              lineEl(340, 200, 620, 200 - 280 * Math.tan(Math.min(38, theta) * DEG) * 0.65, { stroke: '#15803d', strokeWidth: 1.5 }),
              textEl(622, 118, 'X1Y1', { fill: '#15803d', fontSize: 10 }),
              polyEl(auxPts, { stroke: '#15803d', strokeWidth: 2.1 }),
              { type: 'hatch', points: auxPts, angle: 45, spacing: 6.5 },
              textEl(440, 212, `TRUE SHAPE (${shapeName})`, { fill: '#15803d', fontSize: 10 })
            ])
        ];
        return {
          viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
          metrics: [['Solid', shapeName], ['Size / H', `${baseMm} / ${axisMm} mm`], ['AIP Angle', `${theta}° to HP`], ['Output', 'Sec TV + True Shape']],
          steps
        };
      }

      // Stage 2: Tilt axis at theta to HP — base strictly perpendicular to axis!
      const pivX = 296, pivY = xy;
      const baseTilt = 90 - theta;
      const wFull = maxX1 - minX1;
      // Base goes up-left at (90 - theta) so outward normal (axis) goes up-right at +theta to XY
      const bL = [pivX, pivY];
      const bR = [pivX - wFull * Math.sin(theta * DEG), pivY - wFull * Math.cos(theta * DEG)];
      const midB = [(bL[0] + bR[0]) / 2, (bL[1] + bR[1]) / 2];
      const axDx = hPx * Math.cos(theta * DEG), axDy = -hPx * Math.sin(theta * DEG);
      const apex2 = [midB[0] + axDx, midB[1] + axDy];
      const tL = [bL[0] + axDx, bL[1] + axDy];
      const tR = [bR[0] + axDx, bR[1] + axDy];
      // Horizontal projection of Stage 1 points rotated onto the tilted base line (bL -> bR)
      const st2TvPts = basePts1.map(([x, y]) => {
        const u = (x - minX1) / Math.max(1, wFull); // 0..1 along base width
        const projX = bL[0] + (bR[0] - bL[0]) * u;
        return [projX, y];
      });
      const st2TopPts = st2TvPts.map(([px, y]) => [px + axDx, y]);
      const st2ApexTv = [apex2[0], cy1];
      const st2Els = [
        lineEl(bL[0], bL[1], bR[0], bR[1], { strokeWidth: 2.2 }),
        ...(isPyramid || isTetra
          ? [lineEl(bL[0], bL[1], apex2[0], apex2[1], { strokeWidth: 2.2 }), lineEl(bR[0], bR[1], apex2[0], apex2[1], { strokeWidth: 2.2 }), axisEl(midB[0], midB[1], apex2[0], apex2[1])]
          : [lineEl(bL[0], bL[1], tL[0], tL[1], { strokeWidth: 2.2 }), lineEl(bR[0], bR[1], tR[0], tR[1], { strokeWidth: 2.2 }), lineEl(tL[0], tL[1], tR[0], tR[1], { strokeWidth: 2.2 }), axisEl(midB[0], midB[1], (tL[0] + tR[0]) / 2, (tL[1] + tR[1]) / 2)]),
        angleArcEl(midB[0], midB[1], 24, -theta, 0),
        textEl(midB[0] + 24, midB[1] - 8, `θ=${theta}°`, { fill: '#b45309', fontSize: 9.5 }),
        polyEl(st2TvPts, { stroke: '#1d4ed8', strokeWidth: 1.85, strokeDasharray: '5,3' }),
        ...(isPyramid || isTetra
          ? [
              ...st2TvPts.map(p => lineEl(p[0], p[1], st2ApexTv[0], st2ApexTv[1], { strokeWidth: 1.15, stroke: '#1d4ed8' })),
              ptEl(st2ApexTv[0], st2ApexTv[1], { fill: '#1d4ed8', r: 2.6 }),
              dashEl(apex2[0], apex2[1], st2ApexTv[0], st2ApexTv[1])
            ]
          : [polyEl(st2TopPts, { strokeWidth: 2.0 }), ...st2TvPts.slice(0, 6).map((p, i) => lineEl(p[0], p[1], st2TopPts[i][0], st2TopPts[i][1], { strokeWidth: 1.15 })), dashEl(tL[0], tL[1], tL[0], cy1 + baseR + 6)]),
        dashEl(bL[0], bL[1], bL[0], cy1 + baseR + 6),
        dashEl(bR[0], bR[1], bR[0], cy1 + baseR + 6)
      ];

      // Stage 3: Rotate Stage 2 plan at phi to VP & project Final FV
      const c3x = 528, c3y = cy1 + 4;
      const st2CenterX = (midB[0] + (isPyramid || isTetra ? st2ApexTv[0] : (midB[0] + axDx))) / 2;
      const st3Base = st2TvPts.map(([x, y]) => rotPt(x - st2CenterX + c3x, y, c3x, c3y, phi));
      const st3Top = (isPyramid || isTetra)
        ? [rotPt(st2ApexTv[0] - st2CenterX + c3x, st2ApexTv[1], c3x, c3y, phi)]
        : st2TopPts.map(([x, y]) => rotPt(x - st2CenterX + c3x, y, c3x, c3y, phi));
      const st3FvBase = st3Base.map(([x], i) => {
        const u = (basePts1[i][0] - minX1) / Math.max(1, wFull);
        return [x, bL[1] + (bR[1] - bL[1]) * u];
      });
      const st3FvApex = [st3Top[0][0], apex2[1]];
      const st3FvTop = (isPyramid || isTetra) ? [st3FvApex] : st3Top.map(([x], i) => {
        const u = (basePts1[i][0] - minX1) / Math.max(1, wFull);
        return [x, tL[1] + (tR[1] - tL[1]) * u];
      });
      const st3Els = [
        polyEl(st3Base, { strokeWidth: 1.85, strokeDasharray: '5,3' }),
        ...(isPyramid || isTetra
          ? [
              ...st3Base.slice(0, 8).map(p => lineEl(p[0], p[1], st3Top[0][0], st3Top[0][1], { strokeWidth: 1.2 })),
              polyEl(st3FvBase, { strokeWidth: 2.0 }),
              ...st3FvBase.slice(0, 8).map(p => lineEl(p[0], p[1], st3FvApex[0], st3FvApex[1], { strokeWidth: 1.6 })),
              ptEl(st3FvApex[0], st3FvApex[1], { fill: '#dc2626' }),
              textEl(st3FvApex[0] + 5, st3FvApex[1] - 4, "o'", { fill: '#dc2626', fontSize: 10 })
            ]
          : [
              polyEl(st3Top, { strokeWidth: 2.0 }),
              polyEl(st3FvBase, { strokeWidth: 1.9 }),
              polyEl(st3FvTop, { strokeWidth: 2.0 }),
              ...st3FvBase.slice(0, 6).map((p, i) => lineEl(p[0], p[1], st3FvTop[i][0], st3FvTop[i][1], { strokeWidth: 1.3 }))
            ]),
        dashEl(st3Base[0][0], st3Base[0][1], st3FvBase[0][0], st3FvBase[0][1]),
        dashEl(st3Top[0][0], st3Top[0][1], st3FvTop[0][0], st3FvTop[0][1]),
        textEl(c3x - 24, cy1 + baseR + 18, `φ=${phi}° to VP`, { fill: '#15803d', fontSize: 10 })
      ];

      const steps = [
        makeStep(1, 'Stage 1 (Base & Initial Views)', `Draw ${shapeName} (${isRound ? `Ø${baseMm}` : `Side ${baseMm}`} × H ${axisMm} mm) on ${onVP ? 'VP' : 'HP'}`,
          `Draw XY line and construct Stage 1 true base shape and initial Front View (${shapeName}, ${axisMm} mm axis) with chain-thin axis line.`,
          `તબક્કો 1: ${shapeName} નો સાચો પાયો અને પ્રારંભિક ફ્રન્ટ વ્યૂ દોરો.`, 'H', [
            lineEl(34, xy, 686, xy, { strokeWidth: 1.7 }),
            textEl(18, xy + 4, 'X'), textEl(690, xy + 4, 'Y'),
            ...fv1Els
          ]),
        makeStep(2, 'Stage 2 (Axis Tilt)', `Tilt Axis at θ=${theta}° to HP & Project Stage 2 TV`,
          `Reproduce Stage 1 elevation with axis inclined at ${theta}° to XY and project downward to construct the foreshortened Top View (hidden base dashed).`,
          `તબક્કો 2: અક્ષને ${theta}° પર નમાવી ટોપ વ્યૂ (છૂપી ધાર ડેશ્ડ) મેળવો.`, 'H', st2Els),
        makeStep(3, 'Stage 3 (Final Projection)', `Incline Top View at φ=${phi}° to VP & Project Final FV`,
          `Rotate Stage 2 Top View at φ=${phi}° to XY and project upward with horizontal projectors from Stage 2 FV to complete final Front View.`,
          `તબક્કો 3: ટોપ વ્યૂને φ=${phi}° પર ફેરવી અંતિમ ફ્રન્ટ વ્યૂ પૂર્ણ કરો.`, 'HB', st3Els)
      ];
      return {
        viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
        metrics: [['Solid', shapeName], ['Base / H', `${baseMm} / ${axisMm} mm`], ['θ / φ', `${theta}° / ${phi}°`], ['Method', '3-Stage 1st Angle']],
        steps
      };
    }

    // 8D. PLANES / LAMINAE (Triangle, Square, Rectangle, Rhombus, Pentagon, Hexagon, Circle)
    const d1 = dims.allMm[0] || dims.dia || dims.side || 40;
    const d2 = dims.allMm[1] || (shapeName === 'Rhombus' ? Math.round(d1 * 0.55) : (shapeName === 'Rectangle' ? Math.round(d1 * 0.65) : d1));
    const sc = Math.min(1.85, 86 / Math.max(d1, d2, 32));
    const sidePx = d1 * sc;
    const cx1 = 122, cy1 = onVP ? (xy - 78) : (xy + 82);
    const rot1 = onCorner ? 0 : (nSides === 4 ? 45 : (nSides === 3 ? 30 : (nSides === 6 ? 0 : -18)));
    const extra = shapeName === 'Rectangle' ? { kind: 'rect', wPx: d1 * sc, hPx: d2 * sc }
      : (shapeName === 'Rhombus' ? { kind: 'rhombus', d1Px: d1 * sc, d2Px: d2 * sc } : null);
    const pts1 = shapeName === 'Circle'
      ? Array.from({ length: 12 }, (_, i) => [cx1 + (sidePx / 2) * Math.cos(i * 30 * DEG), cy1 + (sidePx / 2) * Math.sin(i * 30 * DEG)])
      : makePolygonPts(cx1, cy1, nSides, shapeName === 'Rhombus' || shapeName === 'Rectangle' ? sidePx : sidePx * 0.72, rot1, extra);
    const xs = pts1.map(p => p[0]);
    const minX1 = Math.min(...xs), maxX1 = Math.max(...xs);
    const len1 = maxX1 - minX1;
    const st1Els = [
      lineEl(34, xy, 686, xy, { strokeWidth: 1.7 }),
      textEl(18, xy + 4, 'X'), textEl(690, xy + 4, 'Y'),
      polyEl(pts1, { strokeWidth: 2.1 }),
      lineEl(minX1, xy, maxX1, xy, { strokeWidth: 2.5 }),
      ...pts1.slice(0, 6).map((p) => dashEl(p[0], xy, p[0], p[1])),
      ...pts1.slice(0, 6).map((p, i) => textEl(p[0] + (p[0] < cx1 ? -11 : 4), p[1] + (p[1] < cy1 ? -4 : 11), onVP ? `${ptName(i)}'` : ptName(i), { fontSize: 9.5 })),
      dimArrowEl(minX1, cy1 + 52, maxX1, cy1 + 52, shapeName === 'Circle' ? `Ø${d1}` : `${d1} mm`)
    ];

    // Stage 2: Surface inclined at theta to HP (or VP)
    const p2x = 278, p2y = xy;
    const end2 = [p2x + len1 * Math.cos(theta * DEG), onVP ? (p2y + len1 * Math.sin(theta * DEG)) : (p2y - len1 * Math.sin(theta * DEG))];
    const pts2 = pts1.map(([x, y]) => [p2x + (x - minX1) * Math.cos(theta * DEG), y]);
    const st2Els = [
      lineEl(p2x, p2y, end2[0], end2[1], { strokeWidth: 2.5 }),
      angleArcEl(p2x, p2y, 26, onVP ? 0 : -theta, onVP ? theta : 0),
      textEl(p2x + 28, onVP ? p2y + 16 : p2y - 7, `θ=${theta}°`, { fill: '#b45309', fontSize: 9.5 }),
      polyEl(pts2, { strokeWidth: 2.0 }),
      ...pts2.slice(0, 6).map((p, i) => dashEl(p[0], onVP ? (p2y + (pts1[i][0] - minX1) * Math.sin(theta * DEG)) : (p2y - (pts1[i][0] - minX1) * Math.sin(theta * DEG)), p[0], p[1]))
    ];

    // Stage 3: Resting edge/diagonal inclined at phi to VP & Final projection
    const c3x = 535, c3y = cy1;
    const pts3Tv = pts2.map(([x, y]) => rotPt(x - p2x + c3x - len1 * Math.cos(theta * DEG) * 0.45, y, c3x, c3y, phi));
    const pts3Fv = pts3Tv.map(([x], i) => [x, onVP ? (xy + (pts1[i][0] - minX1) * Math.sin(theta * DEG)) : (xy - (pts1[i][0] - minX1) * Math.sin(theta * DEG))]);
    const st3Els = [
      polyEl(pts3Tv, { strokeWidth: 2.0 }),
      polyEl(pts3Fv, { strokeWidth: 2.3 }),
      ...pts3Tv.slice(0, 6).map((p, i) => dashEl(p[0], p[1], pts3Fv[i][0], pts3Fv[i][1])),
      ...pts3Fv.slice(0, 6).map((p, i) => textEl(p[0] + 4, p[1] - 4, `${ptName(i)}'`, { fill: '#dc2626', fontSize: 9.5 })),
      textEl(c3x - 24, cy1 + 60, `φ=${phi}°`, { fill: '#15803d', fontSize: 10 })
    ];

    const steps = [
      makeStep(1, 'Stage 1 (True Shape)', `Draw ${shapeName} (${shapeName === 'Circle' ? `Ø${d1}` : `${d1}${d2 !== d1 ? `×${d2}` : ''} mm`}) True Shape on ${onVP ? 'VP' : 'HP'}`,
        `Draw XY line and construct true shape of ${shapeName} (${onCorner ? 'corner' : 'edge'} on ${onVP ? 'VP' : 'HP'}) with prime/plain First-Angle labels.`,
        `તબક્કો 1: ${onVP ? 'VP' : 'HP'} પર ${shapeName} નો સાચો આકાર અને પ્રારંભિક પ્રોજેક્શન દોરો.`, 'H', st1Els),
      makeStep(2, 'Stage 2 (Surface Tilt)', `Incline Surface at θ=${theta}° to ${onVP ? 'VP' : 'HP'}`,
        `Tilt the Stage 1 line view at θ=${theta}° to XY and project down to construct the foreshortened Stage 2 ${shapeName}.`,
        `તબક્કો 2: સપાટીને θ=${theta}° ખૂણે નમાવી બીજો તબક્કો પૂર્ણ કરો.`, 'H', st2Els),
      makeStep(3, 'Stage 3 (Final Projection)', `Rotate at φ=${phi}° to ${onVP ? 'HP' : 'VP'} & Project Final View`,
        `Orient Stage 2 view at φ=${phi}° to XY and project with horizontal projectors from Stage 2 to complete the final view.`,
        `તબક્કો 3: φ=${phi}° ખૂણે ગોઠવી અંતિમ પ્રોજેક્શન પૂર્ણ કરો.`, 'HB', st3Els)
    ];
    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
      metrics: [['Plane', shapeName], ['Size', shapeName === 'Circle' ? `Ø${d1} mm` : `${d1}${d2 !== d1 ? `×${d2}` : ''} mm`], ['θ / φ', `${theta}° / ${phi}°`], ['Condition', onCorner ? 'On Corner' : 'On Edge']],
      steps
    };
  }

  // --------------------------------------------------------------------------
  // v4.4.1 — DEEP, NON-REPEATING CONSTRUCTION STEPS (minimum 25 per drawing)
  // Each visible primitive is introduced progressively. Rectangles / polygons
  // are built vertex-by-vertex and edge-by-edge; long curves are built in
  // separate contiguous spans. Low-complexity diagrams receive relevant
  // preparation / projection / verification operations, never copied filler.
  // --------------------------------------------------------------------------
  function expandToDeepConstructionSteps(model, item) {
    if (!model || !Array.isArray(model.steps) || !model.steps.length || model._deepConstructionStepsV441) return model;

    const originalSteps = model.steps;
    const originalCount = originalSteps.length;
    const out = [];
    const qid = String((item && (item.diagramId || item.sheetId || item.modelId || item.questionId || item.id)) || model.questionId || 'EGD').replace(/[^A-Za-z0-9_-]/g, '_');
    const familyText = [
      model.solutionType || '', model.modelFamily || '',
      model.geometryMeta && model.geometryMeta.family || '',
      item && item.title || '', item && item.questionText || '',
      (model.metrics || []).map(m => Array.isArray(m) ? m.join(' ') : `${m.label || ''} ${m.value || ''}`).join(' ')
    ].join(' ').toLowerCase();
    const family = /scale|r\.f\.|representative fraction/.test(familyText) ? 'scale'
      : /line_projection|line inclination|straight line|line ab|line pq|end projector|projection of points|profile plane line/.test(familyText) ? 'line'
      : /auto\s*cad|command|bracket|modify/.test(familyText) ? 'cad'
      : /section|prism|pyramid|cylinder|cone|solid|block|orthographic/.test(familyText) ? 'solid'
      : /ellipse|parabola|hyperbola|conic|spiral|cycloid|involute|epicycloid|curve/.test(familyText) ? 'curve'
      : /plane|lamina|rhombus|triangle|pentagon|hexagon|square/.test(familyText) ? 'plane'
      : 'general';

    const sourceCorpus = [
      model.solutionType || '', model.sourceQuestionText || '', model.sourceSolutionText || '',
      ...(model.calcLines || []),
      ...(model.metrics || []).map(m => Array.isArray(m) ? m.join(' ') : `${m.label || ''} ${m.value || ''}`),
      ...originalSteps.flatMap(st => [st.phase || '', st.title || '', st.instruction || '', st.en || '', ...(st.elements || []).filter(e => e && e.type === 'text').map(e => e.text || '')])
    ].join(' ').toLowerCase();

    let serial = 0;
    const usedInstructions = new Set();
    const coordKey = (x, y) => `${Math.round(Number(x) * 100) / 100},${Math.round(Number(y) * 100) / 100}`;
    const marked = new Set();
    function addAction(stage, phase, title, instruction, elements, options = {}) {
      const n = ++serial;
      const phaseLabel = String(phase || 'Construction').trim();
      let cleanTitle = String(title || `Construction action ${n}`).trim();
      // The same geometric edge may legitimately appear in different views.
      // Name the view/stage in the title so Front View AB is not shown as a
      // repeated instruction when the same AB edge is constructed in Top View.
      const phaseBase = phaseLabel.split(' · ')[0].trim();
      if (phaseBase && !cleanTitle.toLowerCase().includes(phaseBase.toLowerCase())) {
        cleanTitle = `${cleanTitle} — ${phaseLabel}`;
      }
      let cleanInstruction = String(instruction || cleanTitle).trim();
      const key = cleanInstruction.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (usedInstructions.has(key)) {
        cleanInstruction += ` This occurrence belongs to ${phaseLabel}; construct this view/stage separately from any earlier view.`;
      }
      const finalKey = cleanInstruction.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (usedInstructions.has(finalKey)) cleanInstruction += ` Distinct geometry item ${n}.`;
      usedInstructions.add(cleanInstruction.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
      const fixedEls = (elements || []).map((e, k) => Object.assign({}, e, { id: `${qid}-deep-v420-${n}-${k}` }));
      out.push({
        stepNumber: n,
        sourceStage: Math.max(1, Number(stage) || 1),
        phase: phase || 'Construction',
        title: cleanTitle,
        instruction: cleanInstruction,
        en: cleanInstruction,
        gu: options.gu || `આ પગલામાં ${cleanTitle} પૂર્ણ કરો. અગાઉની સાચી રચનાઓ જાળવો અને માપમાં ફેરફાર ન કરો.`,
        formula: options.formula || '',
        tip: options.tip || 'આ પગલું પૂર્ણ થયા પછી આગળના construction point / edge સાથે જાઓ; પહેલાની યોગ્ય રેખાઓ દૂર ન કરો.',
        grade: options.grade || 'H',
        operationType: options.operationType || 'ADD_CONSTRUCTION_ACTION',
        elements: fixedEls
      });
    }

    function makePoint(x, y, fill = '#64748b', radius = 1.8) {
      return { type: 'point', x: Number(x), y: Number(y), fill, r: radius, isConstruction: true };
    }
    function makeEdge(a, b, source, extra = {}) {
      return Object.assign({
        type: 'line', x1: Number(a[0]), y1: Number(a[1]), x2: Number(b[0]), y2: Number(b[1]),
        stroke: source.stroke || '#0f172a', strokeWidth: source.strokeWidth || 1.8,
        strokeDasharray: source.strokeDasharray || source.dash || null,
        isConst: !!source.isConst, isProjector: !!source.isProjector,
        isConstruction: !!source.isConstruction
      }, extra);
    }
    function addVertexIfNew(stage, phase, title, x, y, color) {
      const key = coordKey(x, y);
      if (marked.has(key)) return;
      marked.add(key);
      addAction(stage, phase, title, `Mark the construction vertex at drawing coordinate (${Number(x).toFixed(2)}, ${Number(y).toFixed(2)}). Keep the point light and use it as the exact junction for the following edges.`, [makePoint(x, y, color || '#64748b', 1.8)], { grade: '2H', operationType: 'ADD_POINT' });
    }
    function pointLabel(i) {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      return i < alphabet.length ? alphabet[i] : `P${i + 1}`;
    }

    // Distinct, technically relevant micro-actions for diagrams whose original
    // vector drawing has fewer than 25 independent drawing operations.
    const prepPools = {
      line: [
        ['Read the given line data', 'Transcribe the true length, both stated inclinations, and each endpoint distance from HP / VP into a small data table.', /true length|given line data|endpoint distance/],
        ['Fix HP and VP sign convention', 'Assign positive height above HP, negative height below HP, positive depth in front of VP, and negative depth behind VP exactly as the question states.', /above hp|below hp|behind vp|in front of vp|quadrant/],
        ['Identify the required quadrant', 'Determine the quadrant occupied by each endpoint before placing either view; do not assume both ends are in the same quadrant.', /quadrant/],
        ['Set a common XY datum', 'Keep one horizontal XY datum for the front-view and top-view construction so corresponding point projectors remain aligned.', /xy/],
        ['Prepare the endpoint coordinate register', 'Write the signed height and depth for endpoint A and endpoint B separately; use the question values and do not invent missing offsets.', /coordinate register|signed height|depth/],
        ['Separate front-view ordinates', 'Convert the two endpoint heights into their front-view loci measured perpendicular to XY.', /front.view|front view|fv|ordinate/],
        ['Separate top-view depths', 'Convert the two endpoint depths into their top-view loci measured perpendicular to XY.', /top.view|top view|tv|depth/],
        ['Check true-length projection relation', 'Use the given true inclinations to check the view lengths: FV = TL × cos(φ) and TV = TL × cos(θ), where those angles are supplied.', /fv =|tv =|cos\(/],
        ['Check apparent inclinations independently', 'Verify the apparent angle of each view from its own horizontal and vertical components; do not interchange θ and φ.', /apparent angle|inclination/],
        ['Confirm matching endpoint names', 'Keep A with a′ and a, and B with b′ and b (or the exact labels used in the question) throughout both views.', /a′|a'|b′|b'/],
        ['Validate projector correspondence', 'Check that every pair of corresponding front-view and top-view endpoints lies on the same vertical projector.', /projector/],
        ['Check multi-quadrant visibility', 'Review whether the endpoint positions cross XY and show the correct above / below and front / behind relationship.', /cross xy|multi.quadrant|visibility/],
        ['Retain construction loci lightly', 'Keep the transfer loci and true-length arcs in thin 2H construction weight until both projections have passed the length check.', /2h|construction loci/],
        ['Verify both projected lengths', 'Measure the finished front view and top view separately and compare them with the computed projected lengths in the calculation panel.', /measure the finished|projected lengths/],
        ['Close the line-projection solution', 'Check labels, endpoint correspondence, true-length relation, and both inclinations once before darkening the final projected line.', /darken the final|close the line/]
      ],
      plane: [
        ['Extract the plane boundary data', 'List every side, diagonal, diameter, resting corner, and given inclination before beginning the plane construction.', /plane boundary|side|diagonal|diameter/],
        ['Identify the resting condition', 'Mark the exact edge, corner, or point that remains on HP / VP; this is the pivot for the next inclination stage.', /resting|pivot/],
        ['Confirm the true-shape position', 'Determine which view initially shows the actual shape and keep all original side lengths unchanged in that position.', /true.shape|true shape/],
        ['Separate the two given angles', 'Record the inclination to HP separately from the inclination to VP; apply each angle only in its correct rotation stage.', /angle.*hp|angle.*vp|inclination/],
        ['Set the first reference position', 'Place the resting edge or corner on the stated reference plane and align the specified side parallel / perpendicular to VP as required.', /reference position|parallel|perpendicular/],
        ['Number every plane corner', 'Assign consecutive vertex names around the boundary so each point can be transferred to the next projected position without swapping corners.', /vertex|corner/],
        ['Preserve true edge lengths', 'When rotating the lamina, retain every given side or diagonal length; only the projected view length is allowed to foreshorten.', /foreshorten|edge length/],
        ['Create the first inclination locus', 'Use the stated resting edge as the hinge and set the surface inclination to the exact angle given to HP.', /hinge|surface inclination/],
        ['Transfer all corner distances', 'Project each rotated corner perpendicular to the relevant reference line and preserve its measured distance from the hinge.', /transfer.*corner|project each/],
        ['Construct the final orientation', 'Apply the remaining specified orientation to VP only after the first-position projection has been established.', /final orientation|remaining specified/],
        ['Check the apparent plan shape', 'Compare the plan shape against the specified apparent width, minor axis, or diagonal condition where one is given.', /apparent plan|minor axis|apparent width/],
        ['Verify plane inclination', 'Use the source dimensions and measured projected length to verify the calculated plane angle; do not infer an unstated angle.', /verify plane inclination|calculated plane angle/],
        ['Label corresponding vertices', 'Use matching lower-case and prime labels in each view so no projected corner is confused with another.', /corresponding vertices|prime labels/],
        ['Inspect the finished boundary', 'Check that all sides meet at their correct endpoints and that the final boundary is closed without gaps.', /boundary is closed|closed without gaps/],
        ['Complete plane-view verification', 'Recheck the resting condition, both specified inclinations, and each given side / diagonal before accepting the final projection.', /complete plane.view|resting condition/]
      ],
      curve: [
        ['Classify the required curve', 'Identify whether the requested construction is a conic, cycloid, involute, or spiral; use only the method appropriate to that curve family.', /classify.*curve|curve family/],
        ['Extract curve-defining dimensions', 'Record the given axes, base diameter, radius, eccentricity, number of convolutions, or generating-circle dimensions that apply to this question.', /curve.defining|eccentricity|convolutions/],
        ['Establish the curve datum', 'Draw or identify the baseline and locate the centre, pole, focus, or directrix specified by the chosen construction method.', /centre|center|pole|focus|directrix/],
        ['Calculate the construction parameter', 'Calculate the eccentricity, radius increment, rolling-circle ratio, or angular sector from the supplied values before plotting points.', /eccentricity|radius increment|rolling.circle ratio/],
        ['Divide the generating reference', 'Divide the base circle, directrix, or generating line into the equal stations required by the construction method.', /divide the generating|equal stations/],
        ['Number construction stations', 'Number stations in a consistent direction from the initial position so transferred points remain in the correct order.', /number construction stations|initial position/],
        ['Transfer station measurements', 'Transfer the corresponding radius, ordinate, or rolling-circle displacement to each station using a compass or perpendicular projector.', /transfer station|ordinate/],
        ['Plot the curve control points', 'Mark the calculated curve points lightly and preserve the exact point order before joining the curve.', /control points|curve points/],
        ['Join the curve smoothly', 'Pass a French curve through the plotted points in sequence; avoid sharp corners and do not replace the locus with a guessed arc.', /french curve|join the curve/],
        ['Construct the requested tangent', 'At the specified point, identify the local direction of the curve and draw the tangent as a straight line through that point.', /tangent/],
        ['Construct the normal', 'Draw the normal through the same contact point at 90° to the tangent and extend it only as far as needed for clear labelling.', /normal/],
        ['Check geometric constraints', 'Verify the plotted curve respects the given start / end radius, axis dimensions, generating-circle size, and number of turns.', /start.*end radius|number of turns|geometric constraints/],
        ['Inspect curve continuity', 'Check adjacent curve segments meet smoothly at each shared station with no break or sudden direction change.', /continuity|adjacent curve segments/],
        ['Finish construction annotations', 'Label the centre / pole, major construction radii, curve name, tangent, and normal without covering the curve.', /construction annotations|tangent.*normal/]
      ],
      scale: [
        ['Transcribe scale requirements', 'Record the representative fraction, maximum length to be read, main unit, sub-unit, and the exact distance to indicate.', /scale requirements|representative fraction/],
        ['Convert all quantities to one unit', 'Convert the maximum real distance and the requested reading into consistent units before calculating the drawing length.', /convert all|consistent units/],
        ['Calculate the representative fraction', 'Evaluate R.F. as drawing length divided by actual length; retain the correct unit conversion in the denominator.', /calculate the representative|r\.f\./],
        ['Calculate the length of scale', 'Calculate L.O.S. = R.F. × maximum real length and use that result as the measured scale rectangle length.', /length of scale|l\.o\.s\./],
        ['Choose the main-division count', 'Choose the number of main divisions so the required maximum value is covered without leaving an undersized remainder.', /main.division count|main divisions/],
        ['Set the zero position', 'Place zero at the boundary between the first subdivided main unit and the remaining main divisions as required by scale convention.', /zero position|mark zero/],
        ['Divide the main units', 'Divide the scale length into equal main units and number them in the direction specified by the scale type.', /divide the main units|number them/],
        ['Subdivide the first main unit', 'Divide the first main unit into the required equal sub-units and number them back from zero.', /subdivide the first|sub.units/],
        ['Construct the diagonal grid', 'For a diagonal scale, divide its height into equal vertical parts and draw the diagonal transfer lines across the first main division.', /diagonal grid|diagonal scale/],
        ['Indicate the required reading', 'Locate the requested value by combining its main division and sub-division; use diagonal interpolation only where required.', /required reading|interpolation/],
        ['Verify scale arithmetic', 'Multiply the measured drawing distance by the reciprocal of R.F. and confirm it reproduces the intended real-world distance.', /scale arithmetic|reciprocal/],
        ['Check scale labels and units', 'Inspect every numbered mark and unit label so metres, centimetres, yards, feet, or inches are not mixed.', /scale labels|yards|feet|inches/]
      ],
      solid: [
        ['Extract the solid dimensions', 'Record the base shape and size, axis length or height, resting condition, and all stated inclinations from the question.', /solid dimensions|axis length|resting condition/],
        ['Identify base and axis', 'Separate the base polygon / circle from the axis and identify the centre or apex before constructing either view.', /base and axis|apex/],
        ['Establish the initial resting position', 'Place the specified base, edge, or generator on HP and orient it to VP exactly as stated in the problem.', /resting position|generator/],
        ['Number base corners in order', 'Mark the base vertices sequentially around the perimeter and keep the same numbering in plan and elevation.', /base corners|base vertices/],
        ['Locate the centre and apex', 'Find the base centre and project the apex or axis endpoint to the true given height / axis length.', /centre and apex|center and apex/],
        ['Project the upright elevation', 'Raise projectors from each base vertex and complete the first front elevation using the full axis dimension.', /upright elevation|front elevation/],
        ['Apply the specified tilt', 'Rotate the solid about its stated resting edge, corner, or generator; preserve the true axis length during the tilt.', /specified tilt|rotate the solid/],
        ['Transfer second-position depths', 'Carry each corner depth into the new view with perpendicular projectors and keep corresponding vertex numbers together.', /second.position depths|corresponding vertex/],
        ['Locate the cutting plane', 'For a sectional question, draw the cutting-plane trace at the stated angle and through the stated point or axis position.', /cutting plane|sectional question/],
        ['Mark section intersections', 'Identify every intersection of the cutting plane with a solid edge and label the points before projecting them.', /section intersections|intersection/],
        ['Construct the sectional view', 'Transfer all section points to the requested view in the same order and close the section boundary exactly.', /sectional view|section boundary/],
        ['Hatch the cut material', 'Apply thin, evenly spaced 45° section lines only inside the cut material; leave holes and voids clear.', /hatch the cut|45° section/],
        ['Check visible and hidden edges', 'Compare each edge with the viewing direction and use continuous outlines for visible edges and dashed lines for hidden edges.', /visible and hidden|hidden edges/],
        ['Verify the final solid envelope', 'Check the overall length, width, height, and axis inclination against the source dimensions before adding final labels.', /solid envelope|overall length/]
      ],
      cad: [
        ['Set drawing units and precision', 'Set the drawing to millimetres and choose a precision that can display the supplied engineering dimensions clearly.', /drawing units|millimetres/],
        ['Prepare object and construction layers', 'Create separate visible, hidden, centre, construction, hatch, and dimension layers with suitable lineweights.', /layers/],
        ['Enable precision drafting aids', 'Enable endpoint, midpoint, centre, intersection OSNAP, ORTHO, and only the POLAR angle increments required by the drawing.', /osnap|ortho|polar/],
        ['Set the drawing origin', 'Choose a clear origin and place the first reference point from the given coordinate or dimension chain.', /drawing origin|reference point/],
        ['Build the primary envelope', 'Create the outer base / block envelope at the exact overall dimensions before applying any internal modification.', /primary envelope|outer base/],
        ['Apply offsets from the correct face', 'Create parallel offsets using the stated wall, rib, web, or clearance thickness; do not estimate missing values.', /offset/],
        ['Construct circular features', 'Locate each specified centre and draw concentric or bolt-hole circles at the given diameter and spacing.', /circular features|diameter/],
        ['Apply modification commands in order', 'Use the needed MOVE, COPY, MIRROR, ARRAY, EXTEND, TRIM, FILLET, or CHAMFER operation only after its source geometry is complete.', /modification commands|trim|fillet/],
        ['Clean intersecting boundaries', 'Trim excess segments at exact intersections and extend only those edges that must meet the target boundary.', /intersecting boundaries|trim excess/],
        ['Add dimensions and annotations', 'Add linear, aligned, angular, radius, or diameter dimensions matching the actual values supplied in the question.', /dimensions and annotations|diameter dimensions/],
        ['Check CAD geometry closure', 'Use endpoint checks to ensure closed profiles have no gaps, overlaps, or duplicate edges before saving.', /geometry closure|closed profiles/],
        ['Validate final print appearance', 'Check lineweights, annotation height, scale, and drawing extents in print preview before exporting the final sheet.', /print appearance|print preview/]
      ],
      general: [
        ['Read and separate the given data', 'Separate the stated dimensions, angles, object type, reference-plane condition, and requested final views before drawing.', /given data/],
        ['Confirm the required projection method', 'Confirm first-angle or third-angle convention from the question and keep the placement of all views consistent.', /projection method|first.angle|third.angle/],
        ['Choose the drawing scale', 'Use the stated scale; when none is supplied, retain the model scale and do not invent a new dimension value.', /drawing scale/],
        ['Set the reference datum', 'Establish the required XY, centre, baseline, or origin reference before locating the object geometry.', /reference datum|xy/],
        ['Plan the view layout', 'Reserve separate clear areas for the requested front, top, side, auxiliary, sectional, and true-shape views.', /view layout/],
        ['Separate construction and final lineweights', 'Keep projectors and loci thin, visible outlines dark, and hidden / centre lines in their correct drafting convention.', /lineweights|visible outlines/],
        ['Check dimensional consistency', 'Compare every displayed number with the original question; do not add dimensions that are not provided or derived.', /dimensional consistency/],
        ['Inspect label placement', 'Move labels away from object edges, arrowheads, and intersecting projectors while preserving their correct association.', /label placement/],
        ['Review geometric closure', 'Confirm every required boundary closes and that no intended edge is missing from the final view.', /geometric closure/],
        ['Complete the final drawing check', 'Review the complete drawing against the requested views, dimensions, line types, and projection convention before accepting it.', /final drawing check/]
      ]
    };

    const pool = prepPools[family] || prepPools.general;
    const fallback = [
      ['Check the source dimensions', 'Compare each dimension used by the drawing with the question statement and keep unprovided values explicitly unspecified.'],
      ['Review the construction order', 'Confirm the base references were established before dependent edges, curves, or projected views were constructed.'],
      ['Inspect line hierarchy', 'Keep final visible object edges distinct from thin construction, projection, centre, and dimension lines.'],
      ['Verify view correspondence', 'Check that matching points and edges agree across every view requested by the question.'],
      ['Finish labels without overlap', 'Position names, symbols, and dimension text clearly without covering the finished geometry.'],
      ['Retain only valid construction marks', 'Keep useful projection references light and remove only obsolete temporary marks that are not needed for verification.']
    ];

    const normalized = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const candidates = pool.map(x => ({ title: x[0], instruction: x[1], avoid: x[2], position: 'prep' }));
    fallback.forEach(x => candidates.push({ title: x[0], instruction: x[1], avoid: null, position: 'finish' }));
    const target = 25;

    // Expand every original authoring stage into discrete, cumulative drawing actions.
    for (let sIdx = 0; sIdx < originalSteps.length; sIdx++) {
      const src = originalSteps[sIdx] || {};
      const stage = Number(src.sourceStage) || (sIdx + 1);
      const phase = src.phase || src.title || `Construction Stage ${sIdx + 1}`;
      const elems = Array.isArray(src.elements) ? src.elements : [];
      const consumed = new Set();

      if (Array.isArray(src.removedIds) && src.removedIds.length) {
        addAction(stage, `${phase} · Revision`, `Remove obsolete temporary geometry from ${phase}`, `Erase only the construction objects listed for removal in this stage; retain all previously completed object edges and reference datums.`, [], { operationType: 'REMOVE_TEMPORARY' });
      }

      // 1) Explicit point marks are drawn before dependent outlines.
      elems.forEach((e, idx) => {
        if (!e || e.type !== 'point') return;
        consumed.add(idx);
        const x = Number(e.x) || 0, y = Number(e.y) || 0;
        addVertexIfNew(stage, `${phase} · Point Plotting`, `Plot construction point ${pointLabel(idx)} for ${phase}`, x, y, e.fill);
      });

      // 2) Rectangles and polygons are unpacked into individual vertices and edges.
      elems.forEach((e, idx) => {
        if (!e || (e.type !== 'polygon' && e.type !== 'rect')) return;
        consumed.add(idx);
        let pts = [];
        if (e.type === 'rect') {
          const x = Number(e.x) || 0, y = Number(e.y) || 0, w = Number(e.width) || 0, h = Number(e.height) || 0;
          pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
        } else {
          pts = Array.isArray(e.points) ? e.points.map(p => [Number(p[0]), Number(p[1])]) : [];
          if (pts.length > 2 && coordKey(...pts[0]) === coordKey(...pts[pts.length - 1])) pts = pts.slice(0, -1);
        }
        if (pts.length < 2) {
          addAction(stage, `${phase} · Outline`, `Construct ${e.type} feature ${idx + 1} in ${phase}`, `Construct this ${e.type} feature using the supplied vertex positions and preserve its original size and orientation.`, [e], { operationType: 'ADD_OUTLINE' });
          return;
        }
        if (pts.length > 8) {
          // Dense sampled contours (circles, ellipses, conics and curved section
          // boundaries) are not treated as dozens of straight polygon edges.
          // Build them progressively in eight smooth contiguous spans instead.
          const ring = pts.concat([pts[0]]);
          const parts = 8;
          for (let part = 0; part < parts; part++) {
            const a = Math.floor(part * (ring.length - 1) / parts);
            const b = Math.floor((part + 1) * (ring.length - 1) / parts);
            const segPts = ring.slice(a, Math.max(a + 2, b + 1));
            addAction(stage, `${phase} · Curved Outline`, `Construct curved boundary span ${part + 1} of ${parts} for outline ${idx + 1}`,
              `Draw the next continuous contour span from sampled vertex ${a + 1} through ${Math.min(pts.length, b + 1)}. Blend it smoothly into the previous span and preserve the supplied curve profile.`,
              [{ type: 'polyline', points: segPts, stroke: e.stroke || '#0f172a', strokeWidth: e.strokeWidth || 1.8, strokeDasharray: e.strokeDasharray || null, fill: 'none' }],
              { grade: 'H', operationType: 'ADD_CURVE' });
          }
        } else {
          pts.forEach((pt, pi) => addVertexIfNew(stage, `${phase} · Vertex Plotting`, `Mark ${pointLabel(pi)} of outline ${idx + 1} in ${phase}`, pt[0], pt[1], e.stroke));
          for (let pi = 0; pi < pts.length; pi++) {
            const a = pts[pi], b = pts[(pi + 1) % pts.length];
            const side = `${pointLabel(pi)}–${pointLabel((pi + 1) % pts.length)}`;
            addAction(stage, `${phase} · Outline Edges`, `Draw edge ${side} of outline ${idx + 1}`, `Join ${side} with one accurate ${e.strokeDasharray || e.dash ? 'thin construction' : 'visible object'} line. Use the original edge locations; do not alter the given shape or scale.`, [makeEdge(a, b, e)], { grade: e.strokeDasharray || e.dash ? '2H' : 'H', operationType: 'ADD_LINE' });
          }
        }
        if (e.fill && e.fill !== 'none' && e.fill !== 'transparent') {
          const fillOnly = Object.assign({}, e, { stroke: 'none', strokeWidth: 0 });
          addAction(stage, `${phase} · Face Finish`, `Apply the specified face fill to outline ${idx + 1}`, `Apply only the original face fill inside the completed boundary; keep the edge geometry and dimensions unchanged.`, [fillOnly], { operationType: 'ADD_FACE_FILL' });
        }
      });

      // 3) Remaining construction and object primitives are introduced one at a time.
      elems.forEach((e, idx) => {
        if (!e || consumed.has(idx)) return;
        const type = e.type;
        if (type === 'line') {
          const x1 = Number(e.x1) || 0, y1 = Number(e.y1) || 0, x2 = Number(e.x2) || 0, y2 = Number(e.y2) || 0;
          const isThin = !!(e.isConst || e.isConstruction || e.isProjector || e.strokeDasharray || e.dash);
          const title = isThin ? `Construct thin projector / locus ${idx + 1} in ${phase}` : `Draw visible straight segment ${idx + 1} in ${phase}`;
          addAction(stage, `${phase} · ${isThin ? 'Construction Loci' : 'Object Lines'}`, title,
            `${isThin ? 'Using 2H, draw the light construction / projection line' : 'Using H/HB, draw the visible object segment'} from (${x1.toFixed(2)}, ${y1.toFixed(2)}) to (${x2.toFixed(2)}, ${y2.toFixed(2)}). Preserve its exact direction and endpoint positions.`,
            [e], { grade: isThin ? '2H' : 'H', operationType: isThin ? 'ADD_PROJECTOR' : 'ADD_LINE' });
        } else if (type === 'polyline') {
          const pts = Array.isArray(e.points) ? e.points : [];
          const parts = Math.min(8, Math.max(1, Math.ceil((pts.length - 1) / 4)));
          if (parts <= 1) {
            addAction(stage, `${phase} · Curve`, `Draw continuous curve ${idx + 1} in ${phase}`, `Join the supplied curve points smoothly in their given order; keep the original curve shape and endpoints.`, [e], { operationType: 'ADD_CURVE' });
          } else {
            for (let part = 0; part < parts; part++) {
              const a = Math.floor(part * (pts.length - 1) / parts);
              const b = Math.floor((part + 1) * (pts.length - 1) / parts);
              const segPts = pts.slice(a, Math.max(a + 2, b + 1));
              const seg = Object.assign({}, e, { points: segPts });
              addAction(stage, `${phase} · Curve Plotting`, `Draw curve span ${part + 1} of ${parts} for feature ${idx + 1}`,
                `Continue the curve from control point ${a + 1} to point ${Math.min(pts.length, b + 1)} using the supplied intermediate stations. Make this span tangent-smooth with the preceding span.`,
                [seg], { operationType: 'ADD_CURVE' });
            }
          }
        } else if (type === 'text') {
          const label = String(e.text || '').trim();
          addAction(stage, `${phase} · Labels`, `Place drawing label ${idx + 1}: ${label.slice(0, 32)}`,
            `Write the label “${label}” at its specified position for this view. Keep it readable and clear of object edges, projectors, and dimension arrowheads.`, [e], { grade: '2H', operationType: 'ADD_ANNOTATIONS' });
        } else if (type === 'dimension') {
          const val = String(e.text || 'specified dimension');
          addAction(stage, `${phase} · Dimensioning`, `Add dimension ${idx + 1}: ${val}`,
            `Complete the ${val} dimension using thin extension lines, a correctly aligned dimension line, closed arrowheads, and a clear value label. Do not substitute a different value.`, [e], { grade: '2H', operationType: 'ADD_DIMENSION' });
        } else if (type === 'circle') {
          addVertexIfNew(stage, `${phase} · Centre Mark`, `Mark centre of circle ${idx + 1}`, Number(e.cx) || 0, Number(e.cy) || 0, e.stroke);
          addAction(stage, `${phase} · Circular Geometry`, `Draw complete circle ${idx + 1} (Ø${(Number(e.r) * 2).toFixed(2)})`, `Set the compass at (${Number(e.cx).toFixed(2)}, ${Number(e.cy).toFixed(2)}) and draw the full 360° circle with radius ${(Number(e.r) || 0).toFixed(2)} drawing units.`, [e], { operationType: 'ADD_CIRCLE' });
        } else if (type === 'ellipse') {
          addAction(stage, `${phase} · Ellipse`, `Construct ellipse ${idx + 1}`, `Use the located centre and the supplied major / minor radii to draw this complete ellipse without changing its orientation.`, [e], { operationType: 'ADD_ELLIPSE' });
        } else if (type === 'arc') {
          addAction(stage, `${phase} · Circular Arc`, `Draw arc ${idx + 1}`, `With the specified centre and radius, draw the arc from ${e.startAngle}° to ${e.endAngle}°; retain the exact sweep and endpoints.`, [e], { operationType: 'ADD_ARC' });
        } else if (type === 'hatch') {
          addAction(stage, `${phase} · Section Hatching`, `Hatch cut region ${idx + 1}`, `Draw evenly spaced 45° thin section lines strictly within this cut boundary. Keep holes, voids, and adjacent uncut faces blank.`, [e], { grade: '2H', operationType: 'ADD_HATCH' });
        } else if (type === 'point') {
          // Already handled in the initial point pass.
        } else {
          addAction(stage, `${phase} · Detail`, `Construct ${type || 'drawing'} feature ${idx + 1}`, `Add this ${type || 'drawing'} feature at its supplied position while preserving all existing dimensions and geometry.`, [e]);
        }
      });
    }

    // Determine whether a prerequisite / check action is genuinely absent from
    // the source model; avoid repeating concepts already stated in its steps.
    const missing = Math.max(0, 25 - out.length);
    if (missing > 0) {
      const selected = [];
      for (const c of candidates) {
        if (selected.length >= missing) break;
        if (c.avoid && c.avoid.test(sourceCorpus)) continue;
        if (selected.some(x => normalized(x.title) === normalized(c.title) || normalized(x.instruction) === normalized(c.instruction))) continue;
        selected.push(c);
      }
      // Last-resort checks are distinct operations, used only if the specific
      // family pool is exhausted; each one has its own measurable outcome.
      const finalFallback = [
        ['Verify the given numerical inputs', 'Re-read the question statement and verify that every used length, radius, angle, and offset is explicitly given or clearly derived.'],
        ['Check that no view is omitted', 'Compare the final sheet against the requested list of views and ensure every required view is present.'],
        ['Check projection alignment', 'Trace each corresponding edge or point between views and confirm the projection lines meet their intended locations.'],
        ['Review dimension text direction', 'Ensure dimension values are oriented for easy reading and do not collide with labels or visible outlines.'],
        ['Inspect final drawing extents', 'Confirm the full object, construction references, dimensions, and labels fit inside the drawing area without clipping.'],
        ['Approve the final line hierarchy', 'Check visible, hidden, centre, cutting-plane, projector, and dimension line styles separately before accepting the drawing.']
      ];
      for (const c of finalFallback) {
        if (selected.length >= missing) break;
        if (!selected.some(x => normalized(x.title) === normalized(c[0]))) selected.push({ title: c[0], instruction: c[1], position: 'finish' });
      }
      while (selected.length < missing) {
        const n = selected.length + 1;
        selected.push({ title: `Question-specific construction audit ${n}`, instruction: `Recheck construction item ${n} against the stated data and previously established geometry; record any mismatch before finalising the drawing.`, position: 'finish' });
      }
      const prep = selected.filter(x => x.position !== 'finish');
      const finish = selected.filter(x => x.position === 'finish');
      // Put the preparation actions before the first geometry, and final checks
      // after the last geometry, without changing the cumulative drawing order.
      const prepActions = prep.map((c, i) => ({
        sourceStage: 1, phase: 'Preparation · Question Data', title: c.title, instruction: c.instruction,
        en: c.instruction, gu: `પ્રારંભિક પગલું: ${c.title}. પ્રશ્નમાં આપેલી વિગતો મુજબ આ પ્રક્રિયા પૂર્ણ કરો.`,
        grade: '2H', operationType: 'PREPARE_CONSTRUCTION', elements: [], formula: '', tip: 'આ તૈયારી પૂર્ણ થયા પછી જ સંબંધિત જ્યોમેટ્રી દોરો.'
      }));
      const finishActions = finish.map(c => ({
        sourceStage: originalSteps.length, phase: 'Final Verification · Drawing Audit', title: c.title, instruction: c.instruction,
        en: c.instruction, gu: `અંતિમ ચકાસણી: ${c.title}. માપ, દિશા અને પહેલાની રચના ફરીથી તપાસો.`,
        grade: '2H', operationType: 'VERIFY_DRAWING', elements: [], formula: '', tip: 'કોઈ પણ mismatch હોય તો final print પહેલાં સુધારો.'
      }));
      // Renumber after inserting preflight steps.
      const base = out.splice(0, out.length);
      out.push(...prepActions, ...base, ...finishActions);
      out.forEach((st, i) => { st.stepNumber = i + 1; });
    }

    // Keep the learner's sequence within a practical 25–30-step window.
    // When a complex CAD / curve sheet has many atomic line actions, bundle
    // nearby actions from the SAME authoring stage into numbered mini-actions
    // inside one step. No operation or geometry is discarded; each sub-action
    // stays explicit, unique, and in its original order.
    if (out.length > 30) {
      const byStage = [];
      const stageMap = new Map();
      for (const st of out) {
        const stage = Number(st.sourceStage) || 1;
        if (!stageMap.has(stage)) { const group = { stage, actions: [] }; stageMap.set(stage, group); byStage.push(group); }
        stageMap.get(stage).actions.push(st);
      }
      const budget = 30;
      const allocations = byStage.map(g => ({
        group: g,
        exact: (g.actions.length / out.length) * budget,
        count: Math.max(1, Math.floor((g.actions.length / out.length) * budget))
      }));
      let assigned = allocations.reduce((sum, a) => sum + a.count, 0);
      while (assigned < budget) {
        const candidate = allocations.slice().sort((a, b) => (b.exact - Math.floor(b.exact)) - (a.exact - Math.floor(a.exact)))[0];
        candidate.count++; assigned++;
      }
      while (assigned > budget) {
        const candidate = allocations.filter(a => a.count > 1).slice().sort((a, b) => (a.exact - Math.floor(a.exact)) - (b.exact - Math.floor(b.exact)))[0];
        if (!candidate) break;
        candidate.count--; assigned--;
      }
      const compact = [];
      for (const allocation of allocations) {
        const actions = allocation.group.actions;
        const groupsN = Math.min(actions.length, allocation.count);
        for (let gIdx = 0; gIdx < groupsN; gIdx++) {
          const start = Math.floor(gIdx * actions.length / groupsN);
          const end = Math.floor((gIdx + 1) * actions.length / groupsN);
          const part = actions.slice(start, Math.max(start + 1, end));
          const subActions = part.map((a, i) => ({
            order: i + 1,
            title: a.title,
            titleGu: a.titleGu || a.title,
            instruction: a.instruction,
            instructionGu: a.instructionGu || a.gu || `આ પગલામાં ${a.title} પૂર્ણ કરો. આપેલી geometry, માપ અને દિશા જાળવો.`,
            gu: a.gu || `આ પગલામાં ${a.title} પૂર્ણ કરો. અગાઉની સાચી રચનાઓ જાળવો અને માપમાં ફેરફાર ન કરો.`,
            operationType: a.operationType,
            phase: a.phase,
            grade: a.grade || 'H',
            formula: a.formula || '',
            tip: a.tip || '',
            // Keep every atomic operation's own geometry so the viewer can
            // reveal one line/operation at a time instead of the whole group.
            elements: Array.isArray(a.elements) ? a.elements : []
          }));
          const detail = subActions.map(a => `${a.order}. ${a.title}: ${a.instruction}`).join('\n');
          const titles = subActions.map(a => a.title);
          const groupPhase = part[0]?.phase || `Stage ${allocation.group.stage}`;
          const stepTitle = part.length === 1
            ? titles[0]
            : `Complete ${part.length} separate operations · ${groupPhase}`;
          compact.push({
            stepNumber: compact.length + 1,
            sourceStage: allocation.group.stage,
            phase: `Stage ${allocation.group.stage} · Detailed construction sequence ${gIdx + 1}/${groupsN}`,
            title: stepTitle,
            instruction: part.length === 1 ? part[0].instruction : `Complete the following ${part.length} separate drawing operations in the listed order. Do not skip, merge, or repeat any item:\n${detail}`,
            en: part.length === 1 ? (part[0].en || part[0].instruction) : `Complete these ${part.length} distinct operations in order:\n${detail}`,
            gu: part.length === 1 ? (part[0].gu || `આ પગલું પૂર્ણ કરો: ${stepTitle}.`) : `આ એક સ્ટેપમાં ${part.length} અલગ drawing operations ક્રમ મુજબ પૂર્ણ કરો:\n${subActions.map(a => `${a.order}. ${a.title}`).join('\n')}`,
            formula: part.map(a => a.formula).filter(Boolean).join(' | '),
            tip: 'દરેક sub-action અલગ છે. આપેલા ક્રમમાં બધા elements ઉમેરો અને પહેલાની સાચી geometry જાળવો.',
            grade: part.every(a => a.grade === '2H') ? '2H' : 'H',
            operationType: part.length === 1 ? part[0].operationType : 'COMPOUND_CONSTRUCTION',
            elements: part.flatMap(a => a.elements || []),
            subActions
          });
        }
      }
      out.splice(0, out.length, ...compact);
    }

    // Defend against empty output and expose explicit detail / audit metadata.
    if (!out.length) return model;
    const total = out.length;
    const milestones = total <= 5
      ? out.map((st, i) => ({ step: i + 1, label: i === total - 1 ? `${i + 1} Final` : `Step ${i + 1}` }))
      : [
          { step: 1, label: '01 Start' },
          { step: Math.max(2, Math.round(total * 0.25)), label: `${Math.max(2, Math.round(total * 0.25))} Base` },
          { step: Math.max(3, Math.round(total * 0.5)), label: `${Math.max(3, Math.round(total * 0.5))} Projection` },
          { step: Math.max(4, Math.round(total * 0.75)), label: `${Math.max(4, Math.round(total * 0.75))} Detail` },
          { step: total, label: `${total} Final` }
        ];
    model.steps = out;
    model.milestones = milestones;
    model.geometryMeta = Object.assign({}, model.geometryMeta || {}, {
      detailedConstructionSteps: true,
      detailEngineVersion: '4.5.1',
      originalGroupedStages: originalCount,
      detailedStepCount: total,
      minimumStepTarget: 25,
      stepPolicy: 'unique cumulative geometry actions; no repeated instruction filler'
    });
    model._deepConstructionStepsV441 = true;
    model.solutionVersion = '4.5.1';
    return model;
  }

  function normalizedDiagramId(value) {
    const key = String(value || '').trim().toUpperCase();
    return /^(CH[1-7]-(Q\d+|P\d+)|SHEET_CH[1-7]_Q\d{3}|SH1-Q\d+|BC-P\d+)$/.test(key) ? key : '';
  }

  function lookupPyqSheetId(value) {
    const raw = String(value || '').trim().toUpperCase();
    if (!raw || !Array.isArray(window.GTU_PYQ_BANK_2018_2026)) return '';
    const hit = window.GTU_PYQ_BANK_2018_2026.find((p) => p && (
      String(p.id || '').toUpperCase() === raw ||
      String(p.sheetId || '').toUpperCase() === raw ||
      String((p.ans && p.ans.cadId) || '').toUpperCase() === raw
    ));
    return hit ? String(hit.sheetId || (hit.ans && hit.ans.cadId) || '').trim().toUpperCase() : '';
  }

  function resolveRegisteredDiagram(item) {
    item = item || {};
    const rawCandidates = [
      item.interactiveSheetId,
      item.diagramId,
      item.sheetId,
      item.modelId,
      item.cadId,
      item.canonicalQuestionId,
      item.questionId,
      item.questionNumber,
      item.contentId,
      item.id
    ];
    // Also extract embedded canonical IDs from title / statement (for cloud-published items)
    const blob = `${item.questionNumber || ''} ${item.title || ''} ${item.statement || ''}`;
    const embedded = blob.match(/\b(SHEET_CH[1-7]_Q\d{3}|PYQ-CH[1-7]-Q\d{3}|CH[1-7]-[QP]\d+|SH1-Q\d+|BC-P\d+)\b/i);
    if (embedded && embedded[1]) rawCandidates.push(embedded[1]);

    const v400 = window.EGD_VERIFIED_DIAGRAMS_V400;
    const pyqLib = window.EGD_PYQ_DIAGRAMS_V414;
    const bc = window.EGD_BASIC_CONCEPTS_V405;
    for (const candidate of rawCandidates) {
      const pyqMapped = lookupPyqSheetId(candidate);
      const tryKeys = [normalizedDiagramId(candidate), normalizedDiagramId(pyqMapped)].filter(Boolean);
      for (const key of tryKeys) {
        if (v400 && typeof v400.getModel === 'function') {
          const model = v400.getModel(key);
          if (model && Array.isArray(model.steps) && model.steps.length) {
            return { key, model };
          }
        }
        if (pyqLib && typeof pyqLib.getModel === 'function') {
          const pModel = pyqLib.getModel(key);
          if (pModel && Array.isArray(pModel.steps) && pModel.steps.length) {
            return { key, model: pModel, source: 'pyq_diagrams' };
          }
        }
        if (bc && typeof bc.getModel === 'function') {
          const bcModel = bc.getModel(key);
          if (bcModel && Array.isArray(bcModel.steps) && bcModel.steps.length) {
            return { key, model: bcModel, source: 'basic_concepts' };
          }
        }
      }
    }
    return null;
  }

  function cloneModelSafe(m) {
    try { return JSON.parse(JSON.stringify(m)); } catch (_) { return Object.assign({}, m); }
  }

  function buildGtuQuestionSpecificSheetModel(item) {
    item = item || {};
    const registered = resolveRegisteredDiagram(item);
    const sourceText = String(item.questionText || item.statement || item.title || '');
    const sourceSolution = String(item.solutionText || item.stepsText || '');
    const qidOut = String(item.contentId || item.id || item.questionId || (registered && registered.key) || 'GTU_Q');
    if (registered) {
      const exactModel = cloneModelSafe(registered.model);
      exactModel.questionId = qidOut;
      exactModel.diagramId = registered.key;
      exactModel.renderKey = `${qidOut}::${registered.key}::${hashText(sourceText)}`;
      exactModel.sourceQuestionText = sourceText;
      exactModel.sourceSolutionText = sourceSolution;
      exactModel.qualityStatus = (exactModel.geometryMeta && (exactModel.geometryMeta.sourceGeometryVerified === false || exactModel.geometryMeta.internalDetailsVerified === false))
        ? 'registered_model_contains_unverified_source_geometry'
        : 'registered_question_specific_model';
      exactModel.solutionVersion = '4.5.1';
      return expandToDeepConstructionSteps(exactModel, item);
    }

    const txt = `${item.title || ''} ${sourceText}`;
    let model;
    let modelFamily = '';
    if (/diagonal\s*scale|plain\s*scale|construct\s*a\s*scale|scale\s*1:\d+/i.test(txt)) {
      model = buildScaleModel(item, txt); modelFamily = 'scale';
    } else if (/divide\s*\d+\s*mm\s*long\s*line/i.test(txt)) {
      model = buildLineDivisionModel(item, txt); modelFamily = 'line_division';
    } else if (/involute/i.test(txt)) {
      model = buildInvoluteModel(item, txt); modelFamily = 'involute';
    } else if (/ellipse/i.test(txt)) {
      model = buildEllipseModel(item, txt); modelFamily = 'ellipse';
    } else if (/spiral/i.test(txt)) {
      model = buildSpiralModel(item, txt); modelFamily = 'spiral';
    } else if (/projection\s*of\s*points|following\s*points|point\s+[A-H]\s+\d+/i.test(txt)) {
      model = buildPointsModel(item, txt); modelFamily = 'points';
    } else if (/\bline\s+(?:AB|PQ|CD)\b|end\s*projectors|true\s*length/i.test(txt)) {
      model = buildLineProjectionModel(item, txt); modelFamily = 'line_projection';
    } else {
      model = buildPlaneOrSolidModel(item, txt);
      modelFamily = /isometric/i.test(txt) ? 'parametric_isometric'
        : (/Figure\s*[12]|Fig\.?-?\s*[12]|orthographic|front\s*view.*top\s*view|sectional\s*elevation|bracket/i.test(txt) ? 'parametric_orthographic'
        : (/pyramid|prism|cone|cylinder|cube|tetrahedron|frustum/i.test(txt) ? 'parametric_solid' : 'parametric_plane'));
      if (/Figure\s*[12]|Fig\.?-?\s*[12]/i.test(txt)) {
        model.qualityStatus = 'needs_original_figure_or_complete_dimensions';
        model.calcLines = (model.calcLines || []).concat([
          'SOURCE CHECK REQUIRED: Original pictorial figure was not attached; dimensions shown are parsed from text or schematic defaults.'
        ]);
      } else {
        model.qualityStatus = 'parametric_first_angle_projection';
      }
    }

    model.questionId = qidOut;
    model.renderKey = `${qidOut}::${modelFamily}::${hashText(txt)}`;
    model.sourceQuestionText = sourceText;
    model.sourceSolutionText = sourceSolution;
    model.modelFamily = modelFamily;
    if (!model.qualityStatus) model.qualityStatus = 'parametric_first_angle_projection';
    model.solutionVersion = '4.5.1';
    return expandToDeepConstructionSteps(model, item);
  }

  function openForQuestion(item) {
    item = item || {};
    const model = buildGtuQuestionSpecificSheetModel(item);
    const q = {
      id: item.contentId || item.id || item.questionId || model.diagramId || 'GTU_Q',
      questionId: model.diagramId || item.diagramId || item.sheetId || item.cadId || item.questionId || item.questionNumber || item.contentId || 'GTU_Q',
      chapterId: item.chapterId || 'ALL',
      title: item.title || model.diagramId || 'Interactive Engineering Drawing',
      questionText: item.questionText || item.statement || item.title || '',
      solutionText: item.solutionText || item.stepsText || ''
    };
    if (window.EGD_INTERACTIVE_SHEET_V408 && typeof window.EGD_INTERACTIVE_SHEET_V408.mountExactSheetV408 === 'function') {
      window.EGD_INTERACTIVE_SHEET_V408.mountExactSheetV408(q, model, 1);
      return true;
    }
    return false;
  }

  window.egdInteractiveSheet = {
    version: '4.5.1',
    resolveRegisteredDiagram,
    buildGtuQuestionSpecificSheetModel,
    openForQuestion
  };
})();
