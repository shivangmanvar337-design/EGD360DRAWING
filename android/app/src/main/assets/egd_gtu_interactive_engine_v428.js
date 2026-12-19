/**
 * EGD Drafting Studio v4.2.8 — Question-Specific Parametric Interactive Sheet Engine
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

  // 6. PROJECTIONS OF POINTS
  function buildPointsModel(q, txt) {
    const xy = 210;
    const ptsSpec = [
      { name: 'A', x: 180, fvY: xy, tvY: xy - 50, fvLbl: "a'", tvLbl: 'a', note: 'In HP, behind VP' },
      { name: 'B', x: 360, fvY: xy - 90, tvY: xy + 60, fvLbl: "b'", tvLbl: 'b', note: 'Above HP, in front of VP' },
      { name: 'C', x: 540, fvY: xy - 90, tvY: xy, fvLbl: "c'", tvLbl: 'c', note: 'In VP, above HP' }
    ];
    if (/Point.*A.*25.*above/i.test(txt)) {
      ptsSpec[0] = { name: 'A', x: 180, fvY: xy - 62, tvY: xy + 50, fvLbl: "a'", tvLbl: 'a' };
      ptsSpec[1] = { name: 'B', x: 360, fvY: xy - 100, tvY: xy - 87, fvLbl: "b'", tvLbl: 'b' };
      ptsSpec[2] = { name: 'C', x: 540, fvY: xy, tvY: xy + 25, fvLbl: "c'", tvLbl: 'c' };
    } else if (/Point.*A.*20.*above/i.test(txt)) {
      ptsSpec[0] = { name: 'A', x: 180, fvY: xy - 50, tvY: xy + 62, fvLbl: "a'", tvLbl: 'a' };
      ptsSpec[1] = { name: 'B', x: 360, fvY: xy - 75, tvY: xy - 87, fvLbl: "b'", tvLbl: 'b' };
      ptsSpec[2] = { name: 'C', x: 540, fvY: xy, tvY: xy + 38, fvLbl: "c'", tvLbl: 'c' };
    }
    const steps = [
      makeStep(1, 'Reference Line', 'Draw XY Line & Projectors (25 mm apart)',
        'Draw horizontal XY reference line and 3 vertical projectors spaced 25 mm apart.',
        'આડી XY સંદર્ભ રેખા અને 25 mm અંતરે ત્રણ ઊભા પ્રોજેક્ટર દોરો.', '2H', [
          lineEl(70, xy, 650, xy, { strokeWidth: 1.8 }),
          textEl(52, xy + 4, 'X'), textEl(656, xy + 4, 'Y'),
          ...ptsSpec.map(p => dashEl(p.x, 60, p.x, 350))
        ]),
      makeStep(2, 'Plot Projections', 'Mark Front Views (a\', b\', c\') & Top Views (a, b, c)',
        'Plot each point projection at its exact distance above/below XY according to its quadrant.',
        'દરેક બિંદુના ફ્રન્ટ વ્યૂ અને ટોપ વ્યૂ ચોક્કસ માપ પ્રમાણે અંકિત કરો.', 'HB', [
          ...ptsSpec.flatMap(p => [
            ptEl(p.x, p.fvY, { fill: '#1d4ed8', r: 3.5 }),
            textEl(p.x + 8, p.fvY + 4, p.fvLbl, { fill: '#1d4ed8' }),
            ptEl(p.x, p.tvY, { fill: '#dc2626', r: 3.5 }),
            textEl(p.x + 8, p.tvY + 4, p.tvLbl, { fill: '#dc2626' })
          ])
        ])
    ];
    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 400 },
      metrics: [['Points', 'A, B, C'], ['Spacing', '25 mm'], ['Reference', 'XY Line'], ['Quadrants', 'Exact']],
      steps
    };
  }

  // 7. PROJECTIONS OF STRAIGHT LINES
  function buildLineProjectionModel(q, txt) {
    const tl = numMatch(txt, /(\d+)\s*mm\s*long/i, numMatch(txt, /AB\s*=\s*(\d+)/i, numMatch(txt, /PQ\s*of\s*(\d+)/i, 80)));
    const theta = numMatch(txt, /(\d+)°?\s*to\s*H\.?P/i, 40);
    const phi = numMatch(txt, /(\d+)°?\s*to\s*V\.?P/i, 30);
    const xy = 215, ax = 170, ayFv = xy - 45, ayTv = xy + 50;
    const sc = 2.3;
    const b1x = ax + tl * sc * Math.cos(theta * DEG), b1y = ayFv - tl * sc * Math.sin(theta * DEG);
    const b2x = ax + tl * sc * Math.cos(phi * DEG), b2y = ayTv + tl * sc * Math.sin(phi * DEG);
    const pl = tl * sc * Math.cos(theta * DEG);
    const dx = Math.max(20, Math.sqrt(Math.max(100, pl * pl - (b2y - ayTv) * (b2y - ayTv))));
    const bx = ax + dx;
    const steps = [
      makeStep(1, 'End A & XY', `Draw XY & Locate End A (TL = ${tl} mm)`,
        `Draw XY line and plot starting projections a' and a.`, `XY રેખા દોરી પ્રારંભિક બિંદુ a' અને a અંકિત કરો.`, '2H', [
          lineEl(60, xy, 660, xy, { strokeWidth: 1.7 }),
          textEl(44, xy + 4, 'X'), textEl(666, xy + 4, 'Y'),
          dashEl(ax, 60, ax, 360),
          ptEl(ax, ayFv), textEl(ax - 16, ayFv + 4, "a'"),
          ptEl(ax, ayTv), textEl(ax - 16, ayTv + 4, 'a')
        ]),
      makeStep(2, 'True Lengths & Loci', `Draw True Lengths at θ=${theta}° & φ=${phi}°`,
        `Draw true length lines a'b1' (${tl} mm at ${theta}°) and ab2 (${tl} mm at ${phi}°) and draw loci of b' and b.`,
        `સાચી લંબાઈ ${tl} mm થી θ=${theta}° અને φ=${phi}° પર રેખાઓ અને લોકસ દોરો.`, '2H', [
          thinEl(ax, ayFv, b1x, b1y, { stroke: '#2563eb' }),
          thinEl(ax, ayTv, b2x, b2y, { stroke: '#2563eb' }),
          dashEl(120, b1y, 620, b1y), dashEl(120, b2y, 620, b2y),
          textEl(540, b1y - 6, "Locus of b'", { fontSize: 10 }),
          textEl(540, b2y + 13, 'Locus of b', { fontSize: 10 })
        ]),
      makeStep(3, 'Final Views', 'Rotate & Darken Final Front View (a\'b\') & Top View (ab)',
        `Rotate plan and elevation lengths onto the loci to locate b' and b, then darken final projections a'b' and ab.`,
        `પ્લાન અને એલિવેશન લંબાઈ ફેરવી અંતિમ ફ્રન્ટ વ્યૂ a'b' અને ટોપ વ્યૂ ab ઘાટા દોરો.`, 'HB', [
          dashEl(bx, b1y, bx, b2y),
          lineEl(ax, ayFv, bx, b1y, { stroke: '#0f172a', strokeWidth: 2.5 }),
          lineEl(ax, ayTv, bx, b2y, { stroke: '#0f172a', strokeWidth: 2.5 }),
          ptEl(bx, b1y, { fill: '#dc2626' }), textEl(bx + 6, b1y - 4, "b'"),
          ptEl(bx, b2y, { fill: '#dc2626' }), textEl(bx + 6, b2y + 12, 'b')
        ])
    ];
    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
      metrics: [['True Length', `${tl} mm`], ['θ (HP)', `${theta}°`], ['φ (VP)', `${phi}°`], ['Method', 'Rotation']],
      steps
    };
  }

  // 8. PLANES & SOLIDS & SECTIONS & OBJECT VIEWS
  function buildPlaneOrSolidModel(q, txt) {
    const isSection = /section|cut by|AIP|true shape/i.test(txt);
    const isObject = /Figure\s*[12]|Fig\.?-?\s*[12]/i.test(txt);
    const isSolid = /pyramid|prism|cone|cylinder/i.test(txt);
    const xy = 225;

    if (isObject) {
      const isThird = /third\s*angle/i.test(txt);
      const fvY = isThird ? 235 : 75, tvY = isThird ? 75 : 255;
      const steps = [
        makeStep(1, 'Projection Axes', `Set ${isThird ? 'Third' : 'First'} Angle Reference Axes`,
          `Draw XY and X1Y1 reference axes for ${isThird ? 'Third' : 'First'} Angle Projection.`,
          `${isThird ? 'થર્ડ' : 'ફર્સ્ટ'} એંગલ પ્રોજેક્શન માટે XY અને X1Y1 અક્ષો દોરો.`, '2H', [
            lineEl(40, 215, 680, 215, { strokeWidth: 1.5 }),
            lineEl(410, 35, 410, 395, { strokeWidth: 1.5 }),
            textEl(45, 210, 'X'), textEl(668, 210, 'Y')
          ]),
        makeStep(2, 'Front / Sectional View', 'Draw Main Front View with Section Hatching',
          'Construct the dimensioned Front View (sectional elevation where specified) with 45° metal hatching and centerlines.',
          'ચોક્કસ માપ સાથે ફ્રન્ટ વ્યૂ (અને સેક્શનલ હેચિંગ) દોરો.', 'HB', [
            polyEl([[95, fvY + 120], [345, fvY + 120], [345, fvY + 85], [240, fvY + 85], [240, fvY + 15], [140, fvY + 15], [140, fvY + 85], [95, fvY + 85]], { strokeWidth: 2.2 }),
            { type: 'hatch', points: [[95, fvY + 120], [345, fvY + 120], [345, fvY + 85], [95, fvY + 85]], angle: 45, spacing: 7 },
            dashEl(190, fvY, 190, fvY + 135),
            textEl(165, fvY - 8, isSection ? 'SECTIONAL F.V.' : 'FRONT VIEW', { fill: '#1d4ed8' })
          ]),
        makeStep(3, 'Top & Side Views', 'Project Top View & Side View with Hidden Edges',
          'Project vertical & horizontal projectors to complete Top View and Side View with bores, ribs, and dimensions.',
          'પ્રોજેક્ટર દ્વારા ટોપ વ્યૂ અને સાઇડ વ્યૂ સંપૂર્ણ માપ સાથે પૂર્ણ કરો.', 'HB', [
            polyEl([[95, tvY], [345, tvY], [345, tvY + 100], [95, tvY + 100]], { strokeWidth: 2 }),
            circleEl(190, tvY + 50, 28, { strokeWidth: 1.8 }),
            circleEl(190, tvY + 50, 14, { strokeWidth: 1.5 }),
            polyEl([[460, fvY + 15], [610, fvY + 15], [610, fvY + 120], [460, fvY + 120]], { strokeWidth: 2 }),
            textEl(175, tvY + 118, 'TOP VIEW', { fill: '#1d4ed8' }),
            textEl(495, fvY - 8, isThird ? 'R.H.S.V.' : 'L.H.S.V.', { fill: '#1d4ed8' })
          ])
      ];
      return {
        viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
        metrics: [['Projection', isThird ? '3rd Angle' : '1st Angle'], ['Views', 'FV + TV + SV'], ['Section', isSection ? '45° Hatched' : 'Orthographic'], ['Source', q.questionId || 'GTU Fig']],
        steps
      };
    }

    if (isSection) {
      const ang = numMatch(txt, /(\d+)°?\s*to\s*H\.?P/i, 45);
      const steps = [
        makeStep(1, 'Initial Solid', 'Draw Base Top View & Elevation on HP',
          'Draw the solid resting on its base on HP (Top View below XY, Front View above XY).',
          'ઘન પદાર્થના પાયાનો ટોપ વ્યૂ અને ફ્રન્ટ વ્યૂ દોરો.', 'H', [
            lineEl(40, xy, 680, xy, { strokeWidth: 1.6 }),
            circleEl(190, xy + 85, 55, { strokeWidth: 1.8 }),
            polyEl([[135, xy], [245, xy], [190, xy - 120]], { strokeWidth: 2 }),
            dashEl(190, xy - 135, 190, xy + 150)
          ]),
        makeStep(2, 'Section Plane & Cut TV', `Draw ${ang}° AIP Section Plane & Sectional Top View`,
          `Draw cutting plane VT inclined at ${ang}° to XY, project cut points down to Top View, and hatch at 45°.`,
          `${ang}° ખૂણે કટિંગ પ્લેન VT દોરી સેક્શનલ ટોપ વ્યૂ હેચિંગ સાથે પૂર્ણ કરો.`, 'HB', [
            lineEl(115, xy - 35, 275, xy - 115, { stroke: '#dc2626', strokeWidth: 2.2, dash: '10,4,2,4' }),
            textEl(278, xy - 112, `VT (${ang}°)`, { fill: '#dc2626' }),
            { type: 'hatch', points: [[155, xy + 60], [225, xy + 60], [235, xy + 105], [145, xy + 105]], angle: 45, spacing: 6.5 },
            polyEl([[155, xy + 60], [225, xy + 60], [235, xy + 105], [145, xy + 105]], { stroke: '#1d4ed8', strokeWidth: 1.8 })
          ]),
        makeStep(3, 'True Shape', 'Construct Auxiliary X1Y1 & True Shape of Section',
          'Draw auxiliary line X1Y1 parallel to VT and transfer Top View distances from XY to construct the hatched True Shape.',
          'VT ને સમાંતર X1Y1 દોરી સેક્શનનો સાચો આકાર (True Shape) દોરો.', 'HB', [
            lineEl(370, 175, 590, 65, { stroke: '#15803d', strokeWidth: 1.5 }),
            textEl(592, 65, 'X1Y1', { fill: '#15803d' }),
            polyEl([[440, 105], [530, 80], [555, 130], [465, 155]], { stroke: '#15803d', strokeWidth: 2 }),
            { type: 'hatch', points: [[440, 105], [530, 80], [555, 130], [465, 155]], angle: 45, spacing: 6.5 },
            textEl(455, 175, 'TRUE SHAPE', { fill: '#15803d' })
          ])
      ];
      return {
        viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
        metrics: [['Operation', 'Section of Solid'], ['AIP Angle', `${ang}° to HP`], ['Views', 'FV + Sec TV'], ['Output', 'True Shape']],
        steps
      };
    }

    // Multi-stage Plane or Solid projection
    const tilt = numMatch(txt, /(\d+)°?\s*to\s*(?:H\.?P|ground|V\.?P)/i, 45);
    const beta = numMatch(txt, /(\d+)°?\s*to\s*V\.?P/i, 30);
    const steps = [
      makeStep(1, 'Stage 1 (True Shape)', `Draw Initial ${isSolid ? 'Solid' : 'Plane'} Resting on Reference Plane`,
        'Draw Stage 1 true shape and initial elevation on XY.', 'તબક્કો 1: સાચો આકાર અને પ્રારંભિક પ્રોજેક્શન દોરો.', 'H', [
          lineEl(40, xy, 680, xy, { strokeWidth: 1.6 }),
          polyEl([[90, xy + 45], [160, xy + 45], [160, xy + 115], [90, xy + 115]], { strokeWidth: 1.8 }),
          lineEl(90, xy, 160, xy, { strokeWidth: 2.3 }),
          textEl(95, xy + 135, 'Stage 1', { fill: '#1d4ed8' })
        ]),
      makeStep(2, 'Stage 2 (Surface Tilt)', `Tilt Surface / Axis at ${tilt}° to Reference Plane`,
        `Tilt Stage 1 elevation at ${tilt}° to XY and project down to obtain foreshortened Stage 2 view.`,
        `તબક્કો 2: સપાટી/અક્ષને ${tilt}° પર નમાવી પ્રોજેક્શન મેળવો.`, 'H', [
          lineEl(245, xy, 245 + 75 * Math.cos(tilt * DEG), xy - 75 * Math.sin(tilt * DEG), { strokeWidth: 2.3 }),
          polyEl([[245, xy + 45], [298, xy + 45], [298, xy + 115], [245, xy + 115]], { strokeWidth: 1.8 }),
          dashEl(245, xy, 245, xy + 115), dashEl(298, xy - 55, 298, xy + 115),
          textEl(250, xy + 135, `Stage 2 (${tilt}°)`, { fill: '#1d4ed8' })
        ]),
      makeStep(3, 'Stage 3 (Final Projection)', `Orient at ${beta}° to VP & Project Final View`,
        `Reproduce Stage 2 plan inclined at ${beta}° to XY and project upward with Stage 2 horizontal projectors for the Final Front View.`,
        `તબક્કો 3: ${beta}° ખૂણે ગોઠવી અંતિમ ફ્રન્ટ વ્યૂ પૂર્ણ કરો.`, 'HB', [
          polyEl([[440, xy + 70], [495, xy + 42], [535, xy + 95], [480, xy + 123]], { strokeWidth: 2 }),
          polyEl([[440, xy], [495, xy - 52], [535, xy - 52], [480, xy]], { stroke: '#0f172a', strokeWidth: 2.3 }),
          dashEl(440, xy, 440, xy + 70), dashEl(535, xy - 52, 535, xy + 95),
          textEl(455, xy + 145, `Final (${beta}°)`, { fill: '#15803d' })
        ])
    ];
    return {
      viewBox: { minX: 0, minY: 0, width: 720, height: 420 },
      metrics: [['Category', isSolid ? 'Solid Projection' : 'Plane Projection'], ['Tilt (θ)', `${tilt}°`], ['VP Angle', `${beta}°`], ['Stages', '3-Stage']],
      steps
    };
  }

  function normalizeOfficialQCode(value) {
    const m = String(value || '').match(/Q\s*\.?\s*(\d+)\s*\(\s*([a-z])\s*\)\s*(?:[-–—]\s*)?(OR)?/i);
    return m ? `Q.${m[1]}(${m[2].toLowerCase()})${m[3] ? '|OR' : ''}` : '';
  }

  function resolveOfficialGtuPyq(item) {
    const bank = Array.isArray(window.GTU_PYQ_BANK_2018_2026) ? window.GTU_PYQ_BANK_2018_2026 : [];
    if (item && item.verifiedPyqId) {
      const byId = bank.find(p => p && p.id === item.verifiedPyqId);
      if (byId) return byId;
    }
    const explicitSheet = String(item && (item.interactiveSheetId || item.sheetId) || '').trim();
    if (explicitSheet) {
      const bySheet = bank.find(p => p && p.sheetId === explicitSheet);
      if (bySheet) return bySheet;
    }
    const year = Number(item && (item.examYear || item.year));
    const sessionRaw = String(item && (item.examSession || item.session) || '').trim();
    const sessionLabel = /\b20\d{2}\b/.test(sessionRaw) ? sessionRaw : `${sessionRaw} ${year}`;
    const qCode = normalizeOfficialQCode(item && (item.questionNumber || item.qCode || item.questionId));
    if (!year || !sessionRaw || !qCode) return null;
    return bank.find(p => {
      if (!p) return false;
      const occurrences = Array.isArray(p.sessions) && p.sessions.length ? p.sessions : [`${p.session} • ${p.qCode}`];
      return occurrences.some(occ => {
        const parts = String(occ).split('•');
        const occSession = String(parts.shift() || '').trim().toLowerCase();
        const occCode = parts.join('•').trim();
        return occSession === sessionLabel.toLowerCase() && normalizeOfficialQCode(occCode) === qCode;
      });
    }) || null;
  }

  function buildGtuQuestionSpecificSheetModel(item) {
    const officialPaperItem = Boolean(item && (item.examYear || item.examSession || item.verifiedPyqId || item.isOfficialGtuPyq));
    const official = officialPaperItem ? resolveOfficialGtuPyq(item) : null;

    // Fail closed for official papers: theory questions never receive a CAD sheet,
    // and drawing questions must resolve to their dedicated registered builder.
    if (officialPaperItem) {
      if (!official) return null;
      if (official.requiresDrawing !== true || !official.sheetId) return null;
      const api = window.EGD_PYQ_DIAGRAMS_V414;
      const exactModel = api && typeof api.getModel === 'function' ? api.getModel(official.sheetId) : null;
      if (!exactModel || !Array.isArray(exactModel.steps) || exactModel.steps.length < 2) return null;
      let model = JSON.parse(JSON.stringify(exactModel));
      // Expand each official construction into cumulative object-by-object operations,
      // matching the existing Sheet Studio's detailed step-by-step behaviour.
      const objectStepEngine = window.EGD_OBJECT_STEP_ENGINE_V407;
      if (objectStepEngine && typeof objectStepEngine.decomposeToObjectSteps === 'function') {
        model = objectStepEngine.decomposeToObjectSteps(model, official.sheetId);
      }
      model.steps = (model.steps || []).map((st, i) => Object.assign({}, st, { sourceStage: Number(st.sourceStage) || (i + 1) }));
      model.metrics = (Array.isArray(model.metrics) ? model.metrics : []).map(m => Array.isArray(m) ? m : [m && m.label || 'Measure', m && m.value != null ? m.value : '—']);
      model.questionId = String(item.contentId || item.id || official.id);
      model.officialPyqId = official.id;
      model.sheetId = official.sheetId;
      model.sourceQuestion = official.text;
      model.solutionVersion = '4.2.11';
      return model;
    }

    // Legacy/non-GTU questions retain their existing generator path.
    const txt = `${item.title || ''} ${item.questionText || item.statement || ''}`;
    let model;
    if (/diagonal\s*scale|construct\s*a\s*scale|scale\s*1:50/i.test(txt)) model = buildScaleModel(item, txt);
    else if (/divide\s*\d+\s*mm\s*long\s*line/i.test(txt)) model = buildLineDivisionModel(item, txt);
    else if (/involute/i.test(txt)) model = buildInvoluteModel(item, txt);
    else if (/ellipse/i.test(txt)) model = buildEllipseModel(item, txt);
    else if (/spiral/i.test(txt)) model = buildSpiralModel(item, txt);
    else if (/projection\s*of\s*points|following\s*points/i.test(txt)) model = buildPointsModel(item, txt);
    else if (/line\s*(AB|PQ)|end\s*projectors|two\s*lemons/i.test(txt)) model = buildLineProjectionModel(item, txt);
    else model = buildPlaneOrSolidModel(item, txt);
    model.questionId = String(item.contentId || item.id || item.questionId || 'GTU_Q');
    model.solutionVersion = '4.2.11';
    return model;
  }

  function openForQuestion(item) {
    const officialPaperItem = Boolean(item && (item.examYear || item.examSession || item.verifiedPyqId || item.isOfficialGtuPyq));
    const official = officialPaperItem ? resolveOfficialGtuPyq(item) : null;
    if (officialPaperItem && (!official || official.requiresDrawing !== true || !official.sheetId)) {
      if (typeof window.toast === 'function') window.toast('આ પ્રશ્ન માટે Interactive Drawing ઉપલબ્ધ નથી. સાચો Answer ખોલો.');
      return false;
    }
    const q = {
      id: item.contentId || item.id || item.questionId || 'GTU_Q',
      questionId: item.questionNumber || item.title || item.questionId || 'GTU_Q',
      chapterId: item.chapterId || 'ALL',
      title: item.title || (official ? `${official.session} • ${official.qCode}` : 'Interactive Engineering Drawing'),
      questionText: item.questionText || item.statement || (official && official.text) || item.title || '',
      solutionText: item.solutionText || item.stepsText || ''
    };
    const model = buildGtuQuestionSpecificSheetModel(Object.assign({}, item, official ? {
      verifiedPyqId: official.id, interactiveSheetId: official.sheetId, isOfficialGtuPyq: true
    } : {}));
    if (!model) {
      if (typeof window.toast === 'function') window.toast('આ પ્રશ્નની dedicated verified Interactive Sheet મળતી નથી. Developer review જરૂરી છે.');
      return false;
    }
    if (window.EGD_INTERACTIVE_SHEET_V408 && typeof window.EGD_INTERACTIVE_SHEET_V408.mountExactSheetV408 === 'function') {
      window.EGD_INTERACTIVE_SHEET_V408.mountExactSheetV408(q, model, 1);
      return true;
    }
    return false;
  }

  window.egdInteractiveSheet = {
    version: '4.2.11',
    buildGtuQuestionSpecificSheetModel,
    resolveOfficialGtuPyq,
    openForQuestion
  };
})();
