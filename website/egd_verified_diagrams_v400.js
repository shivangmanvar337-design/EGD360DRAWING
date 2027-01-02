/* ============================================================================
 * EGD DRAFTING STUDIO v4.0.0 — VERIFIED INTERACTIVE SHEET VECTOR DIAGRAMS
 * Source: GEC_Rajkot_EGD_Complete_Solutions.pdf (Experiments 2 to 8, 45 Questions)
 * Engineering coordinates in mm, uniform 1:1 scale transform, BIS SP-46 styles.
 * ============================================================================ */
(function (root) {
  'use strict';

  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  const r2 = (n) => Math.round(n * 100) / 100;

  // Color & BIS line-weight palette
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

  // Uniform 1:1 mm -> SVG transform (y increases upward in mm, downward in SVG)
  function makeTransform(originX, originY, scale) {
    return {
      s: scale,
      ox: originX,
      oy: originY,
      pt: (x, y) => [r2(originX + x * scale), r2(originY - y * scale)],
      x: (x) => r2(originX + x * scale),
      y: (y) => r2(originY - y * scale),
      len: (d) => r2(d * scale)
    };
  }

  // Element helpers
  const L = (x1, y1, x2, y2, stroke, sw, dash, extra) => Object.assign({
    type: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2),
    stroke: stroke || COL.VIS, strokeWidth: sw || 2.0,
    strokeDasharray: dash || null
  }, extra || {});

  const C = (cx, cy, r, stroke, sw, fill, dash, extra) => Object.assign({
    type: 'circle', cx: r2(cx), cy: r2(cy), r: r2(r),
    stroke: stroke || COL.VIS, strokeWidth: sw || 1.6,
    fill: fill || 'none', strokeDasharray: dash || null
  }, extra || {});

  const PT = (x, y, fill, r, extra) => Object.assign({
    type: 'point', x: r2(x), y: r2(y), fill: fill || COL.CEN, r: r || 3.2
  }, extra || {});

  const PL = (pts, stroke, sw, closed, dash, extra) => Object.assign({
    type: closed ? 'polygon' : 'polyline',
    points: pts.map(p => [r2(p[0]), r2(p[1])]),
    stroke: stroke || COL.VIS, strokeWidth: sw || 2.2,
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

  // Arc in SVG coords given center, radius, and math-Y-up start/end angles (deg, CCW)
  // Samples as smooth polyline when needed or native SVG arc
  function arcPoly(cx, cy, r, degStart, degEnd, nPts) {
    const n = Math.max(12, nPts || 28);
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = (degStart + (degEnd - degStart) * (i / n)) * D2R;
      pts.push([r2(cx + r * Math.cos(a)), r2(cy - r * Math.sin(a))]);
    }
    return pts;
  }

  // Native SVG arc using math-Y-up angles (CCW from +X)
  function svgArcMath(cx, cy, r, mathStartDeg, mathEndDeg, stroke, sw, dash, extra) {
    // In SVG Y-down, math angle theta maps to SVG angle -theta
    const s1 = -mathStartDeg;
    const s2 = -mathEndDeg;
    const delta = mathEndDeg - mathStartDeg;
    const sweepFlag = delta >= 0 ? 0 : 1; // CCW in math-Y-up is sweepFlag=0 in SVG Y-down
    const largeArcFlag = Math.abs(delta) > 180 ? 1 : 0;
    return Object.assign({
      type: 'arc', cx: r2(cx), cy: r2(cy), r: r2(r),
      startAngle: r2(s1), endAngle: r2(s2),
      sweepFlag, largeArcFlag,
      stroke: stroke || COL.CON, strokeWidth: sw || 1.2,
      strokeDasharray: dash || '4,3', isConst: true
    }, extra || {});
  }

  function makeModel(cfg) {
    return {
      solutionType: cfg.solutionType,
      sourceRef: cfg.sourceRef,
      viewBox: cfg.viewBox || { minX: 20, minY: 10, width: 720, height: 420 },
      calcLines: cfg.calcLines || [],
      metrics: cfg.metrics || [],
      milestones: cfg.milestones || [
        { step: 1, label: 'Setup' },
        { step: Math.max(2, Math.ceil(cfg.steps.length / 2)), label: 'Construction' },
        { step: cfg.steps.length, label: 'Final View' }
      ],
      geometryMeta: cfg.geometryMeta || {},
      steps: cfg.steps
    };
  }

  const BUILDERS = {};

  // ==========================================================================
  // EXPERIMENT 2 — ENGINEERING SCALES (CH1-Q1 .. CH1-Q6, PDF pp. 2-7)
  // ==========================================================================
  function buildPlainScaleModel(cfg) {
    const x0 = 95, y0 = 205, W = 540, H = 34;
    const mainW = W / cfg.mainParts;
    const subW = mainW / cfg.subParts;
    const xZero = x0 + mainW;
    const xRight = xZero + cfg.readMainIdx * mainW;
    const xLeft = xZero - cfg.readSubIdx * subW;

    const s1 = [
      RC(x0, y0, W, H, COL.VIS, 2.2),
      L(x0, y0 + H / 2, x0 + W, y0 + H / 2, COL.VIS, 1.1)
    ];

    const s2 = [];
    for (let i = 0; i <= cfg.mainParts; i++) {
      const xm = x0 + i * mainW;
      s2.push(L(xm, y0, xm, y0 + H, COL.VIS, 1.6));
      if (i >= 1) {
        s2.push(T(xm, y0 + H + 18, String((i - 1) * cfg.mainStep), { anchor: 'middle', size: 11 }));
      }
      // Alternating checkerboard fill on main divisions (right of 0)
      if (i >= 1 && i < cfg.mainParts) {
        const topRow = (i % 2 === 1);
        s2.push(RC(xm, topRow ? y0 : y0 + H / 2, mainW, H / 2, COL.VIS, 0.8, '#0f172a'));
      }
    }
    s2.push(T(xZero + (W - mainW) / 2, y0 + H + 38, cfg.mainUnit, { anchor: 'middle', size: 11, fill: COL.VIS }));

    const s3 = [];
    for (let j = 0; j <= cfg.subParts; j++) {
      const xs = xZero - j * subW;
      s3.push(L(xs, y0, xs, y0 + H, COL.VIS, 1.0));
      if (j > 0 && cfg.subLabels.includes(j)) {
        s3.push(T(xs, y0 + H + 18, String(j * cfg.subStep), { anchor: 'middle', size: 9.5 }));
      }
      if (j < cfg.subParts) {
        const topRow = (j % 2 === 0);
        s3.push(RC(xs - subW, topRow ? y0 : y0 + H / 2, subW, H / 2, COL.VIS, 0.5, '#0f172a'));
      }
    }
    // Acute-angle division ray (construction)
    s3.push(L(x0, y0 + H, x0 + mainW * 0.9, y0 + H + 42, COL.CON, 1.0, '4,3', { isConst: true }));
    s3.push(T(x0 + mainW / 2, y0 + H + 38, cfg.subUnit, { anchor: 'middle', size: 10.5, fill: COL.VIS }));

    const s4 = [
      DIM(x0, y0 - 62, x0 + W, y0 - 62, `L.O.S. = ${cfg.losText}`, { x: x0, y: y0 }, { x: x0 + W, y: y0 }),
      DIM(xLeft, y0 - 28, xRight, y0 - 28, cfg.readingText, { x: xLeft, y: y0 }, { x: xRight, y: y0 }),
      T(x0 + W / 2, y0 + H + 62, `R.F. = ${cfg.rfText}   |   Actual L.O.S. = ${cfg.losText}`, { anchor: 'middle', size: 11.5, fill: COL.VIS })
    ];

    return makeModel({
      solutionType: 'Plain Scale',
      sourceRef: cfg.sourceRef,
      viewBox: { minX: 30, minY: 85, width: 670, height: 260 },
      calcLines: cfg.calcLines,
      metrics: cfg.metrics,
      geometryMeta: {
        family: 'plain_scale', rf: cfg.rfValue, losMm: cfg.losMm,
        mainParts: cfg.mainParts, subParts: cfg.subParts,
        readingVal: cfg.readingVal, xZero, xLeft, xRight
      },
      steps: [
        { phase: 'Step 1 • Outline', title: `Draw Scale Rectangle (L.O.S. = ${cfg.losText})`, instruction: `Draw a horizontal rectangle of length ${cfg.losText} with a mid-height dividing line.`, formula: `L.O.S. = R.F. × M.L. = ${cfg.losText}`, tip: 'Maintain uniform height and crisp horizontal borders.', elements: s1 },
        { phase: 'Step 2 • Main Divs', title: `Divide into ${cfg.mainParts} Main Parts`, instruction: `Divide L.O.S. into ${cfg.mainParts} equal parts, mark 0 after the first part, and number ${cfg.mainUnit} to the right.`, formula: `${cfg.mainParts} main divisions`, tip: 'Zero always sits at the right end of the first main division.', elements: s2 },
        { phase: 'Step 3 • Sub Divs', title: `Sub-divide First Part into ${cfg.subParts} Sub-divisions`, instruction: `Divide the block left of 0 into ${cfg.subParts} equal ${cfg.subUnit} divisions using the acute-angle method.`, formula: `${cfg.subParts} sub-divisions`, tip: 'Number sub-divisions from 0 outward to the left.', elements: s3 },
        { phase: 'Step 4 • Reading', title: `Indicate Reading ${cfg.readingText}`, instruction: `Mark ${cfg.readingText} between the main mark on the right of 0 and the sub-division on the left of 0.`, formula: `Reading = ${cfg.readingText}`, tip: 'Draw extension lines vertically upward from the exact scale ticks.', elements: s4 }
      ]
    });
  }

  function buildDiagonalScaleModel(cfg) {
    const x0 = 105, yTop = 105, W = 540, H = 180;
    const yBot = yTop + H;
    const mainW = W / cfg.mainParts;
    const subW = mainW / cfg.subParts;
    const rowH = H / cfg.diagParts;
    const xZero = x0 + mainW;
    const yRead = yBot - cfg.readDiagRow * rowH;
    const xRight = xZero + cfg.readMainIdx * mainW;
    // Diagonal shifted 1 sub-unit left as y goes from bottom (row 0) to top (row diagParts)
    const xLeft = xZero - (cfg.readSubIdx + cfg.readDiagRow / cfg.diagParts) * subW;

    const s1 = [
      RC(x0, yTop, W, H, COL.VIS, 2.2)
    ];

    const s2 = [];
    for (let i = 0; i <= cfg.mainParts; i++) {
      const xm = x0 + i * mainW;
      s2.push(L(xm, yTop, xm, yBot, COL.VIS, 1.5));
      if (i >= 1) {
        s2.push(T(xm, yBot + 18, String((i - 1) * cfg.mainStep), { anchor: 'middle', size: 10.5 }));
      }
    }
    s2.push(T(xZero + (W - mainW) / 2, yBot + 38, cfg.mainUnit, { anchor: 'middle', size: 10.5 }));

    const s3 = [];
    for (let r = 1; r < cfg.diagParts; r++) {
      const yr = yBot - r * rowH;
      s3.push(L(x0, yr, x0 + W, yr, '#94a3b8', 0.85, null, { isConst: true }));
    }
    for (let r = 0; r <= cfg.diagParts; r += 2) {
      const yr = yBot - r * rowH;
      s3.push(T(x0 - 10, yr + 4, String(r), { anchor: 'end', size: 9.5 }));
    }
    s3.push(T(x0 - 38, yTop + H / 2, cfg.diagUnit, { anchor: 'middle', size: 10, rotate: -90 }));

    const s4 = [];
    for (let j = 0; j < cfg.subParts; j++) {
      const xb = xZero - j * subW;
      const xt = xZero - (j + 1) * subW;
      s4.push(L(xb, yBot, xt, yTop, COL.VIS, 1.0));
    }
    for (let j = 1; j <= cfg.subParts; j++) {
      if (cfg.subLabels.includes(j)) {
        s4.push(T(xZero - j * subW, yBot + 18, String(j * cfg.subStep), { anchor: 'middle', size: 9.0 }));
      }
    }
    s4.push(T(x0 + mainW / 2, yBot + 38, cfg.subUnit, { anchor: 'middle', size: 10 }));

    const s5 = [
      L(xLeft, yRead, xRight, yRead, COL.ACC, 2.4),
      PT(xLeft, yRead, COL.ACC, 3.8),
      PT(xRight, yRead, COL.ACC, 3.8),
      DIM(xLeft, yTop - 32, xRight, yTop - 32, cfg.readingText, { x: xLeft, y: yRead }, { x: xRight, y: yRead }),
      T(x0 + W / 2, yBot + 62, `R.F. = ${cfg.rfText}   |   Actual L.O.S. = ${cfg.losText}`, { anchor: 'middle', size: 11.5 })
    ];

    return makeModel({
      solutionType: 'Diagonal Scale',
      sourceRef: cfg.sourceRef,
      viewBox: { minX: 35, minY: 45, width: 650, height: 325 },
      calcLines: cfg.calcLines,
      metrics: cfg.metrics,
      geometryMeta: {
        family: 'diagonal_scale', rf: cfg.rfValue, losMm: cfg.losMm,
        mainParts: cfg.mainParts, subParts: cfg.subParts, diagParts: cfg.diagParts,
        readingVal: cfg.readingVal, xZero, xLeft, xRight, yRead
      },
      steps: [
        { phase: 'Step 1 • Frame', title: `Draw Diagonal Scale Rectangle (${cfg.losText})`, instruction: `Construct a rectangle of length ${cfg.losText} with vertical height for ${cfg.diagParts} diagonal rows.`, formula: `L.O.S. = ${cfg.losText}`, tip: 'Use uniform height so inclined diagonals are clearly separated.', elements: s1 },
        { phase: 'Step 2 • Main Divs', title: `Divide into ${cfg.mainParts} Main Divisions`, instruction: `Draw vertical lines for ${cfg.mainParts} equal parts and mark 0 after the first division.`, formula: `${cfg.mainParts} main divisions`, tip: 'Label main units to the right of 0.', elements: s2 },
        { phase: 'Step 3 • Horizontal Rows', title: `Divide Height into ${cfg.diagParts} Horizontal Strips`, instruction: `Draw ${cfg.diagParts} equal horizontal strips numbered 0 to ${cfg.diagParts} upward (${cfg.diagUnit}).`, formula: `10 horizontal rows = 1 sub-unit`, tip: 'Horizontal lines allow reading the third decimal/unit place.', elements: s3 },
        { phase: 'Step 4 • Diagonals', title: `Draw ${cfg.subParts} Inclined Diagonals`, instruction: `Sub-divide the left block into ${cfg.subParts} parts along bottom and top, then join diagonals shifted left by 1 sub-unit.`, formula: `Shift = 1 sub-unit over ${cfg.diagParts} rows`, tip: 'Each diagonal rises 1 sub-unit to the left from row 0 to row 10.', elements: s4 },
        { phase: 'Step 5 • Reading', title: `Mark ${cfg.readingText}`, instruction: `Locate ${cfg.readingText} along horizontal row ${cfg.readDiagRow} between the ${cfg.readMainIdx * cfg.mainStep} main line and the ${cfg.readSubIdx * cfg.subStep} diagonal.`, formula: `Reading = ${cfg.readingText}`, tip: 'Highlight endpoints on row ' + cfg.readDiagRow + ' and project up for dimensioning.', elements: s5 }
      ]
    });
  }

  BUILDERS['CH1-Q1'] = () => buildPlainScaleModel({
    sourceRef: { exp: 2, pdfQ: 'Q-1', pdfPage: 2, fig: 'Fig 2.1' },
    rfText: '1 / 4', rfValue: 0.25, losText: '12.5 cm (125 mm)', losMm: 125,
    mainParts: 5, mainStep: 1, mainUnit: 'DECIMETERS',
    subParts: 10, subStep: 1, subUnit: 'CENTIMETERS', subLabels: [2, 4, 6, 8, 10],
    readMainIdx: 3, readSubIdx: 7, readingText: '3.7 dm', readingVal: 3.7,
    calcLines: ['R.F. = 1 / 4', 'Maximum Length (M.L.) = 5 dm = 50 cm', 'L.O.S. = (1/4) × 50 cm = 12.5 cm (125 mm)'],
    metrics: [['R.F.', '1/4'], ['M.L.', '5 dm'], ['L.O.S.', '12.5 cm'], ['Main', '5 × 1 dm'], ['Sub', '10 × 1 cm'], ['Reading', '3.7 dm']]
  });

  BUILDERS['CH1-Q2'] = () => buildPlainScaleModel({
    sourceRef: { exp: 2, pdfQ: 'Q-2', pdfPage: 3, fig: 'Fig 2.2' },
    rfText: '1 / 5,000,000', rfValue: 1 / 5000000, losText: '120 mm (12 cm)', losMm: 120,
    mainParts: 6, mainStep: 100, mainUnit: 'KILOMETERS',
    subParts: 10, subStep: 10, subUnit: 'KILOMETERS', subLabels: [2, 4, 6, 8, 10],
    readMainIdx: 5, readSubIdx: 3, readingText: '530 km', readingVal: 530,
    calcLines: ['R.F. = 50 mm / 250 km = 1 / 5,000,000', 'Maximum Length = 600 km', 'L.O.S. = (1/5,000,000) × 600 km = 120 mm'],
    metrics: [['R.F.', '1:5×10⁶'], ['M.L.', '600 km'], ['L.O.S.', '120 mm'], ['Main', '6 × 100 km'], ['Sub', '10 × 10 km'], ['Reading', '530 km']]
  });

  BUILDERS['CH1-Q3'] = () => buildPlainScaleModel({
    sourceRef: { exp: 2, pdfQ: 'Q-3', pdfPage: 4, fig: 'Fig 2.3' },
    rfText: '1 / 150', rfValue: 1 / 150, losText: '20 cm (200 mm)', losMm: 200,
    mainParts: 6, mainStep: 5, mainUnit: 'METERS',
    subParts: 5, subStep: 1, subUnit: 'METERS', subLabels: [1, 2, 3, 4, 5],
    readMainIdx: 4, readSubIdx: 2, readingText: '22 m', readingVal: 22,
    calcLines: ['R.F. = 3 cm / (4.5 × 100 cm) = 1 / 150', 'Maximum Length = 30 m', 'L.O.S. = (1/150) × 3000 cm = 20 cm (200 mm)'],
    metrics: [['R.F.', '1/150'], ['M.L.', '30 m'], ['L.O.S.', '20 cm'], ['Main', '6 × 5 m'], ['Sub', '5 × 1 m'], ['Reading', '22 m']]
  });

  BUILDERS['CH1-Q4'] = () => buildDiagonalScaleModel({
    sourceRef: { exp: 2, pdfQ: 'Q-4', pdfPage: 5, fig: 'Fig 2.4' },
    rfText: '7 / 1,000,000', rfValue: 7 / 1000000, losText: '17.5 cm (175 mm)', losMm: 175,
    mainParts: 5, mainStep: 5, mainUnit: 'KILOMETERS',
    subParts: 5, subStep: 1, subUnit: 'KILOMETERS', subLabels: [1, 2, 3, 4, 5],
    diagParts: 10, diagUnit: 'HECTOMETERS',
    readMainIdx: 3, readSubIdx: 2, readDiagRow: 6, readingText: '17.6 km', readingVal: 17.6,
    calcLines: ['R.F. = 14 cm / 20 km = 7 / 1,000,000', 'Maximum Length = 25 km', 'L.O.S. = (7/1,000,000) × 25 km = 17.5 cm (175 mm)'],
    metrics: [['R.F.', '7/10⁶'], ['M.L.', '25 km'], ['L.O.S.', '17.5 cm'], ['Main', '5 × 5 km'], ['Sub', '5 × 1 km'], ['Reading', '17.6 km']]
  });

  BUILDERS['CH1-Q5'] = () => {
    const m = buildDiagonalScaleModel({
      sourceRef: { exp: 2, pdfQ: 'Q-5', pdfPage: 6, fig: 'Fig 2.5' },
      rfText: '1 / 25,000', rfValue: 1 / 25000, losText: '40 cm (400 mm)', losMm: 400,
      mainParts: 10, mainStep: 1, mainUnit: 'KILOMETERS',
      subParts: 10, subStep: 1, subUnit: 'HECTOMETERS', subLabels: [2, 4, 6, 8, 10],
      diagParts: 10, diagUnit: 'DECAMETERS',
      readMainIdx: 7, readSubIdx: 5, readDiagRow: 6, readingText: '7 km 5 hm 6 dam (7.56 km)', readingVal: 7.56,
      calcLines: [
        'Primary (per scan statement: 9 km²): R.F. = √(144 cm² / 9×10¹⁰ cm²) = 1 / 25,000',
        'Maximum Length = 10 km; L.O.S. = (1/25,000) × 10 km = 40 cm (400 mm)',
        'Alternate printed working (if 36 km²): R.F. = 1 / 50,000; L.O.S. = 20 cm (200 mm)'
      ],
      metrics: [['R.F.', '1/25,000'], ['M.L.', '10 km'], ['L.O.S.', '40 cm'], ['Main', '10 × 1 km'], ['Sub', '10 × 1 hm'], ['Reading', '7.56 km']]
    });
    m.geometryMeta = Object.assign({}, m.geometryMeta || {}, { sourceTextConflict: true, primaryAreaKm2: 9, alternateAreaKm2: 36 });
    m.qualityStatus = 'source_text_conflict_primary_9km2';
    return m;
  };

  BUILDERS['CH1-Q6'] = () => buildDiagonalScaleModel({
    sourceRef: { exp: 2, pdfQ: 'Q-6', pdfPage: 7, fig: 'Fig 2.6' },
    rfText: '1 / 4,000,000', rfValue: 1 / 4000000, losText: '15 cm (150 mm)', losMm: 150,
    mainParts: 6, mainStep: 100, mainUnit: 'KILOMETERS',
    subParts: 10, subStep: 10, subUnit: 'KILOMETERS', subLabels: [2, 4, 6, 8, 10],
    diagParts: 10, diagUnit: 'KILOMETERS (1 KM)',
    readMainIdx: 4, readSubIdx: 6, readDiagRow: 7, readingText: '467 km', readingVal: 467,
    calcLines: ['R.F. = 5 cm / 200 km = 1 / 4,000,000', 'Maximum Length = 600 km', 'L.O.S. = (1/4,000,000) × 600 km = 15 cm (150 mm)'],
    metrics: [['R.F.', '1:4×10⁶'], ['M.L.', '600 km'], ['L.O.S.', '15 cm'], ['Main', '6 × 100 km'], ['Sub', '10 × 10 km'], ['Reading', '467 km']]
  });

  // ==========================================================================
  // EXPERIMENT 3 — ENGINEERING CURVES (CH2-Q1 .. CH2-Q7, PDF pp. 7-14)
  // ==========================================================================

  // CH2-Q1: Hybrid Ellipse (F1F2 = 110 mm, Minor CD = 70 mm -> Major AB = 130.38 mm)
  BUILDERS['CH2-Q1'] = () => {
    const c = 55, b = 35, a = Math.sqrt(b * b + c * c); // 65.192 mm
    const tf = makeTransform(380, 210, 2.35);
    const A = tf.pt(-a, 0), B = tf.pt(a, 0), Cp = tf.pt(0, b), Dp = tf.pt(0, -b);
    const F1 = tf.pt(-c, 0), F2 = tf.pt(c, 0);

    const s1 = [
      L(A[0] - 18, A[1], B[0] + 18, B[1], COL.CEN, 1.1, '8,3,2,3', { isConst: true }),
      L(Cp[0], Cp[1] - 18, Dp[0], Dp[1] + 22, COL.CEN, 1.1, '8,3,2,3', { isConst: true }),
      PT(F1[0], F1[1], COL.ACC, 3.6), PT(F2[0], F2[1], COL.ACC, 3.6),
      T(A[0] - 16, A[1] + 4, 'A', { anchor: 'end' }), T(B[0] + 12, B[1] + 4, 'B'),
      T(Cp[0] + 8, Cp[1] - 6, 'C'), T(Dp[0] + 8, Dp[1] + 14, 'D'),
      T(F1[0], F1[1] + 16, 'F1', { anchor: 'middle', fill: COL.ACC }),
      T(F2[0], F2[1] + 16, 'F2', { anchor: 'middle', fill: COL.ACC })
    ];

    // Step 2: Upper half Rectangle Method (5 divisions on left & right)
    const s2 = [
      RC(A[0], Cp[1], B[0] - A[0], A[1] - Cp[1], COL.CON, 1.1, 'none', { isConst: true })
    ];
    for (let i = 1; i <= 4; i++) {
      const f = i / 5;
      // Left quadrant
      const pSideL = tf.pt(-a, f * b), pAxisL = tf.pt(-a * (1 - f), 0);
      s2.push(L(Cp[0], Cp[1], pSideL[0], pSideL[1], COL.CON, 0.85, '4,3', { isConst: true }));
      s2.push(L(Dp[0], Dp[1], pAxisL[0], pAxisL[1], COL.CON, 0.85, '4,3', { isConst: true }));
      // Right quadrant
      const pSideR = tf.pt(a, f * b), pAxisR = tf.pt(a * (1 - f), 0);
      s2.push(L(Cp[0], Cp[1], pSideR[0], pSideR[1], COL.CON, 0.85, '4,3', { isConst: true }));
      s2.push(L(Dp[0], Dp[1], pAxisR[0], pAxisR[1], COL.CON, 0.85, '4,3', { isConst: true }));
    }
    s2.push(T(380, Cp[1] - 26, 'Upper Half: Rectangle Method (AB = 130.4 mm)', { anchor: 'middle', size: 10.5 }));

    // Step 3: Lower half Concentric Circle Method (semicircles radii a & b, 30 deg rays)
    const s3 = [
      PL(arcPoly(tf.ox, tf.oy, tf.len(a), 180, 360, 48), COL.CON, 1.0, false, '4,3', { isConst: true }),
      PL(arcPoly(tf.ox, tf.oy, tf.len(b), 180, 360, 36), COL.CON, 1.0, false, '4,3', { isConst: true })
    ];
    for (const deg of [210, 240, 300, 330]) {
      const rad = deg * D2R;
      const pOut = tf.pt(a * Math.cos(rad), a * Math.sin(rad));
      const pIn = tf.pt(b * Math.cos(rad), b * Math.sin(rad));
      const pEll = tf.pt(a * Math.cos(rad), b * Math.sin(rad));
      s3.push(L(tf.ox, tf.oy, pOut[0], pOut[1], COL.CON, 0.8, '3,3', { isConst: true }));
      s3.push(L(pOut[0], pOut[1], pEll[0], pEll[1], COL.LOC, 0.85, '3,2', { isConst: true }));
      s3.push(L(pIn[0], pIn[1], pEll[0], pEll[1], COL.LOC, 0.85, '3,2', { isConst: true }));
      s3.push(PT(pEll[0], pEll[1], COL.LOC, 2.5));
    }
    s3.push(T(380, tf.oy + tf.len(a) + 22, 'Lower Half: Concentric Circle Method (CD = 70 mm, F1F2 = 110 mm)', { anchor: 'middle', size: 10.5 }));

    // Step 4: Smooth dark HB Ellipse
    const ellPts = [];
    for (let k = 0; k <= 72; k++) {
      const th = (k / 72) * 2 * Math.PI;
      ellPts.push(tf.pt(a * Math.cos(th), b * Math.sin(th)));
    }
    const s4 = [
      PL(ellPts, COL.VIS, 2.5, true)
    ];

    return makeModel({
      solutionType: 'Hybrid Ellipse',
      sourceRef: { exp: 3, pdfQ: 'Q-1', pdfPage: 8, fig: 'Fig 3.1' },
      viewBox: { minX: 40, minY: 15, width: 680, height: 390 },
      calcLines: ['F1F2 = 110 mm -> c = 55 mm', 'Minor Axis CD = 70 mm -> b = 35 mm', 'a = √(35² + 55²) = 65.19 mm -> Major Axis AB = 130.38 mm'],
      metrics: [['F1F2', '110 mm'], ['Minor CD', '70 mm'], ['Major AB', '130.4 mm'], ['Top Half', 'Rectangle'], ['Bottom Half', 'Concentric'], ['Curve', 'Ellipse']],
      geometryMeta: { family: 'ellipse_hybrid', a, b, c, majorAxis: 2 * a, minorAxis: 2 * b },
      steps: [
        { phase: 'Step 1 • Axes & Foci', title: 'Draw Axes AB = 130.4 mm, CD = 70 mm & Foci F1, F2', instruction: 'Draw perpendicular centre axes and mark foci F1, F2 at 55 mm from O.', formula: 'a = √(b² + c²) = 65.19 mm', tip: 'Verify CF1 = CF2 = a = 65.19 mm.', elements: s1 },
        { phase: 'Step 2 • Upper Half', title: 'Construct Upper Half by Rectangle Method', instruction: 'Draw upper half-rectangle 130.4 × 35 mm, divide into 5 parts, and intersect rays from C and D.', formula: 'Rectangle method (5 divisions)', tip: 'Keep rays light (2H).', elements: s2 },
        { phase: 'Step 3 • Lower Half', title: 'Construct Lower Half by Concentric Circle Method', instruction: 'Draw lower semicircles of radii 65.2 mm and 35 mm; draw 30° radials and project vertically/horizontally.', formula: 'R1 = 65.2 mm, R2 = 35 mm', tip: 'Vertical from outer circle meets horizontal from inner circle.', elements: s3 },
        { phase: 'Step 4 • Final Ellipse', title: 'Join Smooth Dark HB Ellipse', instruction: 'Draw a smooth closed dark HB ellipse through A, C, B, D and all plotted points.', formula: 'x²/65.19² + y²/35² = 1', tip: 'Use a French curve for continuous curvature at vertices.', elements: s4 }
      ]
    });
  };

  // CH2-Q2: Conics on Common Directrix (CF = 50 mm; e = 2/3, 1, 3/2) with Exact Tangent & Normal
  BUILDERS['CH2-Q2'] = () => {
    const CF = 50;
    const tf = makeTransform(185, 225, 2.05);
    // Focus at (50, 0), directrix x = 0
    // Ellipse e=2/3: x in [30, 150], y = sqrt((4/9)x^2 - (x-50)^2)
    // Parabola e=1: x >= 25, y = sqrt(100x - 2500)
    // Hyperbola e=3/2: x >= 20, y = sqrt((9/4)x^2 - (x-50)^2)
    const s1 = [
      L(tf.x(0), tf.y(100), tf.x(0), tf.y(-92), COL.VIS, 2.0),
      L(tf.x(-15), tf.y(0), tf.x(175), tf.y(0), COL.CEN, 1.1, '8,3,2,3', { isConst: true }),
      PT(tf.x(CF), tf.y(0), COL.VIS, 3.4),
      PT(tf.x(30), tf.y(0), COL.VIS, 2.6), PT(tf.x(25), tf.y(0), COL.ACC, 2.6), PT(tf.x(20), tf.y(0), COL.DIM, 2.6),
      T(tf.x(-12), tf.y(62), 'Directrix', { anchor: 'middle', rotate: -90, size: 10.5 }),
      T(tf.x(-10), tf.y(-8), 'C', { anchor: 'end' }),
      T(tf.x(CF) + 5, tf.y(-14), 'F (50 mm)', { size: 10 }),
      T(tf.x(31), tf.y(10), 'Ve', { size: 9 }),
      T(tf.x(25), tf.y(-14), 'Vp', { anchor: 'middle', size: 9, fill: COL.ACC }),
      T(tf.x(17), tf.y(10), 'Vh', { anchor: 'end', size: 9, fill: COL.DIM }),
      DIM(tf.x(0), tf.y(-82), tf.x(CF), tf.y(-82), 'CF = 50 mm')
    ];

    // Ellipse curve
    const ellU = [], ellL = [];
    for (let i = 0; i <= 60; i++) {
      const ang = (i / 60) * Math.PI;
      const x = 90 - 60 * Math.cos(ang);
      const y = Math.sqrt(Math.max(0, (4 / 9) * x * x - (x - 50) * (x - 50)));
      ellU.push(tf.pt(x, y));
      ellL.unshift(tf.pt(x, -y));
    }
    const ellPts = ellU.concat(ellL);

    // Parabola curve (x from 25 to 105)
    const parPts = [];
    for (let i = -36; i <= 36; i++) {
      const t = i / 36;
      const x = 25 + 80 * t * t;
      const y = Math.sign(t) * Math.sqrt(Math.max(0, 100 * x - 2500));
      parPts.push(tf.pt(x, y));
    }

    // Hyperbola curve (x from 20 to 62)
    const hypPts = [];
    for (let i = -36; i <= 36; i++) {
      const t = i / 36;
      const x = 20 + 42 * t * t;
      const y = Math.sign(t) * Math.sqrt(Math.max(0, 2.25 * x * x - (x - 50) * (x - 50)));
      hypPts.push(tf.pt(x, y));
    }

    const s2 = [
      PL(ellPts, COL.VIS, 2.2, true),
      T(tf.x(154), tf.y(22), 'Ellipse (e=2/3)', { size: 9.5, fill: COL.VIS })
    ];
    const s3 = [
      PL(parPts, COL.ACC, 2.2, false),
      T(tf.x(108), tf.y(-78), 'Parabola (e=1)', { size: 9.5, fill: COL.ACC }),
      PL(hypPts, COL.DIM, 2.2, false),
      T(tf.x(66), tf.y(-88), 'Hyperbola (e=3/2)', { size: 9.5, fill: COL.DIM })
    ];

    // Step 4: Exact Tangent & Normal at P on Parabola (xP = 65, yP = sqrt(4000) = 63.2456)
    const xP = 65, yP = Math.sqrt(100 * xP - 2500);
    // PF = (15, 63.2456); FT perp PF to directrix x=0 => (-50)*15 + yT*yP = 0 => yT = 750/yP = 11.8585
    const yT = (50 * (xP - 50)) / yP;
    const dxT = xP - 0, dyT = yP - yT;
    const lenT = Math.hypot(dxT, dyT);
    const uxT = dxT / lenT, uyT = dyT / lenT;
    // Normal unit vector perpendicular to Tangent
    const uxN = -uyT, uyN = uxT;
    const Psvg = tf.pt(xP, yP), Tsvg = tf.pt(0, yT), Fsvg = tf.pt(CF, 0);
    const T_end = tf.pt(xP + 36 * uxT, yP + 36 * uyT);
    const N_a = tf.pt(xP - 26 * uxN, yP - 26 * uyN);
    const N_b = tf.pt(xP + 26 * uxN, yP + 26 * uyN);

    const s4 = [
      L(Fsvg[0], Fsvg[1], Psvg[0], Psvg[1], COL.CON, 1.0, '4,3', { isConst: true }),
      L(Fsvg[0], Fsvg[1], Tsvg[0], Tsvg[1], COL.CON, 1.0, '4,3', { isConst: true }),
      L(Tsvg[0], Tsvg[1], T_end[0], T_end[1], COL.CEN, 2.0),
      L(N_a[0], N_a[1], N_b[0], N_b[1], COL.CEN, 1.7, '6,3'),
      PT(Psvg[0], Psvg[1], COL.CEN, 3.8),
      PT(Tsvg[0], Tsvg[1], COL.CEN, 3.0),
      T(Psvg[0] + 8, Psvg[1] + 12, 'P', { fill: COL.CEN }),
      T(Tsvg[0] - 12, Tsvg[1] + 4, 'T', { anchor: 'end', fill: COL.CEN }),
      T(T_end[0] + 6, T_end[1] + 2, 'Tangent (PT)', { fill: COL.CEN, size: 10 }),
      T(N_b[0] - 8, N_b[1] - 6, 'Normal (PN)', { anchor: 'end', fill: COL.CEN, size: 10 })
    ];

    return makeModel({
      solutionType: 'Conic Sections (Eccentricity)',
      sourceRef: { exp: 3, pdfQ: 'Q-2', pdfPage: 9, fig: 'Fig 3.2' },
      viewBox: { minX: 65, minY: 5, width: 600, height: 430 },
      calcLines: ['CF = 50 mm', 'Ellipse (e=2/3): CVe=30, VeF=20, Major=120 mm', 'Parabola (e=1): CVp=25, VpF=25 | Hyperbola (e=3/2): CVh=20, VhF=30'],
      metrics: [['CF', '50 mm'], ['Ellipse', 'e = 2/3'], ['Parabola', 'e = 1'], ['Hyperbola', 'e = 3/2'], ['Tangent', 'FT ⊥ PF'], ['Normal', 'PN ⊥ PT']],
      geometryMeta: { family: 'conics_directrix', CF, P: [xP, yP], T: [0, yT], tangentUnit: [uxT, uyT], normalUnit: [uxN, uyN] },
      steps: [
        { phase: 'Step 1 • Directrix & Focus', title: 'Draw Directrix, Axis & Vertices Ve, Vp, Vh', instruction: 'Draw vertical directrix and horizontal axis; mark F at 50 mm and vertices Ve (30 mm), Vp (25 mm), Vh (20 mm).', formula: 'CV = CF / (1 + e)', tip: 'Keep vertices accurately spaced along CF.', elements: s1 },
        { phase: 'Step 2 • Ellipse', title: 'Plot Ellipse (e = 2/3)', instruction: 'Cut arcs of radius r = (2/3)x from focus F onto vertical ordinates to plot the closed ellipse (major axis 120 mm).', formula: 'PF / PM = 2/3', tip: 'Ellipse closes at x = 150 mm from the directrix.', elements: s2 },
        { phase: 'Step 3 • Parabola & Hyperbola', title: 'Plot Parabola (e = 1) & Hyperbola (e = 3/2)', instruction: 'Plot parabola with r = x and hyperbola with r = (3/2)x from focus F on the same directrix and axis.', formula: 'e = 1 (Parabola), e = 3/2 (Hyperbola)', tip: 'Both open curves branch outward to the right.', elements: s3 },
        { phase: 'Step 4 • Tangent & Normal', title: 'Construct Exact Tangent PT & Normal PN at P', instruction: 'Join P to F, draw FT ⊥ PF meeting directrix at T; join PT for Tangent and draw perpendicular at P for Normal.', formula: 'FT ⊥ PF, PN ⊥ PT', tip: 'Verify 90° angles at F and P.', elements: s4 }
      ]
    });
  };

  // CH2-Q3: Parabola by Tangent Method (Base AB = 90 mm, Axis Height CV = 75 mm, CO = 150 mm, 10 divisions)
  BUILDERS['CH2-Q3'] = () => {
    const base = 90, h = 75, H = 150, N = 10;
    const tf = makeTransform(380, 365, 2.05);
    const A = tf.pt(-base / 2, 0), B = tf.pt(base / 2, 0), Cp = tf.pt(0, 0), V = tf.pt(0, h), O = tf.pt(0, H);
    const ptsOA = [], ptsOB = [];
    for (let i = 1; i < N; i++) {
      ptsOA.push(tf.pt(-base / 2 * (1 - i / N), H * (i / N)));
      ptsOB.push(tf.pt(base / 2 * (i / N), H * (1 - i / N)));
    }
    const curvePts = [];
    for (let k = 0; k <= 50; k++) {
      const t = k / 50;
      const x = (1 - t) * (1 - t) * (-base / 2) + t * t * (base / 2);
      const y = 2 * (1 - t) * t * H;
      curvePts.push(tf.pt(x, y));
    }

    return makeModel({
      solutionType: 'Parabola (Tangent Method)',
      sourceRef: { exp: 3, pdfQ: 'Q-3', pdfPage: 10, fig: 'Fig 3.3' },
      viewBox: { minX: 120, minY: 20, width: 520, height: 395 },
      calcLines: ['Base AB = 90 mm, Midpoint C', 'Axis Height CV = 75 mm', 'Auxiliary tangent intersection CO = 150 mm; actual vertex CV = 75 mm'],
      metrics: [['Base AB', '90 mm'], ['Height CV', '75 mm'], ['Auxiliary CO', '150 mm'], ['Divisions', '10 equal'], ['Method', 'Tangent'], ['Curve', 'Parabola']],
      geometryMeta: { family: 'parabola_tangent', base, height: h, apexHeight: H, divisions: N },
      steps: [
        { phase: 'Step 1 • Base & Axis', title: 'Draw Base AB = 90 mm & Auxiliary O at CO = 150 mm', instruction: 'Draw horizontal base AB = 90 mm with midpoint C; erect axis CO = 150 mm and mark vertex V at 75 mm.', formula: 'CV = 75 mm; CO = 2 × CV = 150 mm', tip: 'V is the curve vertex at 75 mm; O is an auxiliary construction point.', elements: [
          L(A[0], A[1], B[0], B[1], COL.VIS, 2.2),
          L(Cp[0], Cp[1] + 10, O[0], O[1] - 8, COL.CEN, 1.1, '8,3,2,3', { isConst: true }),
          PT(V[0], V[1], COL.ACC, 3.6),
          T(A[0] - 14, A[1] + 5, 'A', { anchor: 'end' }), T(B[0] + 10, B[1] + 5, 'B'),
          T(O[0] + 10, O[1] + 4, 'O (auxiliary 2h = 150 mm)'), T(V[0] + 54, V[1] - 4, 'V (h = 75 mm)', { fill: COL.ACC })
        ]},
        { phase: 'Step 2 • Triangle & Divisions', title: 'Join OA, OB & Divide Each into 10 Equal Parts', instruction: 'Form isosceles triangle OAB; mark 1–9 upward on OA and 1′–9′ downward on OB.', formula: '10 equal segments on OA & OB', tip: 'Number OA upward and OB downward.', elements: [
          L(A[0], A[1], O[0], O[1], COL.CON, 1.2, null, { isConst: true }),
          L(B[0], B[1], O[0], O[1], COL.CON, 1.2, null, { isConst: true }),
          ...ptsOA.flatMap((p, i) => (i % 2 === 0 ? [PT(p[0], p[1], COL.CON, 2.2), T(p[0] - 10, p[1] + 3, String(i + 1), { anchor: 'end', size: 9 })] : [PT(p[0], p[1], COL.CON, 2.0)])),
          ...ptsOB.flatMap((p, i) => (i % 2 === 0 ? [PT(p[0], p[1], COL.CON, 2.2), T(p[0] + 10, p[1] + 3, (i + 1) + "'", { size: 9 })] : [PT(p[0], p[1], COL.CON, 2.0)]))
        ]},
        { phase: 'Step 3 • Tangent Lines', title: "Join 1–1′, 2–2′, …, 9–9′", instruction: 'Draw thin construction lines joining matching numbered points across OA and OB.', formula: 'Tangent envelope', tip: 'All 9 lines remain tangent to the parabola.', elements: ptsOA.map((p, i) => L(p[0], p[1], ptsOB[i][0], ptsOB[i][1], '#64748b', 0.9, null, { isConst: true })) },
        { phase: 'Step 4 • Final Parabola', title: 'Darken Smooth HB Parabola & Dimension Base', instruction: 'Draw a smooth dark HB curve through A, V, and B tangent to all envelope lines.', formula: 'Base AB = 90 mm, Height = 75 mm', tip: 'Ensure symmetry about vertical axis CO.', elements: [
          PL(curvePts, COL.VIS, 2.6, false),
          DIM(A[0], A[1] + 28, B[0], B[1] + 28, 'Base AB = 90 mm')
        ]}
      ]
    });
  };

  // ==========================================================================
  // CH2-Q4: ARCHIMEDEAN SPIRAL (1.5 Convolutions, Rmin=10, Rmax=55 mm)
  // *** OWNER AUDIT FIX A — Fig 3.4, PDF page 11 ***
  // Exact P at r=40 mm, theta=360 deg; exact N at k=15/pi=4.77465 mm below O;
  // Normal is ONE straight segment from P to N; Tangent perpendicular at P;
  // ZERO overlapping labels!
  // ==========================================================================
  BUILDERS['CH2-Q4'] = () => {
    const Rmin = 10, Rmax = 55, conv = 1.5;
    const k = (Rmax - Rmin) / (2 * Math.PI * conv); // 45 / (3*pi) = 15/pi = 4.7746482927568605 mm
    const rP = 40;
    const thetaP = (rP - Rmin) / k; // exactly 2*pi rad = 360 deg
    const tf = makeTransform(360, 200, 2.85);

    // Exact math coordinates (mm, Y-up)
    const O_mm = [0, 0];
    const P_mm = [rP * Math.cos(thetaP), rP * Math.sin(thetaP)]; // [40, 0]
    const N_mm = [0, -k]; // [0, -4.77464829...] — vertically below O (toward decreasing theta)

    // Normal vector P -> N, Tangent perpendicular to PN at P
    const nVec = [N_mm[0] - P_mm[0], N_mm[1] - P_mm[1]]; // [-40, -k]
    const nLen = Math.hypot(nVec[0], nVec[1]);
    const tUnit = [-nVec[1] / nLen, nVec[0] / nLen]; // [+k/nLen, -40/nLen] -> dot(nVec, tUnit) === 0
    const T1_mm = [P_mm[0] - 28 * tUnit[0], P_mm[1] - 28 * tUnit[1]];
    const T2_mm = [P_mm[0] + 28 * tUnit[0], P_mm[1] + 28 * tUnit[1]];

    const Osvg = tf.pt(O_mm[0], O_mm[1]);
    const Psvg = tf.pt(P_mm[0], P_mm[1]);
    const Nsvg = tf.pt(N_mm[0], N_mm[1]);
    const T1svg = tf.pt(T1_mm[0], T1_mm[1]);
    const T2svg = tf.pt(T2_mm[0], T2_mm[1]);

    const s1 = [
      C(Osvg[0], Osvg[1], tf.len(Rmin), COL.CON, 1.0, 'none', '4,3', { isConst: true }),
      C(Osvg[0], Osvg[1], tf.len(Rmax), COL.CON, 1.0, 'none', '4,3', { isConst: true }),
      PT(Osvg[0], Osvg[1], COL.VIS, 3.2),
      T(Osvg[0] - 12, Osvg[1] - 8, 'O', { anchor: 'end', size: 11 })
    ];
    for (let i = 0; i < 12; i++) {
      const ang = i * 30 * D2R;
      const ePt = tf.pt(Rmax * Math.cos(ang), Rmax * Math.sin(ang));
      const lPt = tf.pt((Rmax + 8) * Math.cos(ang), (Rmax + 8) * Math.sin(ang));
      s1.push(L(Osvg[0], Osvg[1], ePt[0], ePt[1], '#cbd5e1', 0.8, null, { isConst: true }));
      s1.push(T(lPt[0], lPt[1] + 3.5, String(i + 1), { anchor: 'middle', size: 9.5, fill: '#475569' }));
    }

    // Step 2: Plot 18 division points (2.5 mm radial increment per 30 deg)
    const s2 = [];
    for (let i = 0; i <= 18; i++) {
      const th = i * 30 * D2R;
      const r = Rmin + i * 2.5;
      const p = tf.pt(r * Math.cos(th), r * Math.sin(th));
      s2.push(PT(p[0], p[1], COL.CON, 2.3));
    }

    // Step 3: Smooth 1.5-convolution Archimedean spiral (180 samples)
    const spPts = [];
    for (let i = 0; i <= 180; i++) {
      const th = (i / 180) * (3 * Math.PI);
      const r = Rmin + k * th;
      spPts.push(tf.pt(r * Math.cos(th), r * Math.sin(th)));
    }
    const s3 = [
      PL(spPts, COL.VIS, 2.5, false)
    ];

    // Step 4: Exact Normal P-N & Perpendicular Tangent at P (ZERO overlapping labels!)
    const s4 = [
      // Radius vector OP (centre line)
      L(Osvg[0], Osvg[1], Psvg[0], Psvg[1], COL.VIS, 1.0, '6,3,2,3', { isConst: true }),
      // Subnormal ON = 4.77465 mm vertically below O
      L(Osvg[0], Osvg[1], Nsvg[0], Nsvg[1], COL.CEN, 1.9),
      // Exact Normal segment strictly P -> N
      L(Psvg[0], Psvg[1], Nsvg[0], Nsvg[1], COL.CEN, 2.0, null, { id: 'spiral-normal-pn' }),
      // Exact Tangent strictly perpendicular to PN through P
      L(T1svg[0], T1svg[1], T2svg[0], T2svg[1], COL.CEN, 1.9, '6,3', { id: 'spiral-tangent-p' }),
      PT(Psvg[0], Psvg[1], COL.CEN, 4.0),
      PT(Nsvg[0], Nsvg[1], COL.CEN, 3.4),
      // Clean non-overlapping labels (P above-left of tangent, Normal below midpoint of PN, N left of N, Tangent at top)
      T(Nsvg[0] - 12, Nsvg[1] + 10, 'N', { anchor: 'end', fill: COL.CEN, size: 10.5 }),
      T(Psvg[0] + 14, Psvg[1] - 18, 'P (r = 40 mm)', { anchor: 'start', fill: COL.CEN, size: 10 }),
      T((Psvg[0] + Nsvg[0]) / 2 + 4, (Psvg[1] + Nsvg[1]) / 2 + 18, 'Normal (PN)', { anchor: 'middle', fill: COL.CEN, size: 10 }),
      T(T2svg[0] + 8, T2svg[1] + 4, 'Tangent', { anchor: 'start', fill: COL.CEN, size: 10 }),
      T(360, 392, 'ON = k = (55 − 10)/(3π) = 4.77 mm  |  PN ⊥ Tangent at P (θ = 360°)', { anchor: 'middle', size: 10.5 })
    ];

    return makeModel({
      solutionType: 'Archimedean Spiral',
      sourceRef: { exp: 3, pdfQ: 'Q-4', pdfPage: 11, fig: 'Fig 3.4' },
      viewBox: { minX: 115, minY: 15, width: 510, height: 395 },
      calcLines: ['Rmin = 10 mm, Rmax = 55 mm, Convolutions = 1.5 (θmax = 540°)', 'Subnormal ON = k = 45 / (3π) = 15/π = 4.77465 mm', 'At r = 40 mm: θ = 360° (exact on O–1 line); Normal = P–N; Tangent ⊥ PN'],
      metrics: [['Rmin / Rmax', '10 / 55 mm'], ['Convolutions', '1.5 (540°)'], ['Subnormal k', '4.77 mm'], ['Step / 30°', '2.5 mm'], ['Point P', 'r=40, θ=360°'], ['Check', 'PN ⊥ Tangent']],
      geometryMeta: {
        family: 'archimedean_spiral', Rmin, Rmax, convolutions: conv,
        k, P_mm, N_mm, normalEndpointsMm: [P_mm, N_mm],
        tangentEndpointsMm: [T1_mm, T2_mm],
        normalDotTangent: nVec[0] * tUnit[0] + nVec[1] * tUnit[1]
      },
      steps: [
        { phase: 'Step 1 • Sectors', title: 'Draw Circles (R10, R55) & 12 Radial Sectors', instruction: 'Draw concentric circles of radii 10 mm and 55 mm about pole O and divide into 12 equal 30° sectors.', formula: '12 sectors × 30° = 360°', tip: 'Label divisions 1–12 outside the R55 circle.', elements: s1 },
        { phase: 'Step 2 • Radial Steps', title: 'Mark 18 Radial Steps of 2.5 mm', instruction: 'Divide the 45 mm radial gap into 18 equal 2.5 mm steps and plot points P0 to P18 advancing 30° per step.', formula: 'Δr = 45 / 18 = 2.5 mm per 30°', tip: 'At step 12 (360°), r = 10 + 12×2.5 = 40 mm (Point P).', elements: s2 },
        { phase: 'Step 3 • Spiral Curve', title: 'Draw Smooth 1.5-Convolution Spiral', instruction: 'Join P0 through P18 with a smooth dark HB curve.', formula: 'r(θ) = 10 + (15/π)θ', tip: 'Curve completes 1.5 revolutions ending at r = 55 mm on ray 7.', elements: s3 },
        { phase: 'Step 4 • Exact Normal & Tangent', title: 'Draw Subnormal ON = 4.77 mm, Normal PN & Tangent at P', instruction: 'Mark N exactly 4.77 mm vertically below O, join P strictly to N for Normal, and draw Tangent perpendicular to PN at P.', formula: 'ON = 15/π = 4.77465 mm | PN ⊥ Tangent', tip: 'Normal terminates exactly at N; Tangent is strictly 90° to PN.', elements: s4 }
      ]
    });
  };

  // CH2-Q5: Involute of Circle Ø30 mm (L = 94.25 mm)
  BUILDERS['CH2-Q5'] = () => {
    const R = 15, Lstr = Math.PI * 2 * R;
    const tf = makeTransform(360, 175, 2.25);
    const invPt = (t) => [R * (Math.cos(t) + t * Math.sin(t)), R * (Math.sin(t) - t * Math.cos(t))];
    // Clockwise unwinding matches Fig 3.5 (start at P0 on right, goes up/left/down to P12 at bottom)
    const invCW = (t) => [R * (Math.cos(t) + t * Math.sin(t)), R * (Math.sin(t) - t * Math.cos(t))];
    const invFig = (t) => {
      // Unwind CCW from angle 0 -> mirror Y so it matches Fig 3.5 nicely
      const x = R * (Math.cos(t) + t * Math.sin(t));
      const y = R * (Math.sin(t) - t * Math.cos(t));
      return [x, -y];
    };
    const s1 = [
      C(tf.ox, tf.oy, tf.len(R), COL.VIS, 1.8),
      PT(tf.ox, tf.oy, COL.VIS, 2.5),
      T(tf.ox, tf.oy + 4, 'O (Ø30)', { anchor: 'middle', size: 9.5 }),
      T(tf.x(R) + 8, tf.y(0) + 4, 'P0', { size: 9.5 })
    ];
    const s2 = [];
    for (let i = 1; i <= 12; i++) {
      const t = (i * 30) * D2R;
      const baseP = tf.pt(R * Math.cos(t), -R * Math.sin(t));
      const endP = tf.pt(...invFig(t));
      s2.push(L(baseP[0], baseP[1], endP[0], endP[1], COL.CON, 0.8, '3,3', { isConst: true }));
    }
    const curvePts = [];
    for (let k = 0; k <= 96; k++) {
      const t = (k / 96) * 2 * Math.PI;
      curvePts.push(tf.pt(...invFig(t)));
    }
    const s3 = [
      PL(curvePts, COL.VIS, 2.5, false),
      T(tf.pt(...invFig(2 * Math.PI))[0] + 8, tf.pt(...invFig(2 * Math.PI))[1] + 5, 'P12 (L = πD = 94.25 mm)', { size: 10 })
    ];
    // Exact Tangent & Normal at M (t = 120 deg)
    const tM = 120 * D2R;
    const M_mm = invFig(tM);
    const N_mm = [R * Math.cos(tM), -R * Math.sin(tM)];
    const nVec = [N_mm[0] - M_mm[0], N_mm[1] - M_mm[1]];
    const nLen = Math.hypot(nVec[0], nVec[1]);
    const tUnit = [-nVec[1] / nLen, nVec[0] / nLen];
    const Msvg = tf.pt(M_mm[0], M_mm[1]), Nsvg = tf.pt(N_mm[0], N_mm[1]);
    const Ta = tf.pt(M_mm[0] - 24 * tUnit[0], M_mm[1] - 24 * tUnit[1]);
    const Tb = tf.pt(M_mm[0] + 24 * tUnit[0], M_mm[1] + 24 * tUnit[1]);
    const s4 = [
      L(Msvg[0], Msvg[1], Nsvg[0], Nsvg[1], COL.CEN, 1.9),
      L(Ta[0], Ta[1], Tb[0], Tb[1], COL.CEN, 1.8, '6,3'),
      PT(Msvg[0], Msvg[1], COL.CEN, 3.8), PT(Nsvg[0], Nsvg[1], COL.CEN, 3.0),
      T(Msvg[0] - 12, Msvg[1] - 8, 'M', { anchor: 'end', fill: COL.CEN }),
      T(Nsvg[0] + 6, Nsvg[1] + 10, 'N', { fill: COL.CEN, size: 9.5 }),
      T(Tb[0] + 6, Tb[1] - 2, 'Tangent', { fill: COL.CEN, size: 10 }),
      T((Msvg[0] + Nsvg[0]) / 2 + 8, (Msvg[1] + Nsvg[1]) / 2, 'Normal (MN)', { fill: COL.CEN, size: 9.5 })
    ];

    return makeModel({
      solutionType: 'Involute of Circle',
      sourceRef: { exp: 3, pdfQ: 'Q-5', pdfPage: 12, fig: 'Fig 3.5' },
      viewBox: { minX: 120, minY: -10, width: 510, height: 425 },
      calcLines: ['Base Circle Diameter D = 30 mm (R = 15 mm)', 'String Length L = πD = 94.25 mm', 'Increment per 30° = 7.85 mm'],
      metrics: [['Diameter D', '30 mm'], ['Radius R', '15 mm'], ['Length L', '94.25 mm'], ['Divisions', '12 (30°)'], ['Step', '7.85 mm'], ['Normal', 'MN tangent to Ø30']],
      geometryMeta: { family: 'involute_circle', R, Lstr, M_mm, N_mm, normalDotTangent: nVec[0] * tUnit[0] + nVec[1] * tUnit[1] },
      steps: [
        { phase: 'Step 1 • Base Circle', title: 'Draw Ø30 mm Base Circle', instruction: 'Draw base circle of radius 15 mm about O and divide circumference into 12 equal 30° parts.', formula: 'D = 30 mm, R = 15 mm', tip: 'Mark start point P0 on the circumference.', elements: s1 },
        { phase: 'Step 2 • Tangents', title: 'Draw 12 Unwinding Tangents (k × 7.85 mm)', instruction: 'At each division k (1..12), draw a tangent of length k × 7.85 mm.', formula: 'Lk = k × (πD / 12)', tip: 'Each tangent is perpendicular to the radius at its division point.', elements: s2 },
        { phase: 'Step 3 • Involute Curve', title: 'Draw Smooth Involute P0–P12', instruction: 'Join all 12 tangent endpoints with a smooth dark HB curve.', formula: 'L12 = 94.25 mm', tip: 'Use a French curve for smooth unwinding curvature.', elements: s3 },
        { phase: 'Step 4 • Tangent & Normal', title: 'Construct Normal MN & Tangent at M', instruction: 'Draw tangent from M to touch base circle at N (Normal MN); draw perpendicular at M for Tangent.', formula: 'MN ⊥ Tangent at M', tip: 'Every normal to an involute is tangent to its base circle.', elements: s4 }
      ]
    });
  };

  // CH2-Q6: Cycloid (Ø60 mm Rolling Circle, Tangent & Normal at 35 mm above base)
  BUILDERS['CH2-Q6'] = () => {
    const R = 30, Lbase = 2 * Math.PI * R; // 188.496 mm
    const tf = makeTransform(145, 290, 2.65);
    const s1 = [
      L(tf.x(-36), tf.y(0), tf.x(Lbase + 18), tf.y(0), COL.VIS, 2.0),
      C(tf.x(0), tf.y(R), tf.len(R), COL.VIS, 1.5),
      L(tf.x(0), tf.y(R), tf.x(Lbase), tf.y(R), COL.CEN, 1.0, '6,3,2,3', { isConst: true }),
      DIM(tf.x(0), tf.y(-24), tf.x(Lbase), tf.y(-24), 'Base Line = πD = 188.5 mm (D = 60 mm)')
    ];
    const s2 = [];
    for (let i = 1; i <= 12; i++) {
      const cx = (i / 12) * Lbase;
      s2.push(PT(tf.x(cx), tf.y(R), '#475569', 2.2));
      if (i % 2 === 0) s2.push(T(tf.x(cx), tf.y(R) - 8, 'C' + i, { anchor: 'middle', size: 9, fill: '#475569' }));
    }
    const cycPts = [];
    for (let k = 0; k <= 96; k++) {
      const t = (k / 96) * 2 * Math.PI;
      cycPts.push(tf.pt(R * (t - Math.sin(t)), R * (1 - Math.cos(t))));
    }
    const s3 = [PL(cycPts, COL.VIS, 2.5, false)];

    // Exact M at y = 35 mm above base: 1 - cos(t) = 35/30 => cos(t) = -1/6 => t = acos(-1/6) = 99.594 deg
    const tM = Math.acos(1 - 35 / R);
    const M_mm = [R * (tM - Math.sin(tM)), 35];
    const CM_mm = [R * tM, R];
    const N_mm = [R * tM, 0];
    const nVec = [N_mm[0] - M_mm[0], N_mm[1] - M_mm[1]];
    const nLen = Math.hypot(nVec[0], nVec[1]);
    const tUnit = [-nVec[1] / nLen, nVec[0] / nLen];
    const Msvg = tf.pt(M_mm[0], M_mm[1]), CMsvg = tf.pt(CM_mm[0], CM_mm[1]), Nsvg = tf.pt(N_mm[0], N_mm[1]);
    const Ta = tf.pt(M_mm[0] - 24 * tUnit[0], M_mm[1] - 24 * tUnit[1]);
    const Tb = tf.pt(M_mm[0] + 32 * tUnit[0], M_mm[1] + 32 * tUnit[1]);

    const s4 = [
      L(CMsvg[0], CMsvg[1], Nsvg[0], Nsvg[1], COL.CON, 1.0, '4,3', { isConst: true }),
      L(Msvg[0], Msvg[1], Nsvg[0], Nsvg[1], COL.CEN, 2.0),
      L(Ta[0], Ta[1], Tb[0], Tb[1], COL.CEN, 1.9, '6,3'),
      PT(Msvg[0], Msvg[1], COL.CEN, 3.8), PT(Nsvg[0], Nsvg[1], COL.CEN, 3.2),
      T(Msvg[0] - 12, Msvg[1] - 10, 'M (35 mm)', { anchor: 'end', fill: COL.CEN, size: 10 }),
      T(Nsvg[0], Nsvg[1] + 15, 'N', { anchor: 'middle', fill: COL.CEN }),
      T(Tb[0] + 6, Tb[1] - 2, 'Tangent', { fill: COL.CEN, size: 10 }),
      T((Msvg[0] + Nsvg[0]) / 2 + 12, (Msvg[1] + Nsvg[1]) / 2, 'Normal', { fill: COL.CEN, size: 10 })
    ];

    return makeModel({
      solutionType: 'Cycloid',
      sourceRef: { exp: 3, pdfQ: 'Q-6', pdfPage: 13, fig: 'Fig 3.6' },
      viewBox: { minX: 40, minY: 75, width: 680, height: 310 },
      calcLines: ['Rolling Circle D = 60 mm (R = 30 mm)', 'Base Line L = πD = 188.50 mm', 'Point M at y = 35 mm -> θ = arccos(1 − 35/30) = 99.59°'],
      metrics: [['Diameter D', '60 mm'], ['Radius R', '30 mm'], ['Base L', '188.5 mm'], ['Height M', '35 mm'], ['Roll θ', '99.59°'], ['Check', 'MN ⊥ Tangent']],
      geometryMeta: { family: 'cycloid', R, Lbase, M_mm, CM_mm, N_mm, normalDotTangent: nVec[0] * tUnit[0] + nVec[1] * tUnit[1] },
      steps: [
        { phase: 'Step 1 • Circle & Base', title: 'Draw Rolling Circle (Ø60) & Base Line (188.5 mm)', instruction: 'Draw rolling circle tangent to base line of length πD = 188.5 mm and locus of centers at height 30 mm.', formula: 'L = 60π = 188.50 mm', tip: 'Divide both circle and base line into 12 equal parts.', elements: s1 },
        { phase: 'Step 2 • Center Locus', title: 'Mark Centers C1 through C12', instruction: 'Plot the 12 rolling centers equally spaced along the horizontal center locus.', formula: 'Spacing = 188.5 / 12 = 15.71 mm', tip: 'From each Ci, swing arc R = 30 mm onto matching horizontal line.', elements: s2 },
        { phase: 'Step 3 • Cycloid Curve', title: 'Plot Smooth Cycloid Arch', instruction: 'Join P0 through P12 smoothly to form the complete cycloid arch.', formula: 'x = R(θ − sin θ), y = R(1 − cos θ)', tip: 'Peak height equals rolling diameter 60 mm at midpoint.', elements: s3 },
        { phase: 'Step 4 • Tangent & Normal', title: 'Construct Normal MN & Tangent at M (35 mm)', instruction: 'From M (y = 35 mm), cut R = 30 mm on center locus at CM, drop vertical to N on base; join MN (Normal) and draw perpendicular Tangent.', formula: 'MN ⊥ Tangent at M', tip: 'Instantaneous center of rotation is N on the base line.', elements: s4 }
      ]
    });
  };

  // CH2-Q7: Epicycloid (r = 30 mm, R = 90 mm, sector = 120 deg)
  BUILDERS['CH2-Q7'] = () => {
    const r = 30, R = 90, sectorDeg = 120;
    const tf = makeTransform(380, 385, 2.05);
    const aStart = 150, aEnd = 30; // symmetric 120 deg sector centered at +90 deg (vertical up)
    const epiPt = (u) => {
      // u in [0, 2*pi]: rolling circle rolls CW from left ray (150 deg) to right ray (30 deg)
      const phi = (aStart * D2R) - (r / R) * u; // angle of center C from O
      const cx = (R + r) * Math.cos(phi), cy = (R + r) * Math.sin(phi);
      // Contact point initially toward O (angle phi + pi); as circle rolls CW, point rotates CW by (1 + R/r)*(-deltaPhi) = u
      const alpha = (phi + Math.PI) - u;
      return [cx + r * Math.cos(alpha), cy + r * Math.sin(alpha)];
    };

    const pL = tf.pt((R + 2 * r) * Math.cos(aStart * D2R), (R + 2 * r) * Math.sin(aStart * D2R));
    const pR = tf.pt((R + 2 * r) * Math.cos(aEnd * D2R), (R + 2 * r) * Math.sin(aEnd * D2R));
    const s1 = [
      L(tf.ox, tf.oy, pL[0], pL[1], COL.CON, 1.1, null, { isConst: true }),
      L(tf.ox, tf.oy, pR[0], pR[1], COL.CON, 1.1, null, { isConst: true }),
      PL(arcPoly(tf.ox, tf.oy, tf.len(R), aEnd, aStart, 40), COL.VIS, 1.8, false),
      PL(arcPoly(tf.ox, tf.oy, tf.len(R + r), aEnd, aStart, 40), COL.CEN, 1.0, false, '6,3,2,3', { isConst: true }),
      T(tf.ox, tf.oy + 18, 'O (θ = 120°)', { anchor: 'middle', size: 10.5 }),
      T(380, 32, 'Epicycloid: R = 90 mm, r = 30 mm, θ = (r/R)×360° = 120°', { anchor: 'middle', size: 10.5 })
    ];

    const c0 = tf.pt((R + r) * Math.cos(aStart * D2R), (R + r) * Math.sin(aStart * D2R));
    const s2 = [
      C(c0[0], c0[1], tf.len(r), COL.VIS, 1.5),
      PL(arcPoly(tf.ox, tf.oy, tf.len(R + 2 * r), aEnd, aStart, 40), COL.CON, 0.9, false, '4,3', { isConst: true })
    ];

    const epPts = [];
    for (let k = 0; k <= 96; k++) epPts.push(tf.pt(...epiPt((k / 96) * 2 * Math.PI)));
    const s3 = [PL(epPts, COL.VIS, 2.5, false)];

    // Exact Tangent & Normal at M (u = 0.68 * 2*pi)
    const uM = 0.68 * 2 * Math.PI;
    const phiM = (aStart * D2R) - (r / R) * uM;
    const M_mm = epiPt(uM);
    const N_mm = [R * Math.cos(phiM), R * Math.sin(phiM)];
    const CM_mm = [(R + r) * Math.cos(phiM), (R + r) * Math.sin(phiM)];
    const nVec = [N_mm[0] - M_mm[0], N_mm[1] - M_mm[1]];
    const nLen = Math.hypot(nVec[0], nVec[1]);
    const tUnit = [-nVec[1] / nLen, nVec[0] / nLen];
    const Msvg = tf.pt(M_mm[0], M_mm[1]), Nsvg = tf.pt(N_mm[0], N_mm[1]);
    const Ta = tf.pt(M_mm[0] - 28 * tUnit[0], M_mm[1] - 28 * tUnit[1]);
    const Tb = tf.pt(M_mm[0] + 28 * tUnit[0], M_mm[1] + 28 * tUnit[1]);
    const s4 = [
      L(tf.ox, tf.oy, tf.x(CM_mm[0]), tf.y(CM_mm[1]), COL.CON, 0.9, '4,3', { isConst: true }),
      L(Msvg[0], Msvg[1], Nsvg[0], Nsvg[1], COL.CEN, 2.0),
      L(Ta[0], Ta[1], Tb[0], Tb[1], COL.CEN, 1.9, '6,3'),
      PT(Msvg[0], Msvg[1], COL.CEN, 3.8), PT(Nsvg[0], Nsvg[1], COL.CEN, 3.2),
      T(Msvg[0] + 10, Msvg[1] - 8, 'M', { fill: COL.CEN }),
      T(Nsvg[0] - 10, Nsvg[1] + 14, 'N', { anchor: 'end', fill: COL.CEN }),
      T(Tb[0] + 6, Tb[1] + 4, 'Tangent', { fill: COL.CEN, size: 10 }),
      T((Msvg[0] + Nsvg[0]) / 2 + 8, (Msvg[1] + Nsvg[1]) / 2 + 8, 'Normal', { fill: COL.CEN, size: 10 })
    ];

    return makeModel({
      solutionType: 'Epicycloid',
      sourceRef: { exp: 3, pdfQ: 'Q-7', pdfPage: 14, fig: 'Fig 3.7' },
      viewBox: { minX: 110, minY: 12, width: 540, height: 405 },
      calcLines: ['Rolling radius r = 30 mm, Directing radius R = 90 mm', 'Included sector angle θ = (30/90) × 360° = 120°', 'Center-locus radius = R + r = 120 mm; 120° center-locus arc length = 251.33 mm'],
      metrics: [['Rolling r', '30 mm'], ['Directing R', '90 mm'], ['Sector θ', '120°'], ['Center-locus r', '120 mm'], ['Curve', 'Epicycloid'], ['Check', 'MN ⊥ Tangent']],
      geometryMeta: { family: 'epicycloid', r, R, sectorDeg, M_mm, N_mm, normalDotTangent: nVec[0] * tUnit[0] + nVec[1] * tUnit[1] },
      steps: [
        { phase: 'Step 1 • Sector', title: 'Draw 120° Directing Arc (R90) & Center-Locus Arc (R+r=120)', instruction: 'With center O, construct a 120° sector of directing arc R = 90 mm and center locus arc R + r = 120 mm.', formula: 'θ = (r/R) × 360° = 120°', tip: 'Keep sector symmetric about the vertical centerline.', elements: s1 },
        { phase: 'Step 2 • Rolling Circle', title: 'Draw Rolling Circle (r = 30 mm)', instruction: 'Place rolling circle tangent to directing arc at start ray and draw concentric division arcs.', formula: 'R + 2r = 150 mm outer arc', tip: 'Divide rolling circle and 120° sector into equal parts.', elements: s2 },
        { phase: 'Step 3 • Epicycloid', title: 'Plot Complete Epicycloid Curve', instruction: 'Cut arcs of radius 30 mm from each rolling center onto corresponding concentric arcs and join smoothly.', formula: 'One full revolution of r = 30 mm', tip: 'Curve starts and ends on the directing arc.', elements: s3 },
        { phase: 'Step 4 • Tangent & Normal', title: 'Draw Exact Normal MN & Tangent at M', instruction: 'Cut arc r = 30 mm from M on center locus at CM; join O–CM cutting directing arc at N; join MN (Normal) and draw perpendicular Tangent.', formula: 'MN ⊥ Tangent at M', tip: 'N is the exact instantaneous point of contact.', elements: s4 }
      ]
    });
  };

  // ==========================================================================
  // EXPERIMENT 4 — PROJECTIONS OF STRAIGHT LINES (CH3-Q1 .. CH3-Q8, PDF pp. 14-22)
  // ==========================================================================

  // CH3-Q1: Line PQ 50 mm in VP, inclined 30 deg to HP, P 20 mm above HP
  BUILDERS['CH3-Q1'] = () => {
    const TL = 50, th = 30, zP = 20;
    const PLen = TL * Math.cos(th * D2R); // 43.301 mm
    const zQ = zP + TL * Math.sin(th * D2R); // 45 mm
    const tf = makeTransform(250, 295, 4.4);
    const p1 = tf.pt(0, zP), q1 = tf.pt(PLen, zQ), p = tf.pt(0, 0), q = tf.pt(PLen, 0);

    return makeModel({
      solutionType: 'Straight Line in VP',
      sourceRef: { exp: 4, pdfQ: 'Q-1', pdfPage: 15, fig: 'Fig 4.1' },
      viewBox: { minX: 90, minY: 40, width: 520, height: 320 },
      calcLines: ['TL = 50 mm, θ = 30° to HP, φ = 0° (lies in VP)', 'FV p′q′ = TL = 50 mm (p′ at +20, q′ at +45 mm)', 'TV pq = 50·cos 30° = 43.30 mm lying directly on XY'],
      metrics: [['TL', '50 mm'], ['θ to HP', '30°'], ['φ to VP', '0° (in VP)'], ['FV p′q′', '50.0 mm'], ['TV pq', '43.3 mm'], ['zP / zQ', '20 / 45 mm']],
      geometryMeta: { family: 'line_projection', TL, theta: th, phi: 0, PL: PLen, EL: TL, p1_mm: [0, zP], q1_mm: [PLen, zQ], p_mm: [0, 0], q_mm: [PLen, 0] },
      steps: [
        { phase: 'Step 1 • XY & P', title: 'Draw XY Line & Locate p′ (+20 mm), p (on XY)', instruction: 'Draw horizontal XY line; plot p′ 20 mm above XY and p on XY (since P lies in VP).', formula: 'zP = 20 mm, yP = 0 mm', tip: 'Any point in VP has its top view directly on XY.', elements: [
          L(tf.x(-22), tf.y(0), tf.x(72), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-26), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(76), tf.y(0) + 4, 'Y'),
          L(p[0], p[1], p1[0], p1[1], COL.CON, 1.0, '4,3', { isConst: true }),
          PT(p1[0], p1[1], COL.CEN, 3.4), PT(p[0], p[1], COL.CEN, 3.4),
          T(p1[0] - 12, p1[1] - 4, "p'", { anchor: 'end' }), T(p[0] - 8, p[1] + 16, 'p', { anchor: 'end' }),
          DIM(p[0] - 28, p[1], p1[0] - 28, p1[1], '20')
        ]},
        { phase: 'Step 2 • Front View', title: 'Draw FV p′q′ = 50 mm at 30° to XY', instruction: 'From p′, draw dark line p′q′ = 50 mm inclined at 30° above horizontal.', formula: 'FV = TL = 50 mm at θ = 30°', tip: 'Since the line lies in VP, Front View shows true length and true angle θ.', elements: [
          L(p1[0], p1[1], q1[0] + 18, p1[1], COL.CEN, 0.9, '6,3,2,3', { isConst: true }),
          L(p1[0], p1[1], q1[0], q1[1], COL.VIS, 2.6),
          PT(q1[0], q1[1], COL.CEN, 3.4),
          T(q1[0] + 8, q1[1] - 4, "q'"),
          T((p1[0] + q1[0]) / 2 - 14, (p1[1] + q1[1]) / 2 - 14, 'TL = 50 mm', { rotate: -30, anchor: 'middle', size: 10 }),
          T(p1[0] + 72, p1[1] - 10, 'θ = 30°', { fill: COL.ACC, size: 10 })
        ]},
        { phase: 'Step 3 • Top View', title: 'Project q′ Down to XY & Darken TV pq (43.3 mm)', instruction: 'Drop vertical projector from q′ to XY to locate q and darken pq along XY.', formula: 'pq = 50·cos 30° = 43.30 mm', tip: 'Both p and q lie on XY because the entire line is in VP.', elements: [
          L(q1[0], q1[1], q[0], q[1], COL.CON, 1.0, '4,3', { isConst: true }),
          L(p[0], p[1], q[0], q[1], COL.VIS, 3.0),
          PT(q[0], q[1], COL.CEN, 3.4),
          T(q[0] + 8, q[1] + 16, 'q'),
          T((p[0] + q[0]) / 2, p[1] + 22, 'PL = 43.3 mm (on XY)', { anchor: 'middle', size: 10.5 })
        ]}
      ]
    });
  };

  // CH3-Q2: Line AB 80 mm inclined 45 deg HP, 30 deg VP (A: 15 above HP, 20 in front VP)
  BUILDERS['CH3-Q2'] = () => {
    const TL = 80, th = 45, ph = 30, zA = 15, yA = 20;
    const dz = TL * Math.sin(th * D2R), dy = TL * Math.sin(ph * D2R);
    const PLen = TL * Math.cos(th * D2R), ELen = TL * Math.cos(ph * D2R);
    const D = Math.sqrt(TL * TL - dz * dz - dy * dy); // 40.00 mm
    const alpha = Math.atan2(dz, D) * R2D, beta = Math.atan2(dy, D) * R2D;
    const tf = makeTransform(235, 225, 2.35);

    const a1 = tf.pt(0, zA), a = tf.pt(0, -yA);
    const b1p = tf.pt(PLen, zA + dz), b2 = tf.pt(ELen, -(yA + dy));
    const bp = tf.pt(D, zA + dz), b = tf.pt(D, -(yA + dy));

    return makeModel({
      solutionType: 'Line Inclined to Both Planes',
      sourceRef: { exp: 4, pdfQ: 'Q-2', pdfPage: 16, fig: 'Fig 4.2' },
      viewBox: { minX: 110, minY: 15, width: 510, height: 405 },
      calcLines: ['TL = 80 mm, θ = 45°, φ = 30°', 'PL = 56.57 mm, EL = 69.28 mm, D = 40.00 mm', 'Apparent angles: α = 54.74°, β = 45.00°'],
      metrics: [['TL', '80 mm'], ['θ / φ', '45° / 30°'], ['EL / PL', '69.3 / 56.6'], ['End Dist D', '40.0 mm'], ['α / β', '54.7° / 45°'], ['Quadrant', '1st']],
      geometryMeta: { family: 'line_projection', TL, theta: th, phi: ph, EL: ELen, PL: PLen, D, alpha, beta, a1_mm: [0, zA], a_mm: [0, -yA], bp_mm: [D, zA + dz], b_mm: [D, -(yA + dy)] },
      steps: [
        { phase: 'Step 1 • XY & End A', title: 'Draw XY & Locate a′ (+15), a (−20)', instruction: 'Draw XY line and mark a′ 15 mm above XY and a 20 mm below XY on one vertical projector.', formula: 'zA = +15 mm, yA = −20 mm', tip: 'End A is in the 1st quadrant.', elements: [
          L(tf.x(-25), tf.y(0), tf.x(108), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-29), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(112), tf.y(0) + 4, 'Y'),
          L(a[0], a[1], a1[0], a1[1], COL.CON, 1.0, '4,3', { isConst: true }),
          PT(a1[0], a1[1], COL.CEN, 3.4), PT(a[0], a[1], COL.CEN, 3.4),
          T(a1[0] - 10, a1[1] - 2, "a'", { anchor: 'end' }), T(a[0] - 10, a[1] + 5, 'a', { anchor: 'end' })
        ]},
        { phase: 'Step 2 • True Lengths & Loci', title: 'Draw TL Lines at θ = 45° & φ = 30° and Loci', instruction: 'Draw a′b1′ = 80 mm at 45° and ab2 = 80 mm at 30°; draw horizontal loci through b1′ and b2.', formula: 'zB = 71.57 mm, yB = 60.00 mm', tip: 'Keep locus labels clear of b1′ and b2.', elements: [
          L(a1[0], a1[1], tf.x(92), a1[1], COL.CON, 0.85, '4,3', { isConst: true }),
          L(a[0], a[1], tf.x(92), a[1], COL.CON, 0.85, '4,3', { isConst: true }),
          L(a1[0], a1[1], b1p[0], b1p[1], COL.ACC, 1.5, '6,3', { isConst: true }),
          L(a[0], a[1], b2[0], b2[1], COL.ACC, 1.5, '6,3', { isConst: true }),
          L(tf.x(-5), b1p[1], tf.x(105), b1p[1], COL.LOC, 1.0, '6,3', { isConst: true }),
          L(tf.x(-5), b2[1], tf.x(105), b2[1], COL.LOC, 1.0, '6,3', { isConst: true }),
          T(b1p[0] + 6, b1p[1] - 7, "b1'", { fill: COL.ACC, size: 9.5 }),
          T(tf.x(105), b1p[1] - 7, "Locus of b'", { anchor: 'end', fill: COL.LOC, size: 9.5 }),
          T(b2[0] + 6, b2[1] + 13, 'b2', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(105), b2[1] + 13, 'Locus of b', { anchor: 'end', fill: COL.LOC, size: 9.5 }),
          T(a1[0] + 58, a1[1] - 6, 'θ=45°', { fill: COL.ACC, size: 9.5 }),
          T(a[0] + 58, a[1] + 14, 'φ=30°', { fill: COL.ACC, size: 9.5 })
        ]},
        { phase: 'Step 3 • Rotation Arcs', title: 'Rotate PL (56.6 mm) & EL (69.3 mm) onto Loci', instruction: 'Project b1′ to horizontal through a and swing arc PL = 56.6 mm centered at a to b; project b2 to horizontal through a′ and swing arc EL = 69.3 mm centered at a′ to b′.', formula: 'PL = 56.57 mm (center a) | EL = 69.28 mm (center a′)', tip: 'b′ and b must land on the exact same vertical projector (D = 40 mm).', elements: [
          L(b1p[0], b1p[1], b1p[0], a[1], COL.CON, 0.9, '3,3', { isConst: true }),
          L(b2[0], b2[1], b2[0], a1[1], COL.CON, 0.9, '3,3', { isConst: true }),
          svgArcMath(a[0], a[1], tf.len(PLen), 0, -beta, COL.CON, 1.15, '4,3'),
          svgArcMath(a1[0], a1[1], tf.len(ELen), 0, alpha, COL.CON, 1.15, '4,3'),
          L(bp[0], bp[1], b[0], b[1], COL.CON, 1.0, '4,3', { isConst: true })
        ]},
        { phase: 'Step 4 • Final Views', title: 'Darken Final FV a′b′ & TV ab', instruction: 'Join a′–b′ (EL = 69.3 mm, α = 54.7°) and a–b (PL = 56.6 mm, β = 45.0°) with dark HB lines.', formula: 'D = 40.0 mm | α = 54.74° | β = 45.00°', tip: 'Verify vertical alignment of b′ and b.', elements: [
          L(a1[0], a1[1], bp[0], bp[1], COL.VIS, 2.6),
          L(a[0], a[1], b[0], b[1], COL.VIS, 2.6),
          PT(bp[0], bp[1], COL.CEN, 3.6), PT(b[0], b[1], COL.CEN, 3.6),
          T(bp[0] - 10, bp[1] - 7, "b'", { anchor: 'end' }), T(b[0] - 10, b[1] + 14, 'b', { anchor: 'end' }),
          T(bp[0] - 58, (a1[1] + bp[1]) / 2 - 4, 'EL=69.3, α=54.7°', { anchor: 'end', size: 9.5 }),
          T(b[0] - 54, (a[1] + b[1]) / 2 + 12, 'PL=56.6, β=45°', { anchor: 'end', size: 9.5 })
        ]}
      ]
    });
  };

  // CH3-Q3: Line AB 75 mm parallel to VP, 45 deg HP, A in 4th quad (-30 HP, 20 in front VP), B in 1st quad
  BUILDERS['CH3-Q3'] = () => {
    const TL = 75, th = 45, zA = -30, yA = 20;
    const PLen = TL * Math.cos(th * D2R); // 53.033 mm
    const zB = zA + TL * Math.sin(th * D2R); // +23.033 mm
    const tf = makeTransform(255, 205, 3.8);
    const a1 = tf.pt(0, zA), a = tf.pt(0, -yA), b1 = tf.pt(PLen, zB), b = tf.pt(PLen, -yA);

    return makeModel({
      solutionType: 'Line Parallel to VP (4th to 1st Quad)',
      sourceRef: { exp: 4, pdfQ: 'Q-3', pdfPage: 17, fig: 'Fig 4.3' },
      viewBox: { minX: 110, minY: 45, width: 510, height: 325 },
      calcLines: ['TL = 75 mm, θ = 45°, φ = 0° (parallel to VP)', 'End A (4th Quad): a′ at −30 mm, a at −20 mm below XY', 'End B (1st Quad): b′ at +23.03 mm above XY, TV ab = 53.03 mm parallel to XY'],
      metrics: [['TL = FV', '75 mm'], ['TV ab', '53.03 mm'], ['θ to HP', '45°'], ['zA / zB', '−30 / +23.0'], ['yA = yB', '20 mm'], ['Quadrants', '4th → 1st']],
      geometryMeta: { family: 'line_projection', TL, theta: th, phi: 0, PL: PLen, EL: TL, a1_mm: [0, zA], a_mm: [0, -yA], bp_mm: [PLen, zB], b_mm: [PLen, -yA] },
      steps: [
        { phase: 'Step 1 • XY & End A', title: 'Locate a′ (−30 mm) & a (−20 mm) Below XY', instruction: 'Since A is in the 4th quadrant, plot both a′ (30 mm) and a (20 mm) below XY on a vertical projector.', formula: 'a′ = −30 mm, a = −20 mm', tip: 'Both views of a 4th-quadrant point lie below XY.', elements: [
          L(tf.x(-22), tf.y(0), tf.x(76), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-26), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(80), tf.y(0) + 4, 'Y'),
          L(tf.x(0), tf.y(0), a1[0], a1[1], COL.CON, 1.0, '4,3', { isConst: true }),
          PT(a1[0], a1[1], COL.CEN, 3.4), PT(a[0], a[1], COL.CEN, 3.4),
          T(a1[0] - 10, a1[1] + 5, "a' (−30)", { anchor: 'end', size: 10 }),
          T(a[0] - 10, a[1] + 4, 'a (−20)', { anchor: 'end', size: 10 })
        ]},
        { phase: 'Step 2 • Front View', title: 'Draw FV a′b′ = 75 mm at 45° Upward Crossing XY', instruction: 'From a′, draw a′b′ = 75 mm at 45° upward; b′ lands 23.03 mm above XY in 1st quadrant.', formula: 'zB = −30 + 75·sin 45° = +23.03 mm', tip: 'FV shows True Length because AB is parallel to VP.', elements: [
          L(a1[0], a1[1], b1[0], a1[1], COL.CON, 0.9, '4,3', { isConst: true }),
          L(a1[0], a1[1], b1[0], b1[1], COL.VIS, 2.6),
          PT(b1[0], b1[1], COL.CEN, 3.6),
          T(b1[0] + 8, b1[1] - 4, "b' (+23.0)", { size: 10 }),
          T((a1[0] + b1[0]) / 2 - 18, (a1[1] + b1[1]) / 2 - 16, 'FV = TL = 75 mm', { rotate: -45, anchor: 'middle', size: 10 }),
          T(a1[0] + 66, a1[1] - 6, 'θ = 45°', { fill: COL.ACC, size: 10 })
        ]},
        { phase: 'Step 3 • Top View', title: 'Project b′ Down to Horizontal TV ab (53.03 mm)', instruction: 'Drop vertical projector from b′ to meet horizontal line from a at b (TV length = 53.03 mm).', formula: 'ab = 75·cos 45° = 53.03 mm', tip: 'TV is parallel to XY at 20 mm below XY.', elements: [
          L(b1[0], b1[1], b[0], b[1], COL.CON, 1.0, '4,3', { isConst: true }),
          L(a[0], a[1], b[0], b[1], COL.VIS, 2.6),
          PT(b[0], b[1], COL.CEN, 3.6),
          T(b[0] + 10, b[1] + 4, 'b'),
          T((a[0] + b[0]) / 2 + 12, a[1] - 10, 'TV = 53.03 mm (Parallel to XY)', { anchor: 'middle', size: 9.8 })
        ]}
      ]
    });
  };

  // CH3-Q4: Line PQ 65 mm in Profile Plane (theta=60, phi=30, P in VP, Q in HP)
  BUILDERS['CH3-Q4'] = () => {
    const TL = 65, th = 60, ph = 30;
    const zP = TL * Math.sin(th * D2R); // 56.292 mm
    const yQ = TL * Math.sin(ph * D2R); // 32.500 mm
    const tf = makeTransform(375, 250, 3.2);
    const xFV = -28; // FV/TV vertical projector at x = -28 mm left of X1Y1

    const p1 = tf.pt(xFV, zP), q1 = tf.pt(xFV, 0), q = tf.pt(xFV, -yQ);
    const p2 = tf.pt(0, zP), q2 = tf.pt(yQ, 0);

    return makeModel({
      solutionType: 'Profile Plane Line (θ + φ = 90°)',
      sourceRef: { exp: 4, pdfQ: 'Q-4', pdfPage: 18, fig: 'Fig 4.4' },
      viewBox: { minX: 165, minY: 25, width: 430, height: 375 },
      calcLines: ['θ + φ = 60° + 30° = 90° -> Profile Plane (D = 0 mm)', 'FV p′q′ = 65·sin 60° = 56.29 mm (vertical)', 'TV pq = 65·sin 30° = 32.50 mm (vertical); Side View p″q″ = TL = 65 mm'],
      metrics: [['TL (Side)', '65 mm'], ['θ / φ', '60° / 30°'], ['FV p′q′', '56.29 mm'], ['TV pq', '32.50 mm'], ['End Dist D', '0 mm'], ['Plane', 'Profile']],
      geometryMeta: { family: 'line_profile_plane', TL, theta: th, phi: ph, zP, yQ, D: 0 },
      steps: [
        { phase: 'Step 1 • Axes XY & X1Y1', title: 'Draw Reference Axes XY & Auxiliary Profile X1Y1', instruction: 'Draw perpendicular axes XY and X1Y1 intersecting at O.', formula: 'θ + φ = 90° -> Use Side View', tip: 'True length appears directly in the Profile/Side View.', elements: [
          L(tf.x(-52), tf.y(0), tf.x(55), tf.y(0), COL.VIS, 1.8),
          L(tf.x(0), tf.y(66), tf.x(0), tf.y(-44), COL.VIS, 1.5),
          T(tf.x(-56), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(59), tf.y(0) + 4, 'Y'),
          T(tf.x(0), tf.y(69), 'X1', { anchor: 'middle' }), T(tf.x(0), tf.y(-48), 'Y1', { anchor: 'middle' })
        ]},
        { phase: 'Step 2 • Side View', title: 'Draw Side View p″q″ = 65 mm at 60° to XY', instruction: 'Place p″ on X1Y1 at height 56.3 mm and q″ on XY at 32.5 mm right of X1Y1; join p″q″ = 65 mm.', formula: 'p″ = (0, 56.29), q″ = (32.5, 0)', tip: 'Side view shows both θ = 60° and φ = 30° simultaneously.', elements: [
          L(p2[0], p2[1], q2[0], q2[1], COL.ACC, 2.2, '6,3'),
          PT(p2[0], p2[1], COL.ACC, 3.4), PT(q2[0], q2[1], COL.ACC, 3.4),
          T(p2[0] + 8, p2[1] - 2, 'p″', { fill: COL.ACC }), T(q2[0] + 4, q2[1] - 8, 'q″', { fill: COL.ACC }),
          T((p2[0] + q2[0]) / 2 + 12, (p2[1] + q2[1]) / 2 - 4, 'Side View = TL = 65 (θ=60°, φ=30°)', { fill: COL.ACC, size: 9.5 })
        ]},
        { phase: 'Step 3 • FV & TV Projections', title: 'Project Left to FV p′q′ & Rotate q″ by 90° to TV pq', instruction: 'Project p″ left to p′; rotate q″ down 90° about XY–X1Y1 intersection and project left to q; darken vertical FV p′q′ and TV pq.', formula: 'p′q′ = 56.29 mm | pq = 32.50 mm', tip: 'q′ and p coincide on XY because Q is in HP and P is in VP.', elements: [
          L(p2[0], p2[1], p1[0], p1[1], COL.CON, 0.9, '4,3', { isConst: true }),
          svgArcMath(tf.ox, tf.oy, tf.len(yQ), 0, -90, COL.CON, 1.1, '4,3'),
          L(tf.x(0), q[1], q[0], q[1], COL.CON, 0.9, '4,3', { isConst: true }),
          L(p1[0], p1[1], q1[0], q1[1], COL.VIS, 2.8),
          L(q1[0], q1[1], q[0], q[1], COL.VIS, 2.8),
          PT(p1[0], p1[1], COL.CEN, 3.4), PT(q1[0], q1[1], COL.CEN, 3.4), PT(q[0], q[1], COL.CEN, 3.4),
          T(p1[0] - 10, p1[1] + 4, "p' (56.3)", { anchor: 'end', size: 10 }),
          T(q1[0] - 10, q1[1] - 8, "q', p", { anchor: 'end', size: 10 }),
          T(q[0] - 10, q[1] + 4, 'q (32.5)', { anchor: 'end', size: 10 })
        ]}
      ]
    });
  };

  // CH3-Q5: Line PQ between 4th & 2nd Quadrants (D = 130 mm, P: -40 HP, 25 in front VP; Q: +75 HP, 30 behind VP)
  BUILDERS['CH3-Q5'] = () => {
    const D = 130, zP = -40, yP = -25, zQ = 75, yQ = 30;
    const ELen = Math.hypot(D, zQ - zP); // 173.566
    const PLen = Math.hypot(D, yQ - yP); // 141.156
    const TL = Math.hypot(D, zQ - zP, yQ - yP); // 182.071
    const tf = makeTransform(200, 250, 2.15);
    const pp = tf.pt(0, zP), p = tf.pt(0, yP), qp = tf.pt(D, zQ), q = tf.pt(D, yQ);
    const q1 = tf.pt(PLen, yP), q1p = tf.pt(PLen, zQ);
    const angPQ = Math.atan2(yQ - yP, D) * R2D;

    return makeModel({
      solutionType: 'Multi-Quadrant Line (Find TL)',
      sourceRef: { exp: 4, pdfQ: 'Q-5', pdfPage: 19, fig: 'Fig 4.5' },
      viewBox: { minX: 100, minY: 45, width: 520, height: 405 },
      calcLines: ['D = 130 mm, Δz = 115 mm, Δy = −55 mm', 'EL = 173.57 mm, PL = 141.16 mm', 'True Length TL = √(130² + 115² + 55²) = 182.07 mm'],
      metrics: [['End Dist D', '130 mm'], ['EL (FV)', '173.6 mm'], ['PL (TV)', '141.2 mm'], ['True Length', '182.1 mm'], ['P Quad', '4th'], ['Q Quad', '2nd']],
      geometryMeta: { family: 'line_two_points', D, zP, yP, zQ, yQ, EL: ELen, PL: PLen, TL },
      steps: [
        { phase: 'Step 1 • Endpoints', title: 'Plot End Projectors (D = 130 mm) & Points P, Q', instruction: 'Mark p′ (−40), p (−25) on left projector (4th quad) and q′ (+75), q (+30) on right projector (2nd quad).', formula: 'D = 130 mm', tip: '2nd-quadrant point Q has both q′ and q above XY.', elements: [
          L(tf.x(-22), tf.y(0), tf.x(172), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-26), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(176), tf.y(0) + 4, 'Y'),
          L(pp[0], pp[1], tf.x(0), tf.y(0), COL.CON, 0.9, '4,3', { isConst: true }),
          L(qp[0], qp[1], tf.x(D), tf.y(0), COL.CON, 0.9, '4,3', { isConst: true }),
          PT(pp[0], pp[1], COL.CEN, 3.4), PT(p[0], p[1], COL.CEN, 3.4),
          PT(qp[0], qp[1], COL.CEN, 3.4), PT(q[0], q[1], COL.CEN, 3.4),
          T(pp[0] - 8, pp[1] + 5, "p' (−40)", { anchor: 'end', size: 9.5 }),
          T(p[0] - 8, p[1] + 4, 'p (−25)', { anchor: 'end', size: 9.5 }),
          T(qp[0] - 8, qp[1] - 8, "q' (+75)", { anchor: 'end', size: 9.5 }),
          T(q[0] + 10, q[1] + 4, 'q (+30)', { size: 9.5 }),
          DIM(pp[0], pp[1] + 28, tf.x(D), pp[1] + 28, 'D = 130 mm')
        ]},
        { phase: 'Step 2 • FV & TV', title: 'Join FV p′q′ (173.6 mm) & TV pq (141.2 mm)', instruction: 'Join p′ to q′ for Front View and p to q for Top View.', formula: 'EL = 173.57 mm | PL = 141.16 mm', tip: 'Keep FV and TV dark HB lines.', elements: [
          L(pp[0], pp[1], qp[0], qp[1], COL.VIS, 2.5),
          L(p[0], p[1], q[0], q[1], '#1d4ed8', 2.2),
          T((pp[0] + qp[0]) / 2 - 22, (pp[1] + qp[1]) / 2 - 14, 'EL = 173.6', { rotate: -41, anchor: 'middle', size: 9.5 }),
          T((p[0] + q[0]) / 2 - 4, (p[1] + q[1]) / 2 + 16, 'PL = 141.2', { rotate: -23, anchor: 'middle', size: 9.5, fill: '#1d4ed8' })
        ]},
        { phase: 'Step 3 • True Length', title: 'Rotate TV pq About p & Project to q1′ (TL = 182.1 mm)', instruction: 'Swing arc of radius PL = 141.2 mm centered at p down to horizontal through p, project up to locus of q′ at q1′, and join p′q1′.', formula: 'TL = p′q1′ = 182.07 mm', tip: 'Label TL cleanly away from q (+30).', elements: [
          L(p[0], p[1], q1[0] + 10, p[1], COL.CON, 0.9, '4,3', { isConst: true }),
          L(qp[0], qp[1], q1p[0] + 12, q1p[1], COL.LOC, 0.9, '6,3', { isConst: true }),
          svgArcMath(p[0], p[1], tf.len(PLen), angPQ, 0, COL.CON, 1.1, '4,3'),
          L(q1[0], q1[1], q1p[0], q1p[1], COL.CON, 0.9, '4,3', { isConst: true }),
          L(pp[0], pp[1], q1p[0], q1p[1], COL.ACC, 2.0, '6,3'),
          PT(q1p[0], q1p[1], COL.ACC, 3.4),
          T(q1p[0] + 8, q1p[1] - 4, "q1'", { fill: COL.ACC, size: 10 }),
          T(q1p[0] - 44, q1p[1] + 58, 'TL = 182.1 mm', { fill: COL.ACC, size: 10, rotate: -39, anchor: 'middle' })
        ]}
      ]
    });
  };

  // CH3-Q6: Line AB (A: +15 HP, 25 in front VP, theta=20 deg, PL=90 mm, B equidistant -> TL=95.78 mm, phi=13.75 deg)
  BUILDERS['CH3-Q6'] = () => {
    const PLen = 90, th = 20, zA = 15, yA = 25;
    const TL = PLen / Math.cos(th * D2R); // 95.776 mm
    const zB = zA + PLen * Math.tan(th * D2R); // 47.757 mm
    const yB = zB; // equidistant
    const dy = yB - yA; // 22.757 mm
    const phi = Math.asin(dy / TL) * R2D; // 13.747 deg
    const D = Math.sqrt(PLen * PLen - dy * dy); // 87.075 mm
    const tf = makeTransform(195, 220, 3.25);

    const a1 = tf.pt(0, zA), a = tf.pt(0, -yA);
    const b1 = tf.pt(PLen, -yA), b1p = tf.pt(PLen, zB);
    const b = tf.pt(D, -yB), bp = tf.pt(D, zB);
    const b2 = tf.pt(TL * Math.cos(phi * D2R), -yB);

    return makeModel({
      solutionType: 'Line with Equidistant End B',
      sourceRef: { exp: 4, pdfQ: 'Q-6', pdfPage: 20, fig: 'Fig 4.6' },
      viewBox: { minX: 115, minY: 25, width: 475, height: 390 },
      calcLines: ['TL = PL / cos 20° = 90 / 0.9397 = 95.78 mm', 'zB = 15 + 90·tan 20° = 47.76 mm -> yB = 47.76 mm (equidistant)', 'φ = arcsin(22.76 / 95.78) = 13.75°, D = 87.07 mm'],
      metrics: [['PL (TV)', '90 mm'], ['θ to HP', '20°'], ['True Length', '95.78 mm'], ['zB = yB', '47.76 mm'], ['φ to VP', '13.75°'], ['End Dist D', '87.07 mm']],
      geometryMeta: { family: 'line_projection', TL, theta: th, phi, PL: PLen, D, zB, yB },
      steps: [
        { phase: 'Step 1 • End A & b1', title: 'Plot a′ (+15), a (−25) & Horizontal PL = 90 mm', instruction: 'Locate a′ 15 mm above XY and a 25 mm below XY; draw horizontal a–b1 = 90 mm.', formula: 'PL = 90 mm', tip: 'Projecting b1 up to the 20° ray locates true length directly.', elements: [
          L(tf.x(-18), tf.y(0), tf.x(112), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-22), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(116), tf.y(0) + 4, 'Y'),
          L(a1[0], a1[1], a[0], a[1], COL.CON, 0.9, '4,3', { isConst: true }),
          L(a[0], a[1], b1[0], b1[1], COL.CON, 1.0, '4,3', { isConst: true }),
          PT(a1[0], a1[1], COL.CEN, 3.4), PT(a[0], a[1], COL.CEN, 3.4),
          T(a1[0] - 8, a1[1] - 4, "a' (15)", { anchor: 'end', size: 9.5 }),
          T(a[0] - 8, a[1] + 5, 'a (25)', { anchor: 'end', size: 9.5 })
        ]},
        { phase: 'Step 2 • True Length', title: 'Project b1 Up to 20° Ray -> TL = 95.78 mm', instruction: 'Draw 20° ray from a′ to meet vertical projector from b1 at b1′ (height 47.8 mm).', formula: 'TL = 95.78 mm, zB = 47.76 mm', tip: 'Because B is equidistant from HP and VP, yB also equals 47.76 mm.', elements: [
          L(b1[0], b1[1], b1p[0], b1p[1], COL.CON, 0.9, '4,3', { isConst: true }),
          L(a1[0], a1[1], b1p[0], b1p[1], COL.ACC, 1.8, '6,3'),
          L(tf.x(-5), b1p[1], tf.x(108), b1p[1], COL.LOC, 0.9, '6,3', { isConst: true }),
          PT(b1p[0], b1p[1], COL.ACC, 3.2),
          T(b1p[0] + 8, b1p[1] - 4, "b1'", { fill: COL.ACC, size: 9.5 }),
          T((a1[0] + b1p[0]) / 2 - 4, (a1[1] + b1p[1]) / 2 - 14, 'TL = 95.8 mm (θ=20°)', { fill: COL.ACC, size: 9.5, rotate: -20, anchor: 'middle' })
        ]},
        { phase: 'Step 3 • Final Views', title: 'Swing PL = 90 mm to Locus of b (47.8 mm) & Project b′', instruction: 'Draw locus of b at 47.8 mm below XY, swing PL = 90 mm centered at a to b, and project b up to b′.', formula: 'φ = 13.75° | D = 87.07 mm', tip: 'Verify b′ and b align vertically.', elements: [
          L(tf.x(-5), b[1], tf.x(108), b[1], COL.LOC, 0.9, '6,3', { isConst: true }),
          svgArcMath(a[0], a[1], tf.len(PLen), 0, -Math.asin(dy / PLen) * R2D, COL.CON, 1.1, '4,3'),
          L(a[0], a[1], b2[0], b2[1], COL.ACC, 1.5, '6,3'),
          L(bp[0], bp[1], b[0], b[1], COL.CON, 0.9, '4,3', { isConst: true }),
          L(a1[0], a1[1], bp[0], bp[1], COL.VIS, 2.5),
          L(a[0], a[1], b[0], b[1], COL.VIS, 2.5),
          PT(bp[0], bp[1], COL.CEN, 3.6), PT(b[0], b[1], COL.CEN, 3.6),
          T(bp[0] - 10, bp[1] - 9, "b' (47.8)", { anchor: 'end', size: 9.5 }),
          T(b[0] - 8, b[1] + 15, 'b (47.8)', { anchor: 'end', size: 9.5 }),
          T(b2[0] + 8, b2[1] + 14, 'b2', { fill: COL.ACC, size: 9.5 }),
          T((a[0] + b[0]) / 2 + 8, (a[1] + b[1]) / 2 + 18, 'PL = 90 mm, φ = 13.75°', { anchor: 'middle', size: 9.5 })
        ]}
      ]
    });
  };

  // CH3-Q7: Line AB 80 mm via Midpoint C (in VP, 18 above HP; A in 3rd quad, B in 1st quad; theta=30, phi=45)
  BUILDERS['CH3-Q7'] = () => {
    const TL = 80, half = 40, th = 30, ph = 45;
    const dzH = half * Math.sin(th * D2R); // 20
    const dyH = half * Math.sin(ph * D2R); // 28.284
    const dH = Math.sqrt(half * half - dzH * dzH - dyH * dyH); // 20
    const tf = makeTransform(340, 235, 3.8);

    const cp = tf.pt(0, 18), c = tf.pt(0, 0);
    const bp = tf.pt(dH, 38), b = tf.pt(dH, -dyH);
    const ap = tf.pt(-dH, -2), a = tf.pt(-dH, dyH);
    const b1p = tf.pt(half * Math.cos(th * D2R), 38);

    return makeModel({
      solutionType: 'Line with Midpoint C (3rd to 1st Quad)',
      sourceRef: { exp: 4, pdfQ: 'Q-7', pdfPage: 21, fig: 'Fig 4.7' },
      viewBox: { minX: 130, minY: 40, width: 450, height: 345 },
      calcLines: ['Half-length CB = CA = 40 mm, D_half = 20 mm -> Full D = 40 mm', 'Midpoint C: c′ = +18 mm, c = 0 (on XY)', 'B (1st Quad): b′=+38, b=−28.3 | A (3rd Quad): a′=−2, a=+28.3'],
      metrics: [['TL', '80 mm'], ['θ / φ', '30° / 45°'], ['EL / PL', '56.6 / 69.3'], ['Full D', '40.0 mm'], ['Midpoint C', '+18 / 0'], ['Quads', '3rd → 1st']],
      geometryMeta: { family: 'line_midpoint', TL, theta: th, phi: ph, D: 2 * dH, bp_mm: [dH, 38], b_mm: [dH, -dyH], ap_mm: [-dH, -2], a_mm: [-dH, dyH] },
      steps: [
        { phase: 'Step 1 • Midpoint C', title: 'Plot Midpoint c′ (+18 mm) & c (on XY)', instruction: 'Mark c′ 18 mm above XY and c directly on XY (since C lies in VP).', formula: 'c′ = +18 mm, c = 0 mm', tip: 'Build half-line CB first, then extend equally past C to locate A.', elements: [
          L(tf.x(-42), tf.y(0), tf.x(52), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-46), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(56), tf.y(0) + 4, 'Y'),
          L(cp[0], cp[1], c[0], c[1], COL.CON, 0.9, '4,3', { isConst: true }),
          PT(cp[0], cp[1], COL.ACC, 3.6), PT(c[0], c[1], COL.ACC, 3.6),
          T(cp[0] + 10, cp[1] + 4, "c' (+18)", { fill: COL.ACC, size: 9.5 }),
          T(c[0] + 8, c[1] + 14, 'c (0)', { fill: COL.ACC, size: 9.5 })
        ]},
        { phase: 'Step 2 • Half-Line CB', title: 'Construct Half-Line CB into 1st Quadrant', instruction: 'Using half-length 40 mm at θ = 30° and φ = 45°, locate b′ (+38 mm) and b (−28.3 mm) at D_half = 20 mm.', formula: 'b′ = +38 mm, b = −28.28 mm', tip: 'Verify b′ and b share the vertical projector at +20 mm.', elements: [
          L(cp[0], cp[1], b1p[0], b1p[1], COL.ACC, 1.3, '5,3', { isConst: true }),
          L(bp[0], bp[1], b[0], b[1], COL.CON, 0.9, '4,3', { isConst: true }),
          L(cp[0], cp[1], bp[0], bp[1], COL.VIS, 2.5),
          L(c[0], c[1], b[0], b[1], COL.VIS, 2.5),
          PT(bp[0], bp[1], COL.CEN, 3.4), PT(b[0], b[1], COL.CEN, 3.4),
          T(bp[0] + 6, bp[1] - 8, "b' (+38)", { size: 9.5 }),
          T(b[0] + 8, b[1] + 10, 'b (−28.3)', { size: 9.5 }),
          T(b1p[0] + 6, b1p[1] - 2, "b1'", { fill: COL.ACC, size: 9 })
        ]},
        { phase: 'Step 3 • Extend to A', title: 'Extend Beyond C to Locate A in 3rd Quadrant', instruction: 'Extend b′c′ equally to a′ (−2 mm) and bc equally to a (+28.3 mm); verify vertical alignment of a′ and a.', formula: 'a′ = −2 mm, a = +28.28 mm | D = 40 mm', tip: 'End A lies in 3rd quadrant (a above XY, a′ below XY).', elements: [
          L(ap[0], ap[1], a[0], a[1], COL.CON, 0.9, '4,3', { isConst: true }),
          L(cp[0], cp[1], ap[0], ap[1], COL.VIS, 2.5),
          L(c[0], c[1], a[0], a[1], COL.VIS, 2.5),
          PT(ap[0], ap[1], COL.CEN, 3.4), PT(a[0], a[1], COL.CEN, 3.4),
          T(ap[0] - 8, ap[1] + 12, "a' (−2)", { anchor: 'end', size: 9.5 }),
          T(a[0] - 8, a[1] - 6, 'a (+28.3)', { anchor: 'end', size: 9.5 }),
          T(350, 58, 'EL = 56.6 mm  |  PL = 69.3 mm  |  D = 40 mm', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // ==========================================================================
  // CH3-Q8: LINE GIVEN TL=80, PL=60, EL=72 (End A in HP, End B in VP, 1st Quad)
  // *** OWNER AUDIT FIX B — Fig 4.8, PDF page 22 ***
  // PL = 60 mm swing arc is centered STRICTLY at `a` (0, -34.871 mm), NOT at `a'`!
  // EL = 72 mm swing arc is centered STRICTLY at `a'` (0, 0) on XY!
  // Both arcs intersect their exact target loci at b (48.826, 0) and b' (48.826, +52.915).
  // ==========================================================================
  BUILDERS['CH3-Q8'] = () => {
    const TL = 80, PLen = 60, ELen = 72;
    const dz = Math.sqrt(TL * TL - PLen * PLen); // 52.915026 mm
    const dy = Math.sqrt(TL * TL - ELen * ELen); // 34.871192 mm
    const D = Math.sqrt(PLen * PLen - dy * dy);  // 48.826222 mm (equals sqrt(EL^2 - dz^2))
    const th = Math.acos(PLen / TL) * R2D;       // 41.4096 deg
    const ph = Math.acos(ELen / TL) * R2D;       // 25.8419 deg
    const alpha = Math.atan2(dz, D) * R2D;       // 47.302 deg
    const beta = Math.atan2(dy, D) * R2D;        // 35.534 deg

    const tf = makeTransform(225, 250, 3.2);
    const a1_mm = [0, 0];
    const a_mm = [0, -dy];
    const b1p_mm = [PLen, dz];
    const b2_mm = [ELen, 0];
    const bp_mm = [D, dz];
    const b_mm = [D, 0];

    const a1 = tf.pt(...a1_mm), a = tf.pt(...a_mm);
    const b1p = tf.pt(...b1p_mm), b2 = tf.pt(...b2_mm);
    const bp = tf.pt(...bp_mm), b = tf.pt(...b_mm);

    return makeModel({
      solutionType: 'Line Given TL, PL & EL',
      sourceRef: { exp: 4, pdfQ: 'Q-8', pdfPage: 22, fig: 'Fig 4.8' },
      viewBox: { minX: 115, minY: 40, width: 475, height: 365 },
      calcLines: ['TL = 80 mm, PL = 60 mm, EL = 72 mm (A in HP, B in VP)', 'θ = arccos(60/80) = 41.41°, φ = arccos(72/80) = 25.84°', 'Δz = 52.92 mm, Δy = 34.87 mm (≈34.9), D = 48.83 mm'],
      metrics: [['TL', '80 mm'], ['PL / EL', '60 / 72 mm'], ['θ / φ', '41.4° / 25.8°'], ['Δz / Δy', '52.9 / 34.9'], ['End Dist D', '48.83 mm'], ['Arcs', 'PL@a, EL@a′']],
      geometryMeta: {
        family: 'line_tl_pl_el', TL, PL: PLen, EL: ELen, dz, dy, D, theta: th, phi: ph,
        a1_mm, a_mm, bp_mm, b_mm,
        plArcCenterMm: a_mm, plArcRadiusMm: PLen,
        elArcCenterMm: a1_mm, elArcRadiusMm: ELen,
        dist_a_to_b: Math.hypot(b_mm[0] - a_mm[0], b_mm[1] - a_mm[1]),
        dist_a1_to_bp: Math.hypot(bp_mm[0] - a1_mm[0], bp_mm[1] - a1_mm[1])
      },
      steps: [
        { phase: 'Step 1 • XY & End A', title: 'Mark a′ on XY & a at 34.9 mm Below XY', instruction: 'Since A is in HP, mark a′ on XY; locate a at Δy = √(80² − 72²) = 34.87 mm below XY.', formula: 'a′ = (0, 0) on XY | a = (0, −34.87 mm)', tip: 'End B is in VP, so b will lie directly on XY.', elements: [
          L(tf.x(-22), tf.y(0), tf.x(92), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-26), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(96), tf.y(0) + 4, 'Y'),
          L(a1[0], a1[1], a[0], a[1], COL.CON, 1.0, '4,3', { isConst: true }),
          PT(a1[0], a1[1], COL.CEN, 3.6), PT(a[0], a[1], COL.CEN, 3.6),
          T(a1[0] - 8, a1[1] - 8, "a'", { anchor: 'end' }),
          T(a[0] - 8, a[1] + 5, 'a (−34.9)', { anchor: 'end', size: 10 })
        ]},
        { phase: 'Step 2 • True Length Loci', title: 'Locate b1′ (+52.9 mm) & b2 (on XY) Using TL = 80 mm', instruction: 'Cut TL = 80 mm from a′ onto projector at 60 mm to locate b1′ (+52.92 mm) and locus of b′; draw TL = 80 mm from a to b2 on XY (φ = 25.8°).', formula: 'θ = 41.41° | φ = 25.84°', tip: 'Locus of b′ is at +52.92 mm; locus of b is XY itself.', elements: [
          L(a1[0], a1[1], b1p[0], b1p[1], COL.ACC, 1.5, '6,3', { isConst: true }),
          L(a[0], a[1], b2[0], b2[1], COL.ACC, 1.5, '6,3', { isConst: true }),
          L(tf.x(-5), b1p[1], tf.x(84), b1p[1], COL.LOC, 0.9, '6,3', { isConst: true }),
          L(tf.x(-5), a[1], tf.x(84), a[1], COL.LOC, 0.9, '6,3', { isConst: true }),
          T(b1p[0] + 6, b1p[1] - 4, "b1'", { fill: COL.ACC, size: 9.5 }),
          T(b2[0] + 6, b2[1] - 8, 'b2', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(38), tf.y(24), 'θ = 41.4°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(56), tf.y(-18), 'φ = 25.8°', { fill: COL.ACC, size: 9.5 })
        ]},
        { phase: 'Step 3 • Exact Swing Arcs', title: 'Swing EL = 72 mm Centered at a′ & PL = 60 mm Centered at a', instruction: 'With center a′, swing EL = 72 mm arc up to locus of b′ to find b′; with center a (NOT a′), swing PL = 60 mm arc up to XY to find b.', formula: 'EL arc @ a′ (R=72) | PL arc @ a (R=60)', tip: 'Both arcs meet at the exact same vertical projector D = 48.83 mm.', elements: [
          // EL = 72 mm arc centered strictly at a' (0, 0) from 0 deg to alpha (47.30 deg)
          svgArcMath(a1[0], a1[1], tf.len(ELen), 0, alpha, COL.CON, 1.35, '5,3', { id: 'q8-el-arc' }),
          // PL = 60 mm arc centered strictly at a (0, -34.87) from 0 deg to beta (35.53 deg)
          svgArcMath(a[0], a[1], tf.len(PLen), 0, beta, COL.LOC, 1.35, '5,3', { id: 'q8-pl-arc' }),
          L(bp[0], bp[1], b[0], b[1], COL.CON, 1.0, '4,3', { isConst: true })
        ]},
        { phase: 'Step 4 • Final Projections', title: 'Darken Final FV a′b′ (72 mm) & TV ab (60 mm)', instruction: 'Join a′–b′ (EL = 72 mm) and a–b (PL = 60 mm) with dark HB lines.', formula: 'D = 48.83 mm | b on XY | b′ above b', tip: 'Verify a′ and b lie on XY and b′b is vertical.', elements: [
          L(a1[0], a1[1], bp[0], bp[1], COL.VIS, 2.6),
          L(a[0], a[1], b[0], b[1], COL.VIS, 2.6),
          PT(bp[0], bp[1], COL.CEN, 3.8), PT(b[0], b[1], COL.CEN, 3.8),
          T(bp[0] - 8, bp[1] - 8, "b' (+52.9)", { anchor: 'end', size: 10 }),
          T(b[0] + 6, b[1] + 15, 'b', { size: 10 }),
          T((a1[0] + bp[0]) / 2 - 22, (a1[1] + bp[1]) / 2 - 6, 'EL = 72', { anchor: 'end', size: 10 }),
          T((a[0] + b[0]) / 2 - 14, (a[1] + b[1]) / 2 - 6, 'PL = 60', { anchor: 'end', size: 10 })
        ]}
      ]
    });
  };

  // ==========================================================================
  // EXPERIMENT 5 — PROJECTIONS OF PLANES (CH4-Q0..CH4-Q6 + CH4-P8, PDF pp. 22-30)
  // ==========================================================================

  // Helper: rotate 2D point [x,y] around [cx,cy] by deg (math CCW)
  function rotPt(p, c, deg) {
    const rad = deg * D2R, co = Math.cos(rad), si = Math.sin(rad);
    const dx = p[0] - c[0], dy = p[1] - c[1];
    return [c[0] + dx * co - dy * si, c[1] + dx * si + dy * co];
  }

  // CH4-Q0 (Exp 5 P-1): Square Plate PQRS (25 mm side, corner in VP, 50 deg to VP, perp HP)
  BUILDERS['CH4-Q0'] = () => {
    const side = 25, diag = side * Math.SQRT2; // 35.355 mm
    const phi = 50, fw = diag * Math.cos(phi * D2R); // 22.726 mm
    const tf = makeTransform(160, 235, 3.6);
    const yC = 32; // center height above XY
    // Stage 1: True square in FV, line on XY in TV
    const s1FV_mm = [[0, yC], [diag / 2, yC + diag / 2], [diag, yC], [diag / 2, yC - diag / 2]];
    const s1FV = s1FV_mm.map(p => tf.pt(p[0], p[1]));
    // Stage 2: shifted right by dx=68 mm; TV tilted 50 deg below XY
    const x2 = 68;
    const p1 = tf.pt(x2, 0), q1s1 = tf.pt(x2 + (diag / 2) * Math.cos(phi * D2R), -(diag / 2) * Math.sin(phi * D2R));
    const r1 = tf.pt(x2 + diag * Math.cos(phi * D2R), -diag * Math.sin(phi * D2R));
    const s2FV_mm = [[x2, yC], [x2 + fw / 2, yC + diag / 2], [x2 + fw, yC], [x2 + fw / 2, yC - diag / 2]];
    const s2FV = s2FV_mm.map(p => tf.pt(p[0], p[1]));

    return makeModel({
      solutionType: 'Projection of Plane (Square)',
      sourceRef: { exp: 5, pdfQ: 'P-1', pdfPage: 23, fig: 'Fig 5.1' },
      viewBox: { minX: 90, minY: 20, width: 495, height: 355 },
      calcLines: ['Square edge = 25 mm -> Diagonal PR = QS = 35.36 mm', 'Surface inclined φ = 50° to VP, ⊥ HP', 'Final FV horizontal diagonal = 35.36·cos 50° = 22.73 mm'],
      metrics: [['Edge', '25 mm'], ['Diagonal', '35.36 mm'], ['Angle φ', '50° to VP'], ['Final Width', '22.73 mm'], ['Corner P', 'In VP (XY)'], ['Stages', '2']],
      geometryMeta: { family: 'plane_projection', side, diag, phi, finalWidth: fw },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'Draw True Square p′q′r′s′ in FV & Line on XY in TV', instruction: 'Assume square lies in VP with diagonal PR horizontal; draw true square in FV and horizontal line p–(q,s)–r on XY.', formula: 'Diagonal = 25√2 = 35.36 mm', tip: 'Keep stage titles clear above q′.', elements: [
          L(tf.x(-16), tf.y(0), tf.x(118), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-20), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(122), tf.y(0) + 4, 'Y'),
          PL(s1FV, COL.VIS, 2.2, true),
          L(tf.x(0), tf.y(0), tf.x(diag), tf.y(0), COL.VIS, 2.8),
          L(s1FV[0][0], s1FV[0][1], tf.x(0), tf.y(0), COL.CON, 0.85, '4,3', { isConst: true }),
          L(s1FV[2][0], s1FV[2][1], tf.x(diag), tf.y(0), COL.CON, 0.85, '4,3', { isConst: true }),
          T(s1FV[0][0] - 8, s1FV[0][1] + 4, "p'", { anchor: 'end' }), T(s1FV[1][0], s1FV[1][1] - 8, "q'", { anchor: 'middle' }),
          T(s1FV[2][0] + 8, s1FV[2][1] + 4, "r'"), T(s1FV[3][0], s1FV[3][1] + 14, "s'", { anchor: 'middle' }),
          T(tf.x(0), tf.y(0) + 15, 'p', { anchor: 'middle' }), T(tf.x(diag / 2), tf.y(0) + 15, 'q,s', { anchor: 'middle' }), T(tf.x(diag), tf.y(0) + 15, 'r', { anchor: 'middle' }),
          T(s1FV[1][0], 38, 'Stage 1 (True Shape)', { anchor: 'middle', size: 10.5 })
        ]},
        { phase: 'Step 2 • Stage 2 Tilt', title: 'Tilt TV Line p1r1 at φ = 50° to XY', instruction: 'Place corner p1 on XY and tilt TV line p1r1 (35.36 mm) at 50° below XY.', formula: 'φ = 50° to VP', tip: 'Corner p1 stays on XY because P lies in VP.', elements: [
          L(p1[0], p1[1], r1[0], r1[1], COL.VIS, 2.6),
          PT(p1[0], p1[1], COL.CEN, 3.2), PT(q1s1[0], q1s1[1], COL.CEN, 2.8), PT(r1[0], r1[1], COL.CEN, 3.2),
          T(p1[0] - 8, p1[1] + 14, 'p1', { anchor: 'end' }), T(q1s1[0] - 10, q1s1[1] + 6, 'q1,s1', { anchor: 'end', size: 9.5 }),
          T(r1[0] + 8, r1[1] + 6, 'r1'), T(p1[0] + 54, p1[1] + 22, 'φ = 50°', { fill: COL.ACC, size: 10 })
        ]},
        { phase: 'Step 3 • Final FV', title: 'Project Up to Obtain Foreshortened Final FV', instruction: 'Project p1, q1s1, r1 vertically upward to meet horizontal projectors from Stage 1 FV.', formula: 'Final width = 35.36·cos 50° = 22.73 mm', tip: 'Darken final rhombus p1′q1′r1′s1′.', elements: [
          ...s1FV.map((p, i) => L(p[0], p[1], s2FV[i][0], s2FV[i][1], COL.CON, 0.85, '3,3', { isConst: true })),
          L(p1[0], p1[1], s2FV[0][0], s2FV[0][1], COL.CON, 0.85, '3,3', { isConst: true }),
          L(q1s1[0], q1s1[1], s2FV[1][0], s2FV[1][1], COL.CON, 0.85, '3,3', { isConst: true }),
          L(r1[0], r1[1], s2FV[2][0], s2FV[2][1], COL.CON, 0.85, '3,3', { isConst: true }),
          PL(s2FV, COL.VIS, 2.4, true),
          T(s2FV[0][0] - 8, s2FV[0][1] + 4, "p1'", { anchor: 'end' }), T(s2FV[1][0], s2FV[1][1] - 8, "q1'", { anchor: 'middle' }),
          T(s2FV[2][0] + 8, s2FV[2][1] + 4, "r1'"), T(s2FV[3][0], s2FV[3][1] + 14, "s1'", { anchor: 'middle' }),
          T(s2FV[1][0], 38, 'Stage 2 (Final FV & TV)', { anchor: 'middle', size: 10.5 })
        ]}
      ]
    });
  };

  // CH4-Q1 (Exp 5 P-2): Rectangle ABCD 60 x 40 mm parallel to HP, side at 30 deg to VP, nearest corner 15 VP / 30 HP
  BUILDERS['CH4-Q1'] = () => {
    const tf = makeTransform(365, 155, 2.55);
    const a_mm = [0, -15];
    const b_mm = [40 * Math.cos(30 * D2R), -15 - 40 * Math.sin(30 * D2R)];
    const d_mm = [-60 * Math.sin(30 * D2R), -15 - 60 * Math.cos(30 * D2R)];
    const c_mm = [b_mm[0] + d_mm[0], b_mm[1] + d_mm[1] + 15];
    const tv = [a_mm, b_mm, c_mm, d_mm].map(p => tf.pt(p[0], p[1]));
    const fvPts = [a_mm, b_mm, c_mm, d_mm].map(p => tf.pt(p[0], 30));
    const minX = Math.min(...fvPts.map(p => p[0])), maxX = Math.max(...fvPts.map(p => p[0]));

    return makeModel({
      solutionType: 'Plane Parallel to HP',
      sourceRef: { exp: 5, pdfQ: 'P-2', pdfPage: 24, fig: 'Fig 5.2' },
      viewBox: { minX: 165, minY: 25, width: 410, height: 375 },
      calcLines: ['Rectangle 60 × 40 mm parallel to HP -> True shape in TV', 'Nearest corner a is 15 mm below XY; side ab at 30° to XY', 'FV a′b′c′d′ is a horizontal line 30 mm above XY'],
      metrics: [['Size', '60 × 40 mm'], ['Angle VP', '30°'], ['Corner a', '15 mm VP'], ['Height HP', '30 mm'], ['True Shape', 'Top View'], ['FV', 'Line @ +30']],
      geometryMeta: { family: 'plane_projection', w: 60, h: 40, phi: 30, zH: 30, yMin: 15 },
      steps: [
        { phase: 'Step 1 • Top View', title: 'Draw True Rectangle abcd (60 × 40 mm) at 30° to XY', instruction: 'Mark nearest corner a 15 mm below XY and construct rectangle abcd with side ab inclined at 30° to XY.', formula: 'ab = 40 mm at 30°, ad = 60 mm ⊥ ab', tip: 'Verify all four corners are ≥ 15 mm below XY.', elements: [
          L(tf.x(-48), tf.y(0), tf.x(56), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-52), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(60), tf.y(0) + 4, 'Y'),
          L(tv[0][0], tv[0][1], tf.x(38), tv[0][1], COL.CON, 0.9, '4,3', { isConst: true }),
          PL(tv, COL.VIS, 2.4, true),
          T(tv[0][0] - 6, tv[0][1] - 6, 'a', { anchor: 'end' }), T(tv[1][0] + 8, tv[1][1] + 4, 'b'),
          T(tv[2][0], tv[2][1] + 15, 'c', { anchor: 'middle' }), T(tv[3][0] - 10, tv[3][1] + 4, 'd', { anchor: 'end' }),
          T(tv[0][0] + 44, tv[0][1] + 15, '30°', { fill: COL.ACC, size: 10 }),
          DIM(tf.x(45), tf.y(0), tf.x(45), tv[0][1], '15')
        ]},
        { phase: 'Step 2 • Front View', title: 'Project All 4 Corners Up to Line at +30 mm Above XY', instruction: 'Draw vertical projectors from a, b, c, d to height 30 mm above XY and darken horizontal Front View d′a′c′b′.', formula: 'FV height = 30 mm above XY', tip: 'Parallel to HP means every vertex shares the same elevation.', elements: [
          ...tv.map((p, i) => L(p[0], p[1], fvPts[i][0], fvPts[i][1], COL.CON, 0.85, '4,3', { isConst: true })),
          L(minX, fvPts[0][1], maxX, fvPts[0][1], COL.VIS, 2.8),
          T(fvPts[3][0], fvPts[3][1] - 10, "d'", { anchor: 'middle' }),
          T(fvPts[0][0] - 6, fvPts[0][1] - 10, "a'", { anchor: 'end' }),
          T(fvPts[2][0] + 6, fvPts[2][1] - 10, "c'"),
          T(fvPts[1][0], fvPts[1][1] - 10, "b'", { anchor: 'middle' }),
          DIM(tf.x(45), tf.y(30), tf.x(45), tf.y(0), '30')
        ]}
      ]
    });
  };

  // CH4-Q2 (Exp 5 P-3): Square Lamina 35 mm resting on side on HP, 40 deg HP, resting side parallel VP
  BUILDERS['CH4-Q2'] = () => {
    const s = 35, th = 40, w2 = s * Math.cos(th * D2R), h3 = s * Math.sin(th * D2R);
    const tf = makeTransform(135, 175, 3.1);
    const y0 = -12;
    const s1TV = [[0, y0], [s, y0], [s, y0 - s], [0, y0 - s]].map(p => tf.pt(p[0], p[1]));
    const x2 = 55;
    const s2FV1 = tf.pt(x2, 0), s2FV2 = tf.pt(x2 + w2, h3);
    const s2TV = [[x2, y0], [x2 + w2, y0], [x2 + w2, y0 - s], [x2, y0 - s]].map(p => tf.pt(p[0], p[1]));
    const x3 = 108;
    const s3TV = [[x3, y0 - 5], [x3 + s, y0 - 5], [x3 + s, y0 - 5 - w2], [x3, y0 - 5 - w2]].map(p => tf.pt(p[0], p[1]));
    const s3FV = [[x3, 0], [x3 + s, 0], [x3 + s, h3], [x3, h3]].map(p => tf.pt(p[0], p[1]));

    return makeModel({
      solutionType: 'Square Lamina (3 Stages)',
      sourceRef: { exp: 5, pdfQ: 'P-3', pdfPage: 25, fig: 'Fig 5.3' },
      viewBox: { minX: 75, minY: 45, width: 575, height: 315 },
      calcLines: ['Side = 35 mm, θ = 40° to HP', 'Stage 2 TV width = 35·cos 40° = 26.81 mm', 'Stage 3 Final FV height = 35·sin 40° = 22.50 mm (resting edge a2′d2′ on XY)'],
      metrics: [['Side', '35 mm'], ['Angle θ', '40° HP'], ['Stage 2 TV', '26.8 × 35'], ['Final FV', '35 × 22.5'], ['Rest Edge', '∥ VP'], ['Stages', '3']],
      geometryMeta: { family: 'plane_projection', side: s, theta: th, w2, h3 },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'Place True Square (35 × 35 mm) on HP', instruction: 'Draw true square abcd in TV and line a′d′–b′c′ on XY in FV.', formula: 'True shape in TV', tip: 'Resting edge ad is perpendicular to XY in Stage 1.', elements: [
          L(tf.x(-14), tf.y(0), tf.x(158), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-18), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(162), tf.y(0) + 4, 'Y'),
          PL(s1TV, COL.VIS, 2.2, true), L(tf.x(0), tf.y(0), tf.x(s), tf.y(0), COL.VIS, 2.8),
          T(s1TV[0][0] - 8, s1TV[0][1] - 4, 'a', { anchor: 'end' }), T(s1TV[1][0] + 6, s1TV[1][1] - 4, 'b'),
          T(s1TV[2][0] + 6, s1TV[2][1] + 10, 'c'), T(s1TV[3][0] - 8, s1TV[3][1] + 10, 'd', { anchor: 'end' }),
          T(tf.x(0), tf.y(0) - 8, "a',d'", { anchor: 'middle', size: 9.5 }), T(tf.x(s), tf.y(0) - 8, "b',c'", { anchor: 'middle', size: 9.5 }),
          T(tf.x(s / 2), 68, 'Stage 1', { anchor: 'middle', size: 10.5 })
        ]},
        { phase: 'Step 2 • Stage 2', title: 'Tilt FV at 40° to HP & Project Down to TV', instruction: 'Tilt FV line at 40° to XY and project down to obtain foreshortened rectangle (26.8 × 35 mm).', formula: 'w2 = 35·cos 40° = 26.81 mm', tip: 'Corner a1′,d1′ stays on XY.', elements: [
          L(s2FV1[0], s2FV1[1], s2FV2[0], s2FV2[1], COL.VIS, 2.6),
          L(s2FV2[0], s2FV2[1], s2TV[1][0], s2TV[1][1], COL.CON, 0.85, '4,3', { isConst: true }),
          PL(s2TV, COL.VIS, 2.2, true),
          T(s2FV1[0] - 4, s2FV1[1] - 8, "a1',d1'", { anchor: 'end', size: 9 }), T(s2FV2[0] + 4, s2FV2[1] - 6, "b1',c1'", { size: 9 }),
          T(s2FV1[0] + 48, s2FV1[1] - 8, '40°', { fill: COL.ACC, size: 10 }),
          T(tf.x(x2 + w2 / 2), 68, 'Stage 2 (θ=40°)', { anchor: 'middle', size: 10.5 })
        ]},
        { phase: 'Step 3 • Stage 3 (Final)', title: 'Rotate TV 90° (a2d2 ∥ XY) & Project Final FV', instruction: 'Redraw Stage 2 TV with resting edge a2d2 parallel to XY and project upward to get final FV (35 × 22.5 mm).', formula: 'Final FV = 35 × 22.50 mm', tip: 'Resting edge a2′d2′ lies on XY.', elements: [
          PL(s3TV, COL.VIS, 2.3, true),
          PL(s3FV, COL.VIS, 2.4, true),
          L(s3TV[0][0], s3TV[0][1], s3FV[0][0], s3FV[0][1], COL.CON, 0.85, '4,3', { isConst: true }),
          L(s3TV[1][0], s3TV[1][1], s3FV[1][0], s3FV[1][1], COL.CON, 0.85, '4,3', { isConst: true }),
          L(s2FV2[0], s2FV2[1], s3FV[3][0], s3FV[3][1], COL.CON, 0.85, '4,3', { isConst: true }),
          T(s3FV[0][0] - 6, s3FV[0][1] - 6, "a2'", { anchor: 'end', size: 9.5 }), T(s3FV[1][0] + 6, s3FV[1][1] - 6, "d2'", { size: 9.5 }),
          T(s3FV[3][0] - 6, s3FV[3][1] - 6, "b2'", { anchor: 'end', size: 9.5 }), T(s3FV[2][0] + 6, s3FV[2][1] - 6, "c2'", { size: 9.5 }),
          T(s3TV[0][0] - 6, s3TV[0][1] - 4, 'a2', { anchor: 'end', size: 9.5 }), T(s3TV[1][0] + 6, s3TV[1][1] - 4, 'd2', { size: 9.5 }),
          T(s3TV[3][0] - 6, s3TV[3][1] + 12, 'b2', { anchor: 'end', size: 9.5 }), T(s3TV[2][0] + 6, s3TV[2][1] + 12, 'c2', { size: 9.5 }),
          T(tf.x(x3 + s / 2), 68, 'Stage 3 (Final)', { anchor: 'middle', size: 10.5 })
        ]}
      ]
    });
  };

  // CH4-Q3 (Exp 5 P-4): 30-60 Set Square (Hypotenuse AC=80 mm in VP & 45 deg HP, surface 60 deg VP)
  BUILDERS['CH4-Q3'] = () => {
    const AC = 80, alt = 80 * Math.sin(30 * D2R) * Math.cos(30 * D2R); // 34.641 mm
    const yB = 80 * 0.25; // 20 mm up from A (since AB=40, AB*cos60 = 20)
    const phi = 60, w2 = alt * Math.cos(phi * D2R); // 17.321 mm
    const d2 = alt * Math.sin(phi * D2R); // 30.000 mm
    const tf = makeTransform(160, 260, 2.35);

    const s1FV_mm = [[0, 6], [0, 6 + AC], [alt, 6 + yB]];
    const s1FV = s1FV_mm.map(p => tf.pt(p[0], p[1]));

    const x2 = 58;
    const s2FV_mm = [[x2, 6], [x2, 6 + AC], [x2 + w2, 6 + yB]];
    const s2FV = s2FV_mm.map(p => tf.pt(p[0], p[1]));
    const s2TV_a = tf.pt(x2, 0), s2TV_b = tf.pt(x2 + w2, -d2);

    // Stage 3: Rotate Stage 2 FV so hypotenuse a2'c2' makes 45 deg with XY
    // Vector a->c in Stage 2 is (0, 80) [angle 90 deg]; rotate CW by 45 deg so angle is 45 deg!
    const x3 = 112;
    const orig3 = [x3, 6];
    const rot3 = (dx, dy) => rotPt([x3 + dx, 6 + dy], orig3, -45);
    const a2p_mm = rot3(0, 0), c2p_mm = rot3(0, AC), b2p_mm = rot3(w2, yB);
    const s3FV = [a2p_mm, c2p_mm, b2p_mm].map(p => tf.pt(p[0], p[1]));
    const s3TV = [tf.pt(a2p_mm[0], 0), tf.pt(c2p_mm[0], 0), tf.pt(b2p_mm[0], -d2)];

    return makeModel({
      solutionType: '30°–60° Set Square in VP',
      sourceRef: { exp: 5, pdfQ: 'P-4', pdfPage: 26, fig: 'Fig 5.4' },
      viewBox: { minX: 110, minY: 25, width: 515, height: 345 },
      calcLines: ['Hypotenuse AC = 80 mm, AB = 40 mm, BC = 69.28 mm, alt = 34.64 mm', 'Stage 2 FV width = 34.64·cos 60° = 17.32 mm (φ = 60° to VP)', 'Stage 3: Hypotenuse a2′c2′ inclined 45° to XY; project down for final TV'],
      metrics: [['Hypotenuse', '80 mm'], ['Altitude', '34.64 mm'], ['Surface φ', '60° VP'], ['Edge Angle', '45° HP'], ['Stage 2 W', '17.32 mm'], ['Stages', '3']],
      geometryMeta: { family: 'plane_projection', AC, alt, phi, w2, d2 },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'True Set Square in VP (Hypotenuse Vertical)', instruction: 'Draw true 30°–60° set square in FV with hypotenuse a′c′ = 80 mm vertical and TV line on XY.', formula: 'Altitude = 34.64 mm', tip: 'Keep stage titles well separated.', elements: [
          L(tf.x(-14), tf.y(0), tf.x(186), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-18), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(190), tf.y(0) + 4, 'Y'),
          PL(s1FV, COL.VIS, 2.2, true), L(tf.x(0), tf.y(0), tf.x(alt), tf.y(0), COL.VIS, 2.6),
          T(s1FV[0][0] - 8, s1FV[0][1] + 4, "a'", { anchor: 'end' }), T(s1FV[1][0] - 8, s1FV[1][1] - 4, "c'", { anchor: 'end' }), T(s1FV[2][0] + 6, s1FV[2][1] + 4, "b'"),
          T(tf.x(0), tf.y(0) + 14, 'a,c', { anchor: 'middle', size: 9.5 }), T(tf.x(alt), tf.y(0) + 14, 'b', { anchor: 'middle', size: 9.5 }),
          T(tf.x(16), 42, 'Stage 1 (True)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 2 • Stage 2', title: 'Tilt TV at φ = 60° & Project Foreshortened FV', instruction: 'Tilt TV line at 60° to XY and project upward to obtain foreshortened FV (width = 17.32 mm).', formula: 'w2 = 34.64·cos 60° = 17.32 mm', tip: 'Depth of b1 below XY is 30.0 mm.', elements: [
          L(s2TV_a[0], s2TV_a[1], s2TV_b[0], s2TV_b[1], COL.VIS, 2.5),
          PL(s2FV, COL.VIS, 2.2, true),
          L(s2TV_b[0], s2TV_b[1], s2FV[2][0], s2FV[2][1], COL.CON, 0.85, '4,3', { isConst: true }),
          T(s2TV_b[0] + 6, s2TV_b[1] + 6, 'b1', { size: 9.5 }), T(s2TV_a[0] - 4, s2TV_a[1] + 13, 'a1,c1', { anchor: 'end', size: 9 }),
          T(s2TV_a[0] + 34, s2TV_a[1] + 18, 'φ=60°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x2 + 12), 42, 'Stage 2 (φ=60°)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Stage 3 (Final)', title: 'Rotate Hypotenuse to 45° & Project Final TV', instruction: 'Redraw Stage 2 FV with hypotenuse a2′c2′ at 45° to XY and project vertically downward to Stage 2 TV depths.', formula: 'a2, c2 on XY | b2 at −30 mm', tip: 'Darken both final views.', elements: [
          PL(s3FV, COL.VIS, 2.4, true), PL(s3TV, COL.VIS, 2.4, true),
          L(s3FV[0][0], s3FV[0][1], s3TV[0][0], s3TV[0][1], COL.CON, 0.85, '4,3', { isConst: true }),
          L(s3FV[1][0], s3FV[1][1], s3TV[1][0], s3TV[1][1], COL.CON, 0.85, '4,3', { isConst: true }),
          L(s3FV[2][0], s3FV[2][1], s3TV[2][0], s3TV[2][1], COL.CON, 0.85, '4,3', { isConst: true }),
          L(s2TV_b[0], s2TV_b[1], s3TV[2][0], s3TV[2][1], COL.CON, 0.85, '3,3', { isConst: true }),
          T(s3FV[0][0] - 8, s3FV[0][1] - 4, "a2'", { anchor: 'end', size: 9.5 }), T(s3FV[1][0] + 6, s3FV[1][1] - 4, "c2'", { size: 9.5 }),
          T(s3FV[2][0] + 8, s3FV[2][1] + 4, "b2'", { size: 9.5 }), T(s3TV[2][0], s3TV[2][1] + 15, 'b2', { anchor: 'middle', size: 9.5 }),
          T(s3FV[0][0] + 38, s3FV[0][1] - 10, '45°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x3 + 35), 42, 'Stage 3 (Final)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // CH4-Q4 (Exp 5 P-5): Regular Pentagon (30 mm side, side ∥ VP & 40 deg HP, surface 35 deg VP)
  BUILDERS['CH4-Q4'] = () => {
    const side = 30, R = side / (2 * Math.sin(36 * D2R)); // 25.52 mm
    const phi = 35;
    const tf = makeTransform(145, 250, 2.35);
    // Stage 1 pentagon with left vertical edge (a-b on x=0), vertices a,b,c,d,e
    const cx = R * Math.cos(36 * D2R), cy = 44; // lift well above XY so Stage 3 doesn't cross XY!
    const angs = [144, 216, 288, 0, 72]; // a, b, c, d, e
    const s1_mm = angs.map(a => [cx + R * Math.cos(a * D2R), cy + R * Math.sin(a * D2R)]);
    const minX1 = Math.min(...s1_mm.map(p => p[0]));
    const p1_mm = s1_mm.map(p => [p[0] - minX1, p[1]]); // left edge at x=0
    const s1FV = p1_mm.map(p => tf.pt(p[0], p[1]));

    const x2 = 72;
    const p2_mm = p1_mm.map(p => [x2 + p[0] * Math.cos(phi * D2R), p[1]]);
    const y2_mm = p1_mm.map(p => -p[0] * Math.sin(phi * D2R));
    const s2FV = p2_mm.map(p => tf.pt(p[0], p[1]));
    const maxX1 = Math.max(...p1_mm.map(p => p[0]));

    // Stage 3: Rotate Stage 2 FV so left vertical edge (a->b) makes 40 deg to XY (rotate CW by 50 deg)
    const x3 = 148;
    const piv = [x3, 46];
    const p3_mm = p2_mm.map(p => rotPt([x3 + (p[0] - x2), p[1] + 6], piv, -50));
    // Shift upward if any vertex is too close to XY
    const minZ3 = Math.min(...p3_mm.map(p => p[1]));
    const liftZ = minZ3 < 10 ? (10 - minZ3) : 0;
    const p3Final = p3_mm.map(p => [p[0], p[1] + liftZ]);
    const s3FV = p3Final.map(p => tf.pt(p[0], p[1]));
    const s3TV = p3Final.map((p, i) => tf.pt(p[0], y2_mm[i]));

    return makeModel({
      solutionType: 'Regular Pentagon (3 Stages)',
      sourceRef: { exp: 5, pdfQ: 'P-5', pdfPage: 27, fig: 'Fig 5.5' },
      viewBox: { minX: 90, minY: 20, width: 575, height: 350 },
      calcLines: ['Regular pentagon side = 30 mm (circumradius R = 25.52 mm)', 'Stage 2: Surface inclined φ = 35° to VP', 'Stage 3: Edge parallel to VP inclined at 40° to HP'],
      metrics: [['Side', '30 mm'], ['Surface φ', '35° VP'], ['Edge Angle', '40° HP'], ['True Shape', 'Stage 1 FV'], ['Vertices', '5 (a–e)'], ['Stages', '3']],
      geometryMeta: { family: 'plane_projection', side, phi, edgeAngle: 40, minZ3: Math.min(...p3Final.map(p => p[1])) },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'True Regular Pentagon (30 mm) in VP', instruction: 'Draw regular pentagon a′b′c′d′e′ in FV with left edge a′b′ vertical and TV line on XY.', formula: 'Side = 30 mm', tip: 'Edge a′b′ is vertical so it remains parallel to VP in Stage 2.', elements: [
          L(tf.x(-14), tf.y(0), tf.x(218), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-18), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(222), tf.y(0) + 4, 'Y'),
          PL(s1FV, COL.VIS, 2.2, true), L(tf.x(0), tf.y(0), tf.x(maxX1), tf.y(0), COL.VIS, 2.6),
          T(s1FV[0][0] - 8, s1FV[0][1] - 4, "a'", { anchor: 'end', size: 9.5 }), T(s1FV[1][0] - 8, s1FV[1][1] + 8, "b'", { anchor: 'end', size: 9.5 }),
          T(s1FV[2][0], s1FV[2][1] + 13, "c'", { anchor: 'middle', size: 9.5 }), T(s1FV[3][0] + 6, s1FV[3][1] + 4, "d'", { size: 9.5 }), T(s1FV[4][0], s1FV[4][1] - 8, "e'", { anchor: 'middle', size: 9.5 }),
          T(tf.x(22), 40, 'Stage 1 (True Shape)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 2 • Stage 2', title: 'Tilt TV at φ = 35° & Project Stage 2 FV', instruction: 'Tilt TV line at 35° to XY and project upward to obtain foreshortened pentagon in FV.', formula: 'φ = 35° to VP', tip: 'Transfer exact TV depths to Stage 3.', elements: [
          L(tf.x(x2), tf.y(0), tf.x(x2 + maxX1 * Math.cos(phi * D2R)), tf.y(-maxX1 * Math.sin(phi * D2R)), COL.VIS, 2.5),
          PL(s2FV, COL.VIS, 2.2, true),
          T(tf.x(x2 + 22), tf.y(-8), 'φ=35°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x2 + 20), 40, 'Stage 2 (φ=35°)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Stage 3 (Final)', title: 'Rotate Resting Edge to 40° & Project Final TV', instruction: 'Redraw Stage 2 FV with edge a2′b2′ at 40° to XY and project vertically downward to get final TV.', formula: 'Edge a2′b2′ at 40° to XY', tip: 'All FV vertices sit cleanly above XY without colliding with TV labels.', elements: [
          PL(s3FV, COL.VIS, 2.4, true), PL(s3TV, COL.VIS, 2.4, true),
          ...s3FV.map((p, i) => L(p[0], p[1], s3TV[i][0], s3TV[i][1], COL.CON, 0.8, '4,3', { isConst: true })),
          T(s3FV[0][0], s3FV[0][1] - 8, "a2'", { anchor: 'middle', size: 9.5 }),
          T(s3FV[1][0] - 8, s3FV[1][1] + 4, "b2'", { anchor: 'end', size: 9.5 }),
          T(s3FV[3][0] + 6, s3FV[3][1] + 6, "d2'", { size: 9.5 }),
          T(s3TV[3][0] + 6, s3TV[3][1] + 12, 'd2', { size: 9.5 }),
          T(s3TV[2][0] - 8, s3TV[2][1] + 12, 'c2', { anchor: 'end', size: 9.5 }),
          T(tf.x(x3 + 22), 40, 'Stage 3 (Final)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // CH4-Q5 (Exp 5 P-6): Rhombus (100 x 50 mm diagonals, longer diagonal 30 deg HP & 30 deg VP -> beta = 35.26 deg)
  BUILDERS['CH4-Q5'] = () => {
    const AC = 100, BD = 50, th = 30;
    const ac2 = AC * Math.cos(th * D2R); // 86.603
    const zC = AC * Math.sin(th * D2R);  // 50
    const beta = Math.asin(Math.tan(th * D2R)) * R2D; // 35.264 deg
    const tf = makeTransform(85, 195, 1.9);
    const y0 = -40;
    const s1TV_mm = [[0, y0], [AC / 2, y0 + BD / 2], [AC, y0], [AC / 2, y0 - BD / 2]];
    const s1TV = s1TV_mm.map(p => tf.pt(p[0], p[1]));

    const x2 = 120;
    const s2TV_mm = [[x2, y0], [x2 + ac2 / 2, y0 + BD / 2], [x2 + ac2, y0], [x2 + ac2 / 2, y0 - BD / 2]];
    const s2TV = s2TV_mm.map(p => tf.pt(p[0], p[1]));

    // Stage 3: rotate Stage 2 TV so diagonal a2c2 makes apparent angle beta = 35.26 deg below XY
    const x3 = 232, y3 = -18;
    const local2 = [[0, 0], [ac2 / 2, BD / 2], [ac2, 0], [ac2 / 2, -BD / 2]];
    const s3TV_mm = local2.map(p => rotPt([x3 + p[0], y3 + p[1]], [x3, y3], -beta));
    const zVals = [0, zC / 2, zC, zC / 2];
    const s3FV_mm = s3TV_mm.map((p, i) => [p[0], zVals[i]]);
    const s3TV = s3TV_mm.map(p => tf.pt(p[0], p[1]));
    const s3FV = s3FV_mm.map(p => tf.pt(p[0], p[1]));

    return makeModel({
      solutionType: 'Rhombus Inclined to Both Planes',
      sourceRef: { exp: 5, pdfQ: 'P-6', pdfPage: 28, fig: 'Fig 5.6' },
      viewBox: { minX: 40, minY: 45, width: 675, height: 320 },
      calcLines: ['Diagonals AC = 100 mm, BD = 50 mm; θ = 30°, φ = 30°', 'Stage 2 TV diagonal = 100·cos 30° = 86.60 mm', 'Apparent angle β = arcsin(tan 30°) = 35.26°'],
      metrics: [['Diagonals', '100 × 50'], ['θ / φ', '30° / 30°'], ['Stage 2 AC', '86.6 mm'], ['Apparent β', '35.26°'], ['True Shape', 'Stage 1 TV'], ['Stages', '3']],
      geometryMeta: { family: 'plane_projection', AC, BD, theta: th, beta },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'True Rhombus (100 × 50 mm) on HP', instruction: 'Draw true rhombus abcd in TV with longer diagonal AC parallel to XY; FV is a 100 mm line on XY.', formula: 'AC = 100 mm, BD = 50 mm', tip: 'Keep diagonal AC horizontal in Stage 1.', elements: [
          L(tf.x(-12), tf.y(0), tf.x(335), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-16), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(339), tf.y(0) + 4, 'Y'),
          PL(s1TV, COL.VIS, 2.2, true), L(tf.x(0), tf.y(0), tf.x(AC), tf.y(0), COL.VIS, 2.8),
          T(s1TV[0][0] - 8, s1TV[0][1] + 4, 'a', { anchor: 'end' }), T(s1TV[1][0], s1TV[1][1] - 7, 'b', { anchor: 'middle' }),
          T(s1TV[2][0] + 8, s1TV[2][1] + 4, 'c'), T(s1TV[3][0], s1TV[3][1] + 13, 'd', { anchor: 'middle' }),
          T(tf.x(50), 68, 'Stage 1 (100×50)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 2 • Stage 2', title: 'Tilt FV at θ = 30° & Project Foreshortened TV', instruction: 'Tilt FV line at 30° to XY and project down to obtain foreshortened rhombus (diagonal 86.6 mm).', formula: 'a1c1 = 86.60 mm', tip: 'Cross-diagonal b1d1 stays 50 mm.', elements: [
          L(tf.x(x2), tf.y(0), tf.x(x2 + ac2), tf.y(zC), COL.VIS, 2.5),
          PL(s2TV, COL.VIS, 2.2, true),
          T(tf.x(x2 + 34), tf.y(8), 'θ=30°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x2 + 42), 68, 'Stage 2 (θ=30°)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Stage 3 (Final)', title: 'Rotate Diagonal to β = 35.3° & Project Final FV', instruction: 'Redraw Stage 2 TV along apparent angle β = 35.26° to XY and project upward to Stage 2 heights for final FV.', formula: 'sin β = tan 30° -> β = 35.26°', tip: 'Verify a2′ sits on XY.', elements: [
          PL(s3TV, COL.VIS, 2.4, true), PL(s3FV, COL.VIS, 2.4, true),
          L(s3TV[0][0], s3TV[0][1], s3TV[2][0], s3TV[2][1], COL.ACC, 1.0, '6,3', { isConst: true }),
          ...s3TV.map((p, i) => L(p[0], p[1], s3FV[i][0], s3FV[i][1], COL.CON, 0.8, '4,3', { isConst: true })),
          T(s3FV[0][0] - 8, s3FV[0][1] - 6, "a2'", { anchor: 'end', size: 9.5 }), T(s3FV[2][0] + 6, s3FV[2][1] - 6, "c2'", { size: 9.5 }),
          T(s3TV[0][0] - 8, s3TV[0][1] + 4, 'a2', { anchor: 'end', size: 9.5 }), T(s3TV[2][0] + 6, s3TV[2][1] + 10, 'c2', { size: 9.5 }),
          T(tf.x(x3 + 44), tf.y(-10), 'β=35.3°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x3 + 35), 68, 'Stage 3 (Final)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // CH4-Q6 (Exp 5 P-7): Circular Plane Ø50 mm resting on point A on HP (Plan minor axis 30 mm -> θ=53.13°, diameter 30° VP)
  BUILDERS['CH4-Q6'] = () => {
    const D = 50, R = 25, th = Math.acos(30 / 50) * R2D; // 53.1301 deg
    const tf = makeTransform(135, 195, 2.75);
    const yC = -40; // center 40 mm from VP
    const N = 36;
    const s1Pts = [], s2Pts = [], s3TV_mm = [], s3FV_mm = [];
    const x2 = 72, x3 = 135;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 2 * Math.PI;
      const lx = R * (1 - Math.cos(a)), ly = R * Math.sin(a); // A at lx=0, E at lx=50
      s1Pts.push(tf.pt(lx, yC + ly));
      const x2p = lx * Math.cos(th * D2R);
      s2Pts.push(tf.pt(x2 + x2p, yC + ly));
      // Stage 3: rotate ellipse about center (x3 + 15, yC) by -30 deg so diameter a2e2 makes 30 deg with XY
      const dx = x2p - 15, dy = ly;
      const p3 = rotPt([x3 + 15 + dx, yC + dy], [x3 + 15, yC], -30);
      s3TV_mm.push(p3);
      s3FV_mm.push([p3[0], lx * Math.sin(th * D2R)]);
    }
    const s3TV = s3TV_mm.map(p => tf.pt(p[0], p[1]));
    const s3FV = s3FV_mm.map(p => tf.pt(p[0], p[1]));

    return makeModel({
      solutionType: 'Circular Plane (3 Stages)',
      sourceRef: { exp: 5, pdfQ: 'P-7', pdfPage: 29, fig: 'Fig 5.7' },
      viewBox: { minX: 70, minY: 45, width: 575, height: 335 },
      calcLines: ['Diameter D = 50 mm, Plan minor axis = 30 mm', 'cos θ = 30 / 50 = 0.60 -> θ = 53.13° with HP', 'Plan diameter a2e2 directly at 30° to XY (center 40 mm below XY)'],
      metrics: [['Diameter', 'Ø50 mm'], ['Plan Minor', '30 mm'], ['Angle θ', '53.13°'], ['Plan Dia', '30° VP'], ['Center VP', '40 mm'], ['Stages', '3']],
      geometryMeta: { family: 'plane_projection', D, theta: th, planAngle: 30, centerVP: 40 },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'True Circle Ø50 mm in TV & 50 mm Line on XY', instruction: 'Draw Ø50 mm circle centered 40 mm below XY in TV and 50 mm line on XY in FV.', formula: 'R = 25 mm, center at y = −40 mm', tip: 'Point a lies on the leftmost periphery.', elements: [
          L(tf.x(-14), tf.y(0), tf.x(186), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-18), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(190), tf.y(0) + 4, 'Y'),
          PL(s1Pts, COL.VIS, 2.2, true), L(tf.x(0), tf.y(0), tf.x(D), tf.y(0), COL.VIS, 2.8),
          T(tf.x(-5), tf.y(yC) + 4, 'a', { anchor: 'end' }), T(tf.x(D + 5), tf.y(yC) + 4, 'e'),
          T(tf.x(25), 68, 'Stage 1 (Ø50)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 2 • Stage 2', title: 'Tilt FV at θ = 53.13° -> Plan Ellipse 50 × 30 mm', instruction: 'Tilt FV line at 53.13° to XY and project down to obtain 50 × 30 mm ellipse in TV.', formula: 'cos θ = 30/50 -> θ = 53.13°', tip: 'Point a1′ remains on XY.', elements: [
          L(tf.x(x2), tf.y(0), tf.x(x2 + D * Math.cos(th * D2R)), tf.y(D * Math.sin(th * D2R)), COL.VIS, 2.5),
          PL(s2Pts, COL.VIS, 2.2, true),
          T(tf.x(x2 + 18), tf.y(6), 'θ=53.1°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x2 + 15), 68, 'Stage 2 (θ=53.1°)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Stage 3 (Final)', title: 'Rotate Plan Diameter to 30° & Project Final Elliptical FV', instruction: 'Rotate ellipse in TV so diameter a2e2 makes 30° to XY (center 40 mm below XY) and project up to final elliptical FV.', formula: 'a2′ on XY | e2′ at +40.0 mm', tip: 'Both final views are smooth ellipses.', elements: [
          PL(s3TV, COL.VIS, 2.4, true), PL(s3FV, COL.VIS, 2.4, true),
          L(s3TV[0][0], s3TV[0][1], s3TV[N / 2][0], s3TV[N / 2][1], COL.ACC, 1.0, '5,3', { isConst: true }),
          L(s3TV[0][0], s3TV[0][1], s3FV[0][0], s3FV[0][1], COL.CON, 0.85, '4,3', { isConst: true }),
          L(s3TV[N / 2][0], s3TV[N / 2][1], s3FV[N / 2][0], s3FV[N / 2][1], COL.CON, 0.85, '4,3', { isConst: true }),
          T(s3FV[0][0] - 8, s3FV[0][1] - 6, "a2'", { anchor: 'end', size: 9.5 }),
          T(s3FV[N / 2][0] + 6, s3FV[N / 2][1] - 4, "e2'", { size: 9.5 }),
          T(s3TV[0][0] - 8, s3TV[0][1] - 4, 'a2', { anchor: 'end', size: 9.5 }),
          T(s3TV[N / 2][0] + 6, s3TV[N / 2][1] + 10, 'e2 (30°)', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x3 + 18), 68, 'Stage 3 (Final)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // ==========================================================================
  // CH4-P8 (Exp 5 P-8): ISOSCELES TRIANGULAR PLATE APPEARING AS EQUILATERAL
  // *** OWNER AUDIT FIX C — Fig 5.8, PDF pages 29–30 ***
  // Base BC = 45 mm, True Altitude = 60 mm; Equilateral FV side = 45 mm (heq = 38.97 mm, φ = 49.49°).
  // Corner A is on HP => In BOTH Case (i) Base 45° and Case (ii) Side 45°,
  // a2' and a3' lie EXACTLY ON XY (z = 0), and ALL vertices have z >= 0 (strictly above XY)!
  // ==========================================================================
  BUILDERS['CH4-P8'] = () => {
    const base = 45, hTrue = 60;
    const hEq = base * Math.sqrt(3) / 2; // 38.971143 mm
    const phi = Math.acos(hEq / hTrue) * R2D; // 49.4937 deg
    const yA_depth = hTrue * Math.sin(phi * D2R); // 45.6207 mm below XY
    const tf = makeTransform(80, 215, 2.05);

    // Stage 1: True isosceles triangle in FV (base vertical on left: b=(0,4), c=(0,49), a=(60,26.5))
    const s1FV_mm = [[0, 4], [0, 4 + base], [hTrue, 4 + base / 2]];
    const s1FV = s1FV_mm.map(p => tf.pt(p[0], p[1]));

    // Stage 2: TV tilted at phi = 49.49 deg below XY -> equilateral FV (side 45 mm)
    const x2 = 82;
    const s2FV_mm = [[x2, 4], [x2, 4 + base], [x2 + hEq, 4 + base / 2]];
    const s2FV = s2FV_mm.map(p => tf.pt(p[0], p[1]));
    const s2TV_bc = tf.pt(x2, -10), s2TV_a = tf.pt(x2 + hEq, -10 - yA_depth);

    // Case (i): Base b2'c2' at 45 deg to XY, corner a2' EXACTLY ON XY (z = 0), all vertices z >= 0!
    // Exact equilateral triangle: a2' = (x3, 0), b2' at 15 deg, c2' at 75 deg -> vector b2'->c2' is at 135 deg (EXACTLY 45 deg to XY)!
    const x3 = 152;
    const a2p_mm = [x3, 0];
    const b2p_mm = [x3 + base * Math.cos(15 * D2R), base * Math.sin(15 * D2R)]; // z = +11.65 mm > 0
    const c2p_mm = [x3 + base * Math.cos(75 * D2R), base * Math.sin(75 * D2R)]; // z = +43.47 mm > 0
    const case1FV = [a2p_mm, b2p_mm, c2p_mm].map(p => tf.pt(p[0], p[1]));
    const case1TV_mm = [[a2p_mm[0], -10 - yA_depth], [b2p_mm[0], -10], [c2p_mm[0], -10]];
    const case1TV = case1TV_mm.map(p => tf.pt(p[0], p[1]));

    // Case (ii): Side a3'b3' at 45 deg to XY, corner a3' EXACTLY ON XY (z = 0), all vertices z >= 0!
    const x4 = 246;
    const a3p_mm = [x4, 0];
    const b3p_mm = [x4 + base * Math.cos(45 * D2R), base * Math.sin(45 * D2R)]; // z = +31.82 mm > 0
    const c3p_mm = [x4 + base * Math.cos(105 * D2R), base * Math.sin(105 * D2R)]; // z = +43.47 mm > 0
    const case2FV = [a3p_mm, b3p_mm, c3p_mm].map(p => tf.pt(p[0], p[1]));
    const case2TV_mm = [[a3p_mm[0], -10 - yA_depth], [b3p_mm[0], -10], [c3p_mm[0], -10]];
    const case2TV = case2TV_mm.map(p => tf.pt(p[0], p[1]));

    return makeModel({
      solutionType: 'Isosceles Plate (Case i & Case ii)',
      sourceRef: { exp: 5, pdfQ: 'P-8', pdfPage: 30, fig: 'Fig 5.8' },
      viewBox: { minX: 40, minY: 45, width: 675, height: 335 },
      calcLines: ['Base BC = 45 mm, True Altitude = 60 mm -> Equilateral FV heq = 38.97 mm', 'Surface inclination φ = arccos(38.97 / 60) = 49.49° with VP', 'Corner A on HP: a2′ & a3′ lie strictly on XY (z=0), all vertices above XY'],
      metrics: [['Base × Alt', '45 × 60 mm'], ['Equil. heq', '38.97 mm'], ['Angle φ', '49.49° VP'], ['Case (i)', 'Base 45°'], ['Case (ii)', 'Side 45°'], ['Corner A', 'On XY (HP)']],
      geometryMeta: {
        family: 'plane_isosceles_p8', base, hTrue, hEq, phi, yA_depth,
        case1: { a2p_mm, b2p_mm, c2p_mm, baseAngleDeg: Math.abs(Math.atan2(c2p_mm[1] - b2p_mm[1], c2p_mm[0] - b2p_mm[0]) * R2D) },
        case2: { a3p_mm, b3p_mm, c3p_mm, sideAngleDeg: Math.atan2(b3p_mm[1] - a3p_mm[1], b3p_mm[0] - a3p_mm[0]) * R2D }
      },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'Draw True Isosceles Triangle (45 × 60 mm) in FV', instruction: 'Assume plate parallel to VP with base BC vertical; draw true isosceles triangle a′b′c′ in FV and horizontal TV line.', formula: 'BC = 45 mm, h = 60 mm', tip: 'Base b′c′ is vertical so it stays true length 45 mm in Stage 2.', elements: [
          L(tf.x(-14), tf.y(0), tf.x(302), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-18), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(306), tf.y(0) + 4, 'Y'),
          PL(s1FV, COL.VIS, 2.2, true), L(tf.x(0), tf.y(-10), tf.x(hTrue), tf.y(-10), COL.VIS, 2.4),
          T(s1FV[0][0] - 8, s1FV[0][1] + 4, "b'", { anchor: 'end', size: 9.5 }), T(s1FV[1][0] - 8, s1FV[1][1] - 4, "c'", { anchor: 'end', size: 9.5 }), T(s1FV[2][0] + 6, s1FV[2][1] + 4, "a'", { size: 9.5 }),
          T(tf.x(28), 68, 'Stage 1', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 2 • Stage 2', title: 'Tilt TV at φ = 49.5° -> Equilateral FV (45 mm)', instruction: 'Tilt TV line at 49.49° to XY so the projected FV becomes an equilateral triangle of side 45 mm (heq = 38.97 mm).', formula: 'cos φ = 38.97 / 60 -> φ = 49.49°', tip: 'Corner A moves 45.62 mm deeper from VP than base BC.', elements: [
          PL(s2FV, COL.VIS, 2.2, true), L(s2TV_bc[0], s2TV_bc[1], s2TV_a[0], s2TV_a[1], COL.VIS, 2.5),
          T(s2FV[0][0] - 6, s2FV[0][1] + 4, "b1'", { anchor: 'end', size: 9 }), T(s2FV[1][0] - 6, s2FV[1][1] - 4, "c1'", { anchor: 'end', size: 9 }), T(s2FV[2][0] + 5, s2FV[2][1] + 4, "a1'", { size: 9 }),
          T(tf.x(x2 + 20), 68, 'Stage 2 (φ=49.5°)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Case (i)', title: 'Case (i): Corner a2′ on XY & Base b2′c2′ at 45° to HP', instruction: 'Place a2′ strictly on XY with base b2′c2′ inclined 45° above XY (entire plate in 1st quadrant); project down for Plan a2b2c2.', formula: 'a2′ on XY (z=0) | Base b2′c2′ at 45°', tip: 'All vertices lie at z ≥ 0 above XY.', elements: [
          PL(case1FV, COL.VIS, 2.4, true), PL(case1TV, '#1d4ed8', 2.2, true),
          ...case1FV.map((p, i) => L(p[0], p[1], case1TV[i][0], case1TV[i][1], COL.CON, 0.85, '4,3', { isConst: true })),
          PT(case1FV[0][0], case1FV[0][1], COL.CEN, 3.6),
          T(case1FV[0][0] - 6, case1FV[0][1] - 6, "a2'", { anchor: 'end', fill: COL.CEN, size: 9.5 }),
          T(case1FV[1][0] + 6, case1FV[1][1] - 2, "b2'", { size: 9.5 }), T(case1FV[2][0], case1FV[2][1] - 8, "c2'", { anchor: 'middle', size: 9.5 }),
          T(case1TV[0][0], case1TV[0][1] + 14, 'a2', { anchor: 'middle', size: 9.5 }), T(case1TV[1][0] + 6, case1TV[1][1] - 4, 'b2', { size: 9.5 }), T(case1TV[2][0] - 6, case1TV[2][1] - 4, 'c2', { anchor: 'end', size: 9.5 }),
          T(tf.x(x3 + 24), 68, 'Case (i) Base 45°', { anchor: 'middle', size: 10, fill: '#1d4ed8' })
        ]},
        { phase: 'Step 4 • Case (ii)', title: 'Case (ii): Corner a3′ on XY & Side a3′b3′ at 45° to HP', instruction: 'Place a3′ strictly on XY with side a3′b3′ at 45° above XY; project vertically down to Stage 2 TV depths for Plan a3b3c3.', formula: 'a3′ on XY (z=0) | Side a3′b3′ at 45°', tip: 'Verify both a2′ and a3′ sit exactly on XY.', elements: [
          PL(case2FV, COL.VIS, 2.4, true), PL(case2TV, COL.ACC, 2.2, true),
          ...case2FV.map((p, i) => L(p[0], p[1], case2TV[i][0], case2TV[i][1], COL.CON, 0.85, '4,3', { isConst: true })),
          PT(case2FV[0][0], case2FV[0][1], COL.CEN, 3.6),
          T(case2FV[0][0] + 8, case2FV[0][1] - 4, "a3'", { fill: COL.CEN, size: 9.5 }),
          T(case2FV[1][0] + 6, case2FV[1][1] - 2, "b3'", { size: 9.5 }), T(case2FV[2][0] - 6, case2FV[2][1] - 6, "c3'", { anchor: 'end', size: 9.5 }),
          T(case2TV[0][0], case2TV[0][1] + 14, 'a3', { anchor: 'middle', size: 9.5 }), T(case2TV[1][0] + 6, case2TV[1][1] - 4, 'b3', { size: 9.5 }), T(case2TV[2][0] - 6, case2TV[2][1] - 4, 'c3', { anchor: 'end', size: 9.5 }),
          T(tf.x(x4 + 14), 68, 'Case (ii) Side 45°', { anchor: 'middle', size: 10, fill: COL.ACC })
        ]}
      ]
    });
  };

  // ==========================================================================
  // EXPERIMENT 6 — PROJECTIONS & SECTIONS OF SOLIDS (CH5-Q1..CH5-Q7, PDF pp. 30-37)
  // ==========================================================================

  // CH5-Q1 (Exp 6 S-1): Cylinder Ø40 x 60 mm resting on point on VP, axis 45° VP, FV axis 35° HP
  BUILDERS['CH5-Q1'] = () => {
    const D = 40, R = 20, H = 60, phi = 45, alpha = 35;
    const tf = makeTransform(130, 215, 2.25);
    const zC = 32; // Stage 1 center height
    // Stage 1: Circle Ø40 in FV, 40 x 60 rect in TV
    const s1FV = C(tf.x(0), tf.y(zC), tf.len(R), COL.VIS, 2.2);
    const s1TV = RC(tf.x(-R), tf.y(0), tf.len(D), tf.len(H), COL.VIS, 2.0);

    // Stage 2: Tilt TV rect so axis makes 45° to XY (point a1 on XY at x2=68)
    const x2 = 68;
    const ux = Math.cos(phi * D2R), uy = -Math.sin(phi * D2R); // axis dir down-right
    const nx = -uy, ny = ux; // base dir perpendicular to axis
    // Resting point a1 = (x2, 0) is bottom-left of base1; base1 center = a1 + R*(-nx, -ny)?
    // Let base1 run from (x2, 0) along (-sin45, -cos45) = (-0.707, -0.707) -> center at (x2 - R*0.707, -R*0.707)
    // Simpler: base1 center at (x2 + R*sin45, -R*cos45) so top-most base point touches XY at (x2, 0)!
    const b1_a = [x2, 0], b1_e = [x2 - D * Math.sin(phi * D2R), -D * Math.cos(phi * D2R)];
    const b2_a = [b1_a[0] + H * ux, b1_a[1] + H * uy];
    const b2_e = [b1_e[0] + H * ux, b1_e[1] + H * uy];
    const s2TV_poly = [b1_a, b2_a, b2_e, b1_e].map(p => tf.pt(p[0], p[1]));
    const c1x = (b1_a[0] + b1_e[0]) / 2, c2x = (b2_a[0] + b2_e[0]) / 2;
    const rx2 = R * Math.sin(phi * D2R); // 14.14 mm

    // Stage 3: Redraw Stage 2 FV tilted 35° to XY, project down to TV
    const x3 = 165, z3 = 38;
    const axLen = H * Math.cos(phi * D2R); // 42.43 mm
    const c1_3 = [x3, z3], c2_3 = [x3 + axLen * Math.cos(alpha * D2R), z3 + axLen * Math.sin(alpha * D2R)];
    const ellPts = (cx, cy, rx, ry, rotDeg, n) => {
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * 2 * Math.PI;
        const p = rotPt([cx + rx * Math.cos(a), cy + ry * Math.sin(a)], [cx, cy], rotDeg);
        pts.push(tf.pt(p[0], p[1]));
      }
      return pts;
    };
    const e3_1 = ellPts(c1_3[0], c1_3[1], rx2, R, alpha, 32);
    const e3_2 = ellPts(c2_3[0], c2_3[1], rx2, R, alpha, 32);
    // Final TV ellipses (centers at x of c1_3, c2_3; y from Stage 2 TV centers)
    const yC1 = (b1_a[1] + b1_e[1]) / 2, yC2 = (b2_a[1] + b2_e[1]) / 2;
    const e3_tv1 = ellPts(c1_3[0], yC1, rx2, R * Math.cos(alpha * D2R), -35, 32);
    const e3_tv2 = ellPts(c2_3[0], yC2, rx2, R * Math.cos(alpha * D2R), -35, 32);

    return makeModel({
      solutionType: 'Cylinder Inclined to Both Planes',
      sourceRef: { exp: 6, pdfQ: 'S-1', pdfPage: 31, fig: 'Fig 6.1' },
      viewBox: { minX: 60, minY: 35, width: 625, height: 355 },
      calcLines: ['Cylinder Ø40 mm, Axis H = 60 mm; Axis φ = 45° to VP', 'Stage 2 FV axis length = 60·cos 45° = 42.43 mm', 'Stage 3: FV of axis directly tilted at 35° to XY'],
      metrics: [['Diameter', 'Ø40 mm'], ['Axis H', '60 mm'], ['Axis φ', '45° VP'], ['FV Axis', '35° HP'], ['Stage 2 Ax', '42.43 mm'], ['Stages', '3']],
      geometryMeta: { family: 'solid_cylinder', D, H, phi, alpha, stage2Axis: axLen },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'Axis ⊥ VP: Ø40 Circle in FV & 40×60 Rectangle in TV', instruction: 'Draw Ø40 mm circle in FV and 40 × 60 mm rectangle in TV touching XY.', formula: 'D = 40 mm, H = 60 mm', tip: 'Base rests on XY in TV.', elements: [
          L(tf.x(-30), tf.y(0), tf.x(232), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-34), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(236), tf.y(0) + 4, 'Y'),
          s1FV, s1TV,
          L(tf.x(0), tf.y(zC + R + 5), tf.x(0), tf.y(-H - 5), COL.CEN, 0.9, '6,3,2,3', { isConst: true }),
          T(tf.x(0), 55, 'Stage 1 (Ø40×60)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 2 • Stage 2', title: 'Tilt TV Axis to 45° & Project Elliptical Bases in FV', instruction: 'Tilt TV rectangle so axis makes 45° to XY with base point a1 on XY; project up to draw elliptical bases.', formula: 'Stage 2 axis = 42.43 mm', tip: 'Show rear hidden semicircle dashed.', elements: [
          PL(s2TV_poly, COL.VIS, 2.0, true),
          { type: 'ellipse', cx: tf.x(c1x), cy: tf.y(zC), rx: tf.len(rx2), ry: tf.len(R), stroke: COL.VIS, strokeWidth: 2.0 },
          { type: 'ellipse', cx: tf.x(c2x), cy: tf.y(zC), rx: tf.len(rx2), ry: tf.len(R), stroke: COL.VIS, strokeWidth: 2.0 },
          L(tf.x(c1x), tf.y(zC + R), tf.x(c2x), tf.y(zC + R), COL.VIS, 2.2),
          L(tf.x(c1x), tf.y(zC - R), tf.x(c2x), tf.y(zC - R), COL.VIS, 2.2),
          T(tf.x(x2 + 18), tf.y(-14), '45°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x2 + 12), 55, 'Stage 2 (Axis 45° VP)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Stage 3 (Final)', title: 'Tilt FV Axis to 35° & Project Final TV', instruction: 'Redraw Stage 2 FV with axis at 35° to XY and project downward for final TV.', formula: 'FV axis = 35° to XY', tip: 'Draw outer tangent generators solid HB.', elements: [
          PL(e3_1, COL.VIS, 2.2, true), PL(e3_2, COL.VIS, 2.2, true),
          L(tf.x(c1_3[0]), tf.y(c1_3[1]), tf.x(c2_3[0]), tf.y(c2_3[1]), COL.CEN, 1.0, '6,3,2,3', { isConst: true }),
          L(tf.x(c1_3[0] - R * Math.sin(alpha * D2R)), tf.y(c1_3[1] + R * Math.cos(alpha * D2R)), tf.x(c2_3[0] - R * Math.sin(alpha * D2R)), tf.y(c2_3[1] + R * Math.cos(alpha * D2R)), COL.VIS, 2.2),
          L(tf.x(c1_3[0] + R * Math.sin(alpha * D2R)), tf.y(c1_3[1] - R * Math.cos(alpha * D2R)), tf.x(c2_3[0] + R * Math.sin(alpha * D2R)), tf.y(c2_3[1] - R * Math.cos(alpha * D2R)), COL.VIS, 2.2),
          PL(e3_tv1, COL.VIS, 2.1, true), PL(e3_tv2, COL.VIS, 2.1, true),
          L(e3_tv1[4][0], e3_tv1[4][1], e3_tv2[4][0], e3_tv2[4][1], COL.VIS, 2.0),
          L(e3_tv1[20][0], e3_tv1[20][1], e3_tv2[20][0], e3_tv2[20][1], COL.VIS, 2.0),
          T(tf.x(c1_3[0] + 24), tf.y(c1_3[1] + 2), '35°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x3 + 18), 55, 'Stage 3 (FV Axis 35° HP)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // ==========================================================================
  // CH5-Q2 (Exp 6 S-2): SECTIONED PENTAGONAL PYRAMID (45° through Axis Midpoint)
  // *** OWNER AUDIT FIX D — Fig 6.2, PDF page 32 ***
  // Base side 25 mm (R = 21.266 mm), Axis H = 70 mm, 45° section plane through (0, 35).
  // CRITICAL FIX:
  // - Step 1-2 draws uncut pyramid with slant edges tagged `s2-uncut-edge-0..4` + apex `s2-uncut-apex`.
  // - Step 3 (Sectional TV) REMOVES `s2-uncut-edge-0..4` and `s2-uncut-apex` via `removedIds`!
  // - Draws ONLY retained solid base-to-cut slant edges (`a-1`, `b-2`, `c-3`, `d-4`, `e-5`),
  //   base outline `a-b-c-d-e`, closed 5-vertex cut section polygon `1-2-3-4-5`,
  //   and 45° hatching STRICTLY inside `1-2-3-4-5`! ZERO dark cut-to-apex lines!
  // ==========================================================================
  BUILDERS['CH5-Q2'] = () => {
    const side = 25, R = side / (2 * Math.sin(36 * D2R)); // 21.26627 mm
    const H = 70, zCut = 35;
    const tf = makeTransform(395, 250, 2.65);
    const yTV = -36; // center of base pentagon in TV

    // Base pentagon vertices in TV (edge a-b vertical on left): a(144°), b(216°), c(288°), d(0°), e(72°)
    const names = ['a', 'b', 'c', 'd', 'e'];
    const angs = [144, 216, 288, 0, 72];
    const base_mm = angs.map(ang => [R * Math.cos(ang * D2R), R * Math.sin(ang * D2R)]);

    // Exact 3D intersection of each slant edge from (xi, yi, 0) to (0, 0, H) with plane z = zCut + x (45 deg):
    // H * t = zCut + (1 - t) * xi  =>  t = (zCut + xi) / (H + xi)
    const cutT = base_mm.map(([xi]) => (zCut + xi) / (H + xi));
    const cut_mm = base_mm.map(([xi, yi], i) => [(1 - cutT[i]) * xi, (1 - cutT[i]) * yi, H * cutT[i]]);

    const baseTV = base_mm.map(([x, y]) => tf.pt(x, yTV + y));
    const cutTV = cut_mm.map(([x, y]) => tf.pt(x, yTV + y));
    const apexTV = tf.pt(0, yTV);

    // Front View points
    const fvApex = tf.pt(0, H);
    const fvBase = base_mm.map(([x]) => tf.pt(x, 0));
    const fvCut = cut_mm.map(([x, , z]) => tf.pt(x, z));

    // Cutting plane V.T. line: z = 35 + x, from x = -34 (z = 1) to x = +36 (z = 71)
    const vtA = tf.pt(-32, 3), vtB = tf.pt(32, 67);

    // True Shape of Section projected perpendicular to V.T. (along normal (-1/sqrt2, +1/sqrt2))
    // Distance along V.T. from (0, 35): s_i = x_cut * sqrt(2); perpendicular offset = y_cut (TV depth relative to center)
    const uxVT = Math.SQRT1_2, uzVT = Math.SQRT1_2; // along V.T.
    const nxVT = -Math.SQRT1_2, nzVT = Math.SQRT1_2; // perpendicular to V.T. (up-left)
    const tsOffset = 40; // clear offset above V.T.
    const ts_mm = cut_mm.map(([x, y, z]) => {
      const sAlong = (x) * uxVT + (z - zCut) * uzVT;
      return [
        sAlong * uxVT + (tsOffset + y) * nxVT,
        zCut + sAlong * uzVT + (tsOffset + y) * nzVT
      ];
    });
    const tsSVG = ts_mm.map(([x, z]) => tf.pt(x, z));
    const x1y1A = tf.pt(-24 * uxVT + (tsOffset - 22) * nxVT, zCut - 24 * uzVT + (tsOffset - 22) * nzVT);
    const x1y1B = tf.pt(24 * uxVT + (tsOffset - 22) * nxVT, zCut + 24 * uzVT + (tsOffset - 22) * nzVT);

    const uncutEdgeIds = names.map((_, i) => `s2-uncut-edge-${i}`);
    const s1 = [
      L(tf.x(-72), tf.y(0), tf.x(76), tf.y(0), COL.VIS, 1.8),
      T(tf.x(-76), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(80), tf.y(0) + 4, 'Y'),
      // Uncut base & FV outline (light upper part will be dimmed/removed)
      PL(baseTV, COL.VIS, 2.2, true),
      ...baseTV.map((p, i) => L(p[0], p[1], apexTV[0], apexTV[1], COL.CON, 1.0, '3,2', { id: uncutEdgeIds[i], isConst: true })),
      PT(apexTV[0], apexTV[1], COL.CON, 2.6, { id: 's2-uncut-apex', isConst: true }),
      T(apexTV[0] + 6, apexTV[1] + 4, 'o', { id: 's2-uncut-apex-lbl', size: 9, fill: COL.CON }),
      // Uncut FV
      L(fvBase[0][0], fvBase[0][1], fvBase[3][0], fvBase[3][1], COL.VIS, 2.2),
      L(fvBase[0][0], fvBase[0][1], fvApex[0], fvApex[1], COL.CON, 1.0, '4,3', { isConst: true }),
      L(fvBase[3][0], fvBase[3][1], fvApex[0], fvApex[1], COL.CON, 1.0, '4,3', { isConst: true }),
      L(fvBase[2][0], fvBase[2][1], fvApex[0], fvApex[1], COL.CON, 0.9, '4,3', { isConst: true }),
      L(tf.x(0), tf.y(-2), tf.x(0), tf.y(H + 6), COL.CEN, 0.9, '6,3,2,3', { isConst: true }),
      T(fvApex[0] + 6, fvApex[1] - 4, "o'"),
      T(fvBase[0][0] - 4, fvBase[0][1] + 13, "a',b'", { anchor: 'middle', size: 9.5 }),
      T(fvBase[3][0] + 4, fvBase[3][1] + 13, "d'", { anchor: 'middle', size: 9.5 }),
      T(baseTV[0][0] - 8, baseTV[0][1] - 4, 'a', { anchor: 'end', size: 9.5 }),
      T(baseTV[1][0] - 8, baseTV[1][1] + 8, 'b', { anchor: 'end', size: 9.5 }),
      T(baseTV[2][0] + 6, baseTV[2][1] + 10, 'c', { size: 9.5 }),
      T(baseTV[3][0] + 8, baseTV[3][1] + 4, 'd', { size: 9.5 }),
      T(baseTV[4][0] + 4, baseTV[4][1] - 6, 'e', { size: 9.5 })
    ];

    const s2 = [
      L(vtA[0], vtA[1], vtB[0], vtB[1], COL.CUT, 2.2, '10,3,2,3'),
      T(vtB[0] + 6, vtB[1] + 4, 'V.T. (45°)', { fill: COL.CUT, size: 10 }),
      // Darken retained lower FV (below V.T.)
      L(fvBase[0][0], fvBase[0][1], fvCut[0][0], fvCut[0][1], COL.VIS, 2.5),
      L(fvBase[3][0], fvBase[3][1], fvCut[3][0], fvCut[3][1], COL.VIS, 2.5),
      L(fvBase[2][0], fvBase[2][1], fvCut[2][0], fvCut[2][1], COL.VIS, 2.0),
      L(fvCut[0][0], fvCut[0][1], fvCut[3][0], fvCut[3][1], COL.VIS, 2.5),
      ...fvCut.map(p => PT(p[0], p[1], COL.CUT, 3.0))
    ];

    // Step 3: Sectional Top View — REMOVE uncut apex edges! Draw ONLY retained base->cut edges + hatched section!
    const s3 = [
      ...fvCut.map((p, i) => L(p[0], p[1], cutTV[i][0], cutTV[i][1], COL.CON, 0.8, '3,3', { isConst: true })),
      // 45 deg hatching strictly inside the 5-vertex cut section polygon
      HAT(cutTV, 45, 5.5, COL.HAT, { id: 's2-stv-hatch' }),
      // Closed cut section polygon
      PL(cutTV, COL.VIS, 2.2, true, null, { id: 's2-stv-section-poly' }),
      // ONLY retained slant edges from base corners to cut-section vertices (NO cut-to-apex lines!)
      ...baseTV.map((bp, i) => L(bp[0], bp[1], cutTV[i][0], cutTV[i][1], COL.VIS, 2.2, null, { id: `s2-retained-edge-${i}` })),
      T(tf.x(0), tf.y(yTV - R - 13), 'Sectional Top View (Apex Removed • Side 25, H = 70)', { anchor: 'middle', size: 10 })
    ];

    // Step 4: True Shape of Section
    const s4 = [
      L(x1y1A[0], x1y1A[1], x1y1B[0], x1y1B[1], COL.CON, 1.0, null, { isConst: true }),
      ...fvCut.map((p, i) => L(p[0], p[1], tsSVG[i][0], tsSVG[i][1], COL.CON, 0.75, '3,3', { isConst: true })),
      HAT(tsSVG, 45, 5.5, COL.HAT, { id: 's2-ts-hatch' }),
      PL(tsSVG, COL.VIS, 2.3, true, null, { id: 's2-ts-poly' }),
      T(x1y1A[0] - 12, x1y1A[1] + 4, 'X1', { anchor: 'end', size: 9 }),
      T(x1y1B[0] + 6, x1y1B[1] - 4, 'Y1', { size: 9 }),
      T(tsSVG[4][0] - 18, tsSVG[4][1] - 14, 'True Shape of Section', { anchor: 'middle', fill: COL.ACC, size: 10 })
    ];

    return makeModel({
      solutionType: 'Sectioned Pentagonal Pyramid',
      sourceRef: { exp: 6, pdfQ: 'S-2', pdfPage: 32, fig: 'Fig 6.2' },
      viewBox: { minX: 165, minY: 10, width: 470, height: 425 },
      calcLines: ['Base pentagon side = 25 mm (R = 21.27 mm), Axis H = 70 mm', 'V.T. inclined 45° to HP through axis midpoint (z = 35 mm)', 'Upper apex portion removed: Sectional TV retains ONLY base-to-cut edges + hatched 5-vertex section'],
      metrics: [['Base Side', '25 mm'], ['Axis H', '70 mm'], ['Cut Angle', '45° HP'], ['Cut Axis Z', '35 mm'], ['Cut Vertices', '5'], ['Apex', 'Removed']],
      geometryMeta: {
        family: 'solid_section_pyramid', side, R, H, zCut,
        base_mm, cut_mm,
        retainedEdgeCount: 5,
        removedApexEdgesInFinalSTV: true
      },
      steps: [
        { phase: 'Step 1 • Uncut Pyramid', title: 'Draw Uncut Base Pentagon (TV) & Triangle (FV)', instruction: 'Draw regular pentagon (side 25 mm, edge ab vertical on left) in TV and 70 mm high triangle in FV.', formula: 'R = 21.27 mm, H = 70 mm', tip: 'Upper slant edges are drawn lightly because the apex will be cut away.', elements: s1 },
        { phase: 'Step 2 • Section Plane', title: 'Draw V.T. at 45° Through Axis Midpoint (z = 35 mm)', instruction: 'Draw cutting plane V.T. inclined 45° to XY through (0, 35) and darken the retained lower frustum in FV.', formula: 'z = 35 + x (45° V.T.)', tip: 'All 5 slant edges are intersected by V.T.', elements: s2 },
        { phase: 'Step 3 • Sectional TV', title: 'Project 5 Cut Points, Remove Apex Edges & Hatch Section', instruction: 'Project all 5 cut points onto slant edges in TV, remove upper cut-to-apex edges, keep retained base-to-cut edges dark, and hatch strictly inside the cut pentagon.', formula: '5 retained edges (a-1..e-5); 0 cut-to-apex edges', tip: 'Apex portion above V.T. is physically removed — no dark lines inside the hatched cut.', elements: s3, removedIds: uncutEdgeIds.concat(['s2-uncut-apex', 's2-uncut-apex-lbl']) },
        { phase: 'Step 4 • True Shape', title: 'Construct True Shape of Pentagonal Section', instruction: 'Project perpendicular to V.T. transferring TV depths from XY to construct and hatch the True Shape.', formula: 'Auxiliary projection ⊥ V.T.', tip: 'Hatching remains strictly bounded inside the 5-vertex polygon.', elements: s4 }
      ]
    });
  };

  // CH5-Q3 (Exp 6 S-3): Sectioned Cylinder Ø40 x 55 mm, 45° through top extreme generator
  BUILDERS['CH5-Q3'] = () => {
    const D = 40, R = 20, H = 55;
    const tf = makeTransform(395, 250, 2.75);
    const yTV = -36;
    const N = 36;
    const tvCircle = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * 2 * Math.PI;
      return tf.pt(R * Math.cos(a), yTV + R * Math.sin(a));
    });
    // Cutting plane passes through (+20, 55) at 45 deg -> z = 35 + x -> at x=-20, z=15 mm
    const vtA = tf.pt(-28, 7), vtB = tf.pt(28, 63);
    // True shape ellipse: major = 40*sqrt(2) = 56.57 mm, minor = 40 mm
    const ux = Math.SQRT1_2, uz = Math.SQRT1_2, nx = -Math.SQRT1_2, nz = Math.SQRT1_2;
    const off = 34;
    const tsPts = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * 2 * Math.PI;
      const x = R * Math.cos(a), y = R * Math.sin(a), z = 35 + x;
      const sAlong = x * ux + (z - 35) * uz;
      return tf.pt(sAlong * ux + (off + y) * nx, 35 + sAlong * uz + (off + y) * nz);
    });

    return makeModel({
      solutionType: 'Sectioned Cylinder (Ø40 × 55)',
      sourceRef: { exp: 6, pdfQ: 'S-3', pdfPage: 33, fig: 'Fig 6.3' },
      viewBox: { minX: 165, minY: 15, width: 465, height: 415 },
      calcLines: ['Cylinder Ø40 mm, Axis H = 55 mm; 45° V.T. through (+20, 55)', 'Cuts left extreme generator at z = 55 − 40 = 15 mm', 'True Shape is an Ellipse: Major = 40√2 = 56.57 mm, Minor = 40 mm'],
      metrics: [['Diameter', 'Ø40 mm'], ['Axis H', '55 mm'], ['Left Cut z', '15 mm'], ['TS Major', '56.57 mm'], ['TS Minor', '40.0 mm'], ['True Shape', 'Ellipse']],
      geometryMeta: { family: 'solid_section_cylinder', D, H, zLeft: 15, tsMajor: 40 * Math.SQRT2, tsMinor: 40 },
      steps: [
        { phase: 'Step 1 • Views', title: 'Draw TV (Ø40 Circle) & FV (40 × 55 Rectangle)', instruction: 'Draw Ø40 mm circle in TV and 40 × 55 mm rectangle in FV.', formula: 'R = 20 mm, H = 55 mm', tip: 'Divide circle into 8 generators.', elements: [
          L(tf.x(-64), tf.y(0), tf.x(68), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-68), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(72), tf.y(0) + 4, 'Y'),
          PL(tvCircle, COL.VIS, 2.2, true),
          RC(tf.x(-R), tf.y(H), tf.len(D), tf.len(H), COL.CON, 1.0, 'none', { isConst: true })
        ]},
        { phase: 'Step 2 • Section Cut', title: 'Draw V.T. at 45° Through Top-Right & Hatch Sectional TV', instruction: 'Draw 45° V.T. through (+20, 55) cutting left edge at z = 15 mm; darken truncated cylinder in FV and hatch full circle in Sectional TV.', formula: 'z = 35 + x | z_left = 15 mm', tip: 'Entire circular cross-section is cut.', elements: [
          L(vtA[0], vtA[1], vtB[0], vtB[1], COL.CUT, 2.2, '10,3,2,3'),
          T(vtB[0] + 6, vtB[1] + 4, 'V.T. (45°)', { fill: COL.CUT, size: 10 }),
          PL([tf.pt(-R, 0), tf.pt(R, 0), tf.pt(R, H), tf.pt(-R, 15)], COL.VIS, 2.5, true),
          HAT(tvCircle, 45, 5.5, COL.HAT),
          T(tf.x(0), tf.y(yTV - R - 13), 'Sectional Top View (Ø40, Axis = 55 mm)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • True Shape', title: 'Project Elliptical True Shape (56.57 × 40 mm)', instruction: 'Project perpendicular to V.T. transferring circular chord widths from TV to plot and hatch the elliptical True Shape.', formula: 'Major = 40√2 = 56.57 mm | Minor = 40 mm', tip: 'Hatch strictly inside ellipse boundary.', elements: [
          HAT(tsPts, 45, 5.5, COL.HAT),
          PL(tsPts, COL.VIS, 2.3, true),
          T(tsPts[9][0] - 28, tsPts[9][1] - 22, 'True Shape (Ellipse 56.6×40)', { anchor: 'middle', fill: COL.ACC, size: 10 })
        ]}
      ]
    });
  };

  // CH5-Q4 (Exp 6 S-4): Hexagonal Prism (30 x 60 mm, resting base edge on HP, axis 45° HP, edge 30° VP)
  BUILDERS['CH5-Q4'] = () => {
    const s = 30, H = 60, f2f = s * Math.sqrt(3); // 51.96 mm
    const tf = makeTransform(120, 200, 1.85);
    const y0 = -50;
    // Stage 1: Hexagon in TV with vertical left/right edges (angles 30, 90, 150, 210, 270, 330)
    const hex_mm = [30, 90, 150, 210, 270, 330].map(a => [s * Math.cos(a * D2R), s * Math.sin(a * D2R)]);
    const s1TV = hex_mm.map(([x, y]) => tf.pt(x, y0 + y));
    const s1FV = RC(tf.x(-f2f / 2), tf.y(H), tf.len(f2f), tf.len(H), COL.VIS, 2.2);

    // Stage 2: Tilt FV about rightmost base edge (x = +f2f/2, z = 0) by 45 deg CCW so axis is 45 deg to HP
    const x2 = 98;
    const piv2 = [x2, 0];
    const fv2Base = [[-f2f, 0], [0, 0]], fv2Top = [[-f2f, H], [0, H]];
    const r2pt = (lx, lz) => rotPt([x2 + lx, lz], piv2, 45);
    const s2FV = [r2pt(-f2f, 0), r2pt(0, 0), r2pt(0, H), r2pt(-f2f, H)].map(p => tf.pt(p[0], p[1]));
    // Stage 2 TV: 2 projected hexagons (base shifted + top shifted)
    const hex2Base_mm = hex_mm.map(([x, y]) => {
      const p = r2pt(x - f2f / 2, 0);
      return [p[0], y0 + y];
    });
    const hex2Top_mm = hex_mm.map(([x, y]) => {
      const p = r2pt(x - f2f / 2, H);
      return [p[0], y0 + y];
    });

    // Stage 3: Rotate Stage 2 TV by -60 deg so vertical resting edge makes 30 deg to XY
    const x3 = 225, y3 = -50;
    const cx2 = x2 - 22;
    const rot3 = ([x, y]) => rotPt([x3 + (x - cx2), y3 + (y - y0)], [x3, y3], -30);
    const hex3Base_mm = hex2Base_mm.map(rot3);
    const hex3Top_mm = hex2Top_mm.map(rot3);
    const zBase2 = hex_mm.map(([x]) => r2pt(x - f2f / 2, 0)[1]);
    const zTop2 = hex_mm.map(([x]) => r2pt(x - f2f / 2, H)[1]);
    const fv3Base = hex3Base_mm.map((p, i) => tf.pt(p[0], zBase2[i]));
    const fv3Top = hex3Top_mm.map((p, i) => tf.pt(p[0], zTop2[i]));

    return makeModel({
      solutionType: 'Hexagonal Prism (3 Stages)',
      sourceRef: { exp: 6, pdfQ: 'S-4', pdfPage: 34, fig: 'Fig 6.4' },
      viewBox: { minX: 40, minY: 20, width: 675, height: 375 },
      calcLines: ['Hexagonal prism side = 30 mm (flat-to-flat = 51.96 mm), Axis = 60 mm', 'Stage 2: Axis inclined 45° to HP (resting on base edge on HP)', 'Stage 3: Resting base edge rotated 30° to VP'],
      metrics: [['Base Side', '30 mm'], ['Axis H', '60 mm'], ['Axis HP', '45°'], ['Edge VP', '30°'], ['Flat-Flat', '51.96 mm'], ['Stages', '3']],
      geometryMeta: { family: 'solid_hex_prism', side: s, H, axisAngle: 45, edgeAngle: 30 },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'Stand Prism on HP (Hexagon TV, 52×60 FV)', instruction: 'Draw regular hexagon in TV (one edge vertical) and 51.96 × 60 mm rectangle in FV.', formula: 'Flat-to-flat = 30√3 = 51.96 mm', tip: 'Show central vertical edge in FV.', elements: [
          L(tf.x(-38), tf.y(0), tf.x(312), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-42), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(316), tf.y(0) + 4, 'Y'),
          PL(s1TV, COL.VIS, 2.1, true), s1FV, L(tf.x(0), tf.y(0), tf.x(0), tf.y(H), COL.VIS, 1.8),
          T(tf.x(0), 40, 'Stage 1 (30×60)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 2 • Stage 2', title: 'Tilt FV so Axis is 45° to HP & Project Stage 2 TV', instruction: 'Tilt FV about rightmost base edge so base & axis make 45° to XY; project downward to get Stage 2 TV.', formula: 'Axis inclination = 45° to HP', tip: 'Hidden base edges are shown dashed.', elements: [
          PL(s2FV, COL.VIS, 2.2, true),
          PL(hex2Base_mm.map(p => tf.pt(p[0], p[1])), COL.HID, 1.5, true, '4,3'),
          PL(hex2Top_mm.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.1, true),
          ...hex2Base_mm.map((p, i) => L(tf.x(p[0]), tf.y(p[1]), tf.x(hex2Top_mm[i][0]), tf.y(hex2Top_mm[i][1]), COL.VIS, 1.4)),
          T(tf.x(x2 + 12), tf.y(8), '45°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x2 - 14), 40, 'Stage 2 (Axis 45° HP)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Stage 3 (Final)', title: 'Rotate Resting Edge to 30° & Project Final FV', instruction: 'Rotate Stage 2 TV so resting edge makes 30° to XY and project upward to Stage 2 heights for final FV.', formula: 'Resting edge = 30° to VP', tip: 'Distinguish visible (solid) and hidden (dashed) edges.', elements: [
          PL(hex3Base_mm.map(p => tf.pt(p[0], p[1])), COL.HID, 1.4, true, '4,3'),
          PL(hex3Top_mm.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.1, true),
          ...hex3Base_mm.map((p, i) => L(tf.x(p[0]), tf.y(p[1]), tf.x(hex3Top_mm[i][0]), tf.y(hex3Top_mm[i][1]), COL.VIS, 1.4)),
          PL(fv3Base, COL.HID, 1.5, true, '4,3'),
          PL(fv3Top, COL.VIS, 2.2, true),
          ...fv3Base.map((p, i) => L(p[0], p[1], fv3Top[i][0], fv3Top[i][1], COL.VIS, 1.6)),
          T(tf.x(x3 + 22), tf.y(-14), '30°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x3 + 8), 40, 'Stage 3 (Edge 30° VP)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // CH5-Q5 (Exp 6 S-5): Tetrahedron 50 mm edge (resting edge on HP, vertical face 45° VP)
  BUILDERS['CH5-Q5'] = () => {
    const a = 50, hFace = a * Math.sqrt(3) / 2; // 43.301 mm
    const H = a * Math.sqrt(2 / 3); // 40.825 mm
    const tiltDeg = 90 - Math.acos(1 / 3) * R2D; // 19.471 deg
    const tf = makeTransform(125, 195, 2.3);
    const y0 = -42;

    // Stage 1: Equilateral TV (edge ab vertical on left at x=0, c at x=hFace, apex o at x=hFace/3)
    const s1TV_mm = [[0, y0 + a / 2], [0, y0 - a / 2], [hFace, y0]];
    const o1_mm = [hFace / 3, y0];
    const s1FV_mm = [[0, 0], [hFace, 0], [hFace / 3, H]];

    // Stage 2: Tilt FV CCW by 19.471° about resting edge (0,0) so face a-b-o becomes VERTICAL (x=0, z=hFace=43.30)!
    const x2 = 75;
    const c2FV = rotPt([x2 + hFace, 0], [x2, 0], tiltDeg);
    const o2FV = [x2, hFace]; // exact vertical face!
    const s2FV = [tf.pt(x2, 0), tf.pt(c2FV[0], c2FV[1]), tf.pt(o2FV[0], o2FV[1])];
    const s2TV_mm = [[x2, y0 + a / 2], [x2, y0 - a / 2], [c2FV[0], y0]];

    // Stage 3: Rotate Stage 2 TV so vertical face line (a-b-o) makes 45° to XY
    const x3 = 165, y3 = -42;
    const r3 = ([x, y]) => rotPt([x3 + (x - x2), y3 + (y - y0)], [x3, y3], -45);
    const a3_tv = r3(s2TV_mm[0]), b3_tv = r3(s2TV_mm[1]), c3_tv = r3(s2TV_mm[2]);
    const o3_tv = r3([x2, y0]);
    const fv3 = [tf.pt(a3_tv[0], 0), tf.pt(b3_tv[0], 0), tf.pt(c3_tv[0], c2FV[1]), tf.pt(o3_tv[0], hFace)];

    return makeModel({
      solutionType: 'Tetrahedron (3 Stages)',
      sourceRef: { exp: 6, pdfQ: 'S-5', pdfPage: 35, fig: 'Fig 6.5' },
      viewBox: { minX: 60, minY: 45, width: 615, height: 325 },
      calcLines: ['Edge a = 50 mm, Face altitude = 43.30 mm, Solid height H = 40.82 mm', 'Dihedral angle = arccos(1/3) = 70.53° -> tilt by 19.47° so face is vertical', 'Stage 3: Vertical face rotated 45° to VP; project up for final FV'],
      metrics: [['Edge a', '50 mm'], ['Height H', '40.82 mm'], ['Dihedral', '70.53°'], ['Stage 2 Tilt', '19.47°'], ['Face VP', '45°'], ['Stages', '3']],
      geometryMeta: { family: 'solid_tetrahedron', edge: a, H, tiltDeg },
      steps: [
        { phase: 'Step 1 • Stage 1', title: 'Equilateral TV & FV (H = 40.82 mm)', instruction: 'Place tetrahedron on HP with base edge ab vertical on left; locate apex o at centroid (H = 40.82 mm).', formula: 'H = a√(2/3) = 40.82 mm', tip: 'Join centroid o to all 3 corners in TV.', elements: [
          L(tf.x(-18), tf.y(0), tf.x(232), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-22), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(236), tf.y(0) + 4, 'Y'),
          PL(s1TV_mm.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.1, true),
          ...s1TV_mm.map(p => L(tf.x(p[0]), tf.y(p[1]), tf.x(o1_mm[0]), tf.y(o1_mm[1]), COL.VIS, 1.5)),
          PL(s1FV_mm.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.2, true),
          T(tf.x(o1_mm[0]), tf.y(H) - 8, "o'", { anchor: 'middle', size: 9.5 }),
          T(tf.x(20), 68, 'Stage 1 (H=40.8)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 2 • Stage 2', title: 'Tilt FV by 19.47° so Left Face is Vertical (⊥ HP)', instruction: 'Tilt FV so face a′b′o1′ stands strictly vertical (90° to XY) and project down to TV.', formula: '90° − 70.53° = 19.47°', tip: 'Vertical face appears as a straight line in TV.', elements: [
          PL(s2FV, COL.VIS, 2.2, true),
          PL(s2TV_mm.map(p => tf.pt(p[0], p[1])), COL.VIS, 2.1, true),
          L(tf.x(x2), tf.y(y0), tf.x(c2FV[0]), tf.y(y0), COL.VIS, 1.5),
          T(tf.x(x2), tf.y(hFace) - 8, "o1'", { anchor: 'middle', size: 9.5 }),
          T(tf.x(x2 + 18), 68, 'Stage 2 (Face ⊥ HP)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Stage 3 (Final)', title: 'Rotate Vertical Face to 45° & Project Final FV', instruction: 'Rotate Stage 2 TV so vertical face line is at 45° to XY and project upward to obtain final FV.', formula: 'Face inclination = 45° to VP', tip: 'Join all 4 vertices in FV.', elements: [
          PL([a3_tv, b3_tv, c3_tv].map(p => tf.pt(p[0], p[1])), COL.VIS, 2.2, true),
          L(tf.x(o3_tv[0]), tf.y(o3_tv[1]), tf.x(c3_tv[0]), tf.y(c3_tv[1]), COL.VIS, 1.6),
          PL([fv3[0], fv3[1], fv3[2]], COL.VIS, 2.0, true),
          L(fv3[0][0], fv3[0][1], fv3[3][0], fv3[3][1], COL.VIS, 2.2),
          L(fv3[1][0], fv3[1][1], fv3[3][0], fv3[3][1], COL.VIS, 2.2),
          L(fv3[2][0], fv3[2][1], fv3[3][0], fv3[3][1], COL.VIS, 2.2),
          T(fv3[3][0], fv3[3][1] - 8, "o2'", { anchor: 'middle', size: 9.5 }),
          T(tf.x(x3 + 12), tf.y(-14), '45°', { fill: COL.ACC, size: 9.5 }),
          T(tf.x(x3 + 16), 68, 'Stage 3 (Face 45° VP)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // CH5-Q6 (Exp 6 S-6): Sectioned Hexagonal Prism (side 20, axis 50, 45° through top-right corner)
  BUILDERS['CH5-Q6'] = () => {
    const s = 20, H = 50;
    const tf = makeTransform(395, 250, 2.8);
    const yTV = -34;
    const hex_mm = [0, 60, 120, 180, 240, 300].map(a => [s * Math.cos(a * D2R), s * Math.sin(a * D2R)]);
    const tvHex = hex_mm.map(([x, y]) => tf.pt(x, yTV + y));
    // V.T. passes through (+20, 50) at 45 deg -> z = 30 + x -> left edge (-20) cut at z = 10 mm
    const vtA = tf.pt(-26, 4), vtB = tf.pt(28, 58);
    const ux = Math.SQRT1_2, uz = Math.SQRT1_2, nx = -Math.SQRT1_2, nz = Math.SQRT1_2;
    const off = 32;
    const tsPts = hex_mm.map(([x, y]) => {
      const z = 30 + x;
      const sAlong = x * ux + (z - 30) * uz;
      return tf.pt(sAlong * ux + (off + y) * nx, 30 + sAlong * uz + (off + y) * nz);
    });

    return makeModel({
      solutionType: 'Sectioned Hexagonal Prism',
      sourceRef: { exp: 6, pdfQ: 'S-6', pdfPage: 36, fig: 'Fig 6.6' },
      viewBox: { minX: 165, minY: 15, width: 465, height: 415 },
      calcLines: ['Base side = 20 mm (width = 40 mm, flat-to-flat = 34.64 mm), Height = 50 mm', '45° V.T. through (+20, 50) cuts left edge at z = 50 − 40 = 10 mm', 'Sectional TV hatches full hexagon; True Shape is elongated hexagon'],
      metrics: [['Base Side', '20 mm'], ['Axis H', '50 mm'], ['Cut Angle', '45° HP'], ['Left Cut z', '10 mm'], ['Width', '40 mm'], ['True Shape', 'Hexagon']],
      geometryMeta: { family: 'solid_section_hex_prism', side: s, H, zLeft: 10 },
      steps: [
        { phase: 'Step 1 • Views', title: 'Draw Hexagon TV & 40 × 50 mm FV', instruction: 'Draw regular hexagon with two edges parallel to XY in TV and 3-face 40 × 50 mm rectangle in FV.', formula: 'Corner-to-corner = 40 mm', tip: 'Show vertical edges at x = ±10 mm in FV.', elements: [
          L(tf.x(-64), tf.y(0), tf.x(68), tf.y(0), COL.VIS, 1.8),
          T(tf.x(-68), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(72), tf.y(0) + 4, 'Y'),
          PL(tvHex, COL.VIS, 2.2, true),
          RC(tf.x(-20), tf.y(H), tf.len(40), tf.len(H), COL.CON, 1.0, 'none', { isConst: true })
        ]},
        { phase: 'Step 2 • Section & STV', title: 'Draw 45° V.T. Through Top-Right & Hatch Sectional TV', instruction: 'Draw V.T. at 45° through (+20, 50) cutting left edge at z = 10 mm; darken retained lower prism and hatch entire hexagon in TV.', formula: 'z = 30 + x | z_left = 10 mm', tip: 'Keep bottom label clear of hexagon vertices.', elements: [
          L(vtA[0], vtA[1], vtB[0], vtB[1], COL.CUT, 2.2, '10,3,2,3'),
          T(vtB[0] + 6, vtB[1] + 4, 'V.T. (45°)', { fill: COL.CUT, size: 10 }),
          PL([tf.pt(-20, 0), tf.pt(20, 0), tf.pt(20, 50), tf.pt(-20, 10)], COL.VIS, 2.5, true),
          L(tf.x(-10), tf.y(0), tf.x(-10), tf.y(20), COL.VIS, 1.8),
          L(tf.x(10), tf.y(0), tf.x(10), tf.y(40), COL.VIS, 1.8),
          HAT(tvHex, 45, 5.5, COL.HAT),
          T(tf.x(0), tf.y(yTV - 26), 'Sectional Top View (Side 20, H = 50)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • True Shape', title: 'Construct Elongated Hexagonal True Shape', instruction: 'Project perpendicular to V.T. transferring hexagon widths to plot and hatch True Shape.', formula: 'True Shape length = 40√2 = 56.57 mm', tip: 'Hatch strictly inside hexagon.', elements: [
          HAT(tsPts, 45, 5.5, COL.HAT),
          PL(tsPts, COL.VIS, 2.3, true),
          T(tsPts[2][0] - 26, tsPts[2][1] - 22, 'True Shape of Section', { anchor: 'middle', fill: COL.ACC, size: 10 })
        ]}
      ]
    });
  };

  // CH5-Q7 (Exp 6 S-7): Sectioned Cone (Ø75 x 80 mm, 45° through axis 35 mm from apex -> z=45 mm)
  BUILDERS['CH5-Q7'] = () => {
    const D = 75, R = 37.5, H = 80, zCut = 45;
    const tf = makeTransform(280, 240, 2.05);
    const yTV = -48;
    const N = 40;
    const tvBase = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * 2 * Math.PI;
      return tf.pt(R * Math.cos(a), yTV + R * Math.sin(a));
    });
    // Exact 3D cone generator intersection with z = zCut + x (45 deg):
    // Generator (x(t), y(t), z(t)) = ((1-t)R cos a, (1-t)R sin a, H*t)
    // H*t = zCut + (1-t)R cos a  =>  t = (zCut + R cos a) / (H + R cos a)
    const cut3D = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * 2 * Math.PI;
      const gx = R * Math.cos(a), gy = R * Math.sin(a);
      const t = (zCut + gx) / (H + gx);
      return [(1 - t) * gx, (1 - t) * gy, H * t];
    });
    const stvCut = cut3D.map(([x, y]) => tf.pt(x, yTV + y));
    // Sectional LHSV placed right of FV (centered at x = +105 mm)
    const xSV = 105;
    const svCut = cut3D.map(([, y, z]) => tf.pt(xSV + y, z));
    // True shape perpendicular to V.T.
    const ux = Math.SQRT1_2, uz = Math.SQRT1_2, nx = -Math.SQRT1_2, nz = Math.SQRT1_2;
    const off = 46;
    const tsPts = cut3D.map(([x, y, z]) => {
      const sAlong = x * ux + (z - zCut) * uz;
      return tf.pt(sAlong * ux + (off + y) * nx, zCut + sAlong * uz + (off + y) * nz);
    });
    const vtA = tf.pt(-42, 3), vtB = tf.pt(40, 85);

    return makeModel({
      solutionType: 'Sectioned Cone (4 Views)',
      sourceRef: { exp: 6, pdfQ: 'S-7', pdfPage: 37, fig: 'Fig 6.7' },
      viewBox: { minX: 70, minY: 20, width: 575, height: 385 },
      calcLines: ['Cone Ø75 mm (R = 37.5 mm), Axis H = 80 mm', '45° V.T. crosses axis 35 mm from apex (z = 45 mm)', 'Half-apex angle = 25.11° -> 45° < 64.89° -> True Shape is an Ellipse'],
      metrics: [['Base Dia', 'Ø75 mm'], ['Axis H', '80 mm'], ['Cut Z', '45 mm'], ['Cut Angle', '45° HP'], ['Views', 'FV,TV,LHSV'], ['True Shape', 'Ellipse']],
      geometryMeta: { family: 'solid_section_cone', D, H, zCut },
      steps: [
        { phase: 'Step 1 • Cone & V.T.', title: 'Draw Cone FV, Base TV & 45° Cutting Plane V.T.', instruction: 'Draw triangle FV (75 × 80 mm), Ø75 circle TV, and 45° V.T. crossing axis at z = 45 mm.', formula: 'z = 80 − 35 = 45 mm', tip: 'Divide cone into 12 generators.', elements: [
          L(tf.x(-92), tf.y(0), tf.x(165), tf.y(0), COL.VIS, 1.8),
          L(tf.x(52), tf.y(92), tf.x(52), tf.y(-92), COL.CON, 1.0, null, { isConst: true }),
          T(tf.x(-96), tf.y(0) + 4, 'X', { anchor: 'end' }), T(tf.x(169), tf.y(0) + 4, 'Y'),
          PL([tf.pt(-R, 0), tf.pt(R, 0), tf.pt(0, H)], COL.VIS, 2.0, true),
          PL(tvBase, COL.VIS, 2.0, true),
          L(vtA[0], vtA[1], vtB[0], vtB[1], COL.CUT, 2.2, '10,3,2,3'),
          T(vtB[0] + 6, vtB[1] + 4, 'V.T. (45°)', { fill: COL.CUT, size: 10 })
        ]},
        { phase: 'Step 2 • Sectional TV', title: 'Project Cut Generators to Sectional Top View', instruction: 'Project all generator intersections down into TV and hatch the elliptical cut region.', formula: 'Sectional TV ellipse inside Ø75', tip: 'Hatch strictly inside the cut ellipse.', elements: [
          HAT(stvCut, 45, 5.5, COL.HAT),
          PL(stvCut, COL.VIS, 2.2, true),
          T(tf.x(0), tf.y(yTV - R - 13), 'Sectional Top View (Ø75)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Sectional LHSV', title: 'Construct Sectional Left-Hand Side View (Right of FV)', instruction: 'Project horizontally from FV and transfer widths from TV via 45° miter line to draw Sectional LHSV.', formula: 'First-Angle: LHSV right of FV', tip: 'Hatch cut region inside side-view triangle.', elements: [
          L(tf.x(52), tf.y(0), tf.x(145), tf.y(-93), COL.CON, 0.9, '3,3', { isConst: true }),
          PL([tf.pt(xSV - R, 0), tf.pt(xSV + R, 0), tf.pt(xSV, H)], COL.VIS, 2.0, true),
          HAT(svCut, 45, 5.5, COL.HAT),
          PL(svCut, COL.VIS, 2.1, true),
          T(tf.x(xSV), tf.y(H + 10), 'Sectional LHSV', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 4 • True Shape', title: 'Construct Elliptical True Shape of Section', instruction: 'Project perpendicular to V.T. transferring generator widths from TV to draw and hatch True Shape.', formula: 'True Shape = Ellipse', tip: 'Verify smooth closed elliptical boundary.', elements: [
          HAT(tsPts, 45, 5.5, COL.HAT),
          PL(tsPts, COL.VIS, 2.2, true),
          T(tsPts[10][0] - 8, tsPts[10][1] - 12, 'True Shape (Ellipse)', { anchor: 'middle', fill: COL.ACC, size: 10 })
        ]}
      ]
    });
  };

  // ==========================================================================
  // EXPERIMENT 7 — ORTHOGRAPHIC & SECTIONAL ORTHOGRAPHIC (CH6-Q1..CH6-Q5, pp. 37-42)
  // ==========================================================================

  // CH6-Q1 (Exp 7 O-1): Bearing Bracket — First Angle (FV top-left, LHSV top-right, TV bottom-left)
  BUILDERS['CH6-Q1'] = () => {
    const tf = makeTransform(385, 220, 1.85);
    const xFV = -105, yFV = 14, yTV = -14, xSV = 20;
    const W = 90, D = 70, bh = 20;

    return makeModel({
      solutionType: 'Orthographic (First Angle)',
      sourceRef: { exp: 7, pdfQ: 'O-1', pdfPage: 38, fig: 'Fig 7.1' },
      viewBox: { minX: 115, minY: 15, width: 495, height: 395 },
      calcLines: ['First Angle Projection: FV top-left, LHSV top-right, TV bottom-left + 45° miter line', 'Overall Box: 90 × 70 mm, Base = 20 mm, Boss R25/Ø30, Upper Lug R15/Ø20, 2×Ø15 base holes, 10 mm ribs'],
      metrics: [['Method', '1st Angle'], ['Box W×D', '90 × 70 mm'], ['Base H', '20 mm'], ['Boss', 'R25 / Ø30'], ['Lug', 'R15 / Ø20'], ['Base Holes', '2 × Ø15']],
      geometryMeta: { family: 'orthographic_first_angle', W, D, baseH: bh, hasMiterLine: true },
      steps: [
        { phase: 'Step 1 • Axes & Miter', title: 'Draw XY, X1Y1 & 45° Miter Line (First Angle)', instruction: 'Establish perpendicular reference axes and 45° miter line in the bottom-right quadrant.', formula: 'First Angle: FV (TL), LHSV (TR), TV (BL)', tip: 'All view projectors align horizontally and vertically.', elements: [
          L(tf.x(-130), tf.y(0), tf.x(118), tf.y(0), '#64748b', 1.2),
          L(tf.x(0), tf.y(102), tf.x(0), tf.y(-98), '#64748b', 1.2),
          L(tf.x(0), tf.y(0), tf.x(92), tf.y(-92), COL.CON, 0.9, '3,3', { isConst: true })
        ]},
        { phase: 'Step 2 • Front View', title: 'Draw Front View (90 × 20 Base, Boss R25/Ø30, Lug R15/Ø20)', instruction: 'Draw base plate (90 × 20 mm with dashed Ø15 holes), concentric boss circles, 10 mm ribs, and rear lug.', formula: 'W = 90 mm, Base = 20 mm', tip: 'Show circular centers with chain-dot centerlines.', elements: [
          RC(tf.x(xFV), tf.y(yFV + bh), tf.len(W), tf.len(bh), COL.VIS, 2.2),
          RC(tf.x(xFV + 10), tf.y(yFV + 44), tf.len(70), tf.len(24), COL.VIS, 1.8),
          RC(tf.x(xFV + 20), tf.y(yFV + 66), tf.len(50), tf.len(22), COL.VIS, 2.0),
          // Upper lug arch R15 / bore Ø20 centered at (xFV+45, yFV+66)
          PL(arcPoly(tf.x(xFV + 45), tf.y(yFV + 66), tf.len(15), 0, 180, 24), COL.VIS, 2.1, false),
          C(tf.x(xFV + 45), tf.y(yFV + 66), tf.len(10), COL.VIS, 1.8),
          // Dashed Ø15 base holes
          L(tf.x(xFV + 7.5), tf.y(yFV), tf.x(xFV + 7.5), tf.y(yFV + bh), COL.HID, 1.2, '4,3'),
          L(tf.x(xFV + 22.5), tf.y(yFV), tf.x(xFV + 22.5), tf.y(yFV + bh), COL.HID, 1.2, '4,3'),
          L(tf.x(xFV + 67.5), tf.y(yFV), tf.x(xFV + 67.5), tf.y(yFV + bh), COL.HID, 1.2, '4,3'),
          L(tf.x(xFV + 82.5), tf.y(yFV), tf.x(xFV + 82.5), tf.y(yFV + bh), COL.HID, 1.2, '4,3'),
          DIM(tf.x(xFV), tf.y(yFV + 90), tf.x(xFV + W), tf.y(yFV + 90), '90'),
          DIM(tf.x(xFV - 16), tf.y(yFV), tf.x(xFV - 16), tf.y(yFV + bh), '20'),
          T(tf.x(xFV + W / 2), tf.y(yFV + 100), 'FRONT VIEW (FV)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Top View', title: 'Project Down to Top View (90 × 70 mm)', instruction: 'Project vertically from FV to draw 90 × 70 mm plan with two Ø15 circular holes and hidden bore lines.', formula: 'Plan = 90 × 70 mm', tip: 'Align hole centers directly under FV hidden lines.', elements: [
          RC(tf.x(xFV), tf.y(yTV), tf.len(W), tf.len(D), COL.VIS, 2.2),
          RC(tf.x(xFV + 10), tf.y(yTV - 10), tf.len(70), tf.len(42), COL.VIS, 1.8),
          RC(tf.x(xFV + 30), tf.y(yTV - 10), tf.len(30), tf.len(22), COL.HID, 1.3, 'none', { strokeDasharray: '4,3' }),
          C(tf.x(xFV + 15), tf.y(yTV - 55), tf.len(7.5), COL.VIS, 1.8),
          C(tf.x(xFV + 75), tf.y(yTV - 55), tf.len(7.5), COL.VIS, 1.8),
          DIM(tf.x(xFV - 16), tf.y(yTV), tf.x(xFV - 16), tf.y(yTV - D), '70'),
          T(tf.x(xFV + W / 2), tf.y(yTV - D - 14), 'TOP VIEW (PLAN)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 4 • LHSV', title: 'Project Right & via Miter Line to Complete LHSV', instruction: 'Project horizontally from FV and via 45° miter line from TV to draw LHSV showing circular boss R25/Ø30 and sloped rib.', formula: 'LHSV Depth = 70 mm', tip: 'Boss concentric circles appear clearly in LHSV.', elements: [
          RC(tf.x(xSV), tf.y(yFV + bh), tf.len(D), tf.len(bh), COL.VIS, 2.2),
          C(tf.x(xSV + 45), tf.y(yFV + 44), tf.len(25), COL.VIS, 2.2),
          C(tf.x(xSV + 45), tf.y(yFV + 44), tf.len(15), COL.VIS, 1.9),
          L(tf.x(xSV + 10), tf.y(yFV + bh), tf.x(xSV + 22), tf.y(yFV + 54), COL.VIS, 2.1),
          RC(tf.x(xSV + 50), tf.y(yFV + 81), tf.len(20), tf.len(15), COL.VIS, 1.9),
          L(tf.x(xSV + 45), tf.y(yFV + 16), tf.x(xSV + 45), tf.y(yFV + 72), COL.CEN, 0.9, '6,3,2,3', { isConst: true }),
          L(tf.x(xSV + 18), tf.y(yFV + 44), tf.x(xSV + 74), tf.y(yFV + 44), COL.CEN, 0.9, '6,3,2,3', { isConst: true }),
          T(tf.x(xSV + D / 2), tf.y(yFV + 100), 'LEFT HAND SIDE VIEW (LHSV)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // CH6-Q2 (Exp 7 O-2): Column & Bracket Base — First Angle (140 x 85 mm, Boss H=100, Ø55/Ø30)
  BUILDERS['CH6-Q2'] = () => {
    const tf = makeTransform(405, 225, 1.38);
    const xFV = -155, yFV = 12, yTV = -12, xSV = 18;
    const Lx = 140, W = 85, bh = 18;

    return makeModel({
      solutionType: 'Column & Bracket Base (1st Angle)',
      sourceRef: { exp: 7, pdfQ: 'O-2', pdfPage: 39, fig: 'Fig 7.2' },
      viewBox: { minX: 115, minY: -8, width: 495, height: 415 },
      calcLines: ['First Angle Projection: FV (top-left), LHSV (top-right), TV (bottom-left)', 'Length = 140 mm, Width = 85 mm, Base = 18 mm (2×Ø16 holes), Column Boss H = 100 mm (Ø55/Ø30)'],
      metrics: [['Method', '1st Angle'], ['Box L×W', '140 × 85'], ['Boss H', '100 mm'], ['Boss Ø', 'Ø55 / Ø30'], ['Left Brkt', 'H=38, Ø18'], ['Base Holes', '2 × Ø16']],
      geometryMeta: { family: 'orthographic_first_angle', L: Lx, W, H: 100, hasMiterLine: true },
      steps: [
        { phase: 'Step 1 • Axes', title: 'Establish XY, X1Y1 & 45° Miter Line', instruction: 'Draw reference axes and 45° miter line in bottom-right quadrant.', formula: 'First Angle Projection', tip: 'Leave ample room for 140 mm length.', elements: [
          L(tf.x(-185), tf.y(0), tf.x(125), tf.y(0), '#64748b', 1.2),
          L(tf.x(0), tf.y(142), tf.x(0), tf.y(-112), '#64748b', 1.2),
          L(tf.x(0), tf.y(0), tf.x(102), tf.y(-102), COL.CON, 0.9, '3,3', { isConst: true })
        ]},
        { phase: 'Step 2 • Front View', title: 'Draw FV (140 × 18 Base, Left Bracket Ø18, Column Boss Ø55/Ø30)', instruction: 'Construct 140 × 18 mm base with 3 mm step, left bracket (H=38, Ø18), and central column boss at H=100 mm.', formula: 'Boss center H = 100 mm', tip: 'Add 12 mm central web.', elements: [
          RC(tf.x(xFV), tf.y(yFV + bh), tf.len(Lx), tf.len(bh), COL.VIS, 2.2),
          RC(tf.x(xFV), tf.y(yFV + 54), tf.len(24), tf.len(36), COL.VIS, 1.8),
          C(tf.x(xFV + 18), tf.y(yFV + 38), tf.len(9), COL.VIS, 1.8),
          C(tf.x(xFV + 70), tf.y(yFV + 100), tf.len(27.5), COL.VIS, 2.2),
          C(tf.x(xFV + 70), tf.y(yFV + 100), tf.len(15), COL.VIS, 1.9),
          L(tf.x(xFV + 46), tf.y(yFV + bh), tf.x(xFV + 50), tf.y(yFV + 82), COL.VIS, 2.0),
          L(tf.x(xFV + 94), tf.y(yFV + bh), tf.x(xFV + 90), tf.y(yFV + 82), COL.VIS, 2.0),
          RC(tf.x(xFV + 64), tf.y(yFV + 72), tf.len(12), tf.len(54), COL.VIS, 1.6),
          DIM(tf.x(xFV), tf.y(yFV + 134), tf.x(xFV + Lx), tf.y(yFV + 134), '140'),
          DIM(tf.x(xFV - 18), tf.y(yFV), tf.x(xFV - 18), tf.y(yFV + 100), '100'),
          T(tf.x(xFV + Lx / 2), tf.y(yFV + 146), 'FRONT VIEW (FV)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Top View', title: 'Project Down to Top View (140 × 85 mm)', instruction: 'Project vertically from FV to draw 140 × 85 mm base, two Ø16 holes at 70 mm pitch, rear boss (36 mm deep), and 12 mm web.', formula: '140 × 85 mm Plan', tip: 'Locate holes symmetrically at 70 mm pitch.', elements: [
          RC(tf.x(xFV), tf.y(yTV), tf.len(Lx), tf.len(W), COL.VIS, 2.2),
          RC(tf.x(xFV + 42.5), tf.y(yTV), tf.len(55), tf.len(36), COL.VIS, 1.8),
          RC(tf.x(xFV + 64), tf.y(yTV - 36), tf.len(12), tf.len(30), COL.VIS, 1.6),
          C(tf.x(xFV + 35), tf.y(yTV - 60), tf.len(8), COL.VIS, 1.8),
          C(tf.x(xFV + 105), tf.y(yTV - 60), tf.len(8), COL.VIS, 1.8),
          DIM(tf.x(xFV - 18), tf.y(yTV), tf.x(xFV - 18), tf.y(yTV - W), '85'),
          T(tf.x(xFV + Lx / 2), tf.y(yTV - W - 14), 'TOP VIEW (PLAN)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 4 • LHSV', title: 'Project to Complete LHSV', instruction: 'Project horizontally from FV and via miter line from TV to draw LHSV showing 36 mm boss, hidden Ø30 bore, and tapered web.', formula: 'LHSV Depth = 85 mm', tip: 'Show boss bore with horizontal hidden dashed lines.', elements: [
          RC(tf.x(xSV), tf.y(yFV + bh), tf.len(W), tf.len(bh), COL.VIS, 2.2),
          RC(tf.x(xSV + 49), tf.y(yFV + 127.5), tf.len(36), tf.len(55), COL.VIS, 2.1),
          L(tf.x(xSV + 49), tf.y(yFV + 115), tf.x(xSV + 85), tf.y(yFV + 115), COL.HID, 1.3, '4,3'),
          L(tf.x(xSV + 49), tf.y(yFV + 85), tf.x(xSV + 85), tf.y(yFV + 85), COL.HID, 1.3, '4,3'),
          L(tf.x(xSV + 20), tf.y(yFV + bh), tf.x(xSV + 49), tf.y(yFV + 72.5), COL.VIS, 2.0),
          L(tf.x(xSV + 85), tf.y(yFV + bh), tf.x(xSV + 85), tf.y(yFV + 72.5), COL.VIS, 2.2),
          T(tf.x(xSV + W / 2), tf.y(yFV + 146), 'LHSV', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // CH6-Q3 (Exp 7 O-3): Offset Lever Arm — First Angle (Base 75x56x18, Reach 100, H 63, Boss Ø36/Ø22)
  BUILDERS['CH6-Q3'] = () => {
    const tf = makeTransform(365, 200, 1.55);
    const xFV = -82, yFV = 12, yTV = -14, xSV = 18;
    const W = 56, H = 63, Reach = 100;

    return makeModel({
      solutionType: 'Offset Lever Arm (1st Angle)',
      sourceRef: { exp: 7, pdfQ: 'O-3', pdfPage: 40, fig: 'Fig 7.3' },
      viewBox: { minX: 115, minY: 15, width: 495, height: 395 },
      calcLines: ['First Angle Projection: FV (56 × 63), LHSV (100 × 63), TV (56 × 100)', 'Base 75 × 56 × 18 mm (front notch 32 × 12, 2×Ø12 holes), Boss Ø36/Ø22 × 25 mm, Rib 12 mm'],
      metrics: [['Method', '1st Angle'], ['Base', '75×56×18'], ['Reach', '100 mm'], ['Total H', '63 mm'], ['Top Boss', 'Ø36 / Ø22'], ['Rib', '12 mm']],
      geometryMeta: { family: 'orthographic_first_angle', W, H, Reach, hasMiterLine: true },
      steps: [
        { phase: 'Step 1 • Axes', title: 'Draw XY, X1Y1 & 45° Miter Line', instruction: 'Set up First-Angle quadrants with 45° miter line in bottom-right.', formula: 'First Angle Projection', tip: 'Keep equal projection gaps around XY and X1Y1.', elements: [
          L(tf.x(-112), tf.y(0), tf.x(138), tf.y(0), '#64748b', 1.2),
          L(tf.x(0), tf.y(96), tf.x(0), tf.y(-125), '#64748b', 1.2),
          L(tf.x(0), tf.y(0), tf.x(112), tf.y(-112), COL.CON, 0.9, '3,3', { isConst: true })
        ]},
        { phase: 'Step 2 • Front View', title: 'Draw Front View (56 × 63 mm)', instruction: 'Draw 56 × 18 mm base with hidden notch & holes, central 12 mm rib, and upper Ø36 × 25 mm boss with hidden Ø22 bore.', formula: 'W = 56 mm, H = 63 mm', tip: 'Mark boss bore with dashed lines.', elements: [
          RC(tf.x(xFV), tf.y(yFV + 18), tf.len(W), tf.len(18), COL.VIS, 2.2),
          RC(tf.x(xFV + 22), tf.y(yFV + 38), tf.len(12), tf.len(20), COL.VIS, 1.8),
          RC(tf.x(xFV + 10), tf.y(yFV + 63), tf.len(36), tf.len(25), COL.VIS, 2.1),
          L(tf.x(xFV + 17), tf.y(yFV + 38), tf.x(xFV + 17), tf.y(yFV + 63), COL.HID, 1.3, '4,3'),
          L(tf.x(xFV + 39), tf.y(yFV + 38), tf.x(xFV + 39), tf.y(yFV + 63), COL.HID, 1.3, '4,3'),
          DIM(tf.x(xFV), tf.y(yFV + 76), tf.x(xFV + W), tf.y(yFV + 76), '56'),
          DIM(tf.x(xFV - 18), tf.y(yFV), tf.x(xFV - 18), tf.y(yFV + H), '63'),
          T(tf.x(xFV + W / 2), tf.y(yFV + 88), 'FRONT VIEW (FV)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Top View', title: 'Project Down to Top View (56 × 100 mm)', instruction: 'Draw 56 × 75 mm base with 32 × 12 mm front notch, two Ø12 holes, 12 mm rib, and concentric Ø36/Ø22 top boss circles.', formula: 'Total reach = 100 mm', tip: 'Boss sits at rear end of 100 mm reach.', elements: [
          PL([tf.pt(xFV, yTV - 25), tf.pt(xFV + W, yTV - 25), tf.pt(xFV + W, yTV - 100), tf.pt(xFV + 44, yTV - 100), tf.pt(xFV + 44, yTV - 88), tf.pt(xFV + 12, yTV - 88), tf.pt(xFV + 12, yTV - 100), tf.pt(xFV, yTV - 100)], COL.VIS, 2.1, true),
          C(tf.x(xFV + 28), tf.y(yTV - 18), tf.len(18), COL.VIS, 2.1),
          C(tf.x(xFV + 28), tf.y(yTV - 18), tf.len(11), COL.VIS, 1.8),
          RC(tf.x(xFV + 22), tf.y(yTV - 36), tf.len(12), tf.len(52), COL.VIS, 1.7),
          C(tf.x(xFV + 10), tf.y(yTV - 65), tf.len(6), COL.VIS, 1.7),
          C(tf.x(xFV + 46), tf.y(yTV - 65), tf.len(6), COL.VIS, 1.7),
          DIM(tf.x(xFV - 18), tf.y(yTV), tf.x(xFV - 18), tf.y(yTV - Reach), '100'),
          T(tf.x(xFV + W / 2), tf.y(yTV - Reach - 14), 'TOP VIEW (PLAN)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 4 • LHSV', title: 'Project Across to LHSV (100 × 63 mm)', instruction: 'Project horizontally from FV and via miter line from TV to draw 75 × 18 base, inclined 12 mm arm, and upper boss.', formula: 'Arm reach = 100 mm', tip: 'Show hidden Ø22 bore inside boss.', elements: [
          RC(tf.x(xSV), tf.y(yFV + 18), tf.len(75), tf.len(18), COL.VIS, 2.1),
          RC(tf.x(xSV + 64), tf.y(yFV + 63), tf.len(36), tf.len(25), COL.VIS, 2.1),
          L(tf.x(xSV + 20), tf.y(yFV + 18), tf.x(xSV + 64), tf.y(yFV + 63), COL.VIS, 2.1),
          L(tf.x(xSV + 36), tf.y(yFV + 18), tf.x(xSV + 64), tf.y(yFV + 46), COL.VIS, 2.0),
          L(tf.x(xSV + 71), tf.y(yFV + 38), tf.x(xSV + 71), tf.y(yFV + 63), COL.HID, 1.3, '4,3'),
          L(tf.x(xSV + 93), tf.y(yFV + 38), tf.x(xSV + 93), tf.y(yFV + 63), COL.HID, 1.3, '4,3'),
          DIM(tf.x(xSV), tf.y(yFV + 76), tf.x(xSV + Reach), tf.y(yFV + 76), '100'),
          T(tf.x(xSV + Reach / 2), tf.y(yFV + 88), 'LEFT HAND SIDE VIEW (LHSV)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // CH6-Q4 (Exp 7 O-4): Sectional Orthographic — THIRD ANGLE (TV top-left, Sectional FV A-A bottom-left, RHSV bottom-right)
  // BIS Rule: Longitudinal 10 mm rib MUST remain UNHATCHED!
  BUILDERS['CH6-Q4'] = () => {
    const tf = makeTransform(395, 205, 1.85);
    const xV = -118, yTV = 20, yFV = -80, xSV = 18;
    const Lx = 100, W = 60, H = 56;
    // Hatched solid metal regions in Sectional FV (leaving Ø20 left bore, Ø20 right bore, and longitudinal rib UNHATCHED!)
    const hatLeft = [tf.pt(xV, yFV), tf.pt(xV + 15, yFV), tf.pt(xV + 15, yFV + 18), tf.pt(xV, yFV + 18)];
    const hatMid = [tf.pt(xV + 35, yFV), tf.pt(xV + 80, yFV), tf.pt(xV + 80, yFV + 34), tf.pt(xV + 35, yFV + 34)];
    const hatRightBot = [tf.pt(xV + 80, yFV + 18), tf.pt(xV + 100, yFV + 18), tf.pt(xV + 100, yFV + 26), tf.pt(xV + 80, yFV + 26)];
    const hatRightTop = [tf.pt(xV + 80, yFV + 46), tf.pt(xV + 100, yFV + 46), tf.pt(xV + 100, yFV + 56), tf.pt(xV + 80, yFV + 56)];

    return makeModel({
      solutionType: 'Sectional Orthographic (3rd Angle)',
      sourceRef: { exp: 7, pdfQ: 'O-4', pdfPage: 41, fig: 'Fig 7.4' },
      viewBox: { minX: 115, minY: 15, width: 495, height: 390 },
      calcLines: ['Third Angle Projection: TV on TOP, Sectional FV (A–A) BELOW TV, RHSV RIGHT of FV', 'Length = 100 mm, Width = 60 mm, Flange R25/Ø20, Boss R20/Ø20, Rib = 10 mm', 'BIS Sectioning Rule: Both Ø20 bores & 10 mm longitudinal rib are UNHATCHED'],
      metrics: [['Method', '3rd Angle'], ['Length × W', '100 × 60'], ['Flange', 'R25 / Ø20'], ['Right Boss', 'R20 / Ø20'], ['Rib (10mm)', 'Unhatched'], ['Miter Line', 'Top-Right']],
      geometryMeta: { family: 'orthographic_third_angle_sectional', L: Lx, W, ribUnhatched: true, projectionAngle: 3 },
      steps: [
        { phase: 'Step 1 • 3rd Angle Axes', title: 'Draw Axes & Top-Right 45° Miter Line (Third Angle)', instruction: 'Set up Third Angle quadrants: Top View top-left, Sectional FV bottom-left, RHSV bottom-right, 45° miter line top-right.', formula: 'Third Angle: TV above FV, RHSV right of FV', tip: 'Never confuse Third Angle with First Angle placement.', elements: [
          L(tf.x(-145), tf.y(0), tf.x(105), tf.y(0), '#64748b', 1.2),
          L(tf.x(0), tf.y(98), tf.x(0), tf.y(-102), '#64748b', 1.2),
          L(tf.x(0), tf.y(0), tf.x(92), tf.y(92), COL.CON, 0.9, '3,3', { isConst: true })
        ]},
        { phase: 'Step 2 • Top View (A-A)', title: 'Draw Top View (Top-Left) & Cutting Plane Line A–A', instruction: 'Draw 100 × 60 mm plan with R25 flange, Ø20 hole, 10 mm rib, right boss, and cutting plane A–A.', formula: 'Cutting plane A–A along center', tip: 'Mark arrows A–A clearly at both ends.', elements: [
          RC(tf.x(xV), tf.y(yTV + W), tf.len(80), tf.len(W), COL.VIS, 2.0),
          PL(arcPoly(tf.x(xV + 25), tf.y(yTV + 30), tf.len(25), 90, 270, 24), COL.VIS, 2.0, false),
          C(tf.x(xFV_dummy(xV + 25)), tf.y(yTV + 30), tf.len(10), COL.VIS, 1.9),
          RC(tf.x(xV + 80), tf.y(yTV + 50), tf.len(20), tf.len(40), COL.VIS, 2.0),
          RC(tf.x(xV + 50), tf.y(yTV + 35), tf.len(30), tf.len(10), COL.VIS, 1.6),
          L(tf.x(xV - 10), tf.y(yTV + 30), tf.x(xV + 108), tf.y(yTV + 30), COL.CUT, 1.8, '10,3,2,3'),
          T(tf.x(xV - 12), tf.y(yTV + 34), 'A', { anchor: 'end', fill: COL.CUT, size: 10 }),
          T(tf.x(xV + 112), tf.y(yTV + 34), 'A', { fill: COL.CUT, size: 10 }),
          DIM(tf.x(xV - 26), tf.y(yTV), tf.x(xV - 26), tf.y(yTV + W), '60'),
          T(tf.x(xV + 50), tf.y(yTV + W + 12), 'TOP VIEW (THIRD ANGLE)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Sectional FV', title: 'Project Down to Sectional FV (A–A) — Rib Unhatched', instruction: 'Hatch cut solid metal at 45°; leave both Ø20 bores and the 10 mm sloped longitudinal rib UNHATCHED per BIS SP-46.', formula: 'Longitudinal rib = unhatched', tip: 'Confirm hatching stays strictly inside solid cut walls.', elements: [
          HAT(hatLeft, 45, 5.0, COL.HAT, { id: 'o4-hatch-left' }),
          HAT(hatMid, 45, 5.0, COL.HAT, { id: 'o4-hatch-mid' }),
          HAT(hatRightBot, 45, 5.0, COL.HAT, { id: 'o4-hatch-rbot' }),
          HAT(hatRightTop, 45, 5.0, COL.HAT, { id: 'o4-hatch-rtop' }),
          PL([tf.pt(xV, yFV), tf.pt(xV + 80, yFV), tf.pt(xV + 80, yFV + 18), tf.pt(xV + 100, yFV + 18), tf.pt(xV + 100, yFV + 56), tf.pt(xV + 80, yFV + 56), tf.pt(xV + 52, yFV + 34), tf.pt(xV + 35, yFV + 34), tf.pt(xV + 35, yFV + 18), tf.pt(xV, yFV + 18)], COL.VIS, 2.2, true),
          // Unhatched rib boundary line
          L(tf.x(xV + 80), tf.y(yFV + 34), tf.x(xV + 80), tf.y(yFV + 56), COL.VIS, 1.8),
          L(tf.x(xV + 52), tf.y(yFV + 34), tf.x(xV + 80), tf.y(yFV + 34), COL.VIS, 1.8),
          // Bore lines
          L(tf.x(xV + 15), tf.y(yFV), tf.x(xV + 15), tf.y(yFV + 18), COL.VIS, 1.8),
          L(tf.x(xV + 35), tf.y(yFV), tf.x(xV + 35), tf.y(yFV + 18), COL.VIS, 1.8),
          L(tf.x(xV + 80), tf.y(yFV + 26), tf.x(xV + 100), tf.y(yFV + 26), COL.VIS, 1.8),
          L(tf.x(xV + 80), tf.y(yFV + 46), tf.x(xV + 100), tf.y(yFV + 46), COL.VIS, 1.8),
          DIM(tf.x(xV), tf.y(yFV - 14), tf.x(xV + Lx), tf.y(yFV - 14), '100'),
          T(tf.x(xV + 50), tf.y(yFV + H + 12), 'SECTIONAL FRONT VIEW (A–A)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 4 • RHSV', title: 'Project Right to Complete Right-Hand Side View (RHSV)', instruction: 'Project horizontally from Sectional FV and via top-right 45° miter line from TV to draw RHSV (60 mm wide).', formula: 'RHSV placed right of FV (3rd Angle)', tip: 'Boss R20 and Ø20 bore appear as circles.', elements: [
          RC(tf.x(xSV), tf.y(yFV + 18), tf.len(W), tf.len(18), COL.VIS, 2.2),
          C(tf.x(xSV + 30), tf.y(yFV + 36), tf.len(20), COL.VIS, 2.2),
          C(tf.x(xSV + 30), tf.y(yFV + 36), tf.len(10), COL.VIS, 1.9),
          RC(tf.x(xSV + 25), tf.y(yFV + 36), tf.len(10), tf.len(18), COL.VIS, 1.7),
          T(tf.x(xSV + 30), tf.y(yFV + H + 12), 'RIGHT HAND SIDE VIEW (RHSV)', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };
  function xFV_dummy(v) { return v; }

  // CH6-Q5 (Exp 7 O-5): Sectional Elevation, Plan & RHSV — FIRST ANGLE (RHSV top-left, Sectional FV top-right, Plan bottom-right)
  BUILDERS['CH6-Q5'] = () => {
    const tf = makeTransform(365, 220, 1.95);
    const xRH = -96, xFV = 16, yFV = 14, yTV = -14;
    const hatBase = [tf.pt(xFV, yFV), tf.pt(xFV + 70, yFV), tf.pt(xFV + 70, yFV + 12), tf.pt(xFV, yFV + 12)];
    const hatWall = [tf.pt(xFV, yFV + 12), tf.pt(xFV + 30, yFV + 12), tf.pt(xFV + 30, yFV + 45), tf.pt(xFV, yFV + 45)];
    const hatTop = [tf.pt(xFV, yFV + 75), tf.pt(xFV + 30, yFV + 75), tf.pt(xFV + 30, yFV + 85), tf.pt(xFV, yFV + 85)];

    return makeModel({
      solutionType: 'Sectional FV, Plan & RHSV (1st Angle)',
      sourceRef: { exp: 7, pdfQ: 'O-5', pdfPage: 42, fig: 'Fig 7.5' },
      viewBox: { minX: 115, minY: -8, width: 495, height: 415 },
      calcLines: ['First Angle Projection: RHSV on LEFT of Sectional FV; Plan BELOW Sectional FV', 'Depth = 70 mm, Base = 12 mm (2×Ø12 holes), Boss H = 60 mm (R25/Ø30), Rib = 10 mm (UNHATCHED)'],
      metrics: [['Method', '1st Angle'], ['Depth', '70 mm'], ['Boss H', '60 mm'], ['Boss Ø', 'R25 / Ø30'], ['Rib (10mm)', 'Unhatched'], ['Miter Line', 'Bottom-Left']],
      geometryMeta: { family: 'orthographic_first_angle_sectional', depth: 70, bossH: 60, ribUnhatched: true, projectionAngle: 1 },
      steps: [
        { phase: 'Step 1 • Axes', title: 'Draw Axes & Bottom-Left 45° Miter Line (First Angle)', instruction: 'Place Sectional FV top-right, RHSV top-left, Plan bottom-right, and 45° miter line bottom-left.', formula: 'First Angle: RHSV left of FV', tip: 'Project depths from Plan via bottom-left miter line.', elements: [
          L(tf.x(-118), tf.y(0), tf.x(118), tf.y(0), '#64748b', 1.2),
          L(tf.x(0), tf.y(104), tf.x(0), tf.y(-96), '#64748b', 1.2),
          L(tf.x(0), tf.y(0), tf.x(-88), tf.y(-88), COL.CON, 0.9, '3,3', { isConst: true })
        ]},
        { phase: 'Step 2 • Plan (A-A)', title: 'Draw Plan (Bottom-Right) & Cutting Plane A–A', instruction: 'Draw R20 rounded base with two Ø12 holes (40 mm pitch), 30 mm boss, 10 mm rib, and cutting plane A–A.', formula: 'Two Ø12 holes @ 40 mm pitch', tip: 'Mark section arrows A–A.', elements: [
          RC(tf.x(xFV), tf.y(yTV - 10), tf.len(30), tf.len(60), COL.VIS, 2.0),
          RC(tf.x(xFV + 25), tf.y(yTV - 4), tf.len(45), tf.len(72), COL.VIS, 2.0),
          C(tf.x(xFV + 50), tf.y(yTV - 20), tf.len(6), COL.VIS, 1.8),
          C(tf.x(xFV + 50), tf.y(yTV - 60), tf.len(6), COL.VIS, 1.8),
          RC(tf.x(xFV + 30), tf.y(yTV - 35), tf.len(40), tf.len(10), COL.VIS, 1.6),
          L(tf.x(xFV - 8), tf.y(yTV - 40), tf.x(xFV + 78), tf.y(yTV - 40), COL.CUT, 1.8, '10,3,2,3'),
          T(tf.x(xFV - 10), tf.y(yTV - 36), 'A', { anchor: 'end', fill: COL.CUT, size: 10 }),
          T(tf.x(xFV + 82), tf.y(yTV - 36), 'A', { fill: COL.CUT, size: 10 }),
          T(tf.x(xFV + 35), tf.y(yTV - 86), 'TOP VIEW (PLAN)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Sectional FV', title: 'Project Up to Sectional FV (A–A) — Rib Unhatched', instruction: 'Hatch base and rear wall at 45°; leave Ø30 boss bore and sloped 10 mm rib UNHATCHED.', formula: 'Boss center H = 60 mm, Depth = 70 mm', tip: 'Follow BIS rule for longitudinal ribs.', elements: [
          HAT(hatBase, 45, 5.0, COL.HAT), HAT(hatWall, 45, 5.0, COL.HAT), HAT(hatTop, 45, 5.0, COL.HAT),
          PL([tf.pt(xFV, yFV), tf.pt(xFV + 70, yFV), tf.pt(xFV + 70, yFV + 12), tf.pt(xFV + 30, yFV + 75), tf.pt(xFV + 30, yFV + 85), tf.pt(xFV, yFV + 85)], COL.VIS, 2.2, true),
          L(tf.x(xFV), tf.y(yFV + 45), tf.x(xFV + 30), tf.y(yFV + 45), COL.VIS, 1.8),
          L(tf.x(xFV), tf.y(yFV + 75), tf.x(xFV + 30), tf.y(yFV + 75), COL.VIS, 1.8),
          L(tf.x(xFV + 30), tf.y(yFV + 12), tf.x(xFV + 30), tf.y(yFV + 75), COL.VIS, 1.8),
          DIM(tf.x(xFV), tf.y(yFV + 92), tf.x(xFV + 70), tf.y(yFV + 92), '70'),
          DIM(tf.x(xFV + 82), tf.y(yFV), tf.x(xFV + 82), tf.y(yFV + 60), '60'),
          T(tf.x(xFV + 35), tf.y(yFV + 104), 'SECTIONAL FV (A–A)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 4 • RHSV', title: 'Project Left to Complete Right-Hand Side View (RHSV)', instruction: 'Project horizontally left from Sectional FV and via miter line from Plan to draw RHSV (80 mm wide) with concentric R25/Ø30 boss.', formula: 'RHSV placed left of FV', tip: 'Show base Ø12 holes dashed.', elements: [
          RC(tf.x(xRH), tf.y(yFV + 12), tf.len(80), tf.len(12), COL.VIS, 2.2),
          RC(tf.x(xRH + 15), tf.y(yFV + 60), tf.len(50), tf.len(48), COL.VIS, 1.8),
          C(tf.x(xRH + 40), tf.y(yFV + 60), tf.len(25), COL.VIS, 2.2),
          C(tf.x(xRH + 40), tf.y(yFV + 60), tf.len(15), COL.VIS, 1.9),
          DIM(tf.x(xRH), tf.y(yFV + 92), tf.x(xRH + 80), tf.y(yFV + 92), '80'),
          T(tf.x(xRH + 40), tf.y(yFV + 104), 'RIGHT HAND SIDE VIEW', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // ==========================================================================
  // EXPERIMENT 8 — AUTOCAD COMMANDS & DRAWINGS (CH7-Q1..CH7-Q4, PDF pp. 42-46)
  // ==========================================================================

  // CH7-Q1 (Exp 8 A-1): AutoCAD Draw Commands Demonstration (7 Commands)
  BUILDERS['CH7-Q1'] = () => {
    const box = (x, y, w, h, title) => [
      RC(x, y, w, h, '#cbd5e1', 1.2, '#f8fafc'),
      T(x + w / 2, y + 16, title, { anchor: 'middle', size: 10, fill: '#1e3a5f' })
    ];
    const hexPts = [0, 60, 120, 180, 240, 300].map(a => [125 + 30 * Math.cos(a * D2R), 285 + 30 * Math.sin(a * D2R)]);
    const splPts = [[245, 310], [275, 255], [315, 305], [355, 255], [385, 285]];
    const hatPoly = [[455, 255], [565, 255], [565, 315], [455, 315]];

    return makeModel({
      solutionType: 'AutoCAD Draw Commands',
      sourceRef: { exp: 8, pdfQ: 'A-1', pdfPage: 42, fig: 'Table A-1' },
      viewBox: { minX: 30, minY: 20, width: 640, height: 365 },
      calcLines: ['7 Core AutoCAD Draw Commands: LINE (L), ARC (A), CIRCLE (C), RECTANGLE (REC)', 'POLYGON (POL), SPLINE (SPL), HATCH (H — ANSI31)'],
      metrics: [['LINE', 'Alias: L'], ['ARC', 'Alias: A'], ['CIRCLE', 'Alias: C'], ['RECTANGLE', 'Alias: REC'], ['POLYGON', 'Alias: POL'], ['SPLINE/HATCH', 'SPL / H']],
      geometryMeta: { family: 'autocad_draw', commandCount: 7 },
      steps: [
        { phase: 'Step 1 • LINE & ARC', title: 'LINE (L) & ARC (A) Command Geometry', instruction: 'LINE creates straight segments (@dx,dy or @dist<angle); ARC draws 3-point or Start-Center-End circular arcs.', formula: 'L → @dx,dy | A → 3P / SCE', tip: 'Arcs draw counter-clockwise by default in AutoCAD.', elements: [
          ...box(45, 45, 140, 130, 'LINE (L)'),
          L(65, 145, 165, 95, COL.VIS, 2.4), PT(65, 145, COL.CEN, 3.2), PT(165, 95, COL.CEN, 3.2),
          T(65, 162, 'P1 (0,0)', { size: 8.5 }), T(135, 88, 'P2 (@100,50)', { size: 8.5 }),
          ...box(200, 45, 140, 130, 'ARC (A)'),
          PL(arcPoly(270, 145, 46, 20, 160, 28), COL.VIS, 2.4, false),
          PT(270, 145, COL.CEN, 2.8), T(270, 162, 'Center (SCE)', { anchor: 'middle', size: 8.5 })
        ]},
        { phase: 'Step 2 • CIRCLE & RECTANGLE', title: 'CIRCLE (C) & RECTANGLE (REC) Commands', instruction: 'CIRCLE uses Center-Radius/Diameter (D); RECTANGLE draws a closed 4-sided polyline via @length,width.', formula: 'C → Center, R/D | REC → @L,W', tip: 'REC supports Chamfer and Fillet options.', elements: [
          ...box(355, 45, 140, 130, 'CIRCLE (C)'),
          C(425, 118, 34, COL.VIS, 2.3), L(425, 118, 459, 118, COL.DIM, 1.4), PT(425, 118, COL.CEN, 2.8),
          T(442, 112, 'R', { anchor: 'middle', fill: COL.DIM, size: 9.5 }),
          ...box(510, 45, 140, 130, 'RECTANGLE (REC)'),
          RC(535, 86, 90, 58, COL.VIS, 2.3), PT(535, 144, COL.CEN, 3.0), PT(625, 86, COL.CEN, 3.0),
          T(580, 162, '@length,width', { anchor: 'middle', size: 8.5 })
        ]},
        { phase: 'Step 3 • POLYGON, SPLINE & HATCH', title: 'POLYGON (POL), SPLINE (SPL) & HATCH (H)', instruction: 'POLYGON creates regular N-gons (Inscribed/Circumscribed); SPLINE fits smooth NURBS curves; HATCH fills closed regions (ANSI31).', formula: 'POL (3–1024) | SPL | H (ANSI31)', tip: 'Boundary must be completely closed for HATCH.', elements: [
          ...box(45, 195, 160, 155, 'POLYGON (POL)'),
          C(125, 285, 30, COL.CON, 0.9, 'none', '4,3', { isConst: true }),
          PL(hexPts, COL.VIS, 2.2, true), T(125, 336, 'N=6 Inscribed (I)', { anchor: 'middle', size: 8.5 }),
          ...box(220, 195, 190, 155, 'SPLINE (SPL)'),
          PL(splPts, COL.VIS, 2.3, false), ...splPts.map(p => PT(p[0], p[1], COL.CON, 2.8)),
          T(315, 336, 'Smooth Fit Points', { anchor: 'middle', size: 8.5 }),
          ...box(425, 195, 225, 155, 'HATCH (H • ANSI31)'),
          HAT(hatPoly, 45, 6.5, COL.HAT), PL(hatPoly, COL.VIS, 2.2, true),
          T(537, 336, '45° Metal Section Pattern', { anchor: 'middle', size: 8.5 })
        ]}
      ]
    });
  };

  // CH7-Q2 (Exp 8 A-2): AutoCAD Modify Commands Demonstration (Before/After)
  BUILDERS['CH7-Q2'] = () => {
    const box = (x, y, w, h, title) => [
      RC(x, y, w, h, '#cbd5e1', 1.2, '#f8fafc'),
      T(x + w / 2, y + 16, title, { anchor: 'middle', size: 9.5, fill: '#1e3a5f' })
    ];
    return makeModel({
      solutionType: 'AutoCAD Modify Commands',
      sourceRef: { exp: 8, pdfQ: 'A-2', pdfPage: 43, fig: 'Table A-2' },
      viewBox: { minX: 30, minY: 20, width: 640, height: 365 },
      calcLines: ['Modify Commands: MOVE (M), COPY (CO), SCALE (SC), ROTATE (RO), MIRROR (MI)', 'OFFSET (O), ARRAY (AR), EXTEND (EX), TRIM (TR), FILLET (F), CHAMFER (CHA)'],
      metrics: [['Transform', 'M, CO, SC, RO'], ['Symmetry', 'MI, O, AR'], ['Editing', 'EX, TR'], ['Corners', 'F (Arc), CHA'], ['Dashed', 'Before'], ['Solid', 'After']],
      geometryMeta: { family: 'autocad_modify', commandCount: 11 },
      steps: [
        { phase: 'Step 1 • Transform', title: 'MOVE (M), COPY (CO), SCALE (SC) & ROTATE (RO)', instruction: 'Dashed shapes show original geometry; dark solid shapes show transformed result after command execution.', formula: 'M / CO / SC / RO', tip: 'Always pick an exact OSNAP base point.', elements: [
          ...box(45, 45, 140, 130, 'MOVE (M) / COPY (CO)'),
          RC(62, 95, 36, 36, COL.CON, 1.3, 'none', { strokeDasharray: '4,3' }),
          RC(128, 95, 36, 36, COL.VIS, 2.2),
          L(98, 113, 126, 113, COL.CEN, 1.5),
          ...box(200, 45, 140, 130, 'SCALE (SC)'),
          RC(220, 108, 30, 30, COL.CON, 1.3, 'none', { strokeDasharray: '4,3' }),
          RC(220, 78, 60, 60, COL.VIS, 2.2),
          ...box(355, 45, 140, 130, 'ROTATE (RO)'),
          RC(395, 95, 55, 32, COL.CON, 1.3, 'none', { strokeDasharray: '4,3' }),
          PL([[395, 127], [434, 88], [456, 110], [417, 149]], COL.VIS, 2.2, true),
          ...box(510, 45, 140, 130, 'MIRROR (MI)'),
          L(580, 75, 580, 160, COL.CEN, 1.1, '6,3,2,3'),
          PL([[530, 140], [568, 140], [568, 92]], COL.CON, 1.3, true, '4,3'),
          PL([[630, 140], [592, 140], [592, 92]], COL.VIS, 2.2, true)
        ]},
        { phase: 'Step 2 • Offset & Array', title: 'OFFSET (O) & Polar/Rectangular ARRAY (AR)', instruction: 'OFFSET creates parallel curves at exact wall thickness; ARRAY generates evenly spaced polar or grid patterns.', formula: 'O → dist | AR → Polar / Rect', tip: 'Polar array is standard for bolt-hole circles.', elements: [
          ...box(45, 195, 190, 155, 'OFFSET (O)'),
          RC(72, 232, 136, 92, COL.VIS, 2.2),
          RC(88, 248, 104, 60, COL.DIM, 1.8),
          T(140, 338, 'Parallel Offset Wall', { anchor: 'middle', size: 8.5 }),
          ...box(250, 195, 190, 155, 'POLAR ARRAY (AR)'),
          C(345, 275, 42, COL.CON, 0.9, 'none', '4,3', { isConst: true }),
          ...[0, 60, 120, 180, 240, 300].map(a => C(345 + 42 * Math.cos(a * D2R), 275 + 42 * Math.sin(a * D2R), 7, COL.VIS, 2.0)),
          T(345, 338, '6× Polar Pattern', { anchor: 'middle', size: 8.5 })
        ]},
        { phase: 'Step 3 • Trim, Fillet & Chamfer', title: 'TRIM (TR), EXTEND (EX), FILLET (F) & CHAMFER (CHA)', instruction: 'FILLET rounds corners with radius R; CHAMFER bevels corners at distance d1×d2; TRIM/EXTEND cut or lengthen to boundaries.', formula: 'F → R | CHA → d1, d2 | TR / EX', tip: 'FILLET with R=0 creates a sharp 90° corner.', elements: [
          ...box(455, 195, 195, 155, 'FILLET (F) & CHAMFER (CHA)'),
          // Fillet corner (top-left)
          L(475, 290, 475, 250, COL.VIS, 2.2), L(495, 230, 535, 230, COL.VIS, 2.2),
          PL(arcPoly(495, 250, 20, 90, 180, 16), COL.DIM, 2.2, false),
          T(505, 305, 'Fillet R', { anchor: 'middle', fill: COL.DIM, size: 8.5 }),
          // Chamfer corner (right)
          L(575, 230, 610, 230, COL.VIS, 2.2), L(630, 250, 630, 290, COL.VIS, 2.2),
          L(610, 230, 630, 250, COL.ACC, 2.2),
          T(602, 305, 'Chamfer 45°', { anchor: 'middle', fill: COL.ACC, size: 8.5 })
        ]}
      ]
    });
  };

  // CH7-Q3 (Exp 8 A-3): AutoCAD 2D Bracket Drawing (Base 108 x 15 hatched, Lug H=37, Ø48 / Ø24)
  BUILDERS['CH7-Q3'] = () => {
    const tf = makeTransform(200, 315, 3.15);
    // Coordinates in mm: Base (0,0)->(108,15); Cutout x in [12, 48]; Lug center (84, 52) [15+37=52], R24 & R12
    const hatL = [tf.pt(0, 0), tf.pt(12, 0), tf.pt(12, 15), tf.pt(0, 15)];
    const hatR = [tf.pt(48, 0), tf.pt(108, 0), tf.pt(108, 15), tf.pt(48, 15)];
    const outerArc = arcPoly(tf.x(84), tf.y(52), tf.len(24), 0, 180, 36);

    return makeModel({
      solutionType: 'AutoCAD 2D Bracket',
      sourceRef: { exp: 8, pdfQ: 'A-3', pdfPage: 45, fig: 'Fig 8.1' },
      viewBox: { minX: 115, minY: 25, width: 495, height: 350 },
      calcLines: ['Base plate: 108 × 15 mm (hatched ANSI31 on 0–12 mm and 48–108 mm)', 'Vertical lug center at (84, 52) -> Height H = 37 mm above base', 'Outer circle Ø48 (R24, lower half trimmed) & inner bore Ø24 (R12)'],
      metrics: [['Base', '108 × 15 mm'], ['Lug Height', '37 mm'], ['Lug Center', '(84, 52)'], ['Outer Ø', 'Ø48 (R24)'], ['Inner Bore', 'Ø24 (R12)'], ['Hatch', 'ANSI31']],
      geometryMeta: { family: 'autocad_bracket', baseW: 108, baseH: 15, lugH: 37, lugCenter: [84, 52], outerD: 48, innerD: 24 },
      steps: [
        { phase: 'Step 1 • Base Plate', title: 'REC @108,15 & OFFSET Internal Cutout (12 mm, 48 mm)', instruction: 'Draw base plate from (0,0) to (108,15) and mark cutout edges at x = 12 mm and x = 48 mm.', formula: 'REC 0,0 → @108,15', tip: 'Enable Ortho (F8) and OSNAP (F3).', elements: [
          RC(tf.x(0), tf.y(15), tf.len(108), tf.len(15), COL.VIS, 2.3),
          L(tf.x(12), tf.y(0), tf.x(12), tf.y(15), COL.VIS, 2.0),
          L(tf.x(48), tf.y(0), tf.x(48), tf.y(15), COL.VIS, 2.0)
        ]},
        { phase: 'Step 2 • Lug & Circles', title: 'Locate Center (84,52) & Draw Concentric Ø48, Ø24 Circles', instruction: 'Draw vertical centerline 37 mm above base at x = 84; draw outer R24 semicircle (trimmed below y=52), inner Ø24 circle, and tangent side walls.', formula: 'Center = (84, 52) | R24 & R12', tip: 'Use TRIM (TR) to remove lower half of Ø48.', elements: [
          L(tf.x(84), tf.y(10), tf.x(84), tf.y(82), COL.CEN, 1.0, '6,3,2,3', { isConst: true }),
          L(tf.x(54), tf.y(52), tf.x(114), tf.y(52), COL.CEN, 1.0, '6,3,2,3', { isConst: true }),
          PL(outerArc, COL.VIS, 2.4, false),
          C(tf.x(84), tf.y(52), tf.len(12), COL.VIS, 2.2),
          L(tf.x(60), tf.y(52), tf.x(60), tf.y(15), COL.VIS, 2.3),
          L(tf.x(108), tf.y(52), tf.x(108), tf.y(15), COL.VIS, 2.3)
        ]},
        { phase: 'Step 3 • Hatch & Dimensions', title: 'Apply ANSI31 Hatch & Add Linear/Diameter Dimensions', instruction: 'Hatch left (0–12 mm) and right (48–108 mm) base regions with ANSI31; add dimensions 108, 15, 37, Ø48 (R24), and Ø24 (R12).', formula: 'H → ANSI31 | DIMLINEAR & DIMDIAMETER', tip: 'Leave cutout (12–48 mm) unhatched.', elements: [
          HAT(hatL, 45, 5.5, COL.HAT), HAT(hatR, 45, 5.5, COL.HAT),
          DIM(tf.x(0), tf.y(-14), tf.x(108), tf.y(-14), '108 mm'),
          DIM(tf.x(-14), tf.y(0), tf.x(-14), tf.y(15), '15'),
          DIM(tf.x(118), tf.y(15), tf.x(118), tf.y(52), '37'),
          T(tf.x(48), tf.y(72), 'Ø48 (R24)', { anchor: 'end', size: 10 }),
          T(tf.x(48), tf.y(56), 'Ø24 (R12)', { anchor: 'end', size: 10 })
        ]}
      ]
    });
  };

  // CH7-Q4: Source PDF page 2 states 60 x 60 x 60 mm overall. Internal 20 mm features are illustrative because the source screenshot omits the object figure.
  BUILDERS['CH7-Q4'] = () => {
    const tf = makeTransform(385, 200, 2.15);
    const xFV = -78, yFV = 14, yTV = -14, xSV = 18;

    return makeModel({
      solutionType: 'AutoCAD 3-View Block (60×60×60)',
      sourceRef: { document: 'SmartSelect_20261229_171124_Samsung Browser-merged.pdf', page: 2, questionId: 'CH7-Q4', note: 'Overall size 60×60×60 mm is visible; original pictorial figure/internal feature dimensions are not shown.' },
      viewBox: { minX: 115, minY: 15, width: 495, height: 390 },
      calcLines: ['Source dimensions: Length = 60 mm, Width = 60 mm, Height = 60 mm', 'Illustrative internal step/ramp subdivisions = 20 mm only; the supplied PDF screenshot does not include the object figure or internal dimensions.', 'First Angle Projection: FV (top-left), TV (bottom-left), LHSV (top-right) + 45° miter line'],
      metrics: [['L × W × H', '60×60×60'], ['Internal detail', '20 mm (assumed)'], ['Ramp', 'schematic only'], ['Method', '1st Angle'], ['Views', 'FV, TV, LHSV'], ['Commands', 'REC, O, L, XL']],
      geometryMeta: { family: 'autocad_ortho_block', L: 60, W: 60, H: 60, step: 20, hasMiterLine: true, internalDetailsVerified: false },
      steps: [
        { phase: 'Step 1 • Layers & Axes', title: 'Setup Layers & XLINE Axes (XY, X1Y1, −45° Miter)', instruction: 'Create Outline, Projection, and Dimension layers; draw XY, X1Y1, and −45° miter line using XLINE.', formula: 'XL → H, V, A (−45°)', tip: 'First Angle places FV top-left, TV bottom-left, LHSV top-right.', elements: [
          L(tf.x(-104), tf.y(0), tf.x(102), tf.y(0), '#64748b', 1.2),
          L(tf.x(0), tf.y(78), tf.x(0), tf.y(-96), '#64748b', 1.2),
          L(tf.x(0), tf.y(0), tf.x(84), tf.y(-84), COL.CON, 0.9, '3,3', { isConst: true })
        ]},
        { phase: 'Step 2 • Front View', title: 'Draw 60 × 60 mm Front View (internal steps illustrative)', instruction: 'Draw the source-specified 60×60 mm overall front-view envelope. The 20 mm step/ramp subdivision is a provisional sketch because the supplied PDF does not show the original object figure.', formula: 'FV envelope = 60 × 60 mm', tip: 'Do not treat the internal 20 mm feature layout as source-verified; replace it when the original Fig. 8.2 is available.', elements: [
          RC(tf.x(xFV), tf.y(yFV + 60), tf.len(60), tf.len(60), COL.VIS, 2.3),
          L(tf.x(xFV + 40), tf.y(yFV), tf.x(xFV + 40), tf.y(yFV + 60), COL.VIS, 2.0),
          L(tf.x(xFV), tf.y(yFV + 20), tf.x(xFV + 40), tf.y(yFV + 20), COL.VIS, 2.0),
          L(tf.x(xFV + 20), tf.y(yFV), tf.x(xFV + 20), tf.y(yFV + 20), COL.VIS, 2.0),
          L(tf.x(xFV), tf.y(yFV + 60), tf.x(xFV + 20), tf.y(yFV + 20), COL.VIS, 2.2),
          DIM(tf.x(xFV), tf.y(yFV + 70), tf.x(xFV + 60), tf.y(yFV + 70), '60'),
          DIM(tf.x(xFV - 14), tf.y(yFV), tf.x(xFV - 14), tf.y(yFV + 60), '60'),
          T(tf.x(xFV + 30), tf.y(yFV + 64), 'FRONT VIEW (FV)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 3 • Top View', title: 'Project Down to Top View (60 × 60 mm)', instruction: 'Project the source-specified 60×60 mm plan envelope. Internal edges are shown as illustrative 20 mm subdivisions only.', formula: 'TV envelope = 60 × 60 mm', tip: 'The exterior 60×60 envelope is source-specified; internal edges need the original object figure for verification.', elements: [
          RC(tf.x(xFV), tf.y(yTV), tf.len(60), tf.len(60), COL.VIS, 2.3),
          L(tf.x(xFV), tf.y(yTV - 20), tf.x(xFV + 60), tf.y(yTV - 20), COL.VIS, 2.0),
          L(tf.x(xFV + 40), tf.y(yTV - 20), tf.x(xFV + 40), tf.y(yTV - 60), COL.VIS, 2.0),
          L(tf.x(xFV), tf.y(yTV - 40), tf.x(xFV + 20), tf.y(yTV - 40), COL.VIS, 2.0),
          L(tf.x(xFV + 20), tf.y(yTV - 40), tf.x(xFV + 20), tf.y(yTV - 60), COL.VIS, 2.0),
          L(tf.x(xFV + 20), tf.y(yTV - 40), tf.x(xFV + 40), tf.y(yTV - 20), COL.VIS, 2.1),
          DIM(tf.x(xFV - 14), tf.y(yTV), tf.x(xFV - 14), tf.y(yTV - 60), '60'),
          DIM(tf.x(xFV), tf.y(yTV - 72), tf.x(xFV + 20), tf.y(yTV - 72), '20'),
          T(tf.x(xFV + 30), tf.y(yTV - 86), 'TOP VIEW (PLAN)', { anchor: 'middle', size: 10 })
        ]},
        { phase: 'Step 4 • LHSV', title: 'Project via Miter Line to Complete LHSV (60 × 60 mm)', instruction: 'Project from FV and transfer width through the 45° miter line to draw the source-specified 60×60 side-view envelope; internal features remain illustrative.', formula: 'LHSV envelope = 60 × 60 mm', tip: 'Use the original Fig. 8.2 to confirm hidden edges and the internal ramp/step profile.', elements: [
          RC(tf.x(xSV), tf.y(yFV + 60), tf.len(60), tf.len(60), COL.VIS, 2.3),
          L(tf.x(xSV + 20), tf.y(yFV), tf.x(xSV + 20), tf.y(yFV + 40), COL.VIS, 2.0),
          L(tf.x(xSV + 20), tf.y(yFV + 20), tf.x(xSV + 60), tf.y(yFV + 20), COL.VIS, 2.0),
          L(tf.x(xSV + 20), tf.y(yFV + 40), tf.x(xSV + 40), tf.y(yFV + 20), COL.VIS, 2.2),
          DIM(tf.x(xSV), tf.y(yFV + 70), tf.x(xSV + 60), tf.y(yFV + 70), '60'),
          T(tf.x(xSV + 30), tf.y(yFV + 64), 'LEFT HAND SIDE VIEW', { anchor: 'middle', size: 10 })
        ]}
      ]
    });
  };

  // The supplied 29-page question-snapshot PDF shows only the question prompts for these five CH6 object-view assignments;
  // it does not include their pictorial source figures or complete dimension callouts. Keep the library drawings available,
  // but mark their source geometry as unverified so they are not mistaken for a certified exact solution.
  ['CH6-Q1', 'CH6-Q2', 'CH6-Q3', 'CH6-Q4', 'CH6-Q5'].forEach((id) => {
    const originalBuilder = BUILDERS[id];
    if (typeof originalBuilder !== 'function') return;
    BUILDERS[id] = () => {
      const model = originalBuilder();
      model.geometryMeta = Object.assign({}, model.geometryMeta || {}, { sourceGeometryVerified: false });
      model.calcLines = (model.calcLines || []).concat([
        'SOURCE LIMITATION: The shared question PDF shows the assignment prompt but not the original pictorial object figure or all dimensions for this CH6 item.',
        'The bundled geometry is retained as a study reference only; confirm every edge, hole, rib, and dimension from the original GEC figure before exam use.'
      ]);
      model.metrics = (model.metrics || []).concat([['Source geometry', 'Unverified — figure / dimensions missing']]);
      if (model.steps && model.steps.length) {
        model.steps[0].tip = `${model.steps[0].tip || ''} SOURCE CHECK: Original pictorial figure/dimensions are absent from the supplied question PDF; verify before using this as final.`.trim();
      }
      return model;
    };
  });

  // Teacher QA transparency notes (merged from EGD_GTU_STUDENT_SHARE_PACK audit):
  if (typeof BUILDERS['CH5-Q2'] === 'function') {
    const _origCh5Q2 = BUILDERS['CH5-Q2'];
    BUILDERS['CH5-Q2'] = () => {
      const m = _origCh5Q2();
      m.geometryMeta = Object.assign({}, m.geometryMeta || {}, { conventionalAssumption: true });
      m.qualityStatus = 'conventional_assumption_section_plane_perp_vp';
      m.calcLines = (m.calcLines || []).concat([
        'ASSUMPTION: The scan does not specify cutting-plane inclination to VP; model assumes the standard AIP perpendicular to VP.'
      ]);
      return m;
    };
  }
  if (typeof BUILDERS['CH7-Q3'] === 'function') {
    const _origCh7Q3 = BUILDERS['CH7-Q3'];
    BUILDERS['CH7-Q3'] = () => {
      const m = _origCh7Q3();
      m.geometryMeta = Object.assign({}, m.geometryMeta || {}, { internalDetailsVerified: false });
      m.calcLines = (m.calcLines || []).concat([
        'VISUAL REVIEW NOTE: Compare outer plate, lug center, bores, and hatch boundaries against the original printed figure before exam submission.'
      ]);
      return m;
    };
  }

  // Expose globally for Android WebView and CommonJS for Node.js verification
  const api = {
    version: '4.0.4',
    sourcePdf: 'GEC_Rajkot_EGD_Complete_Solutions.pdf',
    builders: BUILDERS,
    getModel: function (qid) {
      const key = String(qid || '').toUpperCase().trim();
      return BUILDERS[key] ? BUILDERS[key]() : null;
    },
    listQuestionIds: function () {
      return Object.keys(BUILDERS);
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.EGD_VERIFIED_DIAGRAMS_V400 = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
