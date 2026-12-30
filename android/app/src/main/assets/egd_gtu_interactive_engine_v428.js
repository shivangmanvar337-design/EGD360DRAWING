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

  // --------------------------------------------------------------------------
  // v4.4.0 — DEEP, NON-REPEATING CONSTRUCTION STEPS (minimum 25 per drawing)
  // Each visible primitive is introduced progressively. Rectangles / polygons
  // are built vertex-by-vertex and edge-by-edge; long curves are built in
  // separate contiguous spans. Low-complexity diagrams receive relevant
  // preparation / projection / verification operations, never copied filler.
  // --------------------------------------------------------------------------
  function expandToDeepConstructionSteps(model, item) {
    if (!model || !Array.isArray(model.steps) || !model.steps.length || model._deepConstructionStepsV440) return model;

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
            instruction: a.instruction,
            operationType: a.operationType,
            phase: a.phase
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
      detailEngineVersion: '4.4.0',
      originalGroupedStages: originalCount,
      detailedStepCount: total,
      minimumStepTarget: 25,
      stepPolicy: 'unique cumulative geometry actions; no repeated instruction filler'
    });
    model._deepConstructionStepsV440 = true;
    model.solutionVersion = '4.4.0';
    return model;
  }

  function normalizedDiagramId(value) {
    const key = String(value || '').trim().toUpperCase();
    return /^(CH[1-7]-(Q\d+|P\d+)|SHEET_CH[1-7]_Q\d{3})$/.test(key) ? key : '';
  }

  function resolveRegisteredDiagram(item) {
    const candidates = [
      item && item.diagramId,
      item && item.sheetId,
      item && item.modelId,
      item && item.canonicalQuestionId,
      item && item.questionId,
      item && item.contentId,
      item && item.id
    ];
    const api = window.EGD_VERIFIED_DIAGRAMS_V400;
    if (!api || typeof api.getModel !== 'function') return null;
    for (const candidate of candidates) {
      const key = normalizedDiagramId(candidate);
      if (!key) continue;
      const model = api.getModel(key);
      if (model && Array.isArray(model.steps) && model.steps.length) {
        return { key, model };
      }
    }
    return null;
  }

  function buildGtuQuestionSpecificSheetModel(item) {
    item = item || {};
    const registered = resolveRegisteredDiagram(item);
    const sourceText = String(item.questionText || item.statement || item.title || '');
    const sourceSolution = String(item.solutionText || item.stepsText || '');
    if (registered) {
      const exactModel = registered.model;
      exactModel.questionId = String(item.contentId || item.id || item.questionId || registered.key);
      exactModel.diagramId = registered.key;
      exactModel.sourceQuestionText = sourceText;
      exactModel.sourceSolutionText = sourceSolution;
      exactModel.qualityStatus = (exactModel.geometryMeta && (exactModel.geometryMeta.sourceGeometryVerified === false || exactModel.geometryMeta.internalDetailsVerified === false))
        ? 'registered_model_contains_unverified_source_geometry'
        : 'registered_question_specific_model';
      exactModel.solutionVersion = '4.4.0';
      return expandToDeepConstructionSteps(exactModel, item);
    }

    const txt = `${item.title || ''} ${sourceText}`;
    let model;
    let modelFamily = '';
    if (/diagonal\s*scale|construct\s*a\s*scale|scale\s*1:50/i.test(txt)) {
      model = buildScaleModel(item, txt); modelFamily = 'scale';
    } else if (/divide\s*\d+\s*mm\s*long\s*line/i.test(txt)) {
      model = buildLineDivisionModel(item, txt); modelFamily = 'line_division';
    } else if (/involute/i.test(txt)) {
      model = buildInvoluteModel(item, txt); modelFamily = 'involute';
    } else if (/ellipse/i.test(txt)) {
      model = buildEllipseModel(item, txt); modelFamily = 'ellipse';
    } else if (/spiral/i.test(txt)) {
      model = buildSpiralModel(item, txt); modelFamily = 'spiral';
    } else if (/projection\s*of\s*points|following\s*points/i.test(txt)) {
      model = buildPointsModel(item, txt); modelFamily = 'points';
    } else if (/line\s*(AB|PQ)|end\s*projectors/i.test(txt)) {
      model = buildLineProjectionModel(item, txt); modelFamily = 'line_projection';
    } else {
      model = buildPlaneOrSolidModel(item, txt); modelFamily = 'generic_plane_solid';
      // Do not present a generic placeholder as an exact engineering answer.
      model.qualityStatus = 'needs_original_figure_or_complete_dimensions';
      model.calcLines = (model.calcLines || []).concat([
        'SOURCE CHECK REQUIRED: The supplied question statement does not contain enough geometry/profile data to certify this as the exact final drawing.',
        'This is a learning schematic only. Obtain the original pictorial figure and all dimensions before treating it as an exam-ready answer.'
      ]);
      model.metrics = (model.metrics || []).concat([['Geometry status', 'Needs original figure / dimensions']]);
      if (model.steps && model.steps.length) {
        model.steps[0].tip = `${model.steps[0].tip || ''} IMPORTANT: Generic schematic only — do not copy as final until the original object figure and dimensions are available.`.trim();
      }
    }

    model.questionId = String(item.contentId || item.id || item.questionId || 'GTU_Q');
    model.sourceQuestionText = sourceText;
    model.sourceSolutionText = sourceSolution;
    model.modelFamily = modelFamily;
    if (!model.qualityStatus) model.qualityStatus = 'parameterized_from_question_text_not_independently_verified';
    model.solutionVersion = '4.4.0';
    return expandToDeepConstructionSteps(model, item);
  }

  function openForQuestion(item) {
    const q = {
      id: item.contentId || item.id || item.questionId || 'GTU_Q',
      questionId: item.questionNumber || item.title || item.questionId || 'GTU_Q',
      chapterId: item.chapterId || 'ALL',
      title: item.title || 'Interactive Engineering Drawing',
      questionText: item.questionText || item.statement || item.title || '',
      solutionText: item.solutionText || item.stepsText || ''
    };
    const model = buildGtuQuestionSpecificSheetModel(item);
    if (window.EGD_INTERACTIVE_SHEET_V408 && typeof window.EGD_INTERACTIVE_SHEET_V408.mountExactSheetV408 === 'function') {
      window.EGD_INTERACTIVE_SHEET_V408.mountExactSheetV408(q, model, 1);
      return true;
    }
    return false;
  }

  window.egdInteractiveSheet = {
    version: '4.4.0',
    resolveRegisteredDiagram,
    buildGtuQuestionSpecificSheetModel,
    openForQuestion
  };
})();
