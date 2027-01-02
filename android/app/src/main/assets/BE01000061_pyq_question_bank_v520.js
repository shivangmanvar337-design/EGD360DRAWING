/* ============================================================================
 * EGD DRAFTING STUDIO v4.1.4 — BE01000061 VERIFIED PYQ INTERACTIVE DIAGRAMS
 * Authoritative Source: 4 Official GTU BE01000061 Question Papers
 *   - Summer 2026 (BE01000061.pdf)
 *   - Winter 2025 (BE01000061 (2).pdf)
 *   - Summer 2025 (BE01000061 (3).pdf)
 *   - Winter 2024 (BE01000061 (1).pdf)
 * Registers all 72 drawing-based PYQ sheet builders into EGD_VERIFIED_DIAGRAMS_V400
 * for rendering inside the existing EGD_INTERACTIVE_SHEET_V408 engine.
 * ============================================================================ */
(function (root) {
  'use strict';

  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  const COL = {
    VIS: '#0f172a',
    HID: '#475569',
    CEN: '#dc2626',
    CON: '#0284c7',
    LOC: '#2563eb',
    DIM: '#059669',
    CUT: '#b91c1c',
    HAT: '#475569',
    ACC: '#b45309',
    LBL: '#0f172a'
  };

  function makeTransform(ox, oy, scale) {
    return {
      s: scale, ox, oy,
      pt: (x, y) => [r2(ox + x * scale), r2(oy - y * scale)],
      x: (x) => r2(ox + x * scale),
      y: (y) => r2(oy - y * scale),
      len: (d) => r2(d * scale)
    };
  }

  const L = (x1, y1, x2, y2, stroke, sw, dash, extra) => Object.assign({
    type: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2),
    stroke: stroke || COL.VIS, strokeWidth: sw || 2.0,
    strokeDasharray: dash || null
  }, extra || {});

  const C = (cx, cy, r, stroke, sw, fill, dash, extra) => Object.assign({
    type: 'circle', cx: r2(cx), cy: r2(cy), r: r2(Math.max(0.5, r)),
    stroke: stroke || COL.VIS, strokeWidth: sw || 1.6,
    fill: fill || 'none', strokeDasharray: dash || null
  }, extra || {});

  const PT = (x, y, fill, r, extra) => Object.assign({
    type: 'point', x: r2(x), y: r2(y), fill: fill || COL.CEN, r: r || 3.0
  }, extra || {});

  const PL = (pts, stroke, sw, closed, dash, extra) => Object.assign({
    type: closed ? 'polygon' : 'polyline',
    points: pts.map(p => [r2(p[0]), r2(p[1])]),
    stroke: stroke || COL.VIS, strokeWidth: sw || 2.1,
    strokeDasharray: dash || null
  }, extra || {});

  const RC = (x, y, w, h, stroke, sw, fill, extra) => Object.assign({
    type: 'rect', x: r2(x), y: r2(y), width: r2(w), height: r2(h),
    stroke: stroke || COL.VIS, strokeWidth: sw || 1.8, fill: fill || 'none'
  }, extra || {});

  const T = (x, y, text, opts) => Object.assign({
    type: 'text', x: r2(x), y: r2(y), text: String(text),
    size: 10.5, weight: '700', fill: COL.LBL, anchor: 'start', isLabel: true
  }, opts || {});

  const DIM = (x1, y1, x2, y2, text, ext1, ext2, extra) => Object.assign({
    type: 'dimension', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2),
    text: String(text), extStart1: ext1 || null, extStart2: ext2 || null,
    isDim: true
  }, extra || {});

  const HAT = (pts, angle, spacing, stroke, extra) => Object.assign({
    type: 'hatch', points: pts.map(p => [r2(p[0]), r2(p[1])]),
    angle: angle != null ? angle : 45, spacing: spacing || 6.5,
    stroke: stroke || COL.HAT
  }, extra || {});

  function arcPts(cx, cy, r, degStart, degEnd, nPts) {
    const n = Math.max(12, nPts || 28);
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = (degStart + (degEnd - degStart) * (i / n)) * D2R;
      pts.push([r2(cx + r * Math.cos(a)), r2(cy - r * Math.sin(a))]);
    }
    return pts;
  }

  function ellipsePts(cx, cy, rx, ry, rotDeg, nPts) {
    const n = nPts || 36;
    const rad = (rotDeg || 0) * D2R;
    const cs = Math.cos(rad), sn = Math.sin(rad);
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = (2 * Math.PI * i) / n;
      const ex = rx * Math.cos(a), ey = ry * Math.sin(a);
      pts.push([r2(cx + ex * cs - ey * sn), r2(cy - (ex * sn + ey * cs))]);
    }
    return pts;
  }

  function regPoly(cx, cy, n, side, startAngleDeg) {
    const R = side / (2 * Math.sin(Math.PI / n));
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (startAngleDeg + (360 * i) / n) * D2R;
      pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
    }
    return pts;
  }

  function wrapModel(meta) {
    return {
      viewBox: meta.viewBox || { minX: 0, minY: 0, width: 720, height: 420 },
      source: 'GTU BE01000061 Verified PYQ',
      metrics: meta.metrics || [],
      calcLines: meta.calcLines || [],
      steps: meta.steps || []
    };
  }

  const PYQ_BUILDERS = {};

  // ===========================================================================
  // CHAPTER 1 — SCALES & FUNDAMENTALS (8 Interactive Sheets)
  // ===========================================================================
  function buildPlainScalePYQ(cfg) {
    const W = 540, H = 34, x0 = 90, y0 = 230;
    const mainW = W / cfg.mainDivs;
    const subW = mainW / cfg.subDivs;

    const s1 = [
      L(x0, y0, x0 + W, y0, COL.VIS, 2.2),
      L(x0, y0 - H, x0 + W, y0 - H, COL.VIS, 2.2),
      L(x0, y0, x0, y0 - H, COL.VIS, 2.2),
      L(x0 + W, y0, x0 + W, y0 - H, COL.VIS, 2.2),
      T(x0 + W / 2, 34, cfg.title, { anchor: 'middle', size: 12.5, fill: '#1e3a8a' }),
      T(x0 + W / 2, 52, cfg.subtitle, { anchor: 'middle', size: 10.5, fill: COL.DIM }),
      DIM(x0, y0 + 68, x0 + W, y0 + 68, `L.O.S. = ${cfg.losText}`, [x0, y0 + 4], [x0 + W, y0 + 4])
    ];

    const s2 = [];
    // Acute ray division of baseline
    const rayAng = 24 * D2R, rayLen = 220;
    s2.push(L(x0, y0, x0 + rayLen * Math.cos(rayAng), y0 + rayLen * Math.sin(rayAng), COL.CON, 1.0, '4,3', { isConst: true }));
    for (let i = 1; i <= cfg.mainDivs; i++) {
      const rx = x0 + (rayLen * i / cfg.mainDivs) * Math.cos(rayAng);
      const ry = y0 + (rayLen * i / cfg.mainDivs) * Math.sin(rayAng);
      const bx = x0 + i * mainW;
      s2.push(L(rx, ry, bx, y0, COL.CON, 0.85, '3,3', { isConst: true }));
      s2.push(L(bx, y0, bx, y0 - H, COL.VIS, 1.7));
    }
    for (let i = 0; i < cfg.mainDivs; i++) {
      const val = i === 0 ? 0 : i * cfg.mainStep;
      const lx = x0 + (i + 1) * mainW;
      if (i < cfg.mainDivs) {
        s2.push(T(x0 + mainW + i * mainW, y0 + 18, String(i * cfg.mainStep), { anchor: 'middle', size: 10 }));
      }
      if (i > 0 && i < cfg.mainDivs && i % 2 === 1) {
        s2.push(RC(x0 + i * mainW, y0 - H / 2, mainW, H / 2, COL.VIS, 0.6, '#cbd5e1'));
      }
    }
    s2.push(T(x0 + W - mainW / 2, y0 + 36, cfg.mainUnit, { anchor: 'middle', size: 10, fill: '#1e3a8a' }));

    const s3 = [];
    for (let j = 1; j < cfg.subDivs; j++) {
      const sx = x0 + mainW - j * subW;
      s3.push(L(sx, y0, sx, y0 - H * (j % 5 === 0 ? 1.0 : 0.65), COL.VIS, 1.1));
    }
    s3.push(T(x0, y0 + 18, String(cfg.subDivs * cfg.subStep), { anchor: 'middle', size: 9.5 }));
    s3.push(T(x0 + mainW / 2, y0 + 18, String((cfg.subDivs / 2) * cfg.subStep), { anchor: 'middle', size: 9.5 }));
    s3.push(T(x0 + mainW / 2, y0 + 36, cfg.subUnit, { anchor: 'middle', size: 9.5, fill: '#1e3a8a' }));

    const xMain = x0 + mainW + (cfg.markMain / cfg.mainStep) * mainW;
    const xSub = x0 + mainW - (cfg.markSub / cfg.subStep) * subW;
    const s4 = [
      L(xSub, y0 - H, xSub, y0 - H - 52, COL.DIM, 1.2, '4,2'),
      L(xMain, y0 - H, xMain, y0 - H - 52, COL.DIM, 1.2, '4,2'),
      DIM(xSub, y0 - H - 42, xMain, y0 - H - 42, cfg.readingText, [xSub, y0 - H], [xMain, y0 - H]),
      PT(xSub, y0 - H, COL.CEN, 3.4),
      PT(xMain, y0 - H, COL.CEN, 3.4),
      T(x0 + W / 2, y0 - H - 72, `R.F. = ${cfg.rfText}`, { anchor: 'middle', size: 11.5, fill: COL.VIS })
    ];

    return wrapModel({
      metrics: [
        { label: 'R.F.', value: cfg.rfText },
        { label: 'Length of Scale', value: cfg.losText },
        { label: 'Max Capacity', value: cfg.maxText },
        { label: 'Marked Reading', value: cfg.readingText }
      ],
      calcLines: cfg.calcLines,
      steps: [
        { phase: 'Step 1 • L.O.S. Frame', title: `Draw Scale Rectangle (${cfg.losText})`, instruction: `Compute R.F. = ${cfg.rfText} and L.O.S. = ${cfg.losText}; draw horizontal scale bar.`, formula: `L.O.S. = ${cfg.losText}`, tip: 'Keep scale bar height 10–12 mm on sheet.', elements: s1 },
        { phase: 'Step 2 • Main Divisions', title: `Divide into ${cfg.mainDivs} Equal Main Divisions`, instruction: `Use an inclined acute ray to divide baseline into ${cfg.mainDivs} main units and label 0 at the end of the first block.`, formula: `${cfg.mainDivs} × ${cfg.mainStep} ${cfg.mainUnit}`, tip: 'Always place 0 at the end of the first division.', elements: s2 },
        { phase: 'Step 3 • Sub-Divisions', title: `Subdivide First Block into ${cfg.subDivs} Parts`, instruction: `Divide the first block left of 0 into ${cfg.subDivs} equal ${cfg.subUnit}.`, formula: `1 main = ${cfg.subDivs} sub`, tip: 'Label sub-units leftward from 0.', elements: s3 },
        { phase: 'Step 4 • Mark Reading', title: `Mark ${cfg.readingText} on Plain Scale`, instruction: `Measure ${cfg.markMain} ${cfg.mainUnit} right of 0 and ${cfg.markSub} ${cfg.subUnit} left of 0; dimension ${cfg.readingText}.`, formula: cfg.readingText, tip: 'Use 3:1 filled arrowheads on dimension lines.', elements: s4 }
      ]
    });
  }

  function buildDiagonalScalePYQ(cfg) {
    const W = 520, H = 130, x0 = 100, yBot = 295, yTop = yBot - H;
    const mainW = W / cfg.mainDivs;
    const subW = mainW / cfg.subDivs;
    const rowH = H / cfg.diagRows;

    const s1 = [
      RC(x0, yTop, W, H, COL.VIS, 2.2),
      T(x0 + W / 2, 28, cfg.title, { anchor: 'middle', size: 12.5, fill: '#1e3a8a' }),
      T(x0 + W / 2, 46, cfg.subtitle, { anchor: 'middle', size: 10.5, fill: COL.DIM }),
      DIM(x0, yBot + 52, x0 + W, yBot + 52, `L.O.S. = ${cfg.losText}`, [x0, yBot + 4], [x0 + W, yBot + 4])
    ];

    const s2 = [];
    for (let i = 1; i < cfg.mainDivs; i++) {
      const mx = x0 + i * mainW;
      s2.push(L(mx, yBot, mx, yTop, COL.VIS, 1.8));
    }
    for (let i = 0; i < cfg.mainDivs; i++) {
      s2.push(T(x0 + mainW + i * mainW, yBot + 16, String(i * cfg.mainStep), { anchor: 'middle', size: 10 }));
    }
    s2.push(T(x0 + W - mainW * 0.5, yBot + 33, cfg.mainUnit, { anchor: 'middle', size: 10, fill: '#1e3a8a' }));

    const s3 = [];
    for (let r = 1; r < cfg.diagRows; r++) {
      const ry = yBot - r * rowH;
      s3.push(L(x0, ry, x0 + W, ry, COL.CON, 0.75, null, { isConst: true }));
      if (r % 2 === 0 || r === cfg.markDiag) {
        s3.push(T(x0 - 8, ry + 3, String(r), { anchor: 'end', size: 9, fill: COL.CON }));
      }
    }
    s3.push(T(x0 - 8, yBot + 3, '0', { anchor: 'end', size: 9 }));
    s3.push(T(x0 - 8, yTop + 3, String(cfg.diagRows), { anchor: 'end', size: 9 }));
    s3.push(T(x0 - 34, yTop + H / 2, cfg.diagUnit, { anchor: 'middle', size: 9.5, fill: '#1e3a8a' }));

    for (let j = 0; j < cfg.subDivs; j++) {
      const bx = x0 + mainW - j * subW;
      const tx = x0 + mainW - (j + 1) * subW;
      s3.push(L(bx, yBot, tx, yTop, COL.VIS, 1.25));
      if (j === 0 || j === cfg.subDivs - 1 || j === Math.floor(cfg.subDivs / 2) || j === cfg.markSubIdx) {
        s3.push(T(bx, yBot + 16, String(j * cfg.subStep), { anchor: 'middle', size: 9 }));
      }
    }
    s3.push(T(x0, yBot + 16, String(cfg.subDivs * cfg.subStep), { anchor: 'middle', size: 9 }));
    s3.push(T(x0 + mainW / 2, yBot + 33, cfg.subUnit, { anchor: 'middle', size: 9.5, fill: '#1e3a8a' }));

    const yMark = yBot - cfg.markDiag * rowH;
    const xMain = x0 + mainW + (cfg.markMain / cfg.mainStep) * mainW;
    const xDiag = (x0 + mainW - cfg.markSubIdx * subW) - (cfg.markDiag / cfg.diagRows) * subW;
    const s4 = [
      L(xDiag, yMark, xMain, yMark, COL.CEN, 2.4),
      L(xDiag, yMark, xDiag, yTop - 36, COL.DIM, 1.15, '4,2'),
      L(xMain, yMark, xMain, yTop - 36, COL.DIM, 1.15, '4,2'),
      DIM(xDiag, yTop - 26, xMain, yTop - 26, cfg.readingText, [xDiag, yMark], [xMain, yMark]),
      PT(xDiag, yMark, COL.CEN, 3.6),
      PT(xMain, yMark, COL.CEN, 3.6),
      T(x0 + W / 2, yTop - 52, `R.F. = ${cfg.rfText}`, { anchor: 'middle', size: 11, fill: COL.VIS })
    ];

    return wrapModel({
      metrics: [
        { label: 'R.F.', value: cfg.rfText },
        { label: 'Length of Scale', value: cfg.losText },
        { label: 'Grid', value: `${cfg.mainDivs}×${cfg.subDivs}×${cfg.diagRows}` },
        { label: 'Marked Reading', value: cfg.readingText }
      ],
      calcLines: cfg.calcLines,
      steps: [
        { phase: 'Step 1 • L.O.S. Frame', title: `Draw Diagonal Scale Frame (${cfg.losText})`, instruction: `Calculate R.F. = ${cfg.rfText} and L.O.S. = ${cfg.losText}; draw the rectangular scale block.`, formula: `L.O.S. = ${cfg.losText}`, tip: 'Use 50 mm vertical height on sheet for crisp diagonals.', elements: s1 },
        { phase: 'Step 2 • Main Divisions', title: `Divide into ${cfg.mainDivs} Main Units`, instruction: `Divide baseline into ${cfg.mainDivs} equal parts and mark 0 after the first division.`, formula: `${cfg.mainDivs} × ${cfg.mainStep} ${cfg.mainUnit}`, tip: 'Draw vertical HB lines across all main divisions.', elements: s2 },
        { phase: 'Step 3 • Sub & Diagonal Grid', title: `Divide into ${cfg.subDivs} Sub-Units & ${cfg.diagRows} Horizontal Rows`, instruction: `Divide left block into ${cfg.subDivs} sub-parts, draw ${cfg.diagRows} horizontal rows, and join slanted parallel diagonals.`, formula: `1 diag step = 1/${cfg.diagRows} sub-unit`, tip: 'Join 0-bottom to 1-top, 1-bottom to 2-top, etc.', elements: s3 },
        { phase: 'Step 4 • Mark Reading', title: `Mark ${cfg.readingText}`, instruction: `On horizontal row ${cfg.markDiag}, locate the intersection on diagonal ${cfg.markSubIdx} to main line ${cfg.markMain} and dimension ${cfg.readingText}.`, formula: cfg.readingText, tip: 'Highlight the exact reading segment clearly.', elements: s4 }
      ]
    });
  }

  // SHEET_CH1_Q001: Summer 2026 Q.1(c) — Diagonal Scale 14cm=20km, max 25km, show 17.6km
  PYQ_BUILDERS['SHEET_CH1_Q001'] = () => buildDiagonalScalePYQ({
    title: 'DIAGONAL SCALE (Summer 2026 • Q.1(c))',
    subtitle: '14 cm = 20 km | Max = 25 km | Reading = 17.6 km',
    rfText: '7 : 1,000,000',
    losText: '175 mm (17.5 cm)',
    mainDivs: 5, mainStep: 5, mainUnit: 'KILOMETRES (5 km blocks)',
    subDivs: 5, subStep: 1, subUnit: 'KILOMETRES (1 km)',
    diagRows: 10, diagUnit: 'HECTOMETRES',
    markMain: 15, markSubIdx: 2, markDiag: 6,
    readingText: '17.6 km (15 + 2 + 0.6)',
    calcLines: ['R.F. = 14 cm / (20 × 100,000 cm) = 7 / 1,000,000', 'L.O.S. = (14/20) × 25 = 17.5 cm = 175 mm', '17.6 km = 15 km (right) + 2 km (left) + 6 hm (row 6)']
  });

  // SHEET_CH1_Q002: Winter 2025 Q.1(a) — Divide 100 mm line into 7 equal parts
  PYQ_BUILDERS['SHEET_CH1_Q002'] = () => {
    const tf = makeTransform(130, 175, 4.5);
    const len = 100, n = 7, ang = -30 * D2R, stepR = 13.5;
    const rayPts = [];
    for (let i = 0; i <= n; i++) rayPts.push([i * stepR * Math.cos(ang), i * stepR * Math.sin(ang)]);
    const s1 = [
      T(360, 34, 'DIVIDE 100 mm LINE INTO 7 EQUAL PARTS (Winter 2025 • Q.1(a))', { anchor: 'middle', size: 12, fill: '#1e3a8a' }),
      L(tf.x(0), tf.y(0), tf.x(len), tf.y(0), COL.VIS, 2.5),
      PT(tf.x(0), tf.y(0), COL.VIS, 3.2), PT(tf.x(len), tf.y(0), COL.VIS, 3.2),
      T(tf.x(-4), tf.y(6), 'A', { anchor: 'end', size: 12 }), T(tf.x(len + 4), tf.y(6), 'B', { size: 12 }),
      DIM(tf.x(0), tf.y(22), tf.x(len), tf.y(22), '100 mm', tf.pt(0, 2), tf.pt(len, 2))
    ];
    const s2 = [
      L(tf.x(0), tf.y(0), tf.x(rayPts[n][0] * 1.08), tf.y(rayPts[n][1] * 1.08), COL.CON, 1.3, null, { isConst: true }),
      T(tf.x(rayPts[n][0] * 1.1), tf.y(rayPts[n][1] * 1.1), 'C (30° ray)', { size: 10, fill: COL.CON })
    ];
    for (let i = 1; i <= n; i++) {
      s2.push(PT(tf.x(rayPts[i][0]), tf.y(rayPts[i][1]), COL.CON, 2.8));
      s2.push(T(tf.x(rayPts[i][0]) - 6, tf.y(rayPts[i][1]) + 14, String(i), { anchor: 'middle', size: 9.5, fill: COL.CON }));
    }
    const s3 = [L(tf.x(rayPts[n][0]), tf.y(rayPts[n][1]), tf.x(len), tf.y(0), COL.LOC, 1.4, '4,2')];
    for (let i = 1; i < n; i++) {
      const px = (len * i) / n;
      s3.push(L(tf.x(rayPts[i][0]), tf.y(rayPts[i][1]), tf.x(px), tf.y(0), COL.CON, 1.1, '3,3', { isConst: true }));
      s3.push(PT(tf.x(px), tf.y(0), COL.CEN, 3.2));
      s3.push(T(tf.x(px), tf.y(8), `${i}'`, { anchor: 'middle', size: 9.5, fill: COL.CEN }));
    }
    s3.push(DIM(tf.x(0), tf.y(11), tf.x(len / n), tf.y(11), '14.29', tf.pt(0, 1), tf.pt(len / n, 1)));
    return wrapModel({
      metrics: [
        { label: 'Line Length AB', value: '100 mm' },
        { label: 'Equal Parts', value: '7' },
        { label: 'Each Part', value: '14.29 mm' },
        { label: 'Method', value: 'Parallel Ray' }
      ],
      calcLines: ['Total Length AB = 100 mm', 'Divisions = 7 → Each segment = 100 / 7 = 14.29 mm'],
      steps: [
        { phase: 'Step 1 • Base Line', title: 'Draw Horizontal Line AB = 100 mm', instruction: 'Draw AB = 100 mm in HB and dimension cleanly.', formula: 'AB = 100 mm', tip: 'Use sharp HB lead.', elements: s1 },
        { phase: 'Step 2 • Acute Ray', title: 'Draw 30° Ray AC & Mark 7 Equal Arcs', instruction: 'From A, draw ray AC at 30° and step off 7 equal arcs 1..7 with a compass.', formula: '7 equal steps on AC', tip: 'Any convenient radius works on AC.', elements: s2 },
        { phase: 'Step 3 • Parallel Transfer', title: 'Join 7–B & Draw Parallels Through 6..1', instruction: 'Join 7 to B, then draw parallels through 6, 5, 4, 3, 2, 1 to divide AB into 7 equal parts of 14.29 mm.', formula: '100 / 7 = 14.29 mm', tip: 'Lock mini-drafter parallel to 7B.', elements: s3 }
      ]
    });
  };

  // SHEET_CH1_Q003: Winter 2025 Q.1(c) — Diagonal Scale RF 1:2.5, max 20 cm, show 13.4 cm
  PYQ_BUILDERS['SHEET_CH1_Q003'] = () => buildDiagonalScalePYQ({
    title: 'DIAGONAL SCALE (Winter 2025 • Q.1(c))',
    subtitle: 'R.F. = 1 : 2.5 | Max = 20 cm | Reading = 13.4 cm',
    rfText: '1 : 2.5',
    losText: '80 mm (8.0 cm)',
    mainDivs: 2, mainStep: 10, mainUnit: 'CENTIMETRES (10 cm blocks)',
    subDivs: 10, subStep: 1, subUnit: 'CENTIMETRES (1 cm)',
    diagRows: 10, diagUnit: 'MILLIMETRES',
    markMain: 10, markSubIdx: 3, markDiag: 4,
    readingText: '13.4 cm (10 + 3 + 0.4)',
    calcLines: ['R.F. = 1 : 2.5 (Given)', 'L.O.S. = (1 / 2.5) × 20 cm = 8.0 cm = 80 mm', '13.4 cm = 10 cm (right) + 3 cm (left) + 4 mm (row 4)']
  });

  // SHEET_CH1_Q004: Summer 2025 Q.1(a) — Regular Pentagon & Hexagon of 30 mm side by Universal Method
  PYQ_BUILDERS['SHEET_CH1_Q004'] = () => {
    const tf = makeTransform(360, 345, 3.6);
    const s = 30;
    const A = [-s / 2, 0], B = [s / 2, 0], P = [s / 2, s];
    const p4 = [0, s / 2];
    const p6 = [0, s * Math.sqrt(3) / 2];
    const p5 = [0, (p4[1] + p6[1]) / 2];
    const R5 = Math.hypot(A[0] - p5[0], A[1] - p5[1]);
    const R6 = s;
    const hex = [];
    for (let i = 0; i < 6; i++) {
      const a = (-120 + i * 60) * D2R;
      hex.push(tf.pt(p6[0] + R6 * Math.cos(a), p6[1] + R6 * Math.sin(a)));
    }
    const pent = [];
    const a0 = Math.atan2(A[1] - p5[1], A[0] - p5[0]);
    for (let i = 0; i < 5; i++) {
      const a = a0 + (2 * Math.PI * i) / 5;
      pent.push(tf.pt(p5[0] + R5 * Math.cos(a), p5[1] + R5 * Math.sin(a)));
    }
    return wrapModel({
      metrics: [
        { label: 'Base Side AB', value: '30 mm' },
        { label: 'Pentagon Center', value: 'Point 5' },
        { label: 'Hexagon Center', value: 'Point 6' },
        { label: 'Method', value: 'Universal' }
      ],
      calcLines: ['Base side AB = 30 mm', 'Point 4 = bisector ∩ line AP | Point 6 = bisector ∩ arc AP', 'Point 5 = midpoint of 4–6'],
      steps: [
        { phase: 'Step 1 • Base & Perpendicular', title: 'Draw AB = 30 mm, BP ⊥ AB, Line AP & Arc AP', instruction: 'Draw horizontal base AB = 30 mm, erect BP = 30 mm, join AP, and swing arc AP centered at B.', formula: 'AB = BP = 30 mm', tip: 'Keep construction arcs thin (2H).', elements: [
          T(360, 26, 'UNIVERSAL METHOD — PENTAGON & HEXAGON (30 mm) • Summer 2025 Q.1(a)', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
          L(tf.x(A[0]), tf.y(A[1]), tf.x(B[0]), tf.y(B[1]), COL.VIS, 2.5),
          L(tf.x(B[0]), tf.y(B[1]), tf.x(P[0]), tf.y(P[1]), COL.CON, 1.2, '4,2', { isConst: true }),
          L(tf.x(A[0]), tf.y(A[1]), tf.x(P[0]), tf.y(P[1]), COL.CON, 1.2, '4,2', { isConst: true }),
          PL(arcPts(tf.x(B[0]), tf.y(B[1]), tf.len(s), 90, 180, 24), COL.CON, 1.2, false, '4,2', { isConst: true }),
          DIM(tf.x(A[0]), tf.y(-14), tf.x(B[0]), tf.y(-14), '30 mm', tf.pt(A[0], -2), tf.pt(B[0], -2)),
          T(tf.x(A[0]) - 12, tf.y(0) + 4, 'A', { size: 11 }), T(tf.x(B[0]) + 6, tf.y(0) + 4, 'B', { size: 11 }), T(tf.x(P[0]) + 6, tf.y(P[1]), 'P', { size: 11 })
        ]},
        { phase: 'Step 2 • Centers 4, 5, 6', title: 'Draw Perpendicular Bisector to Locate 4, 5 & 6', instruction: 'Draw perpendicular bisector of AB; mark 4 on AP, 6 on arc AP, and midpoint 5 between 4 and 6.', formula: '5 = mid(4, 6)', tip: 'Point 4 = Square, 5 = Pentagon, 6 = Hexagon.', elements: [
          L(tf.x(0), tf.y(-10), tf.x(0), tf.y(82), COL.CEN, 1.1, '8,3,2,3'),
          PT(tf.x(p4[0]), tf.y(p4[1]), COL.CEN, 3.0), T(tf.x(p4[0]) + 6, tf.y(p4[1]) + 3, '4', { size: 10, fill: COL.CEN }),
          PT(tf.x(p5[0]), tf.y(p5[1]), COL.CEN, 3.2), T(tf.x(p5[0]) + 6, tf.y(p5[1]) + 3, '5', { size: 10, fill: COL.CEN }),
          PT(tf.x(p6[0]), tf.y(p6[1]), COL.CEN, 3.2), T(tf.x(p6[0]) + 6, tf.y(p6[1]) + 3, '6', { size: 10, fill: COL.CEN })
        ]},
        { phase: 'Step 3 • Regular Pentagon', title: 'Construct Regular Pentagon (Center 5, Radius 5A)', instruction: 'Draw circumscribing circle centered at 5 with radius 5A and step off 30 mm chords.', formula: 'R5 = 25.52 mm', tip: 'Darken pentagon edges in HB.', elements: [
          C(tf.x(p5[0]), tf.y(p5[1]), tf.len(R5), COL.CON, 1.0, 'none', '4,3', { isConst: true }),
          PL(pent, '#1d4ed8', 2.2, true),
          T(tf.x(-36), tf.y(46), 'Pentagon (30 mm)', { anchor: 'end', size: 10, fill: '#1d4ed8' })
        ]},
        { phase: 'Step 4 • Regular Hexagon', title: 'Construct Regular Hexagon (Center 6, Radius 6A = 30 mm)', instruction: 'Draw circumscribing circle centered at 6 with radius 30 mm and step off 6 chords of 30 mm.', formula: 'R6 = 30.0 mm', tip: 'Verify top edge is horizontal and 30 mm long.', elements: [
          C(tf.x(p6[0]), tf.y(p6[1]), tf.len(R6), COL.CON, 1.0, 'none', '4,3', { isConst: true }),
          PL(hex, COL.VIS, 2.4, true),
          T(tf.x(38), tf.y(58), 'Hexagon (30 mm)', { size: 10, fill: COL.VIS })
        ]}
      ]
    });
  };

  // SHEET_CH1_Q005: Summer 2025 Q.1(b) — Plain Scale 50mm = 250km, max 600km, show 530km
  PYQ_BUILDERS['SHEET_CH1_Q005'] = () => buildPlainScalePYQ({
    title: 'PLAIN SCALE (Summer 2025 • Q.1(b))',
    subtitle: '50 mm = 250 km | Max = 600 km | Reading = 530 km',
    rfText: '1 : 5,000,000',
    losText: '120 mm (12.0 cm)',
    maxText: '600 km',
    mainDivs: 6, mainStep: 100, mainUnit: 'KILOMETRES (100 km blocks)',
    subDivs: 10, subStep: 10, subUnit: 'KILOMETRES (10 km)',
    markMain: 500, markSub: 30,
    readingText: '530 km',
    calcLines: ['R.F. = 50 mm / (250 × 10⁶ mm) = 1 : 5,000,000', 'L.O.S. = (1 / 5,000,000) × 600 km = 120 mm (12 cm)', 'Reading = 500 km (right of 0) + 30 km (3 sub-divs left of 0)']
  });

  // SHEET_CH1_Q009: Winter 2024 Q.1(a) — Illustration & Application of Types of Lines
  PYQ_BUILDERS['SHEET_CH1_Q009'] = () => {
    const rows = [
      { name: 'Continuous Thick (HB)', dash: null, sw: 3.0, col: COL.VIS, app: 'Visible outlines & visible edges' },
      { name: 'Continuous Thin (2H)', dash: null, sw: 1.0, col: COL.CON, app: 'Dimension, extension, projection & hatching lines' },
      { name: 'Dashed Medium', dash: '8,4', sw: 1.7, col: COL.HID, app: 'Hidden outlines & hidden internal edges' },
      { name: 'Chain Thin (Centre Line)', dash: '16,4,3,4', sw: 1.1, col: COL.CEN, app: 'Axes of symmetry, centre lines & pitch circles' },
      { name: 'Chain Thin, Thick Ends', dash: '14,4,3,4', sw: 2.2, col: COL.CUT, app: 'Cutting plane lines (section planes V.T. / H.T.)' },
      { name: 'Short Break (Freehand)', dash: null, sw: 1.2, col: COL.ACC, app: 'Short break lines & irregular boundaries', wave: true }
    ];
    const elems1 = [
      T(360, 32, 'BIS SP-46 TYPES OF LINES — ILLUSTRATION & APPLICATIONS (Winter 2024 • Q.1(a))', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
      RC(36, 52, 648, 336, '#cbd5e1', 1.2, '#f8fafc'),
      L(36, 86, 684, 86, '#94a3b8', 1.2),
      T(54, 73, 'LINE TYPE', { size: 10.5, fill: '#1e3a8a' }),
      T(250, 73, 'ILLUSTRATION', { size: 10.5, fill: '#1e3a8a' }),
      T(445, 73, 'ENGINEERING APPLICATION', { size: 10.5, fill: '#1e3a8a' })
    ];
    const elems2 = [];
    rows.forEach((r, idx) => {
      const y = 118 + idx * 48;
      elems2.push(T(54, y + 4, `${idx + 1}. ${r.name}`, { size: 10, fill: COL.VIS }));
      if (r.wave) {
        const wpts = [];
        for (let k = 0; k <= 24; k++) wpts.push([245 + k * 7.2, y + Math.sin(k * 0.9) * 5]);
        elems2.push(PL(wpts, r.col, r.sw, false));
      } else {
        elems2.push(L(245, y, 420, y, r.col, r.sw, r.dash));
        if (idx === 4) {
          elems2.push(L(245, y, 265, y, COL.CUT, 3.6));
          elems2.push(L(400, y, 420, y, COL.CUT, 3.6));
        }
      }
      elems2.push(T(445, y + 4, r.app, { size: 9.8, fill: '#334155', weight: '600' }));
      if (idx < rows.length - 1) elems2.push(L(44, y + 24, 676, y + 24, '#e2e8f0', 0.9));
    });
    return wrapModel({
      metrics: [
        { label: 'Standard', value: 'BIS SP-46' },
        { label: 'Line Types', value: '6 Core Types' },
        { label: 'Outline Pencil', value: 'HB (Thick)' },
        { label: 'Construction', value: '2H (Thin)' }
      ],
      calcLines: ['Standard: BIS SP-46 (IS 10714)', 'Maintain 2:1 thickness ratio between thick (HB) and thin (2H) lines'],
      steps: [
        { phase: 'Step 1 • Table Frame', title: 'Setup BIS SP-46 Line Types Reference Chart', instruction: 'Prepare columns for Line Type, Graphical Illustration, and Engineering Application.', formula: 'BIS SP-46', tip: 'Keep strokes crisp and uniform.', elements: elems1 },
        { phase: 'Step 2 • Illustrations', title: 'Draw All 6 Standard Line Types & Applications', instruction: 'Illustrate Continuous Thick, Continuous Thin, Dashed, Chain Thin, Cutting Plane, and Break lines.', formula: 'Thick : Thin = 2 : 1', tip: 'Cutting plane lines have thick ends.', elements: elems2 }
      ]
    });
  };

  // SHEET_CH1_Q010: Winter 2024 Q.1(c) — Diagonal Scale RF 1/36, max 5 yards, show 3 yd 2 ft 9 in
  PYQ_BUILDERS['SHEET_CH1_Q010'] = () => buildDiagonalScalePYQ({
    title: 'DIAGONAL SCALE (Winter 2024 • Q.1(c))',
    subtitle: 'R.F. = 1 : 36 | Max = 5 Yards | Reading = 3 Yards 2 Feet 9 Inches',
    rfText: '1 : 36',
    losText: '127 mm (5 inches)',
    mainDivs: 5, mainStep: 1, mainUnit: 'YARDS',
    subDivs: 3, subStep: 1, subUnit: 'FEET (1 yd = 3 ft)',
    diagRows: 12, diagUnit: 'INCHES',
    markMain: 3, markSubIdx: 2, markDiag: 9,
    readingText: '3 yd 2 ft 9 in',
    calcLines: ['R.F. = 1 : 36 (Given)', 'L.O.S. = (1/36) × (5 × 3 × 12 in) = 5 inches = 127 mm', 'Reading = 3 yards (right) + 2 feet (left) + 9 inches (row 9)']
  });

  // SHEET_CH1_Q011: Winter 2024 Q.2(b) — Plain Scale 1:50, max 6 m, show 4.9 m
  PYQ_BUILDERS['SHEET_CH1_Q011'] = () => buildPlainScalePYQ({
    title: 'PLAIN SCALE (Winter 2024 • Q.2(b))',
    subtitle: 'R.F. = 1 : 50 | Max = 6 m | Reading = 4.9 m',
    rfText: '1 : 50',
    losText: '120 mm (12.0 cm)',
    maxText: '6 metres',
    mainDivs: 6, mainStep: 1, mainUnit: 'METRES',
    subDivs: 10, subStep: 1, subUnit: 'DECIMETRES',
    markMain: 4, markSub: 9,
    readingText: '4.9 m',
    calcLines: ['R.F. = 1 : 50 (Given)', 'L.O.S. = (1 / 50) × 6 m = 0.12 m = 120 mm', 'Reading = 4 m (right of 0) + 9 dm (left of 0) = 4.9 m']
  });

  // ===========================================================================
  // CHAPTER 2 — ENGINEERING CURVES (7 Interactive Sheets)
  // ===========================================================================
  // SHEET_CH2_Q001: Summer 2026 Q.1(a) — Conics from Right Circular Cone
  PYQ_BUILDERS['SHEET_CH2_Q001'] = () => {
    const cx = 230, apexY = 75, baseY = 350, halfB = 110;
    const s1 = [
      T(360, 28, 'CONIC SECTIONS FROM A RIGHT CIRCULAR CONE (Summer 2026 • Q.1(a))', { anchor: 'middle', size: 12, fill: '#1e3a8a' }),
      L(cx, apexY - 15, cx, baseY + 25, COL.CEN, 1.1, '10,3,2,3'),
      PL([[cx, apexY], [cx - halfB, baseY], [cx + halfB, baseY]], COL.VIS, 2.2, true),
      PL(ellipsePts(cx, baseY, halfB, 22, 0, 36), COL.VIS, 1.6, true),
      T(cx, apexY - 20, 'Apex O (Semi-vertical angle α)', { anchor: 'middle', size: 10, fill: COL.VIS })
    ];
    const s2 = [
      // Circle cut (horizontal)
      L(cx - 58, 155, cx + 58, 155, '#0284c7', 2.2, '10,3,2,3'),
      T(cx + 68, 159, '1. CIRCLE (θ = 90°, e = 0)', { size: 10.5, fill: '#0284c7' }),
      // Ellipse cut (inclined > alpha)
      L(cx - 88, 225, cx + 76, 190, '#059669', 2.2, '10,3,2,3'),
      T(cx + 86, 196, '2. ELLIPSE (α < θ < 90°, e < 1)', { size: 10.5, fill: '#059669' }),
      // Parabola cut (parallel to generator)
      L(cx - 48, 350, cx + 62, 165, '#d97706', 2.2, '10,3,2,3'),
      T(cx + 76, 252, '3. PARABOLA (θ = α, e = 1)', { size: 10.5, fill: '#d97706' }),
      // Hyperbola cut (vertical / parallel to axis)
      L(cx + 46, 130, cx + 46, 368, '#dc2626', 2.2, '10,3,2,3'),
      T(cx + 76, 310, '4. HYPERBOLA (θ < α, e > 1)', { size: 10.5, fill: '#dc2626' })
    ];
    return wrapModel({
      metrics: [
        { label: 'Circle', value: 'θ = 90° (e=0)' },
        { label: 'Ellipse', value: 'α < θ < 90°' },
        { label: 'Parabola', value: 'θ = α (e=1)' },
        { label: 'Hyperbola', value: 'θ < α (e>1)' }
      ],
      calcLines: ['Cutting plane angle θ measured relative to cone axis', 'Semi-vertical angle of cone = α'],
      steps: [
        { phase: 'Step 1 • Right Circular Cone', title: 'Draw Right Circular Cone with Axis', instruction: 'Draw upright cone with base, generators, and vertical centerline axis.', formula: 'Semi-vertical angle = α', tip: 'Show base as narrow ellipse.', elements: s1 },
        { phase: 'Step 2 • 4 Section Planes', title: 'Indicate Circle, Ellipse, Parabola & Hyperbola Cuts', instruction: 'Draw the 4 cutting planes at θ = 90°, α < θ < 90°, θ = α, and θ < α.', formula: 'e = cos θ / cos α', tip: 'Label each conic with its eccentricity.', elements: s2 }
      ]
    });
  };

  // SHEET_CH2_Q002: Summer 2026 Q.1(b) — Involute of Regular Pentagon of 50 mm side
  PYQ_BUILDERS['SHEET_CH2_Q002'] = () => {
    const tf = makeTransform(395, 225, 0.72);
    const s = 50;
    const verts = regPoly(0, 0, 5, s, -90); // 5 vertices of pentagon
    const s1 = [
      T(360, 24, 'INVOLUTE OF REGULAR PENTAGON (Side = 50 mm) • Summer 2026 Q.1(b)', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
      PL(verts.map(v => tf.pt(v[0], v[1])), COL.VIS, 2.2, true),
      DIM(tf.x(verts[0][0]), tf.y(verts[0][1] - 18), tf.x(verts[1][0]), tf.y(verts[1][1] - 18), '50 mm')
    ];
    verts.forEach((v, i) => {
      s1.push(T(tf.x(v[0]) + 4, tf.y(v[1]) - 4, String(i + 1), { size: 9.5, fill: COL.CEN }));
    });
    const s2 = [];
    const s3 = [];
    let cur = verts[4]; // start P0 at vertex 5
    const invPts = [tf.pt(cur[0], cur[1])];
    for (let i = 0; i < 5; i++) {
      const cen = verts[i];
      const rad = (i + 1) * s;
      const aStart = Math.atan2(cur[1] - cen[1], cur[0] - cen[0]) * R2D;
      const aEnd = aStart - 72;
      const seg = arcPts(tf.x(cen[0]), tf.y(cen[1]), tf.len(rad), aStart, aEnd, 18);
      s3.push(PL(seg, COL.VIS, 2.4, false));
      const endPt = [cen[0] + rad * Math.cos(aEnd * D2R), cen[1] + rad * Math.sin(aEnd * D2R)];
      s2.push(L(tf.x(cen[0]), tf.y(cen[1]), tf.x(endPt[0]), tf.y(endPt[1]), COL.CON, 1.0, '4,3', { isConst: true }));
      s3.push(PT(tf.x(endPt[0]), tf.y(endPt[1]), COL.CEN, 3.0));
      s3.push(T(tf.x(endPt[0]) + 5, tf.y(endPt[1]), `P${i + 1} (R=${rad})`, { size: 9, fill: COL.DIM }));
      cur = endPt;
    }
    return wrapModel({
      metrics: [
        { label: 'Polygon', value: 'Regular Pentagon' },
        { label: 'Side Length', value: '50 mm' },
        { label: 'String Length', value: '250 mm (5×50)' },
        { label: 'Arc Sweeps', value: '5 × 72°' }
      ],
      calcLines: ['Pentagon side s = 50 mm; exterior angle = 72°', 'Arc radii: R1=50, R2=100, R3=150, R4=200, R5=250 mm'],
      steps: [
        { phase: 'Step 1 • Base Pentagon', title: 'Draw Regular Pentagon of 50 mm Side', instruction: 'Construct regular pentagon 1-2-3-4-5 of side 50 mm.', formula: 's = 50 mm, P = 250 mm', tip: 'Label vertices sequentially 1 to 5.', elements: s1 },
        { phase: 'Step 2 • Side Extensions', title: 'Extend All 5 Sides Outward', instruction: 'Extend each side tangentially in the unwinding direction to lengths 50, 100, 150, 200, 250 mm.', formula: 'Rk = k × 50 mm', tip: 'Use thin 2H construction lines.', elements: s2 },
        { phase: 'Step 3 • Involute Arcs', title: 'Draw 5 Tangent Circular Arcs (P0 to P5)', instruction: 'Swing consecutive 72° compass arcs centered at vertices 1, 2, 3, 4, 5 with radii 50..250 mm.', formula: 'Smooth continuous involute', tip: 'Darken the involute curve in HB.', elements: s3 }
      ]
    });
  };

  // SHEET_CH2_Q004: Winter 2025 Q.2(c) — Ellipse by Concentric Circles (120 × 80 mm)
  PYQ_BUILDERS['SHEET_CH2_Q004'] = () => {
    const tf = makeTransform(360, 220, 2.35);
    const a = 60, b = 40;
    const s1 = [
      T(360, 24, 'ELLIPSE BY CONCENTRIC CIRCLES (120 × 80 mm) • Winter 2025 Q.2(c)', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
      L(tf.x(-72), tf.y(0), tf.x(72), tf.y(0), COL.CEN, 1.0, '10,3,2,3'),
      L(tf.x(0), tf.y(-52), tf.x(0), tf.y(52), COL.CEN, 1.0, '10,3,2,3'),
      C(tf.x(0), tf.y(0), tf.len(a), COL.CON, 1.2),
      C(tf.x(0), tf.y(0), tf.len(b), COL.CON, 1.2),
      DIM(tf.x(-a), tf.y(-58), tf.x(a), tf.y(-58), 'Major Axis = 120 mm', tf.pt(-a, 0), tf.pt(a, 0)),
      DIM(tf.x(74), tf.y(-b), tf.x(74), tf.y(b), '80 mm', tf.pt(0, -b), tf.pt(0, b))
    ];
    const s2 = [];
    const ePts = [];
    for (let i = 0; i < 12; i++) {
      const ang = i * 30 * D2R;
      const ox = a * Math.cos(ang), oy = a * Math.sin(ang);
      const ix = b * Math.cos(ang), iy = b * Math.sin(ang);
      s2.push(L(tf.x(0), tf.y(0), tf.x(ox), tf.y(oy), COL.CON, 0.8, '3,3', { isConst: true }));
      s2.push(L(tf.x(ox), tf.y(oy), tf.x(ox), tf.y(iy), COL.LOC, 0.85, '2,2', { isConst: true }));
      s2.push(L(tf.x(ix), tf.y(iy), tf.x(ox), tf.y(iy), COL.LOC, 0.85, '2,2', { isConst: true }));
      ePts.push(tf.pt(ox, iy));
    }
    const s3 = [
      PL(ellipsePts(tf.x(0), tf.y(0), tf.len(a), tf.len(b), 0, 48), COL.VIS, 2.5, true),
      ...ePts.map(p => PT(p[0], p[1], COL.CEN, 3.0))
    ];
    return wrapModel({
      metrics: [
        { label: 'Major Axis AB', value: '120 mm' },
        { label: 'Minor Axis CD', value: '80 mm' },
        { label: 'Divisions', value: '12 (30° each)' },
        { label: 'Method', value: 'Concentric Circles' }
      ],
      calcLines: ['Semi-major a = 60 mm, Semi-minor b = 40 mm', '12 equal radial lines at 30° intervals'],
      steps: [
        { phase: 'Step 1 • Concentric Circles', title: 'Draw Ø120 mm & Ø80 mm Concentric Circles', instruction: 'Draw perpendicular axes and two concentric circles of radii 60 mm and 40 mm.', formula: 'R = 60 mm, r = 40 mm', tip: 'Keep circles thin (2H).', elements: s1 },
        { phase: 'Step 2 • 12 Radial Sectors', title: 'Divide into 12 Parts & Project Intersections', instruction: 'Draw 12 rays at 30°; drop verticals from outer circle and horizontals from inner circle.', formula: 'x = 60 cos θ, y = 40 sin θ', tip: 'Each intersection is an exact point on the ellipse.', elements: s2 },
        { phase: 'Step 3 • Smooth Ellipse', title: 'Join All 12 Points with Smooth French Curve', instruction: 'Trace the smooth closed ellipse in HB through all 12 plotted points.', formula: 'x²/60² + y²/40² = 1', tip: 'Ensure smooth tangency at axis endpoints.', elements: s3 }
      ]
    });
  };

  // SHEET_CH2_Q005: Winter 2025 Q.2(c) OR — Logarithmic Spiral (r0=10, ratio 7/5 per 45°)
  PYQ_BUILDERS['SHEET_CH2_Q005'] = () => {
    const tf = makeTransform(340, 210, 1.15);
    const r0 = 10, ratio = 7 / 5;
    const s1 = [T(360, 24, 'LOGARITHMIC SPIRAL (r₀ = 10 mm, Ratio = 7/5 per 45°) • Winter 2025 Q.2(c) OR', { anchor: 'middle', size: 11, fill: '#1e3a8a' })];
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const ang = i * 45 * D2R;
      const rad = r0 * Math.pow(ratio, i);
      s1.push(L(tf.x(0), tf.y(0), tf.x(155 * Math.cos(ang)), tf.y(155 * Math.sin(ang)), COL.CON, 0.85, '3,3', { isConst: true }));
      pts.push({ x: rad * Math.cos(ang), y: rad * Math.sin(ang), r: rad, i });
    }
    const smooth = [];
    for (let k = 0; k <= 80; k++) {
      const t = k / 10; // 0..8
      const ang = t * 45 * D2R;
      const rad = r0 * Math.pow(ratio, t);
      smooth.push(tf.pt(rad * Math.cos(ang), rad * Math.sin(ang)));
    }
    const s2 = [
      PT(tf.x(0), tf.y(0), COL.CEN, 3.5),
      T(tf.x(0) - 12, tf.y(0) + 14, 'O (Pole)', { size: 9.5, fill: COL.CEN }),
      ...pts.map(p => PT(tf.x(p.x), tf.y(p.y), COL.CEN, 3.0)),
      ...pts.filter(p => p.i >= 2).map(p => T(tf.x(p.x) + 5, tf.y(p.y) - 4, `P${p.i} (${r2(p.r)})`, { size: 8.8, fill: COL.DIM }))
    ];
    const s3 = [PL(smooth, COL.VIS, 2.5, false)];
    return wrapModel({
      metrics: [
        { label: 'Shortest Radius r₀', value: '10 mm' },
        { label: 'Ratio (45°)', value: '7 / 5 (1.4)' },
        { label: 'Max Radius r₈', value: '147.58 mm' },
        { label: 'Convolution', value: '1 (360°)' }
      ],
      calcLines: ['r₀=10, r₁=14, r₂=19.6, r₃=27.44, r₄=38.42 mm', 'r₅=53.78, r₆=75.30, r₇=105.41, r₈=147.58 mm'],
      steps: [
        { phase: 'Step 1 • Radial Rays', title: 'Draw 8 Radial Rays at 45° Intervals from Pole O', instruction: 'Divide 360° around Pole O into 8 equal 45° sectors.', formula: 'Δθ = 45° (8 sectors)', tip: 'Keep rays thin (2H).', elements: s1 },
        { phase: 'Step 2 • Plot Radii', title: 'Compute & Plot Geometric Progression Radii P0..P8', instruction: 'Mark r_n = 10 × (7/5)^n along each 45° ray (10 mm up to 147.58 mm).', formula: 'r_n = 10 × (1.4)^n', tip: 'Verify each consecutive ratio equals 7/5.', elements: s2 },
        { phase: 'Step 3 • Smooth Spiral', title: 'Join P0..P8 Smoothly in HB', instruction: 'Connect all plotted points with a smooth French curve to complete 1 convolution.', formula: 'Logarithmic Spiral', tip: 'Darken the curve in HB.', elements: s3 }
      ]
    });
  };

  // SHEET_CH2_Q006: Summer 2025 Q.1(c) — Archimedean Spiral 1.5 conv (10→55 mm) + Tangent/Normal at r=40
  PYQ_BUILDERS['SHEET_CH2_Q006'] = () => {
    const tf = makeTransform(360, 220, 2.75);
    const rMin = 10, rMax = 55, totalSteps = 18;
    const s1 = [
      T(360, 24, 'ARCHIMEDEAN SPIRAL (1.5 Convolutions, 10→55 mm) • Summer 2025 Q.1(c)', { anchor: 'middle', size: 11, fill: '#1e3a8a' }),
      C(tf.x(0), tf.y(0), tf.len(rMin), COL.CON, 1.0, 'none', '3,3', { isConst: true }),
      C(tf.x(0), tf.y(0), tf.len(rMax), COL.CON, 1.0, 'none', '3,3', { isConst: true }),
      PT(tf.x(0), tf.y(0), COL.CEN, 3.5)
    ];
    for (let i = 0; i < 12; i++) {
      const a = i * 30 * D2R;
      s1.push(L(tf.x(0), tf.y(0), tf.x(rMax * Math.cos(a)), tf.y(rMax * Math.sin(a)), COL.CON, 0.75, '3,3', { isConst: true }));
    }
    const spiralPts = [];
    for (let k = 0; k <= 108; k++) {
      const a = (k / 108) * 540 * D2R;
      const r = rMin + (rMax - rMin) * (k / 108);
      spiralPts.push(tf.pt(r * Math.cos(a), r * Math.sin(a)));
    }
    const s2 = [PL(spiralPts, COL.VIS, 2.4, false)];
    // Tangent & Normal at r = 40 mm (occurs at θ = 360°, i.e., point (40, 0))
    const c = (rMax - rMin) / (3 * Math.PI); // 4.775 mm
    const M = [40, 0], N = [0, -c];
    // Normal vector from N to M is (40, c)
    const nx = 40, ny = c, nlen = Math.hypot(nx, ny);
    const ux = nx / nlen, uy = ny / nlen;
    // Tangent is perpendicular (-uy, ux)
    const s3 = [
      PT(tf.x(M[0]), tf.y(M[1]), COL.CEN, 3.8),
      T(tf.x(M[0]) + 6, tf.y(M[1]) - 8, 'M (r=40 mm)', { size: 9.5, fill: COL.CEN }),
      L(tf.x(0), tf.y(0), tf.x(N[0]), tf.y(N[1]), COL.DIM, 1.8),
      L(tf.x(N[0]), tf.y(N[1]), tf.x(M[0] + ux * 16), tf.y(M[1] + uy * 16), COL.DIM, 2.0),
      T(tf.x(M[0] + ux * 18), tf.y(M[1] + uy * 18), 'Normal (MN)', { size: 9.5, fill: COL.DIM }),
      L(tf.x(M[0] - uy * 26), tf.y(M[1] + ux * 26), tf.x(M[0] + uy * 26), tf.y(M[1] - ux * 26), COL.CUT, 2.1),
      T(tf.x(M[0] - uy * 28), tf.y(M[1] + ux * 28) - 4, 'Tangent (TT\')', { size: 9.5, fill: COL.CUT })
    ];
    return wrapModel({
      metrics: [
        { label: 'Rmin / Rmax', value: '10 / 55 mm' },
        { label: 'Convolutions', value: '1.5 (540°)' },
        { label: 'Δr per 30°', value: '2.5 mm' },
        { label: 'Sub-normal c', value: '4.77 mm' }
      ],
      calcLines: ['1.5 convolutions = 540° = 18 × 30° sectors', 'Radial step = (55 − 10)/18 = 2.5 mm per 30°', 'Constant c = 45 / (3π) = 4.775 mm at M (r = 40 mm)'],
      steps: [
        { phase: 'Step 1 • Polar Grid', title: 'Draw Rmin=10, Rmax=55 Circles & 12 Rays (30°)', instruction: 'Draw concentric circles of radii 10 mm and 55 mm and divide 360° into 12 equal sectors.', formula: 'Δr = 2.5 mm / 30°', tip: '1.5 turns = 18 sectors.', elements: s1 },
        { phase: 'Step 2 • Spiral Curve', title: 'Plot 1.5-Convolution Archimedean Spiral', instruction: 'Step outward 2.5 mm on each successive 30° ray through 540° and join smoothly in HB.', formula: 'r(θ) = 10 + (15/π)θ', tip: 'At θ=360°, r = 40 mm.', elements: s2 },
        { phase: 'Step 3 • Tangent & Normal', title: 'Construct Normal & Tangent at r = 40 mm', instruction: 'Mark ON = c = 4.77 mm perpendicular to OM, join MN (Normal), and draw TT\' ⊥ MN (Tangent).', formula: 'ON = c = 4.77 mm', tip: 'Sub-normal is drawn perpendicular to radius vector OM.', elements: s3 }
      ]
    });
  };

  // SHEET_CH2_Q009: Winter 2024 Q.2(c) — Ellipse by Rectangle Method (100 × 70 mm)
  PYQ_BUILDERS['SHEET_CH2_Q009'] = () => {
    const tf = makeTransform(360, 220, 2.8);
    const a = 50, b = 35;
    const s1 = [
      T(360, 24, 'ELLIPSE BY RECTANGLE METHOD (100 × 70 mm) • Winter 2024 Q.2(c)', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
      RC(tf.x(-a), tf.y(b), tf.len(2 * a), tf.len(2 * b), COL.CON, 1.3),
      L(tf.x(-a), tf.y(0), tf.x(a), tf.y(0), COL.CEN, 1.0, '10,3,2,3'),
      L(tf.x(0), tf.y(-b), tf.x(0), tf.y(b), COL.CEN, 1.0, '10,3,2,3'),
      DIM(tf.x(-a), tf.y(-b - 14), tf.x(a), tf.y(-b - 14), 'Major Axis = 100 mm', tf.pt(-a, -b), tf.pt(a, -b)),
      DIM(tf.x(a + 16), tf.y(-b), tf.x(a + 16), tf.y(b), '70 mm', tf.pt(a, -b), tf.pt(a, b))
    ];
    const s2 = [];
    for (let k = 1; k <= 3; k++) {
      const f = k / 4;
      const sx = -a + f * a, sy = f * b;
      s2.push(L(tf.x(0), tf.y(b), tf.x(-a), tf.y(sy), COL.CON, 0.85, '3,3', { isConst: true }));
      s2.push(L(tf.x(0), tf.y(-b), tf.x(sx), tf.y(0), COL.CON, 0.85, '3,3', { isConst: true }));
    }
    const s3 = [PL(ellipsePts(tf.x(0), tf.y(0), tf.len(a), tf.len(b), 0, 48), COL.VIS, 2.5, true)];
    return wrapModel({
      metrics: [
        { label: 'Major Axis AB', value: '100 mm' },
        { label: 'Minor Axis CD', value: '70 mm' },
        { label: 'Method', value: 'Rectangle (Oblong)' },
        { label: 'Divisions', value: '4 per half-axis' }
      ],
      calcLines: ['Enclosing rectangle = 100 mm × 70 mm', 'Divide semi-axes into 4 equal parts & intersect rays from C and D'],
      steps: [
        { phase: 'Step 1 • Rectangle & Axes', title: 'Draw 100 × 70 mm Enclosing Rectangle', instruction: 'Draw rectangle PQRS of 100 × 70 mm with perpendicular major and minor axes.', formula: '2a = 100, 2b = 70 mm', tip: 'Keep rectangle thin (2H).', elements: s1 },
        { phase: 'Step 2 • Ray Intersections', title: 'Divide Half-Axes into 4 Parts & Intersect Rays', instruction: 'Join minor endpoints C and D to corresponding division points to plot curve points.', formula: '4 equal divisions', tip: 'Mirror symmetrically in all 4 quadrants.', elements: s2 },
        { phase: 'Step 3 • Smooth Ellipse', title: 'Trace Smooth Ellipse Curve in HB', instruction: 'Join all plotted intersection points smoothly using a French curve.', formula: 'x²/50² + y²/35² = 1', tip: 'Darken only the final ellipse in HB.', elements: s3 }
      ]
    });
  };

  // SHEET_CH2_Q010: Winter 2024 Q.3(b) — Conic Terminology with Sketch
  PYQ_BUILDERS['SHEET_CH2_Q010'] = () => {
    const tf = makeTransform(170, 225, 2.8);
    // Parabola-like conic with Directrix at x=0, Vertex at x=25, Focus at x=50
    const curve = [];
    for (let y = -58; y <= 58; y += 2) {
      const x = 25 + (y * y) / 100;
      curve.push(tf.pt(x, y));
    }
    const P = [50, 50]; // on curve since 25 + 2500/100 = 50
    return wrapModel({
      metrics: [
        { label: 'Directrix', value: 'DD\' (⊥ Axis)' },
        { label: 'Focus', value: 'F (on Axis)' },
        { label: 'Vertex', value: 'V (Curve ∩ Axis)' },
        { label: 'Eccentricity', value: 'e = PF / PD' }
      ],
      calcLines: ['Eccentricity e = PF / PD', 'e < 1 Ellipse | e = 1 Parabola | e > 1 Hyperbola'],
      steps: [
        { phase: 'Step 1 • Directrix & Axis', title: 'Draw Directrix DD\', Axis, Vertex V & Focus F', instruction: 'Draw vertical directrix DD\', perpendicular horizontal axis, and mark Vertex V and Focus F.', formula: 'Axis ⊥ Directrix', tip: 'Label DD\', O, V, and F cleanly.', elements: [
          T(360, 24, 'CONIC SECTION TERMINOLOGY (Winter 2024 • Q.3(b))', { anchor: 'middle', size: 12, fill: '#1e3a8a' }),
          L(tf.x(0), tf.y(-68), tf.x(0), tf.y(68), COL.VIS, 2.2),
          T(tf.x(0), tf.y(72), 'D (Directrix)', { anchor: 'middle', size: 10 }),
          T(tf.x(0), tf.y(-76), 'D\'', { anchor: 'middle', size: 10 }),
          L(tf.x(-15), tf.y(0), tf.x(145), tf.y(0), COL.CEN, 1.2, '10,3,2,3'),
          T(tf.x(146), tf.y(0) + 4, 'Axis', { size: 10, fill: COL.CEN }),
          PT(tf.x(25), tf.y(0), COL.CEN, 3.5), T(tf.x(25) - 4, tf.y(-10), 'V (Vertex)', { anchor: 'end', size: 9.5 }),
          PT(tf.x(50), tf.y(0), COL.CEN, 3.8), T(tf.x(54), tf.y(-10), 'F (Focus)', { size: 9.5, fill: COL.CEN })
        ]},
        { phase: 'Step 2 • Curve & Terms', title: 'Draw Conic Curve, Latus Rectum, PF & PD', instruction: 'Plot smooth conic through V; label Latus Rectum LL\' through F, point P, PF, PD, and Double Ordinate.', formula: 'e = PF / PD', tip: 'Latus Rectum passes through Focus F perpendicular to Axis.', elements: [
          PL(curve, COL.VIS, 2.5, false),
          L(tf.x(50), tf.y(-50), tf.x(50), tf.y(50), COL.DIM, 1.5, '5,3'),
          T(tf.x(54), tf.y(-42), 'Latus Rectum (LL\')', { size: 9.5, fill: COL.DIM }),
          PT(tf.x(P[0]), tf.y(P[1]), COL.CEN, 3.5), T(tf.x(P[0]) + 6, tf.y(P[1]) + 4, 'P', { size: 10.5 }),
          L(tf.x(0), tf.y(P[1]), tf.x(P[0]), tf.y(P[1]), COL.CON, 1.5),
          T(tf.x(25), tf.y(P[1]) - 6, 'PD', { anchor: 'middle', size: 9.5, fill: COL.CON }),
          L(tf.x(50), tf.y(0), tf.x(P[0]), tf.y(P[1]), COL.CUT, 1.5),
          T(tf.x(54), tf.y(25), 'PF', { size: 9.5, fill: COL.CUT }),
          L(tf.x(95), tf.y(-52), tf.x(95), tf.y(52), COL.ACC, 1.3, '4,2'),
          T(tf.x(99), tf.y(22), 'Double Ordinate', { size: 9.5, fill: COL.ACC })
        ]}
      ]
    });
  };

  // ===========================================================================
  // CHAPTER 3 — PROJECTION OF POINTS & STRAIGHT LINES (15 Interactive Sheets)
  // ===========================================================================
  function buildPointsPYQ(title, pts, spacing) {
    const tf = makeTransform(170, 220, 2.8);
    const s1 = [
      T(360, 24, title, { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
      L(tf.x(-30), tf.y(0), tf.x(spacing * (pts.length + 1) + 20), tf.y(0), COL.VIS, 1.8),
      T(tf.x(-34), tf.y(0) + 4, 'X', { anchor: 'end', size: 11 }),
      T(tf.x(spacing * (pts.length + 1) + 24), tf.y(0) + 4, 'Y', { size: 11 }),
      T(tf.x(-20), tf.y(46), 'V.P.', { size: 9.5, fill: COL.CON }),
      T(tf.x(-20), tf.y(-46), 'H.P.', { size: 9.5, fill: COL.CON })
    ];
    const s2 = [];
    pts.forEach((p, idx) => {
      const px = (idx + 1) * spacing * 1.4;
      const yFv = p.z;       // + above XY, - below XY
      const yTv = -p.y;      // +in front => below XY (-y); -behind => above XY (+|y|)
      const yMax = Math.max(0, yFv, yTv), yMin = Math.min(0, yFv, yTv);
      s2.push(L(tf.x(px), tf.y(yMin - 6), tf.x(px), tf.y(yMax + 6), COL.CON, 1.0, '3,3', { isConst: true }));
      s2.push(PT(tf.x(px), tf.y(yFv), COL.VIS, 3.8));
      s2.push(PT(tf.x(px), tf.y(yTv), COL.CEN, 3.8));
      s2.push(T(tf.x(px) + 7, tf.y(yFv) + 3, `${p.name.toLowerCase()}'`, { size: 11, fill: COL.VIS }));
      s2.push(T(tf.x(px) + 7, tf.y(yTv) + 3, p.name.toLowerCase(), { size: 11, fill: COL.CEN }));
      if (Math.abs(yFv) > 0) s2.push(DIM(tf.x(px - 10), tf.y(0), tf.x(px - 10), tf.y(yFv), String(Math.abs(yFv))));
      if (Math.abs(yTv) > 0) s2.push(DIM(tf.x(px + 18), tf.y(0), tf.x(px + 18), tf.y(yTv), String(Math.abs(yTv))));
    });
    return wrapModel({
      metrics: pts.map(p => ({ label: `Point ${p.name}`, value: p.tag })).concat([{ label: 'Spacing', value: `${spacing} mm` }]).slice(0, 4),
      calcLines: pts.map(p => `${p.name}: FV ${p.name.toLowerCase()}' at ${p.z >= 0 ? p.z + ' above' : Math.abs(p.z) + ' below'} XY; TV ${p.name.toLowerCase()} at ${p.y >= 0 ? p.y + ' below' : Math.abs(p.y) + ' above'} XY`),
      steps: [
        { phase: 'Step 1 • XY Line', title: 'Draw Horizontal Reference Line XY', instruction: 'Draw XY line separating V.P. (above) and H.P. (below).', formula: 'First-Angle Convention', tip: 'Space vertical projectors evenly.', elements: s1 },
        { phase: 'Step 2 • Plot Points', title: 'Plot Front Views & Top Views on Vertical Projectors', instruction: 'Plot each point\'s FV (distance from HP) and TV (distance from VP) on its projector.', formula: `Projectors ${spacing} mm apart`, tip: 'In 2nd quadrant both views lie above XY.', elements: s2 }
      ]
    });
  }

  PYQ_BUILDERS['SHEET_CH3_Q001'] = () => buildPointsPYQ(
    'PROJECTIONS OF POINTS A, B, C (Summer 2026 & Winter 2025 • Q.2(a))',
    [
      { name: 'A', z: 0, y: -20, tag: 'In HP, 20 behind VP' },
      { name: 'B', z: 40, y: 25, tag: '40 above, 25 front' },
      { name: 'C', z: 40, y: 0, tag: 'In VP, 40 above HP' }
    ], 25
  );
  PYQ_BUILDERS['SHEET_CH3_Q008'] = () => buildPointsPYQ(
    'PROJECTIONS OF POINTS A, B, C (Summer 2025 • Q.2(a))',
    [
      { name: 'A', z: 25, y: 20, tag: '25 above, 20 front' },
      { name: 'B', z: 40, y: -35, tag: '40 above, 35 behind' },
      { name: 'C', z: 0, y: 10, tag: 'In HP, 10 front' }
    ], 25
  );
  PYQ_BUILDERS['SHEET_CH3_Q014'] = () => buildPointsPYQ(
    'PROJECTIONS OF POINTS A, B, C (Winter 2024 • Q.3(a))',
    [
      { name: 'A', z: 20, y: 25, tag: '20 above, 25 front' },
      { name: 'B', z: 30, y: -35, tag: '30 above, 35 behind' },
      { name: 'C', z: 0, y: 15, tag: 'In HP, 15 front' }
    ], 25
  );

  // SHEET_CH3_Q007: Winter 2025 Q.3(a) OR — 30 mm line AB ⊥ HP and ∥ VP
  PYQ_BUILDERS['SHEET_CH3_Q007'] = () => {
    const tf = makeTransform(300, 235, 3.2);
    return wrapModel({
      metrics: [
        { label: 'Line AB', value: '30 mm (⊥ HP, ∥ VP)' },
        { label: 'Front View', value: '30 mm Vertical' },
        { label: 'Top View', value: 'Single Point b(a)' },
        { label: 'End A', value: '15 HP, 20 VP' }
      ],
      calcLines: ['Line AB = 30 mm perpendicular to HP and parallel to VP', 'FV shows True Length (30 mm vertical); TV is a point b(a)'],
      steps: [
        { phase: 'Step 1 • XY & End A', title: 'Draw XY Line & Locate End A (a\', a)', instruction: 'Draw XY line and plot a\' (15 mm above XY) and a (20 mm below XY).', formula: 'zA = 15, yA = 20 mm', tip: 'Any convenient distance from HP & VP is allowed.', elements: [
          T(360, 24, 'LINE AB (30 mm) ⊥ HP & ∥ VP (Winter 2025 • Q.3(a) OR)', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
          L(tf.x(-60), tf.y(0), tf.x(90), tf.y(0), COL.VIS, 1.8),
          L(tf.x(0), tf.y(-30), tf.x(0), tf.y(55), COL.CON, 1.0, '3,3', { isConst: true }),
          PT(tf.x(0), tf.y(15), COL.VIS, 3.4), T(tf.x(6), tf.y(15) + 4, 'a\'', { size: 11 })
        ]},
        { phase: 'Step 2 • FV & TV', title: 'Draw Vertical FV a\'b\' (30 mm) & Point TV b(a)', instruction: 'Mark b\' 30 mm above a\' and darken vertical HB line a\'b\'; Top View is a single point b(a).', formula: 'FV = 30 mm | TV = point', tip: 'b is visible from top, a is hidden below b → label b(a).', elements: [
          L(tf.x(0), tf.y(15), tf.x(0), tf.y(45), COL.VIS, 2.8),
          PT(tf.x(0), tf.y(45), COL.VIS, 3.6), T(tf.x(6), tf.y(45) + 4, 'b\'', { size: 11 }),
          PT(tf.x(0), tf.y(-20), COL.CEN, 4.0), T(tf.x(8), tf.y(-20) + 4, 'b(a) — TV Point', { size: 10.5, fill: COL.CEN }),
          DIM(tf.x(-18), tf.y(15), tf.x(-18), tf.y(45), '30 mm', tf.pt(0, 15), tf.pt(0, 45))
        ]}
      ]
    });
  };

  // Universal Exact Straight Line Builder (handles all 11 straight-line PYQs!)
  function buildStraightLinePYQ(cfg) {
    // Coordinates in mm: A = (0, yA, zA), B = (DEP, yB, zB)
    // In 2D sheet: FV is (x, z), TV is (x, -y) where +y is in front of VP (below XY), -y is behind VP (above XY)
    const { title, p1, p2, zA, yA, zB, yB, DEP, TL, FV, TV, theta, phi, extraPoint, note } = cfg;
    const allX = [0, DEP, TL, TV, FV];
    const allY = [0, zA, zB, -yA, -yB];
    const minX = Math.min(...allX, -10), maxX = Math.max(...allX, 60);
    const minY = Math.min(...allY, -25), maxY = Math.max(...allY, 25);
    const sx = 500 / Math.max(80, maxX - minX + 30);
    const sy = 290 / Math.max(60, maxY - minY + 30);
    const sc = Math.min(sx, sy, 3.0);
    const ox = 115 - minX * sc;
    const oy = 65 + (maxY + 12) * sc;
    const tf = makeTransform(ox, oy, sc);

    const aF = [0, zA], bF = [DEP, zB];
    const aT = [0, -yA], bT = [DEP, -yB];
    const dz = zB - zA, dy = yB - yA;
    // True length rotated lines for construction
    const b1F = [Math.sqrt(Math.max(0, TL * TL - dz * dz)), zB];
    const b2T = [Math.sqrt(Math.max(0, TL * TL - dy * dy)), -yB];

    const s1 = [
      T(360, 22, title, { anchor: 'middle', size: 11, fill: '#1e3a8a' }),
      L(tf.x(minX - 15), tf.y(0), tf.x(maxX + 20), tf.y(0), COL.VIS, 1.8),
      T(tf.x(minX - 18), tf.y(0) + 4, 'X', { anchor: 'end', size: 10.5 }),
      T(tf.x(maxX + 24), tf.y(0) + 4, 'Y', { size: 10.5 }),
      L(tf.x(0), tf.y(Math.min(0, zA, -yA) - 6), tf.x(0), tf.y(Math.max(0, zA, -yA) + 6), COL.CON, 1.0, '3,3', { isConst: true }),
      PT(tf.x(aF[0]), tf.y(aF[1]), COL.VIS, 3.4), T(tf.x(aF[0]) - 10, tf.y(aF[1]) + 4, `${p1}'`, { anchor: 'end', size: 10.5 }),
      PT(tf.x(aT[0]), tf.y(aT[1]), COL.VIS, 3.4), T(tf.x(aT[0]) - 10, tf.y(aT[1]) + 4, p1, { anchor: 'end', size: 10.5 })
    ];

    const s2 = [
      // Loci of b' and b
      L(tf.x(-8), tf.y(zB), tf.x(maxX + 12), tf.y(zB), COL.LOC, 1.0, '6,3', { isConst: true }),
      T(tf.x(maxX + 12), tf.y(zB) - 4, `Locus of ${p2}'`, { anchor: 'end', size: 9, fill: COL.LOC }),
      L(tf.x(-8), tf.y(-yB), tf.x(maxX + 12), tf.y(-yB), COL.LOC, 1.0, '6,3', { isConst: true }),
      T(tf.x(maxX + 12), tf.y(-yB) + 11, `Locus of ${p2}`, { anchor: 'end', size: 9, fill: COL.LOC }),
      // True length rays
      L(tf.x(aF[0]), tf.y(aF[1]), tf.x(b1F[0]), tf.y(b1F[1]), COL.CON, 1.35, '5,3', { isConst: true }),
      T(tf.x((aF[0] + b1F[0]) / 2) + 4, tf.y((aF[1] + b1F[1]) / 2) - 4, `TL=${r2(TL)} (θ=${r2(theta)}°)`, { size: 9, fill: COL.CON }),
      L(tf.x(aT[0]), tf.y(aT[1]), tf.x(b2T[0]), tf.y(b2T[1]), COL.CON, 1.35, '5,3', { isConst: true }),
      T(tf.x((aT[0] + b2T[0]) / 2) + 4, tf.y((aT[1] + b2T[1]) / 2) + 10, `TL=${r2(TL)} (φ=${r2(phi)}°)`, { size: 9, fill: COL.CON })
    ];

    const s3 = [
      L(tf.x(DEP), tf.y(Math.min(0, zB, -yB) - 6), tf.x(DEP), tf.y(Math.max(0, zB, -yB) + 6), COL.CON, 1.0, '3,3', { isConst: true }),
      L(tf.x(aF[0]), tf.y(aF[1]), tf.x(bF[0]), tf.y(bF[1]), COL.VIS, 2.6),
      L(tf.x(aT[0]), tf.y(aT[1]), tf.x(bT[0]), tf.y(bT[1]), COL.VIS, 2.6),
      PT(tf.x(bF[0]), tf.y(bF[1]), COL.CEN, 3.6), T(tf.x(bF[0]) + 6, tf.y(bF[1]) - 4, `${p2}'`, { size: 10.5, fill: COL.CEN }),
      PT(tf.x(bT[0]), tf.y(bT[1]), COL.CEN, 3.6), T(tf.x(bT[0]) + 6, tf.y(bT[1]) + 10, p2, { size: 10.5, fill: COL.CEN })
    ];
    if (DEP > 2) {
      s3.push(DIM(tf.x(0), tf.y(minY - 12), tf.x(DEP), tf.y(minY - 12), `DEP = ${r2(DEP)}`));
    }
    if (extraPoint) {
      const ex = DEP * extraPoint.t, ez = zA + dz * extraPoint.t, ey = yA + dy * extraPoint.t;
      s3.push(PT(tf.x(ex), tf.y(ez), COL.DIM, 4.0), T(tf.x(ex) + 6, tf.y(ez) - 4, `${extraPoint.name}'`, { size: 10, fill: COL.DIM }));
      s3.push(PT(tf.x(ex), tf.y(-ey), COL.DIM, 4.0), T(tf.x(ex) + 6, tf.y(-ey) + 10, extraPoint.name, { size: 10, fill: COL.DIM }));
    }

    return wrapModel({
      metrics: [
        { label: 'True Length', value: cfg.tlText || `${r2(TL)} mm` },
        { label: 'FV / TV', value: `${r2(FV)} / ${r2(TV)}` },
        { label: 'True Angles', value: `θ=${r2(theta)}°, φ=${r2(phi)}°` },
        { label: 'DEP', value: `${r2(DEP)} mm` }
      ],
      calcLines: [
        `TL = ${r2(TL)} | FV = ${r2(FV)} | TV = ${r2(TV)} | DEP = ${r2(DEP)}`,
        `True inclinations: θ = ${r2(theta)}° to HP, φ = ${r2(phi)}° to VP`
      ].concat(note ? [note] : []),
      steps: [
        { phase: 'Step 1 • XY & Start End', title: `Draw XY & Locate End ${p1.toUpperCase()} (${p1}', ${p1})`, instruction: `Plot starting end ${p1}' and ${p1} on the first vertical projector.`, formula: `z=${zA}, y=${yA}`, tip: 'Check quadrant signs carefully.', elements: s1 },
        { phase: 'Step 2 • Loci & True Lengths', title: 'Construct True Length Rays & End Loci', instruction: `Draw true-length construction rays (TL = ${r2(TL)}) at θ = ${r2(theta)}° and φ = ${r2(phi)}° to fix horizontal loci of ${p2}' and ${p2}.`, formula: `θ=${r2(theta)}°, φ=${r2(phi)}°`, tip: 'Keep true-length construction lines thin (2H).', elements: s2 },
        { phase: 'Step 3 • Final Projections', title: `Darken Final FV (${p1}'${p2}') & TV (${p1}${p2})`, instruction: `Rotate apparent lengths onto loci so ${p2}' and ${p2} lie on the same vertical projector (DEP = ${r2(DEP)}).`, formula: `FV=${r2(FV)}, TV=${r2(TV)}`, tip: 'Darken only final FV and TV in HB.', elements: s3 }
      ]
    });
  }

  // Exact analytical helper for straight line problems
  function solveLine(opts) {
    const { zA, yA, zB, yB, DEP } = opts;
    const dz = zB - zA, dy = yB - yA;
    const FV = Math.hypot(DEP, dz);
    const TV = Math.hypot(DEP, dy);
    const TL = Math.hypot(DEP, dz, dy);
    const theta = Math.asin(Math.min(1, Math.abs(dz) / TL)) * R2D;
    const phi = Math.asin(Math.min(1, Math.abs(dy) / TL)) * R2D;
    return Object.assign({}, opts, { FV, TV, TL, theta, phi });
  }

  PYQ_BUILDERS['SHEET_CH3_Q002'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE AB (80 mm, θ=45°, φ=35°) • Summer 2026 Q.2(b)', p1: 'a', p2: 'b',
    zA: 20, yA: 25, zB: 20 + 80 * Math.sin(45 * D2R), yB: 25 + 80 * Math.sin(35 * D2R),
    DEP: Math.sqrt(6400 - Math.pow(80 * Math.sin(45 * D2R), 2) - Math.pow(80 * Math.sin(35 * D2R), 2))
  }));
  PYQ_BUILDERS['SHEET_CH3_Q003'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE AB (TL=75, TV=50, yA=50, yB=15) • Summer 2026 Q.2(c)', p1: 'a', p2: 'b',
    zA: 15, yA: 50, zB: 15 + Math.sqrt(75 * 75 - 50 * 50), yB: 15, DEP: Math.sqrt(50 * 50 - 35 * 35)
  }));
  PYQ_BUILDERS['SHEET_CH3_Q004'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE PQ (TL=80, θ=40°, β=50°) • Summer 2026 Q.2(c) OR', p1: 'p', p2: 'q',
    zA: 10, yA: 15, zB: 10 + 80 * Math.sin(40 * D2R), yB: 15 + 80 * Math.cos(40 * D2R) * Math.sin(50 * D2R),
    DEP: 80 * Math.cos(40 * D2R) * Math.cos(50 * D2R)
  }));
  PYQ_BUILDERS['SHEET_CH3_Q005'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE PQ (TL=100, P on XY, θ=45°, φ=30°) • Winter 2025 Q.2(b)', p1: 'p', p2: 'q',
    zA: 0, yA: 0, zB: 100 * Math.sin(45 * D2R), yB: 100 * Math.sin(30 * D2R), DEP: 50
  }));
  PYQ_BUILDERS['SHEET_CH3_Q006'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE AB (DEP=60, A(20,25), B(45,55)) • Winter 2025 Q.3(a)', p1: 'a', p2: 'b',
    zA: 20, yA: 25, zB: 45, yB: 55, DEP: 60
  }));
  PYQ_BUILDERS['SHEET_CH3_Q009'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE AB (TL=85, θ=60°, φ=30° → Profile Plane) • Summer 2025 Q.2(b)', p1: 'a', p2: 'b',
    zA: 15, yA: 15, zB: 15 + 85 * Math.sin(60 * D2R), yB: 15 + 85 * Math.sin(30 * D2R), DEP: 0,
    note: 'θ + φ = 90° → Both FV and TV lie on the same vertical projector (DEP = 0)'
  }));
  PYQ_BUILDERS['SHEET_CH3_Q010'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE PQ (4th→2nd Quad, DEP=130, TL=182.07 mm) • Summer 2025 Q.2(c)', p1: 'p', p2: 'q',
    zA: -40, yA: 25, zB: 75, yB: -30, DEP: 130
  }));
  PYQ_BUILDERS['SHEET_CH3_Q011'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE AB (1st→3rd Quad, TL=80, FV=55) • Summer 2025 Q.2(c) OR', p1: 'a', p2: 'b',
    zA: 20, yA: 10, zB: -25, yB: -(Math.sqrt(80 * 80 - 55 * 55) - 10), DEP: Math.sqrt(55 * 55 - 45 * 45)
  }));
  PYQ_BUILDERS['SHEET_CH3_Q012'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE PQ (TL=70, P in VP, Q in HP, θ=60°, φ=30°) • Winter 2024 Q.1(b)', p1: 'p', p2: 'q',
    zA: 70 * Math.sin(60 * D2R), yA: 0, zB: 0, yB: 70 * Math.sin(30 * D2R), DEP: 0,
    note: 'θ + φ = 90° → Profile plane line with p\' at +60.62, q\' on XY, p on XY, q at −35.0'
  }));
  PYQ_BUILDERS['SHEET_CH3_Q013'] = () => buildStraightLinePYQ(solveLine({
    title: 'LINE AB WITH POINT P (AP:PB=1:2, TL=90, FV=70) • Winter 2024 Q.2(c) OR', p1: 'a', p2: 'b',
    zA: 20, yA: Math.sqrt(90 * 90 * 0.75 - (70 * 70 - 45 * 45)), zB: 65, yB: 0, DEP: Math.sqrt(70 * 70 - 45 * 45),
    extraPoint: { name: 'p', t: 1 / 3 }
  }));
  PYQ_BUILDERS['SHEET_CH3_Q015'] = () => buildStraightLinePYQ(solveLine({
    title: 'TWO LEMONS 3D DISTANCE (Scale 1:20, TL = 1.74 m) • Winter 2024 Q.4(c) OR', p1: 'a', p2: 'b',
    zA: 50, yA: 25, zB: 62.5, yB: -45, DEP: 50,
    tlText: '1.74 m (86.9 mm @ 1:20)',
    note: 'Scale 1:20 (1 m = 50 mm): Δz = 0.25 m, Δy = 0.50 + 0.15 + 0.75 = 1.40 m, DEP = 1.0 m → Real TL = 1.739 m'
  }));

  // ===========================================================================
  // CHAPTER 4 — PROJECTION OF PLANES (19 Interactive Sheets)
  // ===========================================================================
  // Gallery helper for 2D plane questions
  function buildPlaneGalleryPYQ(title, items) {
    const s1 = [T(360, 26, title, { anchor: 'middle', size: 11.5, fill: '#1e3a8a' })];
    const s2 = [];
    items.forEach((it, idx) => {
      const cx = 135 + idx * 225, cy = 220;
      s1.push(T(cx, 66, it.label, { anchor: 'middle', size: 10.5, fill: '#1e3a8a' }));
      if (it.kind === 'poly') {
        const pts = regPoly(cx, cy, it.n, it.r, it.rot || -90);
        s2.push(PL(pts, COL.VIS, 2.3, true));
      } else if (it.kind === 'circle') {
        s2.push(C(cx, cy, it.r, COL.VIS, 2.3));
        s2.push(L(cx - it.r - 10, cy, cx + it.r + 10, cy, COL.CEN, 0.9, '8,3,2,3'));
        s2.push(L(cx, cy - it.r - 10, cx, cy + it.r + 10, COL.CEN, 0.9, '8,3,2,3'));
      } else if (it.kind === 'irregular') {
        s2.push(PL([[cx - 58, cy + 36], [cx + 62, cy + 44], [cx + 38, cy - 42], [cx - 42, cy - 18]], COL.VIS, 2.3, true));
      } else if (it.kind === 'composite') {
        s2.push(RC(cx - 56, cy - 28, 72, 56, COL.VIS, 2.2));
        s2.push(PL(arcPts(cx + 16, cy, 28, -90, 90, 24), COL.VIS, 2.2, false));
        s2.push(C(cx - 20, cy, 12, COL.VIS, 1.8));
      }
      s2.push(T(cx, 326, it.sub, { anchor: 'middle', size: 9.8, fill: COL.DIM }));
    });
    return wrapModel({
      metrics: items.map(it => ({ label: it.short, value: it.sub })).concat([{ label: 'Standard', value: 'BIS SP-46' }]).slice(0, 4),
      calcLines: items.map(it => `${it.label}: ${it.sub}`),
      steps: [
        { phase: 'Step 1 • Layout', title: 'Setup 3 Labeled Plane Panels', instruction: 'Divide sheet into three balanced panels for each requested plane figure.', formula: '3 Plane Figures', tip: 'Maintain uniform scale across figures.', elements: s1 },
        { phase: 'Step 2 • Construction', title: 'Construct & Dimension All 3 Plane Figures', instruction: 'Draw each plane figure accurately with HB outlines and centerlines.', formula: 'Exact Geometry', tip: 'Label all dimensions clearly.', elements: s2 }
      ]
    });
  }

  PYQ_BUILDERS['SHEET_CH4_Q001'] = () => buildPlaneGalleryPYQ('REGULAR PLANE FIGURES (Summer 2026 • Q.3(a))', [
    { label: '(i) Regular Triangle', short: 'Triangle', kind: 'poly', n: 3, r: 85, rot: -90, sub: 'Equilateral (60° angles)' },
    { label: '(ii) Regular Quadrilateral', short: 'Square', kind: 'poly', n: 4, r: 78, rot: -45, sub: 'Square (90° angles)' },
    { label: '(iii) Regular Pentagon', short: 'Pentagon', kind: 'poly', n: 5, r: 62, rot: -90, sub: '5 Equal Sides (108°)' }
  ]);
  PYQ_BUILDERS['SHEET_CH4_Q004'] = () => buildPlaneGalleryPYQ('TYPES OF PLANES (Summer 2026 • Q.3(a) OR)', [
    { label: '(i) Irregular Plane', short: 'Irregular', kind: 'irregular', sub: 'Unequal sides & angles' },
    { label: '(ii) Regular Plane', short: 'Regular', kind: 'poly', n: 6, r: 54, rot: 0, sub: 'All sides & angles equal' },
    { label: '(iii) Composite Plane', short: 'Composite', kind: 'composite', sub: 'Rect + Semicircle − Hole' }
  ]);
  PYQ_BUILDERS['SHEET_CH4_Q007'] = () => buildPlaneGalleryPYQ('2D PLANES WITH DIMENSIONS (Winter 2025 • Q.3(b))', [
    { label: '(1) Circle (R = 2.5 cm)', short: 'Circle', kind: 'circle', r: 56, sub: 'R = 25 mm (Ø50 mm)' },
    { label: '(2) Regular Pentagon', short: 'Pentagon', kind: 'poly', n: 5, r: 58, rot: -90, sub: 'Side X = 30 mm' },
    { label: '(3) Regular Hexagon', short: 'Hexagon', kind: 'poly', n: 6, r: 54, rot: 0, sub: 'Side = 30 mm' }
  ]);

  // Plane ⊥ HP and inclined to VP (1-stage direct)
  function buildPlanePerpHPPYQ(cfg) {
    const tf = makeTransform(250, 235, 2.2);
    const rad = cfg.phi * D2R;
    const len = cfg.tvLen;
    const x2 = len * Math.cos(rad), y2 = -(cfg.yOff + len * Math.sin(rad));
    const y1 = -cfg.yOff;
    const s1 = [
      T(360, 24, cfg.title, { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
      L(tf.x(-60), tf.y(0), tf.x(120), tf.y(0), COL.VIS, 1.8),
      L(tf.x(0), tf.y(y1), tf.x(x2), tf.y(y2), COL.VIS, 2.6),
      PT(tf.x(0), tf.y(y1), COL.CEN, 3.2), PT(tf.x(x2), tf.y(y2), COL.CEN, 3.2),
      T(tf.x(x2) + 8, tf.y(y2), `TV (${len} mm at ${cfg.phi}° to XY)`, { size: 9.5, fill: COL.DIM }),
      DIM(tf.x(-22), tf.y(0), tf.x(-22), tf.y(y1), `${cfg.yOff}`)
    ];
    const fvPts = cfg.isTri
      ? [tf.pt(0, cfg.zOff), tf.pt(0, cfg.zOff + cfg.fvH), tf.pt(x2, cfg.zOff + cfg.fvH / 2)]
      : [tf.pt(0, cfg.zOff), tf.pt(x2, cfg.zOff), tf.pt(x2, cfg.zOff + cfg.fvH), tf.pt(0, cfg.zOff + cfg.fvH)];
    const s2 = [
      L(tf.x(0), tf.y(y1), tf.x(0), tf.y(cfg.zOff + cfg.fvH), COL.CON, 1.0, '3,3', { isConst: true }),
      L(tf.x(x2), tf.y(y2), tf.x(x2), tf.y(cfg.zOff + cfg.fvH), COL.CON, 1.0, '3,3', { isConst: true }),
      PL(fvPts, COL.VIS, 2.5, true),
      DIM(tf.x(0), tf.y(cfg.zOff + cfg.fvH + 14), tf.x(x2), tf.y(cfg.zOff + cfg.fvH + 14), `${r2(x2)} mm`),
      DIM(tf.x(-22), tf.y(cfg.zOff), tf.x(-22), tf.y(cfg.zOff + cfg.fvH), `${cfg.fvH} mm`)
    ];
    return wrapModel({
      metrics: [
        { label: 'Shape', value: cfg.shapeLabel },
        { label: 'Inclination to VP', value: `${cfg.phi}° (⊥ HP)` },
        { label: 'Apparent Width', value: `${r2(x2)} mm` },
        { label: 'Height', value: `${cfg.fvH} mm` }
      ],
      calcLines: [`Surface ⊥ HP & inclined ${cfg.phi}° to VP → TV is true length ${len} mm line`, `Apparent FV width = ${len} cos ${cfg.phi}° = ${r2(x2)} mm`],
      steps: [
        { phase: 'Step 1 • Top View Edge', title: `Draw Top View Line (${len} mm at ${cfg.phi}° to XY)`, instruction: `Draw XY and plot Top View straight line inclined at ${cfg.phi}° to XY starting ${cfg.yOff} mm below XY.`, formula: `TV = ${len} mm @ ${cfg.phi}°`, tip: 'Surface perpendicular to HP projects as a line in TV.', elements: s1 },
        { phase: 'Step 2 • Front View', title: 'Project Upward to Complete Foreshortened Front View', instruction: `Project endpoints vertically above XY to construct the ${cfg.shapeLabel} Front View of apparent width ${r2(x2)} mm.`, formula: `Width = ${r2(x2)} mm`, tip: 'Darken final FV and TV in HB.', elements: s2 }
      ]
    });
  }

  PYQ_BUILDERS['SHEET_CH4_Q002'] = () => buildPlanePerpHPPYQ({
    title: 'SQUARE LAMINA 40 mm (⊥ HP, 30° to VP) • Summer 2026 Q.3(b)',
    shapeLabel: 'Square 40×40', tvLen: 40, fvH: 40, phi: 30, yOff: 25, zOff: 35, isTri: false
  });
  PYQ_BUILDERS['SHEET_CH4_Q005'] = () => buildPlanePerpHPPYQ({
    title: 'TRIANGULAR PLATE 40×50 mm (⊥ HP, 30° to VP) • Summer 2026 Q.3(b) OR',
    shapeLabel: 'Triangle 40×50', tvLen: 50, fvH: 40, phi: 30, yOff: 20, zOff: 15, isTri: true
  });

  // Universal 2-Stage & 3-Stage Orthographic Plane Projection Builder!
  function buildPlaneStagesPYQ(cfg) {
    // ptsLocal: array of [u, v] where u >= 0 is distance from resting edge/corner along tilt axis, v is perpendicular coordinate
    const { title, ptsLocal, labels, theta, beta, isThreeStage, onVP, zElev, isClosedCurve, calcLines, metrics } = cfg;
    const uMax = Math.max(...ptsLocal.map(p => p[0]));
    const vMin = Math.min(...ptsLocal.map(p => p[1])), vMax = Math.max(...ptsLocal.map(p => p[1]));
    const vSpan = vMax - vMin;
    const sc = isThreeStage ? Math.min(2.1, 130 / Math.max(45, uMax), 120 / Math.max(40, vSpan)) : Math.min(2.5, 160 / Math.max(45, uMax), 140 / Math.max(40, vSpan));
    const tf = makeTransform(72, 215, sc);
    const gap = isThreeStage ? (uMax + 26) : (uMax + 42);
    const z0 = zElev || 0;
    const radT = theta * D2R;

    // Stage 1: True shape in TV (below XY, y = -(20 + (v - vMin))), Edge view in FV (above XY at z = z0)
    // If onVP: swap roles — True shape in FV (above XY), Edge view in TV (on XY)
    const st1BaseX = 12;
    const st2BaseX = st1BaseX + gap;
    const st3BaseX = st2BaseX + gap * 1.05;

    const toXY = (u, v, xOff, ySign) => [xOff + u, ySign * (18 + (v - vMin))];
    const s1 = [
      T(360, 22, title, { anchor: 'middle', size: 11, fill: '#1e3a8a' }),
      L(tf.x(-10), tf.y(0), tf.x((isThreeStage ? st3BaseX + uMax + 22 : st2BaseX + uMax + 22)), tf.y(0), COL.VIS, 1.8),
      T(tf.x(-14), tf.y(0) + 4, 'X', { anchor: 'end', size: 10 }),
      T(tf.x((isThreeStage ? st3BaseX + uMax + 26 : st2BaseX + uMax + 26)), tf.y(0) + 4, 'Y', { size: 10 })
    ];

    const st1Shape = ptsLocal.map(([u, v]) => onVP ? tf.pt(st1BaseX + u, 16 + (v - vMin)) : tf.pt(st1BaseX + u, -(18 + (v - vMin))));
    const st1Edge1 = onVP ? tf.pt(st1BaseX, 0) : tf.pt(st1BaseX, z0);
    const st1Edge2 = onVP ? tf.pt(st1BaseX + uMax, 0) : tf.pt(st1BaseX + uMax, z0);
    s1.push(PL(st1Shape, COL.VIS, 2.2, true));
    s1.push(L(st1Edge1[0], st1Edge1[1], st1Edge2[0], st1Edge2[1], COL.VIS, 2.6));
    s1.push(T(tf.x(st1BaseX + uMax / 2), tf.y(onVP ? -14 : 12 + z0), 'Stage 1', { anchor: 'middle', size: 9.5, fill: COL.DIM }));

    // Stage 2: Tilt edge view by theta
    const st2EdgePts = ptsLocal.map(([u]) => [st2BaseX + u * Math.cos(radT), onVP ? -(u * Math.sin(radT)) : (z0 + u * Math.sin(radT))]);
    const st2Apparent = ptsLocal.map(([u, v]) => onVP
      ? [st2BaseX + u * Math.cos(radT), 16 + (v - vMin)]
      : [st2BaseX + u * Math.cos(radT), -(18 + (v - vMin))]);

    const s2 = [
      L(tf.x(st2BaseX), tf.y(onVP ? 0 : z0), tf.x(st2BaseX + uMax * Math.cos(radT)), tf.y(onVP ? -uMax * Math.sin(radT) : z0 + uMax * Math.sin(radT)), COL.VIS, 2.6),
      PL(st2Apparent.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.3, true),
      T(tf.x(st2BaseX + uMax * Math.cos(radT) * 0.55), tf.y(onVP ? -uMax * Math.sin(radT) - 10 : z0 + uMax * Math.sin(radT) + 10), `θ = ${r2(theta)}°`, { anchor: 'middle', size: 9.5, fill: COL.CEN })
    ];
    // Add projection rays for key vertices
    const stepIdx = ptsLocal.length > 8 ? 3 : 1;
    for (let i = 0; i < ptsLocal.length; i += stepIdx) {
      s2.push(L(tf.x(st2EdgePts[i][0]), tf.y(st2EdgePts[i][1]), tf.x(st2Apparent[i][0]), tf.y(st2Apparent[i][1]), COL.CON, 0.85, '3,3', { isConst: true }));
    }

    const steps = [
      { phase: 'Step 1 • Simple Position', title: `Draw Stage 1 True Shape & Edge View (${onVP ? 'on VP' : 'on HP'})`, instruction: `Place plane parallel to ${onVP ? 'V.P.' : 'H.P.'} to draw its True Shape and project its straight-line Edge View.`, formula: `True span = ${r2(uMax)} mm`, tip: 'Keep resting edge/corner on the left.', elements: s1 },
      { phase: 'Step 2 • Surface Inclination', title: `Tilt Stage 1 Edge View at θ = ${r2(theta)}°`, instruction: `Tilt edge view at ${r2(theta)}° to ${onVP ? 'V.P.' : 'H.P.'} and project orthogonally to obtain Stage 2 foreshortened view.`, formula: `θ = ${r2(theta)}°`, tip: 'Foreshortened span = True × cos θ.', elements: s2 }
    ];

    if (isThreeStage) {
      // Stage 3: Rotate Stage 2 Top View by beta (deg) and project upward to Stage 2 FV heights!
      const radB = (beta || 30) * D2R;
      const cx2 = st2BaseX + (uMax * Math.cos(radT)) / 2;
      const cy2 = -(18 + vSpan / 2);
      const cx3 = st3BaseX + (uMax * Math.cos(radT)) / 2;
      const cy3 = cy2 - 8;
      const st3TV = st2Apparent.map(([x, y]) => {
        const dx = x - cx2, dy = y - cy2;
        return [cx3 + dx * Math.cos(radB) - dy * Math.sin(radB), cy3 + dx * Math.sin(radB) + dy * Math.cos(radB)];
      });
      const st3FV = st3TV.map(([x], i) => [x, st2EdgePts[i][1]]);
      const s3 = [
        PL(st3TV.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.4, true),
        PL(st3FV.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.5, true),
        T(tf.x(cx3), tf.y(z0 + uMax * Math.sin(radT) + 12), `Final FV (β = ${r2(beta)}°)`, { anchor: 'middle', size: 9.5, fill: '#1e3a8a' })
      ];
      for (let i = 0; i < ptsLocal.length; i += stepIdx) {
        s3.push(L(tf.x(st3TV[i][0]), tf.y(st3TV[i][1]), tf.x(st3FV[i][0]), tf.y(st3FV[i][1]), COL.CON, 0.8, '3,3', { isConst: true }));
        s3.push(L(tf.x(st2EdgePts[i][0]), tf.y(st2EdgePts[i][1]), tf.x(st3FV[i][0]), tf.y(st3FV[i][1]), COL.LOC, 0.8, '3,3', { isConst: true }));
      }
      steps.push({
        phase: 'Step 3 • Final Projections', title: `Reproduce Stage 2 TV at ${r2(beta)}° to VP & Project Final FV`,
        instruction: `Redraw Stage 2 Top View inclined at ${r2(beta)}° to XY and intersect vertical projectors with Stage 2 FV horizontals.`,
        formula: `β = ${r2(beta)}° to VP`, tip: 'Darken Final FV and Final TV in HB.', elements: s3
      });
    }

    return wrapModel({ metrics, calcLines, steps });
  }

  function circleLocal(D) {
    const r = D / 2, pts = [];
    for (let i = 0; i < 12; i++) {
      const a = (180 - i * 30) * D2R;
      pts.push([r + r * Math.cos(a), r * Math.sin(a)]);
    }
    return pts;
  }
  function pentCornerLocal(s) {
    const R = s / (2 * Math.sin(Math.PI / 5));
    const pts = [];
    for (let i = 0; i < 5; i++) {
      const a = (180 - i * 72) * D2R;
      pts.push([R + R * Math.cos(a), R * Math.sin(a)]);
    }
    return pts;
  }
  function hexEdgeLocal(s) {
    const h = s * Math.sqrt(3) / 2;
    return [[0, -s / 2], [0, s / 2], [h, s], [2 * h, s / 2], [2 * h, -s / 2], [h, -s]];
  }
  function rhombusLocal(ac, bd) {
    return [[0, 0], [ac / 2, bd / 2], [ac, 0], [ac / 2, -bd / 2]];
  }
  function squareCornerLocal(s) {
    const d = s * Math.SQRT2;
    return [[0, 0], [d / 2, d / 2], [d, 0], [d / 2, -d / 2]];
  }
  function semiCircleLocal(D) {
    const r = D / 2, pts = [[0, -r]];
    for (let i = 0; i <= 6; i++) {
      const a = (-90 + i * 30) * D2R;
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return pts;
  }

  PYQ_BUILDERS['SHEET_CH4_Q003'] = () => buildPlaneStagesPYQ({
    title: 'PENTAGON 30 mm (Corner HP, θ=50°, Opp. Edge 30° VP) • Summer 2026 Q.3(c)',
    ptsLocal: pentCornerLocal(30), theta: 50, beta: 60, isThreeStage: true,
    metrics: [{ label: 'Side', value: '30 mm' }, { label: 'θ to HP', value: '50°' }, { label: 'Opp. Edge', value: '30° to VP' }, { label: 'Stages', value: '3-Stage' }],
    calcLines: ['Pentagon side = 30 mm, resting on corner A in HP', 'Surface inclined 50° to HP; opposite side CD ∥ HP & 30° to VP']
  });
  PYQ_BUILDERS['SHEET_CH4_Q006'] = () => buildPlaneStagesPYQ({
    title: 'CIRCULAR LAMINA Ø50 (θ=45° HP, TV Diam 50° VP) • Summer 2026 Q.3(c) OR',
    ptsLocal: circleLocal(50), theta: 45, beta: 50, isThreeStage: true,
    metrics: [{ label: 'Diameter', value: '50 mm' }, { label: 'θ to HP', value: '45°' }, { label: 'TV of PQ', value: '50° to VP' }, { label: 'Minor Axis', value: '35.36 mm' }],
    calcLines: ['Ø50 mm circle; Stage 2 minor axis = 50 cos 45° = 35.36 mm', 'Stage 3 TV diameter PQ inclined 50° to XY']
  });
  PYQ_BUILDERS['SHEET_CH4_Q008'] = () => buildPlaneStagesPYQ({
    title: 'RHOMBUS 110×70 → SQUARE PLAN (θ=50.48°, AC 20° VP) • Winter 2025 Q.3(c)',
    ptsLocal: rhombusLocal(55, 35), theta: Math.acos(70 / 110) * R2D, beta: 20, isThreeStage: true,
    metrics: [{ label: 'AC / BD', value: '110 / 70 (1:2)' }, { label: 'Plan Shape', value: 'Square 70×70' }, { label: 'θ to HP', value: '50.48°' }, { label: 'Plan AC', value: '20° to VP' }],
    calcLines: ['Scale 1:2 (55 mm × 35 mm)', 'cos θ = 70 / 110 = 0.6364 → θ = 50.48°']
  });
  PYQ_BUILDERS['SHEET_CH4_Q009'] = () => buildPlaneStagesPYQ({
    title: 'CIRCULAR PLATE Ø50 (θ=45° to HP, ⊥ VP) • Winter 2025 Q.3(b) OR',
    ptsLocal: circleLocal(50), theta: 45, isThreeStage: false,
    metrics: [{ label: 'Diameter', value: '50 mm' }, { label: 'θ to HP', value: '45°' }, { label: 'TV Ellipse', value: '50 × 35.36 mm' }, { label: 'Stages', value: '2-Stage' }],
    calcLines: ['Ø50 mm circle resting on HP; inclined 45° to HP & ⊥ VP', 'TV minor axis = 50 cos 45° = 35.36 mm']
  });
  PYQ_BUILDERS['SHEET_CH4_Q010'] = () => buildPlaneStagesPYQ({
    title: 'SQUARE PLATE PQRS 35 mm (PR 30° HP, QS 60° VP) • Winter 2025 Q.3(c) OR',
    ptsLocal: squareCornerLocal(35), theta: 30, beta: 30, isThreeStage: true,
    metrics: [{ label: 'Side', value: '35 mm' }, { label: 'PR to HP', value: '30°' }, { label: 'QS to VP', value: '60° (∥ HP)' }, { label: 'Diagonal', value: '49.50 mm' }],
    calcLines: ['Square PQRS side 35 mm → diagonal = 49.50 mm', 'PR at 30° to HP; QS ∥ HP & 60° to VP (so PR at 30° to XY in TV)']
  });
  PYQ_BUILDERS['SHEET_CH4_Q011'] = () => buildPlaneStagesPYQ({
    title: 'TRIANGLE 75-60-45 mm (Longest Side HP, θ=45°) • Summer 2025 Q.3(b)',
    ptsLocal: [[0, -37.5], [0, 37.5], [36, 10.5]], theta: 45, isThreeStage: false,
    metrics: [{ label: 'Sides', value: '75, 60, 45 mm' }, { label: 'Altitude', value: '36 mm (Right Δ)' }, { label: 'θ to HP', value: '45°' }, { label: 'TV Altitude', value: '25.46 mm' }],
    calcLines: ['45² + 60² = 75² → Right triangle with altitude to AB = 36 mm', 'Apparent TV altitude = 36 cos 45° = 25.46 mm']
  });
  PYQ_BUILDERS['SHEET_CH4_Q012'] = () => buildPlaneStagesPYQ({
    title: 'PENTAGONAL PLATE 25 mm (Corner HP, θ=45°, Opp. Edge 30° VP) • Summer 2025 Q.3(c)',
    ptsLocal: pentCornerLocal(25), theta: 45, beta: 60, isThreeStage: true,
    metrics: [{ label: 'Side', value: '25 mm' }, { label: 'θ to HP', value: '45°' }, { label: 'Opp. Edge', value: '30° to VP' }, { label: 'Stages', value: '3-Stage' }],
    calcLines: ['Pentagon side = 25 mm resting on corner in HP', 'Surface inclined 45° to HP; opposite edge at 30° to VP']
  });
  PYQ_BUILDERS['SHEET_CH4_Q013'] = () => buildPlaneStagesPYQ({
    title: 'HEXAGONAL PLANE 30 mm (Edge on VP, 45° to VP) • Summer 2025 Q.3(b) OR',
    ptsLocal: hexEdgeLocal(30), theta: 45, isThreeStage: false, onVP: true,
    metrics: [{ label: 'Side', value: '30 mm' }, { label: 'Resting On', value: 'Edge in V.P.' }, { label: 'φ to VP', value: '45°' }, { label: 'FV Width', value: '36.74 mm' }],
    calcLines: ['True width across flats = 30√3 = 51.96 mm', 'Foreshortened FV width = 51.96 cos 45° = 36.74 mm']
  });
  PYQ_BUILDERS['SHEET_CH4_Q014'] = () => buildPlaneStagesPYQ({
    title: 'CIRCULAR PLANE Ø50 → ELLIPSE 30 mm (θ=53.13°, β=30°) • Summer 2025 Q.3(c) OR',
    ptsLocal: circleLocal(50), theta: Math.acos(30 / 50) * R2D, beta: 30, isThreeStage: true,
    metrics: [{ label: 'Diameter', value: '50 mm' }, { label: 'Minor Axis', value: '30 mm' }, { label: 'θ to HP', value: '53.13°' }, { label: 'Plan Diam', value: '30° to VP' }],
    calcLines: ['cos θ = 30 / 50 = 0.6 → θ = 53.13° to HP', 'Center 40 mm in front of VP; Plan diameter at 30° to XY']
  });
  PYQ_BUILDERS['SHEET_CH4_Q015'] = () => buildPlaneStagesPYQ({
    title: '30°-60° SET SQUARE (50 mm Shortest Side, Isosceles TV) • Winter 2024 Q.2(a)',
    ptsLocal: [[0, -25], [0, 25], [50 * Math.sqrt(3), -25]], theta: Math.acos(50 / (50 * Math.sqrt(3))) * R2D, isThreeStage: false,
    metrics: [{ label: 'Shortest Side', value: '50 mm (in HP)' }, { label: 'Other Leg', value: '86.60 mm' }, { label: 'TV Shape', value: '50×50 Isosceles' }, { label: 'θ to HP', value: '54.74°' }],
    calcLines: ['30°-60° set square legs: 50 mm and 50√3 = 86.60 mm', 'For isosceles TV: cos θ = 50 / 86.60 → θ = 54.74°']
  });
  PYQ_BUILDERS['SHEET_CH4_Q016'] = () => buildPlaneStagesPYQ({
    title: 'ISOSCELES TRIANGLE 40×60 (Base HP, θ=45°, Base 50° VP) • Winter 2024 Q.3(c)',
    ptsLocal: [[0, -20], [0, 20], [60, 0]], theta: 45, beta: 40, isThreeStage: true,
    metrics: [{ label: 'Base / Alt', value: '40 / 60 mm' }, { label: 'θ to HP', value: '45°' }, { label: 'Base AB', value: '50° to VP' }, { label: 'Stage 2 Alt', value: '42.43 mm' }],
    calcLines: ['Isosceles triangle base AB = 40 mm, altitude = 60 mm', 'Stage 2 TV altitude = 60 cos 45° = 42.43 mm; Base AB at 50° to VP']
  });
  PYQ_BUILDERS['SHEET_CH4_Q017'] = () => buildPlaneStagesPYQ({
    title: 'RECTANGULAR PLATE 25×40 → SQUARE PLAN (θ=51.32°) • Winter 2024 Q.4(b)',
    ptsLocal: [[0, -12.5], [0, 12.5], [40, 12.5], [40, -12.5]], theta: Math.acos(25 / 40) * R2D, zElev: 15, isThreeStage: false,
    metrics: [{ label: 'Plate Size', value: '25 × 40 mm' }, { label: 'Height', value: '15 mm above HP' }, { label: 'Plan Shape', value: '25×25 Square' }, { label: 'θ to HP', value: '51.32°' }],
    calcLines: ['Shorter edge 25 mm is ∥ HP & 15 mm above HP', 'cos θ = 25 / 40 = 0.625 → θ = 51.32° to HP']
  });
  PYQ_BUILDERS['SHEET_CH4_Q018'] = () => buildPlaneStagesPYQ({
    title: 'RHOMBUS 110×70 → SQUARE PLAN (2-Stage, θ=50.48°) • Winter 2024 Q.4(b) OR',
    ptsLocal: rhombusLocal(55, 35), theta: Math.acos(70 / 110) * R2D, isThreeStage: false,
    metrics: [{ label: 'Diagonals', value: '110 × 70 mm' }, { label: 'Plan Shape', value: 'Square 70×70' }, { label: 'θ to HP', value: '50.48°' }, { label: 'Stages', value: '2-Stage' }],
    calcLines: ['Rhombus AC = 110 mm, BD = 70 mm (drawn 1:2)', 'cos θ = 70 / 110 = 0.6364 → θ = 50.48° to HP']
  });
  PYQ_BUILDERS['SHEET_CH4_Q019'] = () => buildPlaneStagesPYQ({
    title: 'SEMI-CIRCULAR PLATE Ø60 (Diameter HP, θ=30°) • Winter 2024 Q.5(a)',
    ptsLocal: semiCircleLocal(60), theta: 30, isThreeStage: false,
    metrics: [{ label: 'Diameter', value: '60 mm (in HP)' }, { label: 'Radius', value: '30 mm' }, { label: 'θ to HP', value: '30°' }, { label: 'TV Depth', value: '25.98 mm' }],
    calcLines: ['Semi-circle radius R = 30 mm resting on straight diameter', 'Foreshortened TV semi-minor = 30 cos 30° = 25.98 mm']
  });

  // ===========================================================================
  // CHAPTER 5 — PROJECTION & SECTION OF SOLIDS (14 Interactive Sheets)
  // ===========================================================================
  // Simple upright solid (Prism / Pyramid)
  PYQ_BUILDERS['SHEET_CH5_Q002'] = () => {
    const tf = makeTransform(320, 225, 2.05);
    const s = 40, h = 70;
    const a60 = 60 * D2R;
    // Nearest corner 1 at (0, -20)
    const p1 = [0, -20];
    const p2 = [p1[0] + s * Math.cos(a60), p1[1] - s * Math.sin(a60)];
    const p4 = [p1[0] - s * Math.sin(a60), p1[1] - s * Math.cos(a60)];
    const p3 = [p2[0] + p4[0] - p1[0], p2[1] + p4[1] - p1[1]];
    const sq = [p1, p2, p3, p4];
    const xs = sq.map(p => p[0]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    return wrapModel({
      metrics: [{ label: 'Solid', value: 'Square Prism' }, { label: 'Base × Height', value: '40 × 70 mm' }, { label: 'Face to VP', value: '60°' }, { label: 'Nearest Edge', value: '20 mm from VP' }],
      calcLines: ['Base = 40 mm square, Height = 70 mm', 'Nearest vertical edge 1 is 20 mm in front of VP (hidden in FV)'],
      steps: [
        { phase: 'Step 1 • Top View Square', title: 'Draw 40 mm Square TV (60° to XY, 20 mm from XY)', instruction: 'Plot nearest corner 1 at 20 mm below XY and draw 40 mm square with edge 1–2 at 60° to XY.', formula: 'Face 1-2 @ 60° to XY', tip: 'Label corners 1, 2, 3, 4 cleanly.', elements: [
          T(360, 22, 'SQUARE PRISM 40×70 mm (Face 60° to VP) • Summer 2026 Q.4(b)', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
          L(tf.x(-75), tf.y(0), tf.x(75), tf.y(0), COL.VIS, 1.8),
          PL(sq.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.4, true),
          DIM(tf.x(38), tf.y(0), tf.x(38), tf.y(-20), '20')
        ]},
        { phase: 'Step 2 • Front View Prism', title: 'Project Vertical Edges to Height 70 mm', instruction: 'Project all 4 corners upward to 70 mm height; draw rear edge 1\' as dashed hidden line.', formula: 'Height = 70 mm', tip: 'Edge 3\' (frontmost) is visible HB; edge 1\' (rearmost) is dashed.', elements: [
          ...sq.map(p => L(tf.x(p[0]), tf.y(p[1]), tf.x(p[0]), tf.y(h), COL.CON, 0.85, '3,3', { isConst: true })),
          RC(tf.x(minX), tf.y(h), tf.len(maxX - minX), tf.len(h), COL.VIS, 2.4),
          L(tf.x(p3[0]), tf.y(0), tf.x(p3[0]), tf.y(h), COL.VIS, 2.2),
          L(tf.x(p1[0]), tf.y(0), tf.x(p1[0]), tf.y(h), COL.HID, 1.6, '5,3'),
          DIM(tf.x(maxX + 14), tf.y(0), tf.x(maxX + 14), tf.y(h), '70 mm')
        ]}
      ]
    });
  };

  PYQ_BUILDERS['SHEET_CH5_Q005'] = () => {
    const tf = makeTransform(360, 225, 2.2);
    const s = 30, h = 60, ap = s * Math.sqrt(3) / 2;
    const cy = -(10 + ap);
    const hex = regPoly(0, cy, 6, s, 0);
    const xs = hex.map(p => p[0]);
    return wrapModel({
      metrics: [{ label: 'Solid', value: 'Hexagonal Pyramid' }, { label: 'Base × Height', value: '30 × 60 mm' }, { label: 'Base Edge', value: '∥ & 10 mm from VP' }, { label: 'Slant Edges', value: '6 to Apex O' }],
      calcLines: ['Base side = 30 mm (top edge 10 mm below XY)', 'Axis height = 60 mm above XY'],
      steps: [
        { phase: 'Step 1 • Top View Hexagon', title: 'Draw 30 mm Hexagon TV (Top Edge 10 mm Below XY)', instruction: 'Draw regular hexagon with top edge parallel to and 10 mm below XY; join all 6 corners to center o.', formula: 'Side = 30 mm', tip: 'Join all diagonals through apex o.', elements: [
          T(360, 22, 'HEXAGONAL PYRAMID 30×60 mm (Edge ∥ & 10 mm VP) • Summer 2026 Q.4(b) OR', { anchor: 'middle', size: 11, fill: '#1e3a8a' }),
          L(tf.x(-75), tf.y(0), tf.x(75), tf.y(0), COL.VIS, 1.8),
          PL(hex.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.3, true),
          ...hex.map(p => L(tf.x(0), tf.y(cy), tf.x(p[0]), tf.y(p[1]), COL.VIS, 1.5)),
          DIM(tf.x(42), tf.y(0), tf.x(42), tf.y(-10), '10')
        ]},
        { phase: 'Step 2 • Front View Pyramid', title: 'Project Base Corners & Apex (Height 60 mm)', instruction: 'Project corners to XY, mark apex o\' at 60 mm above XY, and join all slant edges.', formula: 'Axis = 60 mm', tip: 'Draw centerline axis o\'–o1\'.', elements: [
          L(tf.x(0), tf.y(cy), tf.x(0), tf.y(h + 8), COL.CEN, 1.0, '8,3,2,3'),
          L(tf.x(Math.min(...xs)), tf.y(0), tf.x(Math.max(...xs)), tf.y(0), COL.VIS, 2.4),
          ...hex.map(p => L(tf.x(p[0]), tf.y(0), tf.x(0), tf.y(h), COL.VIS, 2.1)),
          DIM(tf.x(42), tf.y(0), tf.x(42), tf.y(h), '60 mm')
        ]}
      ]
    });
  };

  // Universal 2-Stage & 3-Stage Inclined Solid Builder (Cones, Pyramids, Cylinders)
  function buildSolidInclinedPYQ(cfg) {
    const { title, kind, baseSize, height, isThreeStage, stage3Angle, apexNearVP, onVP, metrics, calcLines } = cfg;
    const sc = isThreeStage ? 1.55 : 2.1;
    const tf = makeTransform(68, 225, sc);
    const R = kind === 'cone' || kind === 'cylinder' ? baseSize / 2 : baseSize * 0.85;
    const gap = isThreeStage ? (Math.max(baseSize, height) + 52) : (Math.max(baseSize, height) + 75);
    const x1 = 42, x2 = x1 + gap, x3 = x2 + gap * 1.05;

    // Stage 1: Upright solid on HP (or on VP for cylinder Q.3(b) OR)
    const s1 = [
      T(360, 22, title, { anchor: 'middle', size: 11, fill: '#1e3a8a' }),
      L(tf.x(-12), tf.y(0), tf.x(isThreeStage ? x3 + height + 24 : x2 + height + 30), tf.y(0), COL.VIS, 1.8)
    ];
    const basePts = (kind === 'cone' || kind === 'cylinder')
      ? Array.from({ length: 12 }, (_, i) => [R * Math.cos(i * 30 * D2R), R * Math.sin(i * 30 * D2R)])
      : (kind === 'hex_pyr' ? regPoly(0, 0, 6, baseSize, 0) : [[-baseSize / 2, -baseSize / 2], [baseSize / 2, -baseSize / 2], [baseSize / 2, baseSize / 2], [-baseSize / 2, baseSize / 2]]);

    const cy1 = onVP ? (R + 18) : -(R + 18);
    s1.push(PL(basePts.map(p => tf.pt(x1 + p[0], cy1 + p[1])), COL.VIS, 2.2, true));
    if (kind === 'cone' || kind === 'hex_pyr' || kind === 'sq_pyr') {
      if (kind !== 'cone') basePts.forEach(p => s1.push(L(tf.x(x1), tf.y(cy1), tf.x(x1 + p[0]), tf.y(cy1 + p[1]), COL.VIS, 1.3)));
      const bMin = Math.min(...basePts.map(p => p[0])), bMax = Math.max(...basePts.map(p => p[0]));
      s1.push(PL([tf.pt(x1 + bMin, 0), tf.pt(x1 + bMax, 0), tf.pt(x1, height)], COL.VIS, 2.4, true));
      s1.push(L(tf.x(x1), tf.y(0), tf.x(x1), tf.y(height + 6), COL.CEN, 1.0, '8,3,2,3'));
    } else {
      // Cylinder on VP: circle in FV, rect in TV
      s1.push(RC(tf.x(x1 - R), tf.y(0), tf.len(2 * R), tf.len(height), COL.VIS, 2.3));
      s1.push(L(tf.x(x1), tf.y(4), tf.x(x1), tf.y(-height - 6), COL.CEN, 1.0, '8,3,2,3'));
    }

    // Stage 2: Tilt solid in FV (or TV for cylinder on VP)
    const tiltDeg = kind === 'cylinder' ? 45 : (Math.atan2(R, height) * R2D);
    const tiltRad = (kind === 'cylinder' ? 45 : (90 - tiltDeg)) * D2R; // base angle with XY
    // Pivot right-most base point at (x2, 0) for cone/pyramid, or left base point for cylinder
    const rot2D = (px, py, ang) => [px * Math.cos(ang) - py * Math.sin(ang), px * Math.sin(ang) + py * Math.cos(ang)];
    const s2 = [];
    let st2TVBase = [], st2TVApex = [0, 0], st2FVBase = [], st2FVApex = [0, 0];

    if (kind === 'cylinder') {
      // Cylinder axis inclined 45° to VP in TV (below XY)
      const a45 = -45 * D2R;
      const bEnd1 = basePts.map(p => {
        const [rx, ry] = rot2D(p[0] + R, 0, a45);
        return [x2 + rx, ry];
      });
      const bEnd2 = basePts.map(p => {
        const [rx, ry] = rot2D(p[0] + R, -height, a45);
        return [x2 + rx, ry];
      });
      const rectPts = [rot2D(0, 0, a45), rot2D(2 * R, 0, a45), rot2D(2 * R, -height, a45), rot2D(0, -height, a45)].map(p => tf.pt(x2 + p[0], p[1]));
      s2.push(PL(rectPts, COL.VIS, 2.4, true));
      const fv1 = bEnd1.map((p, i) => tf.pt(p[0], cy1 + basePts[i][1]));
      const fv2 = bEnd2.map((p, i) => tf.pt(p[0], cy1 + basePts[i][1]));
      s2.push(PL(fv1, COL.VIS, 2.1, true));
      s2.push(PL(fv2, COL.VIS, 2.4, true));
      s2.push(L(fv1[3][0], fv1[3][1], fv2[3][0], fv2[3][1], COL.VIS, 2.3));
      s2.push(L(fv1[9][0], fv1[9][1], fv2[9][0], fv2[9][1], COL.VIS, 2.3));
    } else {
      // Cone / Pyramid lying on generator / slant edge / triangular face on XY
      const bRight = Math.max(...basePts.map(p => p[0]));
      const phiRot = -(Math.PI / 2 - Math.atan2(bRight, height)); // rotate CW so right generator lies on XY
      st2FVBase = basePts.map(p => {
        const [rx, ry] = rot2D(p[0] - bRight, 0, phiRot);
        return [x2 + rx + Math.hypot(bRight, height) * 0.55, Math.max(0, ry)];
      });
      const [ax, ay] = rot2D(-bRight, height, phiRot);
      st2FVApex = [x2 + ax + Math.hypot(bRight, height) * 0.55, Math.max(0, ay)];
      st2TVBase = basePts.map((p, i) => [st2FVBase[i][0], cy1 + p[1]]);
      st2TVApex = [st2FVApex[0], cy1];

      // Draw Stage 2 FV
      const fxs = st2FVBase.map(p => p[0]), fys = st2FVBase.map(p => p[1]);
      const idxMin = fxs.indexOf(Math.min(...fxs)), idxMax = fxs.indexOf(Math.max(...fxs));
      s2.push(L(tf.x(st2FVBase[idxMin][0]), tf.y(st2FVBase[idxMin][1]), tf.x(st2FVBase[idxMax][0]), tf.y(st2FVBase[idxMax][1]), COL.VIS, 2.4));
      s2.push(L(tf.x(st2FVBase[idxMin][0]), tf.y(st2FVBase[idxMin][1]), tf.x(st2FVApex[0]), tf.y(st2FVApex[1]), COL.VIS, 2.4));
      s2.push(L(tf.x(st2FVBase[idxMax][0]), tf.y(st2FVBase[idxMax][1]), tf.x(st2FVApex[0]), tf.y(st2FVApex[1]), COL.VIS, 2.4));
      // Draw Stage 2 TV
      s2.push(PL(st2TVBase.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.2, true));
      const tvYs = st2TVBase.map(p => p[1]);
      const iTop = tvYs.indexOf(Math.max(...tvYs)), iBot = tvYs.indexOf(Math.min(...tvYs));
      s2.push(L(tf.x(st2TVBase[iTop][0]), tf.y(st2TVBase[iTop][1]), tf.x(st2TVApex[0]), tf.y(st2TVApex[1]), COL.VIS, 2.4));
      s2.push(L(tf.x(st2TVBase[iBot][0]), tf.y(st2TVBase[iBot][1]), tf.x(st2TVApex[0]), tf.y(st2TVApex[1]), COL.VIS, 2.4));
      s2.push(PT(tf.x(st2TVApex[0]), tf.y(st2TVApex[1]), COL.CEN, 3.2));
    }

    const steps = [
      { phase: 'Step 1 • Simple Position', title: `Draw Stage 1 Upright Projections (${onVP ? 'Axis ⊥ VP' : 'Base on HP'})`, instruction: 'Draw true shape of base and upright elevation showing full axis height.', formula: `Base=${baseSize}, H=${height} mm`, tip: 'Divide circular bases into 12 equal generators.', elements: s1 },
      { phase: 'Step 2 • Inclination Stage', title: 'Tilt Solid to Required Resting Position & Project', instruction: 'Tilt Stage 1 view to the required generator/face/axis angle and project orthogonally.', formula: 'Orthographic projection', tip: 'Darken visible outer contour in HB.', elements: s2 }
    ];

    if (isThreeStage && kind !== 'cylinder') {
      const ang = (apexNearVP ? (stage3Angle || 45) : -(stage3Angle || 45)) * D2R;
      const cx2 = (st2TVApex[0] + st2TVBase[0][0]) / 2;
      const dxShift = x3 + 22 - cx2;
      const rotTV = (p) => {
        const [rx, ry] = rot2D(p[0] - cx2, p[1] - cy1, ang);
        return [cx2 + dxShift + rx, cy1 - 8 + ry];
      };
      const st3TVBase = st2TVBase.map(rotTV);
      const st3TVApex = rotTV(st2TVApex);
      const st3FVBase = st3TVBase.map((p, i) => [p[0], st2FVBase[i][1]]);
      const st3FVApex = [st3TVApex[0], st2FVApex[1]];

      const s3 = [
        PL(st3TVBase.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.2, true),
        PL(st3FVBase.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.3, true),
        PT(tf.x(st3TVApex[0]), tf.y(st3TVApex[1]), COL.CEN, 3.4),
        PT(tf.x(st3FVApex[0]), tf.y(st3FVApex[1]), COL.CEN, 3.4)
      ];
      // Connect extreme tangents to apex in both Stage 3 TV & FV
      [0, 3, 6, 9].filter(k => k < st3TVBase.length).forEach(k => {
        s3.push(L(tf.x(st3TVBase[k][0]), tf.y(st3TVBase[k][1]), tf.x(st3TVApex[0]), tf.y(st3TVApex[1]), COL.VIS, 1.7));
        s3.push(L(tf.x(st3FVBase[k][0]), tf.y(st3FVBase[k][1]), tf.x(st3FVApex[0]), tf.y(st3FVApex[1]), COL.VIS, 1.9));
      });
      steps.push({
        phase: 'Step 3 • Final Views', title: `Rotate Stage 2 TV by ${stage3Angle || 45}° & Project Final FV`,
        instruction: `Reproduce Stage 2 TV at ${stage3Angle || 45}° to XY (${apexNearVP ? 'apex nearer to VP' : 'apex towards observer'}) and project upward to Stage 2 heights.`,
        formula: `β = ${stage3Angle || 45}° to VP`, tip: 'Join outer tangent generators and darken visible base contour in HB.', elements: s3
      });
    }

    return wrapModel({ metrics, calcLines, steps });
  }

  PYQ_BUILDERS['SHEET_CH5_Q003'] = () => buildSolidInclinedPYQ({
    title: 'CONE Ø50×60 ON GENERATOR (TV Axis 45° to XY, Apex Near VP) • Summer 2026 Q.4(c)',
    kind: 'cone', baseSize: 50, height: 60, isThreeStage: true, stage3Angle: 45, apexNearVP: true,
    metrics: [{ label: 'Cone', value: 'Ø50 × 60 mm' }, { label: 'Resting', value: 'Generator on HP' }, { label: 'TV Axis', value: '45° to XY' }, { label: 'Apex', value: 'Nearer to VP' }],
    calcLines: ['Cone Ø50 × 60 mm resting on generator on HP', 'Stage 3 TV axis at 45° to XY with apex nearer to VP']
  });
  PYQ_BUILDERS['SHEET_CH5_Q007'] = () => buildSolidInclinedPYQ({
    title: 'HEXAGONAL PYRAMID 25×55 ON SLANT EDGE (45° VP, Apex Near VP) • Winter 2025 Q.4(c)',
    kind: 'hex_pyr', baseSize: 25, height: 55, isThreeStage: true, stage3Angle: 45, apexNearVP: true,
    metrics: [{ label: 'Solid', value: 'Hex Pyramid' }, { label: 'Base × Axis', value: '25 × 55 mm' }, { label: 'Slant Edge', value: 'On HP, 45° VP' }, { label: 'Apex', value: 'Nearer to VP' }],
    calcLines: ['True slant edge = √(55² + 25²) = 60.42 mm', 'Stage 3 resting slant edge inclined 45° to XY']
  });
  PYQ_BUILDERS['SHEET_CH5_Q011'] = () => buildSolidInclinedPYQ({
    title: 'SQUARE PYRAMID 35×50 ON TRIANGULAR FACE (Base Edge 45° VP) • Summer 2025 Q.4(c)',
    kind: 'sq_pyr', baseSize: 35, height: 50, isThreeStage: true, stage3Angle: 45, apexNearVP: false,
    metrics: [{ label: 'Solid', value: 'Square Pyramid' }, { label: 'Base × Axis', value: '35 × 50 mm' }, { label: 'Resting', value: 'Triangular Face' }, { label: 'Apex', value: 'Towards Observer' }],
    calcLines: ['Lies on triangular face on HP; base edge at 45° to VP', 'Apex points downward (towards observer / away from VP)']
  });
  PYQ_BUILDERS['SHEET_CH5_Q013'] = () => buildSolidInclinedPYQ({
    title: 'CONE Ø40×50 RESTING ON GENERATOR ON HP • Summer 2025 Q.4(b) OR',
    kind: 'cone', baseSize: 40, height: 50, isThreeStage: false,
    metrics: [{ label: 'Cone', value: 'Ø40 × 50 mm' }, { label: 'Resting', value: 'Generator on HP' }, { label: 'Axis', value: 'Parallel to VP' }, { label: 'Stages', value: '2-Stage' }],
    calcLines: ['Cone Ø40 × 50 mm resting on one generator on HP', 'Semi-apex angle = tan⁻¹(20/50) = 21.8°']
  });
  PYQ_BUILDERS['SHEET_CH5_Q016'] = () => buildSolidInclinedPYQ({
    title: 'CYLINDER Ø60×70 (Base Point in VP, Axis 45° to VP) • Winter 2024 Q.3(b) OR',
    kind: 'cylinder', baseSize: 60, height: 70, isThreeStage: false, onVP: true,
    metrics: [{ label: 'Cylinder', value: 'Ø60 × 70 mm' }, { label: 'Base Point', value: 'In V.P.' }, { label: 'Axis', value: '45° VP, ∥ HP' }, { label: 'Stages', value: '2-Stage' }],
    calcLines: ['Cylinder Ø60 × 70 mm; base rim point touches VP', 'Axis inclined 45° to VP & parallel to HP']
  });
  PYQ_BUILDERS['SHEET_CH5_Q017'] = () => buildSolidInclinedPYQ({
    title: 'CONE Ø60×70 ON GENERATOR (45° to VP, Apex Towards Observer) • Winter 2024 Q.3(c) OR',
    kind: 'cone', baseSize: 60, height: 70, isThreeStage: true, stage3Angle: 45, apexNearVP: false,
    metrics: [{ label: 'Cone', value: 'Ø60 × 70 mm' }, { label: 'Generator', value: 'In HP, 45° VP' }, { label: 'Apex', value: 'Towards Observer' }, { label: 'Stages', value: '3-Stage' }],
    calcLines: ['Cone Ø60 × 70 mm; resting generator makes 45° with VP', 'Apex points downward (towards observer)']
  });

  // Pictorial Gallery for Solids Classification & Frustum/Truncated Sketches
  PYQ_BUILDERS['SHEET_CH5_Q010'] = () => wrapModel({
    metrics: [{ label: 'Polyhedra', value: 'Cube, Prism, Pyr' }, { label: 'Revolution', value: 'Cyl, Cone, Sphere' }, { label: 'Total', value: '6 Solid Shapes' }, { label: 'Standard', value: 'BIS SP-46' }],
    calcLines: ['Polyhedra = Flat polygonal faces | Solids of Revolution = Revolved curved surfaces'],
    steps: [
      { phase: 'Step 1 • Polyhedra', title: 'Sketch Polyhedra: Cube, Square Prism & Square Pyramid', instruction: 'Draw pictorial sketches of Cube, Square Prism, and Square Pyramid in the top row.', formula: 'Flat Polygonal Faces', tip: 'Show hidden rear edges dashed.', elements: [
        T(360, 22, 'CLASSIFICATION OF SOLIDS WITH SHAPES (Summer 2025 • Q.4(a))', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
        T(360, 46, 'A. POLYHEDRA (Bounded by Flat Faces)', { anchor: 'middle', size: 10, fill: '#0284c7' }),
        // Cube
        RC(80, 95, 58, 58, COL.VIS, 2.0), PL([[80, 95], [104, 75], [162, 75], [162, 133], [138, 153]], COL.VIS, 2.0, false), L(138, 95, 162, 75, COL.VIS, 2.0),
        T(120, 174, 'Cube', { anchor: 'middle', size: 10 }),
        // Square Prism
        RC(315, 80, 48, 76, COL.VIS, 2.0), PL([[315, 80], [335, 65], [383, 65], [383, 141], [363, 156]], COL.VIS, 2.0, false), L(363, 80, 383, 65, COL.VIS, 2.0),
        T(348, 174, 'Square Prism', { anchor: 'middle', size: 10 }),
        // Square Pyramid
        PL([[540, 150], [600, 150], [620, 134], [560, 134]], COL.VIS, 1.7, true), PL([[580, 66], [540, 150], [600, 150], [580, 66], [620, 134]], COL.VIS, 2.1, false),
        T(580, 174, 'Square Pyramid', { anchor: 'middle', size: 10 })
      ]},
      { phase: 'Step 2 • Solids of Revolution', title: 'Sketch Solids of Revolution: Cylinder, Cone & Sphere', instruction: 'Draw pictorial sketches of Cylinder, Cone, and Sphere in the bottom row.', formula: 'Curved Revolved Surfaces', tip: 'Add vertical centerlines for axes of revolution.', elements: [
        T(360, 212, 'B. SOLIDS OF REVOLUTION (Generated by Revolving a Plane)', { anchor: 'middle', size: 10, fill: '#059669' }),
        // Cylinder
        PL(ellipsePts(120, 250, 34, 11, 0, 28), COL.VIS, 2.0, true), PL(ellipsePts(120, 336, 34, 11, 0, 28), COL.VIS, 2.0, true), L(86, 250, 86, 336, COL.VIS, 2.1), L(154, 250, 154, 336, COL.VIS, 2.1),
        T(120, 366, 'Cylinder', { anchor: 'middle', size: 10 }),
        // Cone
        PL(ellipsePts(350, 336, 38, 12, 0, 28), COL.VIS, 2.0, true), L(350, 240, 312, 336, COL.VIS, 2.1), L(350, 240, 388, 336, COL.VIS, 2.1),
        T(350, 366, 'Cone', { anchor: 'middle', size: 10 }),
        // Sphere
        C(580, 294, 46, COL.VIS, 2.2), PL(ellipsePts(580, 294, 46, 14, 0, 28), COL.CON, 1.1, true, '4,3'),
        T(580, 366, 'Sphere', { anchor: 'middle', size: 10 })
      ]}
    ]
  });

  PYQ_BUILDERS['SHEET_CH5_Q018'] = () => wrapModel({
    metrics: [{ label: 'Sketch 1', value: 'Truncated Cylinder' }, { label: 'Sketch 2', value: 'Cone Frustum' }, { label: 'Sketch 3', value: 'Pyramid Frustum' }, { label: 'Cut Type', value: 'Inclined vs Parallel' }],
    calcLines: ['Truncated = cut by plane INCLINED to base', 'Frustum = cut by plane PARALLEL to base'],
    steps: [
      { phase: 'Step 1 • Truncated Cylinder', title: 'Sketch Truncated Cylinder (Inclined Cut Plane)', instruction: 'Draw the circular base ellipse, vertical extreme generators, and an inclined elliptical top cut face.', formula: 'Truncated = plane inclined to base', tip: 'An oblique cut across a right circular cylinder forms an inclined ellipse.', elements: [
        T(360, 24, 'TRUNCATED CYLINDER & FRUSTUMS OF CONE & SQUARE PYRAMID (Winter 2024 • Q.4(a))', { anchor: 'middle', size: 11, fill: '#1e3a8a' }),
        PL(ellipsePts(135, 310, 44, 14, 0, 32), COL.VIS, 2.1, true),
        PL(ellipsePts(135, 168, 48, 18, 22, 32), COL.VIS, 2.2, true),
        L(91, 185, 91, 310, COL.VIS, 2.2), L(179, 150, 179, 310, COL.VIS, 2.2),
        L(135, 130, 135, 330, COL.CEN, 1.0, '8,3,2,3'),
        T(135, 355, '1. Truncated Cylinder', { anchor: 'middle', size: 10.5, fill: '#1e3a8a' })
      ]},
      { phase: 'Step 2 • Frustum of a Cone', title: 'Sketch Frustum of a Right Circular Cone', instruction: 'Draw the larger circular base, smaller parallel circular top face, and two tapering slant generators.', formula: 'Frustum = plane parallel to base', tip: 'Keep top and bottom circular faces coaxial and parallel.', elements: [
        PL(ellipsePts(360, 310, 52, 15, 0, 32), COL.VIS, 2.1, true),
        PL(ellipsePts(360, 175, 26, 9, 0, 32), COL.VIS, 2.1, true),
        L(308, 310, 334, 175, COL.VIS, 2.2), L(412, 310, 386, 175, COL.VIS, 2.2),
        L(360, 145, 360, 330, COL.CEN, 1.0, '8,3,2,3'),
        T(360, 355, '2. Frustum of a Cone', { anchor: 'middle', size: 10.5, fill: '#1e3a8a' })
      ]},
      { phase: 'Step 3 • Frustum of Square Pyramid', title: 'Sketch Frustum of a Square Pyramid', instruction: 'Draw the larger square base, smaller parallel coaxial square top face, and join corresponding slant edges.', formula: 'All 4 lateral faces are isosceles trapezoids', tip: 'Verify parallel edges between top and bottom squares.', elements: [
        PL([[530, 315], [610, 315], [634, 294], [554, 294]], COL.VIS, 2.0, true),
        PL([[556, 185], [596, 185], [610, 173], [570, 173]], COL.VIS, 2.0, true),
        L(530, 315, 556, 185, COL.VIS, 2.2), L(610, 315, 596, 185, COL.VIS, 2.2), L(634, 294, 610, 173, COL.VIS, 2.2),
        L(554, 294, 570, 173, COL.HID, 1.3, '5,4'),
        T(582, 355, '3. Frustum of Square Pyramid', { anchor: 'middle', size: 10.5, fill: '#1e3a8a' })
      ]}
    ]
  });

  // Universal Section of Solids + Sectional TV + True Shape Builder
  function buildSolidSectionPYQ(cfg) {
    const { title, kind, baseSize, height, cutAngle, cutZ, showTrueShape, metrics, calcLines } = cfg;
    const sc = showTrueShape ? 1.85 : 2.3;
    const tf = makeTransform(200, 235, sc);
    const R = kind === 'cone' ? baseSize / 2 : (kind === 'pent_pyr' ? baseSize / (2 * Math.sin(Math.PI / 5)) : baseSize);
    const cy = -(R + 18);
    const basePts = kind === 'cone'
      ? Array.from({ length: 12 }, (_, i) => [R * Math.cos(i * 30 * D2R), R * Math.sin(i * 30 * D2R)])
      : (kind === 'pent_pyr' ? regPoly(0, 0, 5, baseSize, 180) : regPoly(0, 0, 6, baseSize, 0));

    const bMin = Math.min(...basePts.map(p => p[0])), bMax = Math.max(...basePts.map(p => p[0]));
    const s1 = [
      T(360, 22, title, { anchor: 'middle', size: 11, fill: '#1e3a8a' }),
      L(tf.x(-R - 25), tf.y(0), tf.x(R + (showTrueShape ? 165 : 65)), tf.y(0), COL.VIS, 1.8),
      PL(basePts.map(p => tf.pt(p[0], cy + p[1])), COL.VIS, 2.2, true),
      L(tf.x(0), tf.y(cy - R - 6), tf.x(0), tf.y(height + 10), COL.CEN, 1.0, '8,3,2,3')
    ];
    if (kind === 'hex_prism') {
      s1.push(RC(tf.x(bMin), tf.y(height), tf.len(bMax - bMin), tf.len(height), COL.VIS, 2.2));
    } else {
      s1.push(PL([tf.pt(bMin, 0), tf.pt(bMax, 0), tf.pt(0, height)], COL.VIS, 2.2, true));
      if (kind === 'pent_pyr') basePts.forEach(p => s1.push(L(tf.x(0), tf.y(cy), tf.x(p[0]), tf.y(cy + p[1]), COL.VIS, 1.3)));
    }

    // Cutting plane V.T. passing through (0, cutZ) at angle cutAngle (deg, sloping up-right or down-left)
    const m = Math.tan(cutAngle * D2R);
    const vtX1 = bMin - 14, vtX2 = bMax + 14;
    const vtY1 = cutZ + m * vtX1, vtY2 = cutZ + m * vtX2;
    const s2 = [
      L(tf.x(vtX1), tf.y(vtY1), tf.x(vtX2), tf.y(vtY2), COL.CUT, 2.4, '10,3,2,3'),
      T(tf.x(vtX2) + 4, tf.y(vtY2), `V.T. (${cutAngle}°)`, { size: 9.5, fill: COL.CUT })
    ];

    // Intersect every edge/generator with cutting plane z = cutZ + m * x
    const secTV = [];
    const secFV = [];
    basePts.forEach(([bx, by]) => {
      let sx, sy, sz;
      if (kind === 'hex_prism') {
        sx = bx; sy = cy + by; sz = Math.max(0, Math.min(height, cutZ + m * bx));
      } else {
        // Slant edge from (bx, 0) to (0, height): x(t) = bx*(1-t), z(t) = height*t
        // Solve height*t = cutZ + m*bx*(1-t) => t*(height + m*bx) = cutZ + m*bx
        const t = Math.max(0, Math.min(0.95, (cutZ + m * bx) / (height + m * bx)));
        sx = bx * (1 - t);
        sy = cy + by * (1 - t);
        sz = height * t;
      }
      secTV.push([sx, sy]);
      secFV.push([sx, sz]);
    });

    const secTVSvg = secTV.map(p => tf.pt(p[0], p[1]));
    const s3 = [
      PL(secTVSvg, COL.VIS, 2.4, true),
      HAT(secTVSvg, 45, 6.0, COL.HAT),
      T(tf.x(0), tf.y(cy - R - 14), 'SECTIONAL TOP VIEW', { anchor: 'middle', size: 9.5, fill: '#1e3a8a' })
    ];

    const steps = [
      { phase: 'Step 1 • Upright Views', title: 'Draw Upright Top View & Front View', instruction: 'Draw true shape of base in TV and project full axis height in FV.', formula: `Base=${baseSize}, H=${height} mm`, tip: 'Keep upper removed portion thin.', elements: s1 },
      { phase: 'Step 2 • Cutting Plane V.T.', title: `Draw AIP Cutting Plane V.T. at ${cutAngle}° to HP`, instruction: `Draw cutting plane V.T. inclined at ${cutAngle}° to XY passing through the given axis point.`, formula: `AIP @ ${cutAngle}°`, tip: 'Use chain thin line with thick ends.', elements: s2 },
      { phase: 'Step 3 • Sectional Top View', title: 'Project Cut Points Down & Hatch Sectional TV at 45°', instruction: 'Project all cut intersections from FV to corresponding edges/generators in TV and hatch at 45°.', formula: '45° Hatching', tip: 'Darken cut polygon and retained lower solid in HB.', elements: s3 }
    ];

    if (showTrueShape) {
      // Auxiliary X1Y1 parallel to VT, shifted right/up
      const ux = Math.cos(cutAngle * D2R), uy = Math.sin(cutAngle * D2R);
      const nx = -uy, ny = ux; // perpendicular outward normal
      const off = R + 32;
      const x1a = [vtX1 + nx * off, vtY1 + ny * off], x1b = [vtX2 + nx * off, vtY2 + ny * off];
      const tsPts = secFV.map(([fx, fz], i) => {
        const distFromXY = Math.abs(secTV[i][1] - cy);
        const sign = secTV[i][1] >= cy ? 1 : -1;
        const d = (R + 14) + sign * distFromXY;
        return tf.pt(fx + nx * (off + d * 0.45), fz + ny * (off + d * 0.45));
      });
      steps.push({
        phase: 'Step 4 • True Shape', title: 'Project Perpendicular to X1Y1 for True Shape of Section',
        instruction: 'Draw X1Y1 parallel to V.T., project perpendiculars from cut points, transfer TV widths, and hatch at 45°.',
        formula: 'X1Y1 ∥ V.T.', tip: 'Hatch True Shape cleanly at 45°.',
        elements: [
          L(tf.x(x1a[0]), tf.y(x1a[1]), tf.x(x1b[0]), tf.y(x1b[1]), COL.LOC, 1.4),
          T(tf.x(x1b[0]) + 4, tf.y(x1b[1]), 'X1Y1', { size: 9.5, fill: COL.LOC }),
          PL(tsPts, COL.VIS, 2.4, true),
          HAT(tsPts, 45, 5.8, COL.HAT),
          T(tsPts[0][0] + 18, tsPts[0][1] - 12, 'TRUE SHAPE', { size: 9.5, fill: COL.DIM })
        ]
      });
    }

    return wrapModel({ metrics, calcLines, steps });
  }

  PYQ_BUILDERS['SHEET_CH5_Q006'] = () => buildSolidSectionPYQ({
    title: 'SECTION OF PENTAGONAL PYRAMID (30×60, AIP 45° Mid-Axis) • Summer 2026 Q.4(c) OR',
    kind: 'pent_pyr', baseSize: 30, height: 60, cutAngle: 45, cutZ: 30, showTrueShape: true,
    metrics: [{ label: 'Solid', value: 'Pent Pyramid' }, { label: 'Base × Axis', value: '30 × 60 mm' }, { label: 'AIP Cut', value: '45° @ 30 mm' }, { label: 'True Shape', value: 'Pentagon' }],
    calcLines: ['Base 30 mm, axis 60 mm; base edge ⊥ VP', 'AIP 45° to HP bisects axis at 30 mm height']
  });
  PYQ_BUILDERS['SHEET_CH5_Q009'] = () => buildSolidSectionPYQ({
    title: 'SECTION OF CONE (Ø80×80, AIP 45° at 30 mm from Apex) • Winter 2025 Q.4(c) OR',
    kind: 'cone', baseSize: 80, height: 80, cutAngle: 45, cutZ: 50, showTrueShape: true,
    metrics: [{ label: 'Cone', value: 'Ø80 × 80 mm' }, { label: 'AIP Cut', value: '45° @ 50 mm' }, { label: 'From Apex', value: '30 mm' }, { label: 'True Shape', value: 'Ellipse' }],
    calcLines: ['Cone semi-apex angle α = 26.57° < 45° → True Shape is an Ellipse', 'Cutting plane cuts axis at 50 mm above base (30 mm from apex)']
  });
  PYQ_BUILDERS['SHEET_CH5_Q014'] = () => buildSolidSectionPYQ({
    title: 'SECTION OF HEXAGONAL PRISM (20×50, AIP 45° Top-Right) • Summer 2025 Q.4(c) OR',
    kind: 'hex_prism', baseSize: 20, height: 50, cutAngle: 45, cutZ: 30, showTrueShape: false,
    metrics: [{ label: 'Solid', value: 'Hex Prism' }, { label: 'Base × Axis', value: '20 × 50 mm' }, { label: 'AIP Cut', value: '45° Top-Right' }, { label: 'Cut Range', value: '50 mm → 10 mm' }],
    calcLines: ['Width across corners = 40 mm; 45° plane from top-right (50 mm) cuts left edge at 10 mm', 'All 6 vertical edges cut → Full hexagonal Sectional Top View']
  });
  PYQ_BUILDERS['SHEET_CH5_Q019'] = () => buildSolidSectionPYQ({
    title: 'SECTION OF PENTAGONAL PYRAMID (40×80, AIP 60° Mid-Axis) • Winter 2024 Q.4(c)',
    kind: 'pent_pyr', baseSize: 40, height: 80, cutAngle: 60, cutZ: 40, showTrueShape: true,
    metrics: [{ label: 'Solid', value: 'Pent Pyramid' }, { label: 'Base × Axis', value: '40 × 80 mm' }, { label: 'Apex Dist', value: '20 mm' }, { label: 'AIP Angle θ', value: '60° to HP' }],
    calcLines: ['Axis midpoint = 40 mm from apex; perpendicular distance = 20 mm', 'cos θ = 20 / 40 = 0.5 → Section plane inclination θ = 60° to HP']
  });

  // ===========================================================================
  // CHAPTER 6 — ORTHOGRAPHIC & SECTIONAL PROJECTIONS (9 Interactive Sheets)
  // ===========================================================================
  // SHEET_CH6_Q013: Winter 2024 Q.5(a) OR — Projection Symbols + Dimensioning Methods
  PYQ_BUILDERS['SHEET_CH6_Q013'] = () => wrapModel({
    metrics: [{ label: '1st Angle', value: 'Circles on RIGHT' }, { label: '3rd Angle', value: 'Circles on LEFT' }, { label: 'Aligned', value: 'Parallel to Line' }, { label: 'Unidirectional', value: 'Always Upright' }],
    calcLines: ['First Angle (BIS/India): Trapezoid Left, Concentric Circles Right', 'Third Angle (USA): Concentric Circles Left, Trapezoid Right'],
    steps: [
      { phase: 'Step 1 • Projection Symbols', title: 'Draw First Angle & Third Angle Projection Symbols', instruction: 'Draw cone frustum trapezoid and concentric circles aligned on a shared centerline.', formula: 'BIS SP-46 Symbols', tip: 'Small diameter = d, large diameter = D = 2d.', elements: [
        T(360, 24, 'PROJECTION SYMBOLS & DIMENSIONING METHODS (Winter 2024 • Q.5(a) OR)', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
        // First Angle
        T(185, 58, 'FIRST ANGLE PROJECTION SYMBOL', { anchor: 'middle', size: 10.5, fill: '#1e3a8a' }),
        L(65, 118, 305, 118, COL.CEN, 1.0, '10,3,2,3'),
        PL([[95, 92], [175, 104], [175, 132], [95, 144]], COL.VIS, 2.2, true),
        C(245, 118, 26, COL.VIS, 2.2), C(245, 118, 13, COL.VIS, 1.8),
        L(245, 84, 245, 152, COL.CEN, 1.0, '10,3,2,3'),
        // Third Angle
        T(535, 58, 'THIRD ANGLE PROJECTION SYMBOL', { anchor: 'middle', size: 10.5, fill: '#059669' }),
        L(415, 118, 655, 118, COL.CEN, 1.0, '10,3,2,3'),
        C(475, 118, 26, COL.VIS, 2.2), C(475, 118, 13, COL.VIS, 1.8),
        L(475, 84, 475, 152, COL.CEN, 1.0, '10,3,2,3'),
        PL([[545, 104], [625, 92], [625, 144], [545, 132]], COL.VIS, 2.2, true)
      ]},
      { phase: 'Step 2 • Dimensioning', title: 'Compare Aligned vs. Unidirectional Dimensioning', instruction: 'Illustrate Aligned (parallel to unbroken lines) vs. Unidirectional (upright inside broken lines).', formula: 'Never mix systems', tip: 'Unidirectional is always read from bottom edge.', elements: [
        T(185, 212, 'ALIGNED SYSTEM (Bottom & Right)', { anchor: 'middle', size: 10.5, fill: '#1e3a8a' }),
        RC(125, 250, 120, 82, COL.VIS, 2.1),
        DIM(125, 232, 245, 232, '60'), DIM(268, 250, 268, 332, '40 (Aligned)'),
        T(535, 212, 'UNIDIRECTIONAL SYSTEM (Bottom Only)', { anchor: 'middle', size: 10.5, fill: '#059669' }),
        RC(475, 250, 120, 82, COL.VIS, 2.1),
        DIM(475, 232, 595, 232, '60'), DIM(618, 250, 618, 332, '40 (Upright)')
      ]}
    ]
  });

  // Helper for 2-view & 3-view Orthographic & Sectional Drawings (All 8 PDF Figures!)
  function buildOrthoSheetPYQ(cfg) {
    return wrapModel({
      metrics: cfg.metrics,
      calcLines: cfg.calcLines,
      steps: cfg.steps
    });
  }

  // SHEET_CH6_Q008: Winter 2025 Q.5(b) — Figure 1 (First Angle FV & TV of 60×50×80 Stepped L-Block)
  PYQ_BUILDERS['SHEET_CH6_Q008'] = () => {
    const tf = makeTransform(285, 225, 1.9);
    const W = 60, D = 50, H = 80;
    return buildOrthoSheetPYQ({
      metrics: [{ label: 'Method', value: 'First Angle' }, { label: 'FV Size', value: '60 × 80 mm' }, { label: 'TV Size', value: '60 × 50 mm' }, { label: 'Step', value: 'H=40, Back=30' }],
      calcLines: ['First Angle Projection: FV above XY, TV below XY', 'Front step height = 40 mm; upper rear terrace depth = 30 mm'],
      steps: [
        { phase: 'Step 1 • XY Line', title: 'Draw Horizontal XY Reference Line', instruction: 'Draw XY line for First Angle Projection (FV above XY, TV below XY).', formula: '1st Angle: FV above TV', tip: 'Keep 15 mm clearance from XY.', elements: [
          T(360, 22, 'ORTHOGRAPHIC FV & TV — WINTER 2025 FIG. 1 (Q.5(b))', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
          L(tf.x(-40), tf.y(0), tf.x(105), tf.y(0), COL.VIS, 1.6),
          T(tf.x(-44), tf.y(0) + 4, 'X', { anchor: 'end', size: 10 }), T(tf.x(109), tf.y(0) + 4, 'Y', { size: 10 })
        ]},
        { phase: 'Step 2 • Front View', title: 'Draw Front View (60 × 80 mm) with 40 mm Step Edge', instruction: 'Looking in direction X, draw 60 × 80 rectangle with horizontal visible step edge at height 40 mm.', formula: 'FV = 60 × 80 mm', tip: 'Darken visible edges in HB.', elements: [
          RC(tf.x(0), tf.y(14 + H), tf.len(W), tf.len(H), COL.VIS, 2.4),
          L(tf.x(0), tf.y(14 + 40), tf.x(W), tf.y(14 + 40), COL.VIS, 2.2),
          DIM(tf.x(-14), tf.y(14), tf.x(-14), tf.y(14 + H), '80'),
          DIM(tf.x(W + 14), tf.y(14), tf.x(W + 14), tf.y(14 + 40), '40'),
          T(tf.x(W / 2), tf.y(14 + H + 10), 'FRONT VIEW (FV)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
        ]},
        { phase: 'Step 3 • Top View', title: 'Project Down to Complete Top View (60 × 50 mm)', instruction: 'Project 60 mm width down below XY; draw 60 × 50 rectangle with step edge 30 mm from rear.', formula: 'TV = 60 × 50 mm', tip: 'Rear terrace is 30 mm deep, front step is 20 mm deep.', elements: [
          L(tf.x(0), tf.y(14), tf.x(0), tf.y(-14 - D), COL.CON, 0.9, '3,3', { isConst: true }),
          L(tf.x(W), tf.y(14), tf.x(W), tf.y(-14 - D), COL.CON, 0.9, '3,3', { isConst: true }),
          RC(tf.x(0), tf.y(-14), tf.len(W), tf.len(D), COL.VIS, 2.4),
          L(tf.x(0), tf.y(-14 - 30), tf.x(W), tf.y(-14 - 30), COL.VIS, 2.2),
          DIM(tf.x(0), tf.y(-14 - D - 14), tf.x(W), tf.y(-14 - D - 14), '60'),
          DIM(tf.x(-14), tf.y(-14), tf.x(-14), tf.y(-14 - D), '50'),
          DIM(tf.x(W + 14), tf.y(-14), tf.x(W + 14), tf.y(-14 - 30), '30'),
          T(tf.x(W / 2), tf.y(-14 - D - 28), 'TOP VIEW (TV)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
        ]}
      ]
    });
  };

  // SHEET_CH6_Q009: Winter 2025 Q.5(b) OR — Figure 2 (Third Angle FV & RHSV of Tapered Pillar Block)
  PYQ_BUILDERS['SHEET_CH6_Q009'] = () => {
    const tf = makeTransform(280, 315, 2.35);
    return buildOrthoSheetPYQ({
      metrics: [{ label: 'Method', value: 'Third Angle' }, { label: 'FV Size', value: '60 × 75 mm' }, { label: 'RHSV Placement', value: 'RIGHT of FV' }, { label: 'Pillar', value: '20→40 mm Taper' }],
      calcLines: ['Third Angle Projection: RHSV is placed on the RIGHT side of Front View', 'Base 60 × 40 mm (steps 15 & 25 mm); tapered pillar total height = 75 mm'],
      steps: [
        { phase: 'Step 1 • Third Angle Axes', title: 'Setup Third Angle Axes (FV Left, RHSV Right)', instruction: 'Draw horizontal ground baseline and vertical X1Y1 separating FV (left) and RHSV (right).', formula: '3rd Angle: RHSV on Right', tip: 'Unlike First Angle, Third Angle keeps RHSV on the right.', elements: [
          T(360, 22, 'THIRD ANGLE FV & RHSV — WINTER 2025 FIG. 2 (Q.5(b) OR)', { anchor: 'middle', size: 11.5, fill: '#1e3a8a' }),
          L(tf.x(-90), tf.y(0), tf.x(95), tf.y(0), COL.CON, 1.1, '4,3', { isConst: true }),
          L(tf.x(12), tf.y(-15), tf.x(12), tf.y(92), COL.VIS, 1.5)
        ]},
        { phase: 'Step 2 • Front View', title: 'Draw Front View (60 × 75 mm) with Tapered Pillar', instruction: 'Draw 60 × 15 front step, 60 × 25 rear step, and central tapered pillar (20 mm base → 40 mm top at H=75).', formula: 'FV = 60 × 75 mm', tip: 'Center the tapered pillar symmetrically on the 60 mm width.', elements: [
          RC(tf.x(-72), tf.y(15), tf.len(60), tf.len(15), COL.VIS, 2.3),
          RC(tf.x(-72), tf.y(25), tf.len(60), tf.len(10), COL.VIS, 2.2),
          PL([tf.pt(-52, 25), tf.pt(-62, 75), tf.pt(-22, 75), tf.pt(-32, 25)], COL.VIS, 2.4, true),
          DIM(tf.x(-72), tf.y(-14), tf.x(-12), tf.y(-14), '60'),
          DIM(tf.x(-84), tf.y(0), tf.x(-84), tf.y(75), '75'),
          DIM(tf.x(-62), tf.y(86), tf.x(-22), tf.y(86), '40'),
          T(tf.x(-42), tf.y(-30), 'FRONT VIEW (FV)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
        ]},
        { phase: 'Step 3 • Right Hand Side View', title: 'Project Heights Rightward to Draw RHSV (40 × 75 mm)', instruction: 'Project 15, 25, and 75 mm levels across X1Y1; draw 40 mm stepped base and 20 mm thick upright pillar.', formula: 'RHSV = 40 × 75 mm', tip: 'Front step (20×15) is on the left, rear pillar (20×75) on the right.', elements: [
          L(tf.x(-12), tf.y(15), tf.x(30), tf.y(15), COL.CON, 0.9, '3,3', { isConst: true }),
          L(tf.x(-12), tf.y(25), tf.x(30), tf.y(25), COL.CON, 0.9, '3,3', { isConst: true }),
          L(tf.x(-22), tf.y(75), tf.x(50), tf.y(75), COL.CON, 0.9, '3,3', { isConst: true }),
          PL([tf.pt(30, 0), tf.pt(70, 0), tf.pt(70, 75), tf.pt(50, 75), tf.pt(50, 25), tf.pt(30, 25), tf.pt(30, 15)], COL.VIS, 2.4, true),
          L(tf.x(30), tf.y(15), tf.x(50), tf.y(15), COL.VIS, 2.0),
          L(tf.x(50), tf.y(0), tf.x(50), tf.y(25), COL.VIS, 1.8),
          DIM(tf.x(30), tf.y(-14), tf.x(70), tf.y(-14), '40'),
          DIM(tf.x(50), tf.y(86), tf.x(70), tf.y(86), '20'),
          T(tf.x(50), tf.y(-30), 'R.H.S.V. (3rd Angle)', { anchor: 'middle', size: 10, fill: '#059669' })
        ]}
      ]
    });
  };

  // Remaining 6 Pictorial 3D Orthographic/Sectional Figures (Summer 2026 Fig 1 & 2, Summer 2025 Fig 1 & 2, Winter 2024 Fig 1 & 2)
  function buildSectional3ViewPYQ(cfg) {
    const tf = makeTransform(cfg.ox || 360, cfg.oy || 215, cfg.sc || 1.3);
    return buildOrthoSheetPYQ({
      metrics: cfg.metrics,
      calcLines: cfg.calcLines,
      steps: [
        { phase: 'Step 1 • First Angle Axes', title: 'Setup XY, X1Y1 & 45° Mitre Line', instruction: `Layout First Angle Projection planes (${cfg.layoutNote}).`, formula: 'First Angle Projection', tip: 'Keep views aligned with light 2H projectors.', elements: [
          T(360, 20, cfg.title, { anchor: 'middle', size: 11, fill: '#1e3a8a' }),
          L(tf.x(-220), tf.y(0), tf.x(220), tf.y(0), COL.VIS, 1.4),
          L(tf.x(0), tf.y(-130), tf.x(0), tf.y(130), COL.VIS, 1.4),
          L(tf.x(0), tf.y(0), tf.x(cfg.rhsvLeft ? -115 : 115), tf.y(-115), COL.CON, 1.0, '4,3', { isConst: true })
        ]},
        { phase: 'Step 2 • Front View', title: cfg.fvTitle, instruction: cfg.fvInst, formula: cfg.fvFormula, tip: 'Never hatch thin ribs/webs cut longitudinally.', elements: cfg.fvElems(tf) },
        { phase: 'Step 3 • Top View', title: cfg.tvTitle, instruction: cfg.tvInst, formula: cfg.tvFormula, tip: 'Drop vertical projectors directly from FV.', elements: cfg.tvElems(tf) },
        ...(cfg.svElems ? [{ phase: 'Step 4 • Side View', title: cfg.svTitle, instruction: cfg.svInst, formula: cfg.svFormula, tip: 'Transfer TV depths via 45° mitre line.', elements: cfg.svElems(tf) }] : [])
      ]
    });
  }

  // SHEET_CH6_Q003: Summer 2026 Q.5(c) — Figure 1 (Full Sectional FV, TV, LHSV)
  PYQ_BUILDERS['SHEET_CH6_Q003'] = () => buildSectional3ViewPYQ({
    title: 'FULL SECTIONAL FV, TV & LHSV — SUMMER 2026 FIG. 1 (Q.5(c))',
    ox: 395, oy: 215, sc: 1.25, layoutNote: 'FV Top-Left, TV Bottom-Left, LHSV Top-Right',
    metrics: [{ label: 'Center Dist', value: '100 mm' }, { label: 'Main Boss', value: 'R35/R20, H=50' }, { label: 'Front Boss', value: 'W=50/Ø30, H=45' }, { label: 'Central Rib', value: '12 mm (Unhatched)' }],
    calcLines: ['Main cylinder Ø70 outer / Ø40 inner, H=50 mm', 'Front boss W=50 / Ø30, H=45 mm, base 15 mm; Center distance = 100 mm'],
    fvTitle: 'Draw Full Sectional Front View (45° Hatched Walls, Unhatched Rib)',
    fvInst: 'Draw main Ø70/Ø40 cylinder (H=50), front boss (H=45, base 15), and 12 mm inclined rib; hatch solid walls at 45°.',
    fvFormula: 'Overall L = 160 mm, H = 50 mm',
    fvElems: (tf) => [
      // Base & front boss & main cylinder (x from -175 to -15, y from 15 to 65)
      RC(tf.x(-175), tf.y(60), tf.len(50), tf.len(45), COL.VIS, 2.2),
      RC(tf.x(-165), tf.y(60), tf.len(30), tf.len(30), COL.VIS, 1.8), // Ø30 bore
      RC(tf.x(-85), tf.y(65), tf.len(70), tf.len(50), COL.VIS, 2.2),
      RC(tf.x(-70), tf.y(65), tf.len(40), tf.len(50), COL.VIS, 1.8), // Ø40 bore
      RC(tf.x(-125), tf.y(30), tf.len(40), tf.len(15), COL.VIS, 2.2), // connecting base 15 mm
      L(tf.x(-125), tf.y(60), tf.x(-85), tf.y(60), COL.VIS, 2.1), // inclined rib top
      HAT([tf.pt(-175, 15), tf.pt(-165, 15), tf.pt(-165, 60), tf.pt(-175, 60)], 45, 5.5),
      HAT([tf.pt(-135, 15), tf.pt(-125, 15), tf.pt(-125, 60), tf.pt(-135, 60)], 45, 5.5),
      HAT([tf.pt(-165, 15), tf.pt(-85, 15), tf.pt(-85, 30), tf.pt(-165, 30)], 45, 5.5),
      HAT([tf.pt(-85, 15), tf.pt(-70, 15), tf.pt(-70, 65), tf.pt(-85, 65)], 45, 5.5),
      HAT([tf.pt(-30, 15), tf.pt(-15, 15), tf.pt(-15, 65), tf.pt(-30, 65)], 45, 5.5),
      DIM(tf.x(-150), tf.y(82), tf.x(-50), tf.y(82), '100'),
      T(tf.x(-95), tf.y(96), 'FULL SECTIONAL FV', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    tvTitle: 'Project Down to Draw Top View (Concentric Bosses + 12 mm Rib)',
    tvInst: 'Draw R35/R20 main boss, R25/R15 front boss at 100 mm center distance, tangent sides, and 12 mm rib.',
    tvFormula: 'Center dist = 100 mm, W = 70 mm',
    tvElems: (tf) => [
      C(tf.x(-50), tf.y(-60), tf.len(35), COL.VIS, 2.2), C(tf.x(-50), tf.y(-60), tf.len(20), COL.VIS, 1.9),
      C(tf.x(-150), tf.y(-60), tf.len(25), COL.VIS, 2.2), C(tf.x(-150), tf.y(-60), tf.len(15), COL.VIS, 1.9),
      L(tf.x(-150), tf.y(-35), tf.x(-50), tf.y(-25), COL.VIS, 2.1),
      L(tf.x(-150), tf.y(-85), tf.x(-50), tf.y(-95), COL.VIS, 2.1),
      RC(tf.x(-125), tf.y(-54), tf.len(40), tf.len(12), COL.VIS, 1.8),
      T(tf.x(-95), tf.y(-108), 'TOP VIEW (TV)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    svTitle: 'Project via 45° Mitre Line to Complete LHSV',
    svInst: 'Show Ø70 main cylinder, 50 mm front boss, 12 mm central rib, and hidden bores.',
    svFormula: 'LHSV = 70 × 50 mm',
    svElems: (tf) => [
      RC(tf.x(25), tf.y(65), tf.len(70), tf.len(50), COL.VIS, 2.3),
      RC(tf.x(35), tf.y(60), tf.len(50), tf.len(45), COL.VIS, 2.0),
      RC(tf.x(54), tf.y(60), tf.len(12), tf.len(30), COL.VIS, 1.9),
      L(tf.x(40), tf.y(15), tf.x(40), tf.y(65), COL.HID, 1.4, '4,3'),
      L(tf.x(80), tf.y(15), tf.x(80), tf.y(65), COL.HID, 1.4, '4,3'),
      T(tf.x(60), tf.y(96), 'L.H.S.V.', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ]
  });

  // SHEET_CH6_Q006: Summer 2026 Q.5(c) OR — Figure 2 (Full Sectional FV, TV, LHSV)
  PYQ_BUILDERS['SHEET_CH6_Q006'] = () => buildSectional3ViewPYQ({
    title: 'FULL SECTIONAL FV, TV & LHSV — SUMMER 2026 FIG. 2 (Q.5(c) OR)',
    ox: 380, oy: 225, sc: 1.2, layoutNote: 'FV Top-Left, TV Bottom-Left, LHSV Top-Right',
    metrics: [{ label: 'Cylinder', value: 'Ø60/Ø30, L=80' }, { label: 'Top Lug', value: 'W=40, R30, Ø30' }, { label: 'Stem / Flange', value: '36 / 20 mm' }, { label: 'Views', value: 'Sec FV, TV, LHSV' }],
    calcLines: ['Horizontal hollow cylinder Ø60/Ø30, length 80 mm', 'Top lug 40 mm wide, R30 rounded end, Ø30 vertical bore, 20 mm flange'],
    fvTitle: 'Draw Full Sectional Front View (Cylinder + Vertical Stem & Bore)',
    fvInst: 'Draw concentric Ø60/Ø30 cylinder, 36 mm top stem, 20 mm flange, and vertical Ø30 bore hatched at 45°.',
    fvFormula: 'Total H = 116 mm',
    fvElems: (tf) => [
      C(tf.x(-90), tf.y(45), tf.len(30), COL.VIS, 2.3), C(tf.x(-90), tf.y(45), tf.len(15), COL.VIS, 2.0),
      RC(tf.x(-110), tf.y(111), tf.len(40), tf.len(36), COL.VIS, 2.2),
      RC(tf.x(-110), tf.y(131), tf.len(60), tf.len(20), COL.VIS, 2.2),
      L(tf.x(-95), tf.y(75), tf.x(-95), tf.y(131), COL.VIS, 1.8),
      L(tf.x(-65), tf.y(75), tf.x(-65), tf.y(131), COL.VIS, 1.8),
      HAT([tf.pt(-110, 111), tf.pt(-95, 111), tf.pt(-95, 131), tf.pt(-110, 131)], 45, 5.5),
      HAT([tf.pt(-65, 111), tf.pt(-50, 111), tf.pt(-50, 131), tf.pt(-65, 131)], 45, 5.5),
      T(tf.x(-85), tf.y(142), 'SECTIONAL FV', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    tvTitle: 'Project Down to Draw Top View (80 × 60 Cylinder + R30 Lug)',
    tvInst: 'Draw 60 × 80 cylinder body, R30 top flange with Ø30 hole, and hidden Ø30 bore.',
    tvFormula: '60 × 80 mm Cylinder',
    tvElems: (tf) => [
      RC(tf.x(-120), tf.y(-20), tf.len(60), tf.len(80), COL.VIS, 2.2),
      C(tf.x(-80), tf.y(-60), tf.len(15), COL.VIS, 2.0),
      PL(arcPts(tf.x(-80), tf.y(-60), tf.len(30), -90, 90, 24), COL.VIS, 2.2, false),
      T(tf.x(-90), tf.y(-112), 'TOP VIEW (TV)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    svTitle: 'Project via Mitre Line to Complete LHSV',
    svInst: 'Show 80 mm cylinder length, hidden Ø30 bore, 36 mm stem, and 20 mm flange.',
    svFormula: 'L = 80 mm',
    svElems: (tf) => [
      RC(tf.x(25), tf.y(75), tf.len(80), tf.len(60), COL.VIS, 2.3),
      L(tf.x(25), tf.y(60), tf.x(105), tf.y(60), COL.HID, 1.5, '4,3'),
      L(tf.x(25), tf.y(30), tf.x(105), tf.y(30), COL.HID, 1.5, '4,3'),
      RC(tf.x(45), tf.y(111), tf.len(40), tf.len(36), COL.VIS, 2.2),
      RC(tf.x(35), tf.y(131), tf.len(60), tf.len(20), COL.VIS, 2.2),
      T(tf.x(65), tf.y(142), 'L.H.S.V.', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ]
  });

  // SHEET_CH6_Q010: Summer 2025 Q.5(c) — Figure 1 (Sectional Elevation & Plan of Fork Yoke)
  PYQ_BUILDERS['SHEET_CH6_Q010'] = () => buildSectional3ViewPYQ({
    title: 'SECTIONAL ELEVATION & PLAN — SUMMER 2025 FIG. 1 (Q.5(c) — FORK YOKE)',
    ox: 360, oy: 215, sc: 2.05, layoutNote: 'Sectional Elevation above XY, Plan below XY',
    metrics: [{ label: 'Total Length', value: '109 mm' }, { label: 'Fork Width', value: '38 mm (18 gap)' }, { label: 'Eyes / Holes', value: 'R15 / Ø15' }, { label: 'Bridge', value: '14 mm Thick' }],
    calcLines: ['Rear single eye R15/Ø15 (10 mm thick, 35 mm stem)', 'Center bridge 14 × 38 mm; Front twin arms 10 mm each (30 mm length)'],
    fvTitle: 'Draw Sectional Elevation (Looking from X)',
    fvInst: 'Draw rear R15/Ø15 eye, 14 mm hatched central bridge, and front R15/Ø15 fork arm.',
    fvFormula: 'L = 109 mm, H = 30 mm',
    fvElems: (tf) => [
      // Rear arm + bridge + front arm
      L(tf.x(-54), tf.y(45), tf.x(55), tf.y(45), COL.VIS, 2.2),
      L(tf.x(-54), tf.y(15), tf.x(55), tf.y(15), COL.VIS, 2.2),
      PL(arcPts(tf.x(-54), tf.y(30), tf.len(15), 90, 270, 20), COL.VIS, 2.2, false),
      PL(arcPts(tf.x(55), tf.y(30), tf.len(15), -90, 90, 20), COL.VIS, 2.2, false),
      C(tf.x(-54), tf.y(30), tf.len(7.5), COL.VIS, 2.0),
      C(tf.x(55), tf.y(30), tf.len(7.5), COL.VIS, 2.0),
      RC(tf.x(-4), tf.y(45), tf.len(14), tf.len(30), COL.VIS, 2.2),
      HAT([tf.pt(-4, 15), tf.pt(10, 15), tf.pt(10, 45), tf.pt(-4, 45)], 45, 5.0),
      DIM(tf.x(-54), tf.y(58), tf.x(-4), tf.y(58), '35'), DIM(tf.x(-4), tf.y(58), tf.x(10), tf.y(58), '14'), DIM(tf.x(10), tf.y(58), tf.x(55), tf.y(58), '30'),
      T(tf.x(0), tf.y(72), 'SECTIONAL ELEVATION (FROM X)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    tvTitle: 'Project Down to Draw Plan (Top View)',
    tvInst: 'Draw 10 mm rear stem, 38 × 14 mm center bridge, and twin 10 mm front arms with 18 mm inner slot.',
    tvFormula: 'Width = 38 mm, Arms = 10 mm',
    tvElems: (tf) => [
      RC(tf.x(-69), tf.y(-35), tf.len(65), tf.len(10), COL.VIS, 2.2),
      RC(tf.x(-4), tf.y(-21), tf.len(14), tf.len(38), COL.VIS, 2.3),
      RC(tf.x(10), tf.y(-21), tf.len(60), tf.len(10), COL.VIS, 2.2),
      RC(tf.x(10), tf.y(-49), tf.len(60), tf.len(10), COL.VIS, 2.2),
      DIM(tf.x(80), tf.y(-21), tf.x(80), tf.y(-59), '38'),
      T(tf.x(0), tf.y(-74), 'PLAN (TOP VIEW)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ]
  });

  // SHEET_CH6_Q011: Summer 2025 Q.5(c) OR — Figure 2 (First Angle FV & Plan of Cast Bracket)
  PYQ_BUILDERS['SHEET_CH6_Q011'] = () => buildSectional3ViewPYQ({
    title: 'FIRST ANGLE FV & PLAN — SUMMER 2025 FIG. 2 (Q.5(c) OR — CAST BRACKET)',
    ox: 360, oy: 225, sc: 1.35, layoutNote: 'FV above XY, Plan below XY',
    metrics: [{ label: 'Base Plate', value: '140 × 85 × 18' }, { label: 'Main Boss', value: 'Ø55/Ø30 @ H=100' }, { label: 'Left Lug', value: 'W=30, H=38, Ø18' }, { label: 'Webs', value: '12 mm Thick' }],
    calcLines: ['Base 140 × 85 × 18 mm with Ø16 holes & 50×30 rear pad', 'Main cylindrical head Ø55/Ø30 (L=36) at H=100 mm with R25 neck'],
    fvTitle: 'Draw Front View (Looking from X)',
    fvInst: 'Draw 140 × 18 base, left lug (H=38, Ø18), tall column to H=100 with Ø55/Ø30 boss and 12 mm vertical web.',
    fvFormula: '140 × 127.5 mm',
    fvElems: (tf) => [
      RC(tf.x(-70), tf.y(28), tf.len(140), tf.len(18), COL.VIS, 2.3),
      RC(tf.x(-70), tf.y(66), tf.len(30), tf.len(38), COL.VIS, 2.2),
      C(tf.x(-55), tf.y(52), tf.len(9), COL.VIS, 1.9),
      C(tf.x(0), tf.y(100), tf.len(27.5), COL.VIS, 2.3), C(tf.x(0), tf.y(100), tf.len(15), COL.VIS, 2.0),
      L(tf.x(-6), tf.y(28), tf.x(-6), tf.y(73), COL.VIS, 2.0), L(tf.x(6), tf.y(28), tf.x(6), tf.y(73), COL.VIS, 2.0),
      DIM(tf.x(-70), tf.y(136), tf.x(70), tf.y(136), '140'),
      DIM(tf.x(84), tf.y(10), tf.x(84), tf.y(100), '100'),
      T(tf.x(0), tf.y(148), 'FRONT VIEW (FROM X)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    tvTitle: 'Project Down to Draw Plan (Top View)',
    tvInst: 'Draw 140 × 85 base, two Ø16 holes, rear 50×30 boss, left 30 mm ear, and 36 × 55 upper boss.',
    tvFormula: '140 × 85 mm',
    tvElems: (tf) => [
      RC(tf.x(-70), tf.y(-14), tf.len(140), tf.len(85), COL.VIS, 2.3),
      C(tf.x(-35), tf.y(-78), tf.len(8), COL.VIS, 1.8), C(tf.x(0), tf.y(-78), tf.len(8), COL.VIS, 1.8),
      RC(tf.x(-18), tf.y(-30), tf.len(36), tf.len(55), COL.VIS, 2.2),
      RC(tf.x(-70), tf.y(-42), tf.len(30), tf.len(30), COL.VIS, 2.0),
      DIM(tf.x(84), tf.y(-14), tf.x(84), tf.y(-99), '85'),
      T(tf.x(0), tf.y(-114), 'PLAN (TOP VIEW)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ]
  });

  // SHEET_CH6_Q012: Winter 2024 Q.5(b) — Fig.-1 (Sectional FV at AA, TV, RHSV)
  PYQ_BUILDERS['SHEET_CH6_Q012'] = () => buildSectional3ViewPYQ({
    title: 'SECTIONAL FV AT AA, TV & RHSV — WINTER 2024 FIG.-1 (Q.5(b))',
    ox: 315, oy: 215, sc: 1.25, rhsvLeft: true, layoutNote: 'RHSV Top-Left, Sectional FV Top-Right, TV Bottom-Right',
    metrics: [{ label: 'Base', value: '75 × 56 × 18 mm' }, { label: 'Center Dist', value: '100 mm, H=63' }, { label: 'Boss', value: 'Ø36/Ø22, H=25' }, { label: 'RHSV Place', value: 'LEFT of FV' }],
    calcLines: ['First Angle places RHSV on LEFT of FV', 'Base 75×56×18 (32×6 recess, two Ø12 holes); Boss Ø36/Ø22 at 100 mm center distance'],
    fvTitle: 'Draw Sectional Elevation at AA (Top-Right)',
    fvInst: 'Show 56×18 base with 32×6 recess, inclined arm to H=63, Ø36/Ø22 boss (H=25), and unhatched 12 mm rib.',
    fvFormula: 'L = 146 mm, H = 63 mm',
    fvElems: (tf) => [
      RC(tf.x(25), tf.y(33), tf.len(56), tf.len(18), COL.VIS, 2.2),
      RC(tf.x(37), tf.y(21), tf.len(32), tf.len(6), COL.VIS, 1.8),
      RC(tf.x(125), tf.y(78), tf.len(36), tf.len(25), COL.VIS, 2.2),
      RC(tf.x(132), tf.y(78), tf.len(22), tf.len(25), COL.VIS, 1.8),
      L(tf.x(65), tf.y(33), tf.x(125), tf.y(78), COL.VIS, 2.2),
      HAT([tf.pt(25, 15), tf.pt(37, 15), tf.pt(37, 33), tf.pt(25, 33)], 45, 5.0),
      HAT([tf.pt(125, 53), tf.pt(132, 53), tf.pt(132, 78), tf.pt(125, 78)], 45, 5.0),
      HAT([tf.pt(154, 53), tf.pt(161, 53), tf.pt(161, 78), tf.pt(154, 78)], 45, 5.0),
      DIM(tf.x(43), tf.y(90), tf.x(143), tf.y(90), '100'),
      T(tf.x(95), tf.y(104), 'SECTIONAL FV AT AA', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    tvTitle: 'Project Down to Draw Top View (Bottom-Right)',
    tvInst: 'Draw 56 × 75 base with two Ø12 holes (45 mm apart), 12 mm rib, and Ø36/Ø22 boss.',
    tvFormula: '75 × 146 mm',
    tvElems: (tf) => [
      RC(tf.x(25), tf.y(-20), tf.len(56), tf.len(75), COL.VIS, 2.2),
      C(tf.x(53), tf.y(-35), tf.len(6), COL.VIS, 1.8), C(tf.x(53), tf.y(-80), tf.len(6), COL.VIS, 1.8),
      C(tf.x(143), tf.y(-57.5), tf.len(18), COL.VIS, 2.2), C(tf.x(143), tf.y(-57.5), tf.len(11), COL.VIS, 1.9),
      RC(tf.x(81), tf.y(-51.5), tf.len(44), tf.len(12), COL.VIS, 1.8),
      T(tf.x(95), tf.y(-110), 'TOP VIEW (TV)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    svTitle: 'Project via Mitre Line to Complete RHSV (Top-Left)',
    svInst: 'Show 75 mm base width, 63 mm total height, Ø36 boss, and 12 mm rib.',
    svFormula: 'RHSV = 75 × 63 mm',
    svElems: (tf) => [
      RC(tf.x(-95), tf.y(33), tf.len(75), tf.len(18), COL.VIS, 2.3),
      RC(tf.x(-75.5), tf.y(78), tf.len(36), tf.len(25), COL.VIS, 2.2),
      RC(tf.x(-63.5), tf.y(78), tf.len(12), tf.len(45), COL.VIS, 1.9),
      T(tf.x(-58), tf.y(104), 'R.H.S.V. (1st Angle)', { anchor: 'middle', size: 10, fill: '#059669' })
    ]
  });

  // SHEET_CH6_Q014: Winter 2024 Q.5(b) OR — Fig-2 (Sectional FV at AA, TV, LHSV)
  PYQ_BUILDERS['SHEET_CH6_Q014'] = () => buildSectional3ViewPYQ({
    title: 'SECTIONAL FV AT AA, TV & LHSV — WINTER 2024 FIG-2 (Q.5(b) OR)',
    ox: 385, oy: 225, sc: 1.45, layoutNote: 'Sectional FV Top-Left, TV Bottom-Left, LHSV Top-Right',
    metrics: [{ label: 'Base', value: '70 × 50 × 12 mm' }, { label: 'Wall / Boss', value: 'H=60, R25/Ø25' }, { label: 'Boss Length', value: '30 mm' }, { label: 'Triangular Rib', value: '10 mm (Unhatched)' }],
    calcLines: ['Base 70 × 50 × 12 mm with R20 right end & two Ø12 holes', 'Upright 10 mm wall rising 60 mm to R25/Ø25 boss (L=30 mm) + 10 mm rib'],
    fvTitle: 'Draw Sectional Elevation at AA (Top-Left)',
    fvInst: 'Show 70×12 base, upright 10 mm wall, Ø25 horizontal bore in 30 mm boss, and unhatched 10 mm triangular rib.',
    fvFormula: 'L = 90 mm, H = 85 mm',
    fvElems: (tf) => [
      RC(tf.x(-115), tf.y(22), tf.len(90), tf.len(12), COL.VIS, 2.3),
      RC(tf.x(-115), tf.y(95), tf.len(30), tf.len(50), COL.VIS, 2.2),
      L(tf.x(-115), tf.y(82.5), tf.x(-85), tf.y(82.5), COL.VIS, 1.8),
      L(tf.x(-115), tf.y(57.5), tf.x(-85), tf.y(57.5), COL.VIS, 1.8),
      L(tf.x(-85), tf.y(85), tf.x(-45), tf.y(22), COL.VIS, 2.1), // triangular rib
      HAT([tf.pt(-115, 10), tf.pt(-25, 10), tf.pt(-25, 22), tf.pt(-115, 22)], 45, 5.0),
      HAT([tf.pt(-115, 82.5), tf.pt(-85, 82.5), tf.pt(-85, 95), tf.pt(-115, 95)], 45, 5.0),
      HAT([tf.pt(-115, 45), tf.pt(-85, 45), tf.pt(-85, 57.5), tf.pt(-115, 57.5)], 45, 5.0),
      T(tf.x(-70), tf.y(108), 'SECTIONAL FV AT AA', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    tvTitle: 'Project Down to Draw Top View (Bottom-Left)',
    tvInst: 'Draw 70 × 50 base with R20 rounded end, two Ø12 holes, 10 mm central rib, and 30 × 50 boss.',
    tvFormula: '90 × 50 mm',
    tvElems: (tf) => [
      RC(tf.x(-115), tf.y(-18), tf.len(70), tf.len(50), COL.VIS, 2.2),
      PL(arcPts(tf.x(-45), tf.y(-43), tf.len(20), -90, 90, 20), COL.VIS, 2.2, false),
      RC(tf.x(-115), tf.y(-18), tf.len(30), tf.len(50), COL.VIS, 2.1),
      RC(tf.x(-85), tf.y(-38), tf.len(40), tf.len(10), COL.VIS, 1.8),
      C(tf.x(-65), tf.y(-28), tf.len(6), COL.VIS, 1.7), C(tf.x(-65), tf.y(-58), tf.len(6), COL.VIS, 1.7),
      T(tf.x(-70), tf.y(-84), 'TOP VIEW (TV)', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ],
    svTitle: 'Project via Mitre Line to Complete LHSV (Top-Right)',
    svInst: 'Show 50 mm base, concentric R25 & Ø25 circles at H=60 mm, and 10 mm central rib.',
    svFormula: 'LHSV = 50 × 85 mm',
    svElems: (tf) => [
      RC(tf.x(25), tf.y(22), tf.len(50), tf.len(12), COL.VIS, 2.3),
      C(tf.x(50), tf.y(70), tf.len(25), COL.VIS, 2.3), C(tf.x(50), tf.y(70), tf.len(12.5), COL.VIS, 2.0),
      RC(tf.x(45), tf.y(45), tf.len(10), tf.len(23), COL.VIS, 1.9),
      T(tf.x(50), tf.y(108), 'L.H.S.V.', { anchor: 'middle', size: 10, fill: '#1e3a8a' })
    ]
  });

  // ===========================================================================
  // REGISTER ALL 72 PYQ BUILDERS INTO EXISTING EGD_VERIFIED_DIAGRAMS_V400
  // ===========================================================================
  function attachToVerifiedDiagrams(target) {
    if (!target) return;
    if (target.builders && typeof target.builders === 'object') {
      Object.keys(PYQ_BUILDERS).forEach((k) => {
        target.builders[k] = PYQ_BUILDERS[k];
      });
    }
    const origGet = typeof target.getModel === 'function' ? target.getModel.bind(target) : null;
    target.getModel = function (qid) {
      const key = String(qid || '').toUpperCase().trim();
      if (PYQ_BUILDERS[key]) return PYQ_BUILDERS[key]();
      return origGet ? origGet(qid) : null;
    };
  }

  if (root && root.EGD_VERIFIED_DIAGRAMS_V400) {
    attachToVerifiedDiagrams(root.EGD_VERIFIED_DIAGRAMS_V400);
  }

  const pyqApi = {
    version: '4.1.4',
    courseCode: 'BE01000061',
    builders: PYQ_BUILDERS,
    getModel: function (qid) {
      const key = String(qid || '').toUpperCase().trim();
      return PYQ_BUILDERS[key] ? PYQ_BUILDERS[key]() : null;
    },
    listSheetIds: function () {
      return Object.keys(PYQ_BUILDERS);
    },
    attachToVerifiedDiagrams: attachToVerifiedDiagrams
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = pyqApi;
  }
  if (root) {
    root.EGD_PYQ_DIAGRAMS_V414 = pyqApi;
  }
})(typeof window !== 'undefined' ? window : globalThis);


/* ==========================================================================
 * BE01000061 — PYQ-ONLY QUESTION BANK + QUESTION-SPECIFIC DRAWING BRIDGE v5.2.0
 * Source: BE01000061_Professional_Chapter_Wise_PYQ.pdf (96 entries / 7 chapters)
 * No Sheet / Assignment question records are included in this module.
 * No answer key is included: this is the question-and-drawing file only.
 * Existing EGD Interactive Sheet V408 renderer and V510 router remain required.
 * Load order: renderer -> this file -> parametric step router.
 * Existing builder geometry is preserved; question-specific source givens and
 * dimension audit metadata are added. No missing dimension values are invented.
 * ========================================================================== */
(function installBE01000061PYQOnlyV520(root) {
  'use strict';
  const baseApi = root && root.EGD_PYQ_DIAGRAMS_V414;
  if (!root || !baseApi || !baseApi.builders) {
    if (root) root.EGD_PYQ_ONLY_V520_STATUS = {ok:false, code:'PYQ_BUILDER_LIBRARY_NOT_LOADED'};
    return;
  }
  const clone = v => JSON.parse(JSON.stringify(v));
  const sourceBuilders = baseApi.builders;
  const QUESTIONS = [
  {
    "questionId": "BE01000061-CH1-Q01-WINTER-2024-Q1A",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 1,
    "sourcePdfPage": 3,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.1 (a)",
    "marks": 3,
    "questionText": "Give illustration and application of type of lines.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q01",
    "generatorId": "SHEET_CH1_Q009",
    "legacyQuestionId": "PYQ-CH1-Q009",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH1-Q02-WINTER-2024-Q1C",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 2,
    "sourcePdfPage": 3,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.1 (c)",
    "marks": 7,
    "questionText": "Construct a diagonal scale of R.F. = 1/36 showing yard, foot and inch. The scale should be long enough to measure 5 yards. Indicate on it 3 yards 2 feet 9 inches.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q02",
    "generatorId": "SHEET_CH1_Q010",
    "legacyQuestionId": "PYQ-CH1-Q010",
    "givenDimensions": [
      "R.F. = 1/36",
      "5 yards",
      "3 yards",
      "2 feet",
      "9 inches"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH1-Q03-WINTER-2024-Q2B",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 3,
    "sourcePdfPage": 3,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.2 (b)",
    "marks": 4,
    "questionText": "Construct a scale 1:50 to read up to 6 metres in metres and decimetres. Show on it a distance of 4.9 metres.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q03",
    "generatorId": "SHEET_CH1_Q011",
    "legacyQuestionId": "PYQ-CH1-Q011",
    "givenDimensions": [
      "6 metres",
      "4.9 metres",
      "1:50"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH1-Q04-SUMMER-2025-Q1A",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 4,
    "sourcePdfPage": 3,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.1 (a)",
    "marks": 3,
    "questionText": "Draw a regular pentagon and hexagon of 30 mm side using the universal method.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q04",
    "generatorId": "SHEET_CH1_Q004",
    "legacyQuestionId": "PYQ-CH1-Q004",
    "givenDimensions": [
      "30 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH1-Q05-SUMMER-2025-Q1B",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 5,
    "sourcePdfPage": 3,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.1 (b)",
    "marks": 4,
    "questionText": "The distance between two towns is 250 km and is represented by a line 50 mm long on a map. Construct a scale to read 600 km and indicate a distance of 530 km on it.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q05",
    "generatorId": "SHEET_CH1_Q005",
    "legacyQuestionId": "PYQ-CH1-Q005",
    "givenDimensions": [
      "250 km",
      "50 mm",
      "600 km",
      "530 km"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH1-Q06-SUMMER-2025-Q3A",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 6,
    "sourcePdfPage": 3,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.3 (a)",
    "marks": 3,
    "questionText": "Enlist types of lines.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH1-Q006",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH1-Q07-SUMMER-2025-Q4B",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 7,
    "sourcePdfPage": 3,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.4 (b)",
    "marks": 4,
    "questionText": "Differentiate between aligned and unidirectional systems of dimensioning.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH1-Q007",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH1-Q08-SUMMER-2025-Q5A",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 8,
    "sourcePdfPage": 3,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.5 (a)",
    "marks": 3,
    "questionText": "Define Representative Fraction. With reference to R.F., classify the scales.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH1-Q008",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH1-Q09-WINTER-2025-Q1A",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 9,
    "sourcePdfPage": 3,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.1 (a)",
    "marks": 3,
    "questionText": "Divide a 100 mm long line into 7 equal parts.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q09",
    "generatorId": "SHEET_CH1_Q002",
    "legacyQuestionId": "PYQ-CH1-Q002",
    "givenDimensions": [
      "100 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH1-Q10-WINTER-2025-Q1C",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 10,
    "sourcePdfPage": 3,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.1 (c)",
    "marks": 7,
    "questionText": "(1) Define Representative Fraction and state the use of enlarged scales. (2) Draw a diagonal scale of R.F. 1:2.5, showing centimetres and millimetres, long enough to measure up to 20 cm. Show 13.4 cm on it.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q10",
    "generatorId": "SHEET_CH1_Q003",
    "legacyQuestionId": "PYQ-CH1-Q003",
    "givenDimensions": [
      "R.F. 1:2.5",
      "20 cm",
      "13.4 cm",
      "1:2"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH1-Q11-WINTER-2025-Q3B",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 11,
    "sourcePdfPage": 3,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.3 (b)",
    "marks": 4,
    "questionText": "Draw the following 2D plane figures with given dimensions: (1) circle of radius 2.5 cm, (2) regular pentagon of side 30 mm, (3) regular hexagon of side 30 mm.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q11",
    "generatorId": "SHEET_CH4_Q007",
    "legacyQuestionId": "PYQ-CH4-Q007",
    "givenDimensions": [
      "2.5 cm",
      "30 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH1-Q12-SUMMER-2026-Q1C",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 12,
    "sourcePdfPage": 3,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.1 (c)",
    "marks": 7,
    "questionText": "On a map, the distance between two points is 14 cm and the real distance is 20 km. Draw a diagonal scale to read kilometres and hectometres, up to 25 km. Show 17.6 km on the scale.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q12",
    "generatorId": "SHEET_CH1_Q001",
    "legacyQuestionId": "PYQ-CH1-Q001",
    "givenDimensions": [
      "14 cm",
      "20 km",
      "25 km",
      "17.6 km"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH1-Q13-SUMMER-2026-Q3A",
    "chapterId": 1,
    "chapterTitle": "Introduction to Engineering Graphics, Scales & Basic Drawing",
    "chapterQuestionNumber": 13,
    "sourcePdfPage": 3,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.3 (a)",
    "marks": 3,
    "questionText": "Draw the following plane figures: (i) regular triangle, (ii) regular quadrilateral and (iii) regular pentagon.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH1-Q13",
    "generatorId": "SHEET_CH4_Q001",
    "legacyQuestionId": "PYQ-CH4-Q001",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH2-Q14-WINTER-2024-Q2C",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 1,
    "sourcePdfPage": 4,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.2 (c)",
    "marks": 7,
    "questionText": "The major and minor axes of an ellipse measure 100 mm and 70 mm respectively. Draw an ellipse by the rectangle method.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH2-Q01",
    "generatorId": "SHEET_CH2_Q009",
    "legacyQuestionId": "PYQ-CH2-Q009",
    "givenDimensions": [
      "100 mm",
      "70 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH2-Q15-WINTER-2024-Q3B",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 2,
    "sourcePdfPage": 4,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.3 (b)",
    "marks": 4,
    "questionText": "Give conic terminology with sketch.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH2-Q02",
    "generatorId": "SHEET_CH2_Q010",
    "legacyQuestionId": "PYQ-CH2-Q010",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH2-Q16-WINTER-2024-Q3AOR",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 3,
    "sourcePdfPage": 4,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.3 (a) OR",
    "marks": 3,
    "questionText": "Give classification of Engineering Curves.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH2-Q011",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH2-Q17-SUMMER-2025-Q1C",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 4,
    "sourcePdfPage": 4,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.1 (c)",
    "marks": 7,
    "questionText": "Draw an Archimedean spiral of 1.5 convolutions, the largest and smallest radii being 55 mm and 10 mm respectively. Draw tangent and normal to the spiral at a point 40 mm from the pole.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH2-Q04",
    "generatorId": "SHEET_CH2_Q006",
    "legacyQuestionId": "PYQ-CH2-Q006",
    "givenDimensions": [
      "55 mm",
      "10 mm",
      "40 mm",
      "1.5 convolutions"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH2-Q18-SUMMER-2025-Q3AOR",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 5,
    "sourcePdfPage": 4,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.3 (a) OR",
    "marks": 3,
    "questionText": "Define the following curves: involute, ellipse and cycloid.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH2-Q007",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH2-Q19-SUMMER-2025-Q5AOR",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 6,
    "sourcePdfPage": 4,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.5 (a) OR",
    "marks": 3,
    "questionText": "Enlist methods for drawing an ellipse.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH2-Q008",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH2-Q20-WINTER-2025-Q1B",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 7,
    "sourcePdfPage": 4,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.1 (b)",
    "marks": 4,
    "questionText": "Classify engineering curves. Give at least one application of each conic curve.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH2-Q003",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH2-Q21-WINTER-2025-Q2C",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 8,
    "sourcePdfPage": 4,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.2 (c)",
    "marks": 7,
    "questionText": "Draw an ellipse by the concentric-circle method, given major and minor axes of 120 mm and 80 mm respectively.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH2-Q08",
    "generatorId": "SHEET_CH2_Q004",
    "legacyQuestionId": "PYQ-CH2-Q004",
    "givenDimensions": [
      "120 mm",
      "80 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH2-Q22-WINTER-2025-Q2COR",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 9,
    "sourcePdfPage": 4,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.2 (c) OR",
    "marks": 7,
    "questionText": "Construct a logarithmic spiral for one convolution. The shortest radius vector is 10 mm and the ratio of successive radius vectors is 7/5 for a vectorial angle of 45 degrees.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH2-Q09",
    "generatorId": "SHEET_CH2_Q005",
    "legacyQuestionId": "PYQ-CH2-Q005",
    "givenDimensions": [
      "10 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH2-Q23-SUMMER-2026-Q1A",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 10,
    "sourcePdfPage": 4,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.1 (a)",
    "marks": 3,
    "questionText": "List different conics and explain how to obtain them from a right circular cone.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH2-Q10",
    "generatorId": "SHEET_CH2_Q001",
    "legacyQuestionId": "PYQ-CH2-Q001",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH2-Q24-SUMMER-2026-Q1B",
    "chapterId": 2,
    "chapterTitle": "Engineering Curves",
    "chapterQuestionNumber": 11,
    "sourcePdfPage": 4,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.1 (b)",
    "marks": 4,
    "questionText": "Draw the involute of a regular pentagon of 50 mm side.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH2-Q11",
    "generatorId": "SHEET_CH2_Q002",
    "legacyQuestionId": "PYQ-CH2-Q002",
    "givenDimensions": [
      "50 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q25-WINTER-2024-Q1B",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 1,
    "sourcePdfPage": 5,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.1 (b)",
    "marks": 4,
    "questionText": "A line PQ 70 mm long has its end P in VP and end Q in HP. The line is inclined to HP by 60 degrees and VP by 30 degrees. Draw the projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q01",
    "generatorId": "SHEET_CH3_Q012",
    "legacyQuestionId": "PYQ-CH3-Q012",
    "givenDimensions": [
      "70 mm",
      "60 degrees",
      "30 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q26-WINTER-2024-Q2COR",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 2,
    "sourcePdfPage": 5,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.2 (c) OR",
    "marks": 7,
    "questionText": "A line AB has a point P on it such that AP:PB = 1:2. The end A is in the first quadrant and is 20 mm above H.P., while the end B is in the V.P. The point P is 35 mm from H.P. The line is inclined at 30 degrees to H.P. and the elevation length of the line is 70 mm. Draw the projections of line AB and point P. Find the true length, plan length and inclination of the line with V.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q02",
    "generatorId": "SHEET_CH3_Q013",
    "legacyQuestionId": "PYQ-CH3-Q013",
    "givenDimensions": [
      "20 mm",
      "35 mm",
      "70 mm",
      "30 degrees",
      "1:2"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q27-WINTER-2024-Q3A",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 3,
    "sourcePdfPage": 5,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.3 (a)",
    "marks": 3,
    "questionText": "Draw projections of the following points: (1) A is 20 mm above HP and 25 mm in front of VP. (2) B is 35 mm behind VP and 30 mm above HP. (3) C is in HP and 15 mm in front of VP.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q03",
    "generatorId": "SHEET_CH3_Q014",
    "legacyQuestionId": "PYQ-CH3-Q014",
    "givenDimensions": [
      "20 mm",
      "25 mm",
      "35 mm",
      "30 mm",
      "15 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q28-SUMMER-2025-Q2A",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 4,
    "sourcePdfPage": 5,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.2 (a)",
    "marks": 3,
    "questionText": "Draw projections of the following points: (1) A is 25 mm above HP and 20 mm in front of VP. (2) B is 35 mm behind VP and 40 mm above HP. (3) C is in HP and 10 mm in front of VP.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q04",
    "generatorId": "SHEET_CH3_Q008",
    "legacyQuestionId": "PYQ-CH3-Q008",
    "givenDimensions": [
      "25 mm",
      "20 mm",
      "35 mm",
      "40 mm",
      "10 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q29-SUMMER-2025-Q2B",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 5,
    "sourcePdfPage": 5,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.2 (b)",
    "marks": 4,
    "questionText": "Draw projections of line AB = 85 mm inclined at 60 degrees to HP and 30 degrees to VP.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q05",
    "generatorId": "SHEET_CH3_Q009",
    "legacyQuestionId": "PYQ-CH3-Q009",
    "givenDimensions": [
      "85 mm",
      "60 degrees",
      "30 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q30-SUMMER-2025-Q2C",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 6,
    "sourcePdfPage": 5,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.2 (c)",
    "marks": 7,
    "questionText": "The distance between the end projectors of straight line PQ is 130 mm. P is 40 mm below HP and 25 mm in front of VP. Q is 75 mm above HP and 30 mm behind VP. Draw its projections and find the true length of the line.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q06",
    "generatorId": "SHEET_CH3_Q010",
    "legacyQuestionId": "PYQ-CH3-Q010",
    "givenDimensions": [
      "130 mm",
      "40 mm",
      "25 mm",
      "75 mm",
      "30 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q31-SUMMER-2025-Q2COR",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 7,
    "sourcePdfPage": 5,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.2 (c) OR",
    "marks": 7,
    "questionText": "The elevation of line AB, 80 mm long, measures 55 mm. A is 20 mm above H.P. and 10 mm in front of V.P. Draw the projections and find the true inclinations with H.P. and V.P., if B is 25 mm below H.P. and behind V.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q07",
    "generatorId": "SHEET_CH3_Q011",
    "legacyQuestionId": "PYQ-CH3-Q011",
    "givenDimensions": [
      "80 mm",
      "55 mm",
      "20 mm",
      "10 mm",
      "25 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q32-WINTER-2025-Q2A",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 8,
    "sourcePdfPage": 5,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.2 (a)",
    "marks": 3,
    "questionText": "Draw projections of the following points on the same XY line, keeping projectors 25 mm apart: (1) A is in HP and 20 mm behind VP. (2) B is 40 mm above HP and 25 mm in front of VP. (3) C is in VP and 40 mm above HP.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q08",
    "generatorId": "SHEET_CH3_Q001",
    "legacyQuestionId": "PYQ-CH3-Q001",
    "givenDimensions": [
      "25 mm",
      "20 mm",
      "40 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q33-WINTER-2025-Q2B",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 9,
    "sourcePdfPage": 5,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.2 (b)",
    "marks": 4,
    "questionText": "Draw projections of a 100 mm long line PQ inclined at 45 degrees to H.P. and 30 degrees to V.P. One endpoint P is in H.P. as well as in V.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q09",
    "generatorId": "SHEET_CH3_Q005",
    "legacyQuestionId": "PYQ-CH3-Q005",
    "givenDimensions": [
      "100 mm",
      "45 degrees",
      "30 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q34-WINTER-2025-Q3A",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 10,
    "sourcePdfPage": 5,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.3 (a)",
    "marks": 3,
    "questionText": "The distance between the end projectors of line AB is 60 mm. A is 20 mm above H.P. and 25 mm in front of V.P. B is 45 mm above H.P. and 55 mm in front of V.P. Draw the projections of line AB.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q10",
    "generatorId": "SHEET_CH3_Q006",
    "legacyQuestionId": "PYQ-CH3-Q006",
    "givenDimensions": [
      "60 mm",
      "20 mm",
      "25 mm",
      "45 mm",
      "55 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q35-WINTER-2025-Q3AOR",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 11,
    "sourcePdfPage": 5,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.3 (a) OR",
    "marks": 3,
    "questionText": "(1) Define the second quadrant. (2) Define Auxiliary Inclined Plane (AIP). (3) Draw F.V. and T.V. of a 30 mm line AB perpendicular to H.P. and parallel to V.P. Take A at any distance from H.P. and V.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q11",
    "generatorId": "SHEET_CH3_Q007",
    "legacyQuestionId": "PYQ-CH3-Q007",
    "givenDimensions": [
      "30 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q36-SUMMER-2026-Q2A",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 12,
    "sourcePdfPage": 5,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.2 (a)",
    "marks": 3,
    "questionText": "Draw projections of the following points along the same reference line, keeping 25 mm between projectors: (i) A in HP, 20 mm behind VP; (ii) B 40 mm above HP, 25 mm in front of VP; (iii) C in VP, 40 mm above HP.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q12",
    "generatorId": "SHEET_CH3_Q001",
    "legacyQuestionId": "PYQ-CH3-Q001",
    "givenDimensions": [
      "25 mm",
      "20 mm",
      "40 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q37-SUMMER-2026-Q2B",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 13,
    "sourcePdfPage": 5,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.2 (b)",
    "marks": 4,
    "questionText": "A line AB 80 mm long has endpoint A 20 mm above HP and 25 mm in front of VP. The line is inclined at 45 degrees to HP and 35 degrees to VP. Draw its projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q13",
    "generatorId": "SHEET_CH3_Q002",
    "legacyQuestionId": "PYQ-CH3-Q002",
    "givenDimensions": [
      "80 mm",
      "20 mm",
      "25 mm",
      "45 degrees",
      "35 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q38-SUMMER-2026-Q2C",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 14,
    "sourcePdfPage": 5,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.2 (c)",
    "marks": 7,
    "questionText": "A line AB is 75 mm long. One end is 50 mm in front of VP and 15 mm above HP. Its top view is 50 mm long. Draw and measure the front view. The other end is 15 mm in front of VP and above HP. Determine the true inclinations.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q14",
    "generatorId": "SHEET_CH3_Q003",
    "legacyQuestionId": "PYQ-CH3-Q003",
    "givenDimensions": [
      "75 mm",
      "50 mm",
      "15 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH3-Q39-SUMMER-2026-Q2COR",
    "chapterId": 3,
    "chapterTitle": "Projections of Points and Lines",
    "chapterQuestionNumber": 15,
    "sourcePdfPage": 5,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.2 (c) OR",
    "marks": 7,
    "questionText": "A line PQ of 80 mm is in the first quadrant. One end is 10 mm above HP and 15 mm in front of VP. The line is inclined at 40 degrees to HP and its top view makes 50 degrees with VP. Draw the line and find its true inclination with VP.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH3-Q15",
    "generatorId": "SHEET_CH3_Q004",
    "legacyQuestionId": "PYQ-CH3-Q004",
    "givenDimensions": [
      "80 mm",
      "10 mm",
      "15 mm",
      "40 degrees",
      "50 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q40-WINTER-2024-Q2A",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 1,
    "sourcePdfPage": 6,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.2 (a)",
    "marks": 3,
    "questionText": "A 30-degree/60-degree set square has its shortest side 50 mm long and is in the H.P. The top view of the set square is an isosceles triangle. Draw the projections of the set square and find its inclination with the H.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q01",
    "generatorId": "SHEET_CH4_Q015",
    "legacyQuestionId": "PYQ-CH4-Q015",
    "givenDimensions": [
      "50 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q41-WINTER-2024-Q3C",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 2,
    "sourcePdfPage": 6,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.3 (c)",
    "marks": 7,
    "questionText": "An isosceles triangle ABC having base AB = 40 mm and altitude 60 mm is resting on the H.P. on its base AB. Draw the projections of the plane when its surface is inclined to H.P. at 45 degrees and the base AB on H.P. makes an angle of 50 degrees to V.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q02",
    "generatorId": "SHEET_CH4_Q016",
    "legacyQuestionId": "PYQ-CH4-Q016",
    "givenDimensions": [
      "40 mm",
      "60 mm",
      "45 degrees",
      "50 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q42-WINTER-2024-Q4B",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 3,
    "sourcePdfPage": 6,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.4 (b)",
    "marks": 4,
    "questionText": "A rectangular plate PQRS, 25 mm x 40 mm, is in space with its shorter edge parallel to H.P. and 15 mm above it. The plate is perpendicular to V.P. and inclined to H.P. by such an angle that its plan becomes a square. Draw the projections and find its inclination with H.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q03",
    "generatorId": "SHEET_CH4_Q017",
    "legacyQuestionId": "PYQ-CH4-Q017",
    "givenDimensions": [
      "25 mm",
      "40 mm",
      "15 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q43-WINTER-2024-Q4BOR",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 4,
    "sourcePdfPage": 6,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.4 (b) OR",
    "marks": 4,
    "questionText": "ABCD is a rhombus of diagonals AC = 110 mm and BD = 70 mm. Corner A is in the H.P. and the plane is inclined to H.P. such that the plan appears to be a square. Draw the projections of the plane and find its inclination with H.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q04",
    "generatorId": "SHEET_CH4_Q018",
    "legacyQuestionId": "PYQ-CH4-Q018",
    "givenDimensions": [
      "110 mm",
      "70 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q44-WINTER-2024-Q5A",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 5,
    "sourcePdfPage": 6,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.5 (a)",
    "marks": 4,
    "questionText": "A semi-circular thin plate, 60 mm in diameter, rests on H.P. on its diameter. Its surface is inclined at 30 degrees to H.P. Draw the projections of the plate.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q05",
    "generatorId": "SHEET_CH4_Q019",
    "legacyQuestionId": "PYQ-CH4-Q019",
    "givenDimensions": [
      "60 mm",
      "30 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q45-SUMMER-2025-Q3B",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 6,
    "sourcePdfPage": 6,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.3 (b)",
    "marks": 4,
    "questionText": "ABC is a triangle with sides AB = 75 mm, BC = 60 mm and CA = 45 mm. Its longest side is in H.P. and its surface makes an angle of 45 degrees with H.P. Draw its projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q06",
    "generatorId": "SHEET_CH4_Q011",
    "legacyQuestionId": "PYQ-CH4-Q011",
    "givenDimensions": [
      "75 mm",
      "60 mm",
      "45 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q46-SUMMER-2025-Q3C",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 7,
    "sourcePdfPage": 6,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.3 (c)",
    "marks": 7,
    "questionText": "A pentagonal plate, side 25 mm, rests on H.P. on one of its corners, with the opposite edge making 30 degrees with V.P. The plate is inclined to H.P. by 45 degrees. Draw the projections of the regular pentagonal plate.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q07",
    "generatorId": "SHEET_CH4_Q012",
    "legacyQuestionId": "PYQ-CH4-Q012",
    "givenDimensions": [
      "25 mm",
      "30 degrees",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q47-SUMMER-2025-Q3BOR",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 8,
    "sourcePdfPage": 6,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.3 (b) OR",
    "marks": 4,
    "questionText": "A hexagonal plane of 30 mm side rests on V.P. on an edge such that its surface is inclined at 45 degrees to V.P. Draw its projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q08",
    "generatorId": "SHEET_CH4_Q013",
    "legacyQuestionId": "PYQ-CH4-Q013",
    "givenDimensions": [
      "30 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q48-SUMMER-2025-Q3COR",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 9,
    "sourcePdfPage": 6,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.3 (c) OR",
    "marks": 7,
    "questionText": "A circular plane, diameter 50 mm, rests with point A on its periphery on H.P. Its surface is inclined to H.P. such that its plan becomes an ellipse with minor axis 30 mm. The plan of the diameter through A is inclined at 30 degrees to V.P. and the centre is 40 mm from V.P. Draw the projections and find the inclination with H.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q09",
    "generatorId": "SHEET_CH4_Q014",
    "legacyQuestionId": "PYQ-CH4-Q014",
    "givenDimensions": [
      "r 50 mm",
      "50 mm",
      "30 mm",
      "40 mm",
      "30 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q49-WINTER-2025-Q3C",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 10,
    "sourcePdfPage": 6,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.3 (c)",
    "marks": 7,
    "questionText": "ABCD is a rhombus with diagonals AC = 110 mm and BD = 70 mm. Corner A is in H.P. and the plane is inclined to H.P. such that the plan appears to be a square. The plan of diagonal AC makes an angle of 20 degrees to V.P. Draw the projections and find the inclination with H.P. (Take scale 1:2.)",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q10",
    "generatorId": "SHEET_CH4_Q008",
    "legacyQuestionId": "PYQ-CH4-Q008",
    "givenDimensions": [
      "110 mm",
      "70 mm",
      "20 degrees",
      "1:2"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q50-WINTER-2025-Q3BOR",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 11,
    "sourcePdfPage": 6,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.3 (b) OR",
    "marks": 4,
    "questionText": "A circular plate of diameter 50 mm rests on H.P. at a point on its circumference, with its surface inclined at 45 degrees to H.P. and perpendicular to V.P. Draw its projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q11",
    "generatorId": "SHEET_CH4_Q009",
    "legacyQuestionId": "PYQ-CH4-Q009",
    "givenDimensions": [
      "r 50 mm",
      "50 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q51-WINTER-2025-Q3COR",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 12,
    "sourcePdfPage": 6,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.3 (c) OR",
    "marks": 7,
    "questionText": "A square plate PQRS of side 35 mm rests on corner P, with diagonal PR making 30 degrees with H.P. and diagonal QS inclined 60 degrees to V.P. and parallel to H.P. Draw the projections of the square plate.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q12",
    "generatorId": "SHEET_CH4_Q010",
    "legacyQuestionId": "PYQ-CH4-Q010",
    "givenDimensions": [
      "35 mm",
      "30 degrees",
      "60 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q52-SUMMER-2026-Q3B",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 13,
    "sourcePdfPage": 6,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.3 (b)",
    "marks": 4,
    "questionText": "A square lamina of 40 mm size is perpendicular to HP and inclined at 30 degrees to VP. Draw the projections. One vertical edge is 25 mm in front of VP and the bottom edge is 35 mm above HP.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q13",
    "generatorId": "SHEET_CH4_Q002",
    "legacyQuestionId": "PYQ-CH4-Q002",
    "givenDimensions": [
      "40 mm",
      "25 mm",
      "35 mm",
      "30 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q53-SUMMER-2026-Q3C",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 14,
    "sourcePdfPage": 6,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.3 (c)",
    "marks": 7,
    "questionText": "A pentagon of side 30 mm rests on the ground on one corner, with the two sides containing that corner equally inclined to the ground. The opposite side is inclined at 30 degrees to VP and parallel to HP. The surface makes 50 degrees with the ground. Draw the projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q14",
    "generatorId": "SHEET_CH4_Q003",
    "legacyQuestionId": "PYQ-CH4-Q003",
    "givenDimensions": [
      "30 mm",
      "30 degrees",
      "50 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q54-SUMMER-2026-Q3BOR",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 15,
    "sourcePdfPage": 6,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.3 (b) OR",
    "marks": 4,
    "questionText": "A triangular plate, base 40 mm and height 50 mm, is in the first quadrant with its surface perpendicular to HP and inclined 30 degrees to VP. The base is perpendicular to HP. Draw the projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q15",
    "generatorId": "SHEET_CH4_Q005",
    "legacyQuestionId": "PYQ-CH4-Q005",
    "givenDimensions": [
      "40 mm",
      "50 mm",
      "30 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH4-Q55-SUMMER-2026-Q3COR",
    "chapterId": 4,
    "chapterTitle": "Projections of Planes",
    "chapterQuestionNumber": 16,
    "sourcePdfPage": 6,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.3 (c) OR",
    "marks": 7,
    "questionText": "A circular lamina, diameter 50 mm, rests above HP on a point P on its circumference. Its plane is inclined at 45 degrees to HP and the top view of diameter PQ makes 50 degrees with VP. Draw the projections of the lamina.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH4-Q16",
    "generatorId": "SHEET_CH4_Q006",
    "legacyQuestionId": "PYQ-CH4-Q006",
    "givenDimensions": [
      "r 50 mm",
      "50 mm",
      "45 degrees",
      "50 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q56-WINTER-2024-Q3BOR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 1,
    "sourcePdfPage": 7,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.3 (b) OR",
    "marks": 4,
    "questionText": "A cylinder, diameter of base 60 mm and height 70 mm, has a point on the periphery of its base in V.P. The axis of the cylinder is inclined to V.P. by 45 degrees and parallel to H.P. Draw the projections of the cylinder.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q01",
    "generatorId": "SHEET_CH5_Q016",
    "legacyQuestionId": "PYQ-CH5-Q016",
    "givenDimensions": [
      "60 mm",
      "70 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q57-WINTER-2024-Q3COR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 2,
    "sourcePdfPage": 7,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.3 (c) OR",
    "marks": 7,
    "questionText": "A cone, diameter of base 60 mm and height 70 mm, has one of its generators in H.P. and makes an angle of 45 degrees with V.P. Draw the projections of the cone when the apex is towards the observer.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q02",
    "generatorId": "SHEET_CH5_Q017",
    "legacyQuestionId": "PYQ-CH5-Q017",
    "givenDimensions": [
      "60 mm",
      "70 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q58-WINTER-2024-Q4A",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 3,
    "sourcePdfPage": 7,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.4 (a)",
    "marks": 3,
    "questionText": "Draw sketches of: truncated cylinder, frustum of a cone and frustum of a square pyramid.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q03",
    "generatorId": "SHEET_CH5_Q018",
    "legacyQuestionId": "PYQ-CH5-Q018",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q59-WINTER-2024-Q4C",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 4,
    "sourcePdfPage": 7,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.4 (c)",
    "marks": 7,
    "questionText": "A pentagonal pyramid, base side 40 mm and height 80 mm, rests on H.P. on its base with one base edge away from V.P. parallel to V.P. It is cut by an A.I.P. bisecting the axis, with the section plane 20 mm from the apex. Draw the elevation, sectional plan and true shape of the section. Find the inclination of the section plane with H.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q04",
    "generatorId": "SHEET_CH5_Q019",
    "legacyQuestionId": "PYQ-CH5-Q019",
    "givenDimensions": [
      "40 mm",
      "80 mm",
      "20 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q60-WINTER-2024-Q4AOR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 5,
    "sourcePdfPage": 7,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.4 (a) OR",
    "marks": 3,
    "questionText": "Give different types of section planes.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH5-Q020",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH5-Q61-SUMMER-2025-Q4A",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 6,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.4 (a)",
    "marks": 3,
    "questionText": "Classify solids with shape sketches.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q06",
    "generatorId": "SHEET_CH5_Q010",
    "legacyQuestionId": "PYQ-CH5-Q010",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q62-SUMMER-2025-Q4C",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 7,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.4 (c)",
    "marks": 7,
    "questionText": "A square pyramid, base side 35 mm and axis length 50 mm, lies on H.P. on one of its triangular faces. Draw its projections when the base edge contained by the triangular face on H.P. makes an angle of 45 degrees with V.P., keeping the apex towards the observer.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q07",
    "generatorId": "SHEET_CH5_Q011",
    "legacyQuestionId": "PYQ-CH5-Q011",
    "givenDimensions": [
      "35 mm",
      "50 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q63-SUMMER-2025-Q4AOR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 8,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.4 (a) OR",
    "marks": 3,
    "questionText": "Differentiate between: (1) square pyramid and tetrahedron, (2) cube and square prism.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH5-Q012",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH5-Q64-SUMMER-2025-Q4BOR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 9,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.4 (b) OR",
    "marks": 4,
    "questionText": "A cone, 40 mm diameter and 50 mm axis, rests on one generator on H.P. Draw its projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q09",
    "generatorId": "SHEET_CH5_Q013",
    "legacyQuestionId": "PYQ-CH5-Q013",
    "givenDimensions": [
      "40 mm",
      "50 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q65-SUMMER-2025-Q4COR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 10,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.4 (c) OR",
    "marks": 7,
    "questionText": "A hexagonal prism, base edge 20 mm and axis 50 mm long, rests with its base on H.P. such that one rectangular face is parallel to V.P. It is cut by a plane perpendicular to V.P., inclined at 45 degrees to H.P. and passing through the right corner of the top face. Draw the sectional top view.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q10",
    "generatorId": "SHEET_CH5_Q014",
    "legacyQuestionId": "PYQ-CH5-Q014",
    "givenDimensions": [
      "20 mm",
      "50 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q66-SUMMER-2025-Q5B",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 11,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.5 (b)",
    "marks": 4,
    "questionText": "Differentiate between prism and pyramid.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH5-Q015",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH5-Q67-WINTER-2025-Q4A",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 12,
    "sourcePdfPage": 7,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.4 (a)",
    "marks": 3,
    "questionText": "Classify solids in detail.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH5-Q001",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH5-Q68-WINTER-2025-Q4C",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 13,
    "sourcePdfPage": 7,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.4 (c)",
    "marks": 7,
    "questionText": "A hexagonal pyramid, base side 25 mm and axis 55 mm long, has one slant edge on H.P. This slant edge is inclined at 45 degrees to V.P. Draw its projections when the apex is nearer to V.P.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q13",
    "generatorId": "SHEET_CH5_Q007",
    "legacyQuestionId": "PYQ-CH5-Q007",
    "givenDimensions": [
      "25 mm",
      "55 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q69-WINTER-2025-Q4AOR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 14,
    "sourcePdfPage": 7,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.4 (a) OR",
    "marks": 3,
    "questionText": "Name the solids: (1) a pyramid with triangular base and all sides of base and faces equal, (2) a prism with square base and all sides of bases and faces equal, (3) a solid with two equal-size circular bases.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH5-Q008",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH5-Q70-WINTER-2025-Q4COR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 15,
    "sourcePdfPage": 7,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.4 (c) OR",
    "marks": 7,
    "questionText": "A cone, base diameter 80 mm and axis length 80 mm, rests on its base on H.P. It is cut by an AIP inclined at 45 degrees to H.P. and cutting the axis 30 mm from the apex. Draw front view, sectional top view and true shape of the section.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q15",
    "generatorId": "SHEET_CH5_Q009",
    "legacyQuestionId": "PYQ-CH5-Q009",
    "givenDimensions": [
      "r 80 mm",
      "80 mm",
      "30 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q71-SUMMER-2026-Q4A",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 16,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.4 (a)",
    "marks": 3,
    "questionText": "Classify solids in detail.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH5-Q001",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH5-Q72-SUMMER-2026-Q4B",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 17,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.4 (b)",
    "marks": 4,
    "questionText": "A square prism of side 40 mm and height 70 mm rests on HP with one rectangular face inclined at 60 degrees to VP. The nearest vertical edge is 20 mm in front of VP. Draw its projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q17",
    "generatorId": "SHEET_CH5_Q002",
    "legacyQuestionId": "PYQ-CH5-Q002",
    "givenDimensions": [
      "40 mm",
      "70 mm",
      "20 mm",
      "60 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q73-SUMMER-2026-Q4C",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 18,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.4 (c)",
    "marks": 7,
    "questionText": "A cone of base diameter 50 mm and height 60 mm has one generator on HP. Its axis is seen at 45 degrees to the XY line in top view and the apex is nearer to VP. Draw the projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q18",
    "generatorId": "SHEET_CH5_Q003",
    "legacyQuestionId": "PYQ-CH5-Q003",
    "givenDimensions": [
      "r 50 mm",
      "50 mm",
      "60 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q74-SUMMER-2026-Q4AOR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 19,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.4 (a) OR",
    "marks": 3,
    "questionText": "Differentiate between polyhedra and solids of revolution.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH5-Q004",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH5-Q75-SUMMER-2026-Q4BOR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 20,
    "sourcePdfPage": 7,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.4 (b) OR",
    "marks": 4,
    "questionText": "A hexagonal pyramid, base side 30 mm and height 60 mm, rests with its base on HP such that one base edge is parallel to and 10 mm in front of VP. Draw its projections.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q20",
    "generatorId": "SHEET_CH5_Q005",
    "legacyQuestionId": "PYQ-CH5-Q005",
    "givenDimensions": [
      "30 mm",
      "60 mm",
      "10 mm"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH5-Q76-SUMMER-2026-Q4COR",
    "chapterId": 5,
    "chapterTitle": "Projections and Sections of Solids",
    "chapterQuestionNumber": 21,
    "sourcePdfPage": 8,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.4 (c) OR",
    "marks": 7,
    "questionText": "A pentagonal pyramid, base side 30 mm and height 60 mm, rests with its base on HP. One base edge is perpendicular to VP. A section plane perpendicular to VP and inclined at 45 degrees to HP bisects the axis. Draw the sectional top view, front view and true shape of the section.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH5-Q21",
    "generatorId": "SHEET_CH5_Q006",
    "legacyQuestionId": "PYQ-CH5-Q006",
    "givenDimensions": [
      "30 mm",
      "60 mm",
      "45 degrees"
    ],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH6-Q77-WINTER-2024-Q5B",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 1,
    "sourcePdfPage": 9,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.5 (b)",
    "marks": 10,
    "questionText": "Figure 1 shows the pictorial view of an object. Using any one dimensioning method, draw: (a) sectional elevation at AA, (b) top view and (c) right-hand side view.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH6-Q01",
    "generatorId": "SHEET_CH6_Q012",
    "legacyQuestionId": "PYQ-CH6-Q012",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH6-Q78-WINTER-2024-Q5AOR",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 2,
    "sourcePdfPage": 9,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.5 (a) OR",
    "marks": 4,
    "questionText": "(1) Give symbols for methods of projection. (2) Give the difference between the two-dimensional methods with drawing.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH6-Q02",
    "generatorId": "SHEET_CH6_Q013",
    "legacyQuestionId": "PYQ-CH6-Q013",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH6-Q79-WINTER-2024-Q5BOR",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 3,
    "sourcePdfPage": 9,
    "sourcePaper": "Winter 2024",
    "sourceExamQuestion": "Q.5 (b) OR",
    "marks": 10,
    "questionText": "Figure 2 shows the pictorial view of an object. Using any one dimensioning method, draw: (a) sectional elevation at AA, (b) top view and (c) left-hand side view.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH6-Q03",
    "generatorId": "SHEET_CH6_Q014",
    "legacyQuestionId": "PYQ-CH6-Q014",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH6-Q80-SUMMER-2025-Q5C",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 4,
    "sourcePdfPage": 10,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.5 (c)",
    "marks": 7,
    "questionText": "Figure 1 shows the pictorial view of an object. Draw the sectional elevation from X and the plan. The arrow in Figure 1 shows the X direction.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH6-Q04",
    "generatorId": "SHEET_CH6_Q010",
    "legacyQuestionId": "PYQ-CH6-Q010",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH6-Q81-SUMMER-2025-Q5BOR",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 5,
    "sourcePdfPage": 10,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.5 (b) OR",
    "marks": 4,
    "questionText": "Write a comparison between first-angle and third-angle projection methods.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH6-Q004",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH6-Q82-SUMMER-2025-Q5COR",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 6,
    "sourcePdfPage": 10,
    "sourcePaper": "Summer 2025",
    "sourceExamQuestion": "Q.5 (c) OR",
    "marks": 7,
    "questionText": "Draw the front view looking from the X direction and the plan of the object shown in Figure 2 using the first-angle projection method.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH6-Q06",
    "generatorId": "SHEET_CH6_Q011",
    "legacyQuestionId": "PYQ-CH6-Q011",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH6-Q83-WINTER-2025-Q4B",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 7,
    "sourcePdfPage": 10,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.4 (b)",
    "marks": 4,
    "questionText": "(1) Explain the concept of orthographic projection. (2) Classify orthographic projections.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH6-Q007",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH6-Q84-WINTER-2025-Q4BOR",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 8,
    "sourcePdfPage": 10,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.4 (b) OR",
    "marks": 4,
    "questionText": "Write four differences between first-angle and third-angle projection methods.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH6-Q004",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH6-Q85-WINTER-2025-Q5B",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 9,
    "sourcePdfPage": 11,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.5 (b)",
    "marks": 4,
    "questionText": "Using the first-angle projection method, draw the front view and top view of the object given in Figure 1.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH6-Q09",
    "generatorId": "SHEET_CH6_Q008",
    "legacyQuestionId": "PYQ-CH6-Q008",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH6-Q86-WINTER-2025-Q5BOR",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 10,
    "sourcePdfPage": 11,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.5 (b) OR",
    "marks": 4,
    "questionText": "Using the third-angle projection method, draw the front view and right-hand side view of the object given in Figure 2.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH6-Q10",
    "generatorId": "SHEET_CH6_Q009",
    "legacyQuestionId": "PYQ-CH6-Q009",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH6-Q87-SUMMER-2026-Q5A",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 11,
    "sourcePdfPage": 11,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.5 (a)",
    "marks": 3,
    "questionText": "State three fundamental rules for hatching (section lining).",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH6-Q001",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH6-Q88-SUMMER-2026-Q5B",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 12,
    "sourcePdfPage": 11,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.5 (b)",
    "marks": 4,
    "questionText": "Give reasons for not using second-angle and fourth-angle projections in practice.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH6-Q002",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH6-Q89-SUMMER-2026-Q5C",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 13,
    "sourcePdfPage": 12,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.5 (c)",
    "marks": 7,
    "questionText": "Draw the full sectional front view, top view and left-hand side view of the object shown in Figure 1.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH6-Q13",
    "generatorId": "SHEET_CH6_Q003",
    "legacyQuestionId": "PYQ-CH6-Q003",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH6-Q90-SUMMER-2026-Q5AOR",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 14,
    "sourcePdfPage": 12,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.5 (a) OR",
    "marks": 3,
    "questionText": "Differentiate between first-angle and third-angle projection methods.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH6-Q004",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH6-Q91-SUMMER-2026-Q5BOR",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 15,
    "sourcePdfPage": 12,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.5 (b) OR",
    "marks": 4,
    "questionText": "Explain the purpose and need for sectional views.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH6-Q005",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH6-Q92-SUMMER-2026-Q5COR",
    "chapterId": 6,
    "chapterTitle": "Orthographic Projections and Sectional Views",
    "chapterQuestionNumber": 16,
    "sourcePdfPage": 12,
    "sourcePaper": "Summer 2026",
    "sourceExamQuestion": "Q.5 (c) OR",
    "marks": 7,
    "questionText": "Draw the full sectional front view, top view and left-hand side view of the object shown in Figure 2.",
    "questionType": "DRAWING_OR_SKETCH",
    "requiresDrawing": true,
    "diagramId": "GTU-PYQ-CH6-Q16",
    "generatorId": "SHEET_CH6_Q006",
    "legacyQuestionId": "PYQ-CH6-Q006",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "BUILDER_MATCHED_NOT_INDEPENDENTLY_GEOMETRY_CERTIFIED"
  },
  {
    "questionId": "BE01000061-CH7-Q93-WINTER-2025-Q5A",
    "chapterId": 7,
    "chapterTitle": "Computer Aided Drawing (AutoCAD)",
    "chapterQuestionNumber": 1,
    "sourcePdfPage": 13,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.5 (a)",
    "marks": 3,
    "questionText": "Write three industrial applications of AutoCAD.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH7-Q001",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH7-Q94-WINTER-2025-Q5C",
    "chapterId": 7,
    "chapterTitle": "Computer Aided Drawing (AutoCAD)",
    "chapterQuestionNumber": 2,
    "sourcePdfPage": 13,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.5 (c)",
    "marks": 7,
    "questionText": "List the seven essential commands of the Modify panel in AutoCAD, state their uses and explain their execution in the workspace.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH7-Q002",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH7-Q95-WINTER-2025-Q5AOR",
    "chapterId": 7,
    "chapterTitle": "Computer Aided Drawing (AutoCAD)",
    "chapterQuestionNumber": 3,
    "sourcePdfPage": 13,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.5 (a) OR",
    "marks": 3,
    "questionText": "Write three advantages of AutoCAD over conventional manual drawing.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH7-Q003",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  },
  {
    "questionId": "BE01000061-CH7-Q96-WINTER-2025-Q5COR",
    "chapterId": 7,
    "chapterTitle": "Computer Aided Drawing (AutoCAD)",
    "chapterQuestionNumber": 4,
    "sourcePdfPage": 13,
    "sourcePaper": "Winter 2025",
    "sourceExamQuestion": "Q.5 (c) OR",
    "marks": 7,
    "questionText": "Write the names of the following AutoCAD command symbols, state their uses and explain their execution.",
    "questionType": "THEORY",
    "requiresDrawing": false,
    "diagramId": null,
    "generatorId": null,
    "legacyQuestionId": "PYQ-CH7-Q004",
    "givenDimensions": [],
    "mappingSource": "PDF_96_QUESTION_BANK_TO_EXISTING_72_PYQ_BUILDER_AUDIT",
    "mappingStatus": "THEORY_NO_DIAGRAM_REQUIRED"
  }
];
  const byQuestionId = new Map(QUESTIONS.map(q => [q.questionId, q]));
  const byDiagramId = new Map(QUESTIONS.filter(q => q.diagramId).map(q => [q.diagramId, q]));
  const activeQuestionBuilderIds = [...new Set(QUESTIONS.filter(q => q.requiresDrawing).map(q => q.generatorId))];
  const byGenerator = new Map();
  QUESTIONS.filter(q => q.requiresDrawing).forEach(q => { if (!byGenerator.has(q.generatorId)) byGenerator.set(q.generatorId, []); byGenerator.get(q.generatorId).push(q); });
  const aliasBuilders = {};
  QUESTIONS.filter(q => q.requiresDrawing).forEach(q => {
    aliasBuilders[q.diagramId] = function () { return buildQuestionModel(q.questionId); };
  });

  function countDimensionPrimitives(model) {
    return (model.steps || []).reduce((n, st) => n + (st.elements || []).filter(e => e && (e.type === 'dimension' || e.isDim)).length, 0);
  }
  function normalizeDimensionExtensions(model) {
    (model.steps || []).forEach(st => (st.elements || []).forEach(e => {
      ['extStart1','extStart2'].forEach(k => {
        if (Array.isArray(e[k]) && e[k].length >= 2) e[k] = {x:Number(e[k][0]), y:Number(e[k][1])};
      });
    }));
  }
  function dimensionLinesFor(q, model) {
    const rows = [];
    (q.givenDimensions || []).forEach(v => { if (!rows.includes(v)) rows.push(v); });
    (model.metrics || []).forEach(m => {
      if (m && m.label && m.value) {
        const s = `${m.label}: ${m.value}`;
        if (!rows.includes(s)) rows.push(s);
      }
    });
    return rows;
  }
  function addDimensionDataAnnotation(q, model) {
    const existingCount = countDimensionPrimitives(model);
    const details = dimensionLinesFor(q, model);
    model.dimensionAudit = {
      sourceGivenDimensionCount: (q.givenDimensions || []).length,
      existingDimensionPrimitiveCount: existingCount,
      dimensionDataNotes: details,
      dimensionArrowReview: existingCount > 0 ? 'HAS_SOURCE_DIMENSION_PRIMITIVES_REQUIRES_VISUAL_CHECK' : ((q.givenDimensions || []).length ? 'GIVEN_DATA_NOTE_ADDED_DIMENSION_ARROWS_STILL_REQUIRE_VISUAL_REVIEW' : 'NOT_APPLICABLE_OR_SOURCE_HAS_NO_NUMERIC_GIVENS')
    };
    model.sourceQuestion = { questionId:q.questionId, chapterId:q.chapterId, sourcePaper:q.sourcePaper, sourceExamQuestion:q.sourceExamQuestion, sourcePdfPage:q.sourcePdfPage, questionText:q.questionText };
    model.givenDimensions = clone(q.givenDimensions || []);
    if (!details.length) return model;
    const first = details.join(' | ');
    model.metrics = [{label:'Given dimensions / data', value:first.slice(0,180)}].concat((model.metrics || []).filter(m => m && m.label !== 'Given dimensions / data').slice(0,3));
    // If the source model has no dimension arrows, add a non-geometric given-data note
    // in a reserved strip below the drawing. This does NOT pretend to be a dimension line.
    if (existingCount === 0) {
      const vb = model.viewBox || {minX:0,minY:0,width:720,height:420};
      const minX = Number(vb.minX || 0), minY = Number(vb.minY || 0);
      const oldH = Number(vb.height || 420);
      const maxChars = 92, wrapped = [];
      let line = '';
      details.forEach(s => {
        const item = String(s);
        if (line && (line + ' | ' + item).length > maxChars) { wrapped.push(line); line = item; }
        else line = line ? line + ' | ' + item : item;
      });
      if (line) wrapped.push(line);
      const shown = wrapped.slice(0,3);
      model.steps = model.steps || [];
      if (!model.steps.length) model.steps.push({phase:'Question dimensions',title:'Show exact source givens',elements:[]});
      const finalStep = model.steps[model.steps.length-1];
      finalStep.elements = finalStep.elements || [];
      finalStep.elements.push({type:'text',x:minX+10,y:minY+oldH+14,text:'GIVEN DATA (FROM QUESTION)',size:9.2,weight:'700',fill:'#0f172a',anchor:'start'});
      shown.forEach((s,i) => finalStep.elements.push({type:'text',x:minX+10,y:minY+oldH+27+(i*11),text:s,size:8.1,weight:'600',fill:'#334155',anchor:'start'}));
      model.viewBox = Object.assign({},vb,{height:oldH+58});
      model.dimensionAudit.dimensionArrowReview = 'GIVEN_DATA_NOTE_ADDED_NO_FALSE_DIMENSION_ARROWS_CLAIM';
    }
    return model;
  }
  function buildQuestionModel(questionId) {
    const q = byQuestionId.get(String(questionId)) || byDiagramId.get(String(questionId)) || QUESTIONS.find(x => x.generatorId === String(questionId));
    if (!q || !q.requiresDrawing) return null;
    const builder = sourceBuilders[q.generatorId];
    if (typeof builder !== 'function') return null;
    const model = clone(builder());
    normalizeDimensionExtensions(model);
    model.diagramId = q.diagramId;
    model.generatorId = q.generatorId;
    model.questionId = q.questionId;
    model.chapterId = q.chapterId;
    model.metrics = Array.isArray(model.metrics) ? model.metrics : [];
    return addDimensionDataAnnotation(q, model);
  }

  // Convert each individual vector primitive to one drafting operation. Polygon/polyline
  // edges are separated; exact curved paths remain one compass/French-curve operation.
  function splitVertices(el) {
    const pts = Array.isArray(el.points) ? el.points : [];
    if (pts.length < 2) return [el];
    const out=[];
    for(let i=1;i<pts.length;i++) out.push(Object.assign({},el,{type:'line',x1:pts[i-1][0],y1:pts[i-1][1],x2:pts[i][0],y2:pts[i][1],points:undefined}));
    if(el.type==='polygon' && pts.length>2) out.push(Object.assign({},el,{type:'line',x1:pts[pts.length-1][0],y1:pts[pts.length-1][1],x2:pts[0][0],y2:pts[0][1],points:undefined}));
    return out;
  }
  function splitLinearPath(el) {
    const d=String(el.d||''); if(!d || /[CQSA]/i.test(d)) return [el];
    const t=d.match(/[MLZmlz]|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/ig)||[]; const p=[]; let i=0,cmd='';
    while(i<t.length){ if(/^[MLZ]$/i.test(t[i])){cmd=t[i++].toUpperCase();if(cmd==='Z')break;} else if(i+1<t.length){const x=Number(t[i++]),y=Number(t[i++]);if(Number.isFinite(x)&&Number.isFinite(y))p.push([x,y]);}else break; if(cmd==='M')cmd='L';}
    if(p.length<2)return [el]; const out=[]; for(let j=1;j<p.length;j++)out.push(Object.assign({},el,{type:'line',x1:p[j-1][0],y1:p[j-1][1],x2:p[j][0],y2:p[j][1],d:undefined})); if(/z/i.test(d))out.push(Object.assign({},el,{type:'line',x1:p[p.length-1][0],y1:p[p.length-1][1],x2:p[0][0],y2:p[0][1],d:undefined})); return out;
  }
  function typeTitle(e,n) { if(e.type==='dimension'||e.isDim)return `Add dimension ${e.text||''}`.trim(); if(e.type==='point')return `Mark point ${e.label||e.name||n}`; if(e.type==='text')return `Write label ${e.text||''}`.trim(); if(e.type==='line')return e.isConst?'Draw one light construction line':'Draw one visible line segment'; if(e.type==='hatch')return 'Apply section hatching'; if(['circle','ellipse','arc','path'].includes(e.type))return `Draw one exact ${e.type} curve`; return `Draw one ${e.type} element`; }
  function instruction(e,gu) {
    if(e.type==='line') return gu ? (e.isConst?'2H પેન્સિલથી એક હળવી construction/projector line દોરો.':'HB પેન્સિલ અને સ્કેલથી એક visible line દોરો.') : (e.isConst?'Draw one light construction/projector line using a 2H pencil.':'Draw one visible line using an HB pencil and scale.');
    if(e.type==='point') return gu?'આપેલા સ્થાન પર એક ચોક્કસ બિંદુ મૂકો અને તેનું નામ લખો.':'Mark one precise point at the supplied coordinate and label it.';
    if(e.type==='dimension'||e.isDim) return gu?`આપેલું ${e.text||''} માપ dimension line અને arrowheads સાથે દર્શાવો.`:`Show dimension ${e.text||''} with extension lines and arrowheads.`;
    if(e.type==='hatch') return gu?'કાપેલા ભાગની અંદર સમાન અંતરે પાતળી હેચિંગ દોરો.':'Draw evenly spaced thin hatching only inside the cut surface.';
    if(e.type==='text') return gu?`ચિત્ર ઢંકાય નહીં તે રીતે “${e.text||''}” લખો.`:`Write “${e.text||''}” without covering the geometry.`;
    if(['circle','ellipse','arc','path'].includes(e.type)) return gu?`પરિકર અથવા French curve વડે આ એક જ ${e.type} stroke દોરો.`:`Draw this single exact ${e.type} stroke using a compass or French curve.`;
    return gu?`એક ${e.type} drawing operation અલગથી પૂર્ણ કરો.`:`Complete this one ${e.type} drawing operation separately.`;
  }
  function getAtomicQuestionModel(questionId) {
    const q=byQuestionId.get(String(questionId)) || byDiagramId.get(String(questionId));
    const model=buildQuestionModel(questionId); if(!q || !model) return null;
    const atomic=[];
    (model.steps||[]).forEach((st,si)=>{ (st.elements||[]).forEach((el,ei)=>{
      const pieces=el.type==='polygon'||el.type==='polyline'?splitVertices(el):(el.type==='path'?splitLinearPath(el):[el]);
      pieces.forEach((piece,pi)=>{const n=atomic.length+1; const title=typeTitle(piece,n); const e=instruction(piece,false),g=instruction(piece,true); atomic.push({stepNumber:n,totalSteps:0,sourceStage:si+1,phase:st.phase||`Stage ${si+1}`,operationType:piece.type,title,instruction_en:e,instruction_gu:g,instruction:e,en:e,gu:g,formula:st.formula||'',tip:st.tip||'',elements:[Object.assign({},clone(piece),{id:`${q.diagramId}-S${n}`})]});});
    });});
    atomic.forEach(s=>s.totalSteps=atomic.length);
    model.steps=atomic; model.totalSteps=atomic.length; model.stepGranularity='ONE_VECTOR_PRIMITIVE_OR_ONE_POLYGON_EDGE_PER_STEP'; return model;
  }

  const api = {
    version:'5.2.0', courseCode:'BE01000061', sourcePdf:'BE01000061_Professional_Chapter_Wise_PYQ.pdf',
    questionCount:QUESTIONS.length, drawingQuestionCount:QUESTIONS.filter(q=>q.requiresDrawing).length,
    uniqueGeneratorCount:activeQuestionBuilderIds.length, questions:QUESTIONS, builders:aliasBuilders,
    getQuestion:id=>byQuestionId.get(String(id))||byDiagramId.get(String(id))||null,
    getQuestionsByChapter:ch=>QUESTIONS.filter(q=>Number(q.chapterId)===Number(ch)),
    listQuestionIds:()=>QUESTIONS.map(q=>q.questionId), listDiagramIds:()=>QUESTIONS.filter(q=>q.requiresDrawing).map(q=>q.diagramId),
    listSheetIds:()=>QUESTIONS.filter(q=>q.requiresDrawing).map(q=>q.diagramId),
    getModel:id=>buildQuestionModel(id), getQuestionModel:id=>buildQuestionModel(id),
    getAtomicQuestionModel:id=>getAtomicQuestionModel(id),
    getDimensionAudit:id=>{const m=buildQuestionModel(id);return m?clone(m.dimensionAudit):null;},
    getAuditSummary:()=>{const drawings=QUESTIONS.filter(q=>q.requiresDrawing);return {questionCount:QUESTIONS.length,drawingQuestionCount:drawings.length,theoryQuestionCount:QUESTIONS.length-drawings.length,uniqueDiagramIds:new Set(drawings.map(q=>q.diagramId)).size,uniqueGeneratorIds:activeQuestionBuilderIds.length,sourcePdfPages:13,sourceScope:'ONLY_THE_96_ENTRIES_IN_THE_CHAPTER_WISE_PDF'};}
  };

  // Keep the legacy diagram-library facade but restrict its public PYQ builder list to
  // exactly the 96-question PDF. Every drawing record receives its own diagram alias.
  baseApi.builders = aliasBuilders;
  baseApi.getModel = id => buildQuestionModel(id);
  baseApi.listSheetIds = () => api.listSheetIds();
  baseApi.listQuestionIds = () => api.listQuestionIds();
  baseApi.getQuestion = api.getQuestion;
  baseApi.getQuestionsByChapter = api.getQuestionsByChapter;
  baseApi.getAtomicQuestionModel = api.getAtomicQuestionModel;
  baseApi.questionBank = QUESTIONS;
  baseApi.pyqOnlyVersion = '5.2.0';
  root.EGD_PYQ_ONLY_V520 = api;
  root.EGD_PYQ_ONLY_V520_STATUS = {ok:true,questionCount:96,drawingQuestionCount:71,uniqueGeneratorCount:70,design:'EXISTING_RENDERER_DESIGN_PRESERVED',sourceScope:'CHAPTER_WISE_PYQ_PDF_ONLY'};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
