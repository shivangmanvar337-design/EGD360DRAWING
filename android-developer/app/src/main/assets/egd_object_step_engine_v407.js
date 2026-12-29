// ============================================================================
// EGD DRAFTING STUDIO v4.0.11 — LINE-BY-LINE OBJECT CUMULATIVE STEP ENGINE
// Decomposes every question into genuine line-by-line engineering steps:
//   1 complete line = 1 step | 1 complete circle = 1 step | 1 complete arc = 1 step
//   1 complete projector/construction line = 1 step | 1 dimension = 1 step | 1 hatch = 1 step
// Computes exact mathematical lineSpec (lineNumber, 5-stage EGD sequence,
// startPoint, endPoint, length, angleDirection, instrumentEn/Gu) directly from
// real SVG coordinates — zero invented measurements.
// ============================================================================
(function initEgdObjectStepEngineV407() {
  const GEOM_TYPES = new Set([
    'line', 'circle', 'arc', 'ellipse', 'rect', 'polygon', 'polyline', 'hatch', 'dimension'
  ]);

  function r1(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 10) / 10;
  }

  function fmtPt(x, y) {
    return `(${r1(x)}, ${r1(y)})`;
  }

  function getElAnchor(e) {
    if (!e) return [0, 0];
    if (e.type === 'line' || e.type === 'dimension') return [(+e.x1 + +e.x2) / 2, (+e.y1 + +e.y2) / 2];
    if (e.type === 'circle' || e.type === 'ellipse' || e.type === 'arc') return [+e.cx || 0, +e.cy || 0];
    if (e.type === 'rect') return [(+e.x || 0) + (+e.width || 0) / 2, (+e.y || 0) + (+e.height || 0) / 2];
    if ((e.type === 'polygon' || e.type === 'polyline' || e.type === 'hatch') && Array.isArray(e.points) && e.points.length) {
      let sx = 0, sy = 0;
      for (const p of e.points) { sx += +p[0] || 0; sy += +p[1] || 0; }
      return [sx / e.points.length, sy / e.points.length];
    }
    return [+e.x || 0, +e.y || 0];
  }

  function distToGeom(pt, g) {
    const [px, py] = pt;
    if (g.type === 'line' || g.type === 'dimension') {
      const x1 = +g.x1, y1 = +g.y1, x2 = +g.x2, y2 = +g.y2;
      const dx = x2 - x1, dy = y2 - y1;
      const l2 = dx * dx + dy * dy;
      if (l2 < 1e-6) return Math.hypot(px - x1, py - y1);
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    }
    if (g.type === 'circle' || g.type === 'arc') {
      const d = Math.hypot(px - (+g.cx || 0), py - (+g.cy || 0));
      return Math.min(d, Math.abs(d - (+g.r || 0)));
    }
    if ((g.type === 'polygon' || g.type === 'polyline' || g.type === 'hatch') && Array.isArray(g.points) && g.points.length) {
      let best = Infinity;
      for (const p of g.points) {
        const d = Math.hypot(px - (+p[0] || 0), py - (+p[1] || 0));
        if (d < best) best = d;
      }
      return best;
    }
    const [gx, gy] = getElAnchor(g);
    return Math.hypot(px - gx, py - gy);
  }

  function computeAngleInfo(x1, y1, x2, y2) {
    const dx = (+x2 || 0) - (+x1 || 0);
    const dy = (+y2 || 0) - (+y1 || 0);
    // Standard EGD math angle: 0° = Right (+X), 90° = Up (-Y in SVG), 180° = Left, 270° = Down
    let deg = Math.atan2(-dy, dx) * (180 / Math.PI);
    if (deg < 0) deg += 360;
    const dRound = r1(deg);
    if (Math.abs(dy) < 1.0) {
      return dx >= 0
        ? { deg: 0, en: '0° (Horizontal Right →)', gu: '0° (આડી જમણી તરફ →)', isAxis: true }
        : { deg: 180, en: '180° (Horizontal Left ←)', gu: '180° (આડી ડાબી તરફ ←)', isAxis: true };
    }
    if (Math.abs(dx) < 1.0) {
      return dy < 0
        ? { deg: 90, en: '90° (Vertical Up ↑)', gu: '90° (ઊભી ઉપર તરફ ↑)', isAxis: true }
        : { deg: 270, en: '270° (Vertical Down ↓)', gu: '270° (ઊભી નીચે તરફ ↓)', isAxis: true };
    }
    const dirEn = (dx > 0 && dy < 0) ? 'Up-Right ↗' : (dx < 0 && dy < 0) ? 'Up-Left ↖' : (dx < 0 && dy > 0) ? 'Down-Left ↙' : 'Down-Right ↘';
    const dirGu = (dx > 0 && dy < 0) ? 'ઉપર-જમણે ↗' : (dx < 0 && dy < 0) ? 'ઉપર-ડાબે ↖' : (dx < 0 && dy > 0) ? 'નીચે-ડાબે ↙' : 'નીચે-જમણે ↘';
    return { deg: dRound, en: `${dRound}° (Inclined ${dirEn})`, gu: `${dRound}° (ત્રાંસી ${dirGu})`, isAxis: false };
  }

  function classifyEgdSequence(opType, stepNumber) {
    if (opType === 'ADD_DATUM_LINE' || stepNumber === 1) {
      return { num: 1, en: 'Step 1 – Initial Setup', gu: 'તબક્કો 1 – પ્રારંભિક સેટઅપ' };
    }
    if (opType === 'ADD_PROJECTOR' || opType === 'ADD_CENTRE_OR_CUTTING_LINE') {
      return { num: 2, en: 'Step 2 – Construction Lines', gu: 'તબક્કો 2 – કન્સ્ટ્રક્શન લાઈન્સ' };
    }
    if (opType === 'ADD_CIRCLE' || opType === 'ADD_ARC' || opType === 'ADD_ELLIPSE' || opType === 'ADD_CURVE') {
      return { num: 3, en: 'Step 3 – Main Geometry', gu: 'તબક્કો 3 – મુખ્ય ભૂમિતિ' };
    }
    if (opType === 'ADD_DIMENSION' || opType === 'ADD_ANNOTATIONS') {
      return { num: 5, en: 'Step 5 – Final Completion', gu: 'તબક્કો 5 – અંતિમ પૂર્ણતા' };
    }
    return { num: 4, en: 'Step 4 – Final Outlines', gu: 'તબક્કો 4 – અંતિમ ડાર્ક આઉટલાઈન' };
  }

  function buildLineSpec(prim, attachedTexts, stepNumber, opType) {
    const seq = classifyEgdSequence(opType, stepNumber);
    const labels = attachedTexts.map(t => String(t.text || '').trim()).filter(Boolean);
    const lblHint = labels.length ? ` [${labels.slice(0, 2).join(', ')}]` : '';

    if (!prim) {
      return {
        lineNumber: stepNumber,
        sequenceNum: seq.num,
        sequenceEn: seq.en,
        sequenceGu: seq.gu,
        startPoint: 'Reference sheet position',
        endPoint: 'Label / point placement',
        startCoord: null,
        endCoord: null,
        length: 'Annotation',
        angleEn: 'Aligned with view',
        angleGu: 'વ્યૂ મુજબ ગોઠવણી',
        instrumentEn: 'Scale + H Pencil',
        instrumentGu: 'સ્કેલ + H પેન્સિલ'
      };
    }

    if (prim.type === 'line' || prim.type === 'dimension') {
      const x1 = +prim.x1 || 0, y1 = +prim.y1 || 0, x2 = +prim.x2 || 0, y2 = +prim.y2 || 0;
      const len = r1(Math.hypot(x2 - x1, y2 - y1));
      const ang = computeAngleInfo(x1, y1, x2, y2);
      const isDim = prim.type === 'dimension';
      const dimText = isDim && prim.text ? String(prim.text).trim() : '';
      const instrEn = isDim
        ? 'Scale + 2H Pencil (3:1 Arrowheads)'
        : (ang.isAxis ? 'Roller Scale / T-Square + Set Square' : 'Protractor + Scale');
      const instrGu = isDim
        ? 'સ્કેલ + 2H પેન્સિલ (3:1 એરોહેડ)'
        : (ang.isAxis ? 'રોલર સ્કેલ / T-સ્ક્વેર + સેટ-સ્ક્વેર' : 'પ્રોટ્રેક્ટર (કોણમાપક) + સ્કેલ');
      const dxVal = r1(x2 - x1), dyVal = r1(-(y2 - y1));
      return {
        lineNumber: stepNumber,
        sequenceNum: seq.num,
        sequenceEn: seq.en,
        sequenceGu: seq.gu,
        startPoint: `${fmtPt(x1, y1)}${lblHint}`,
        endPoint: fmtPt(x2, y2),
        startCoord: { x: x1, y: y1 },
        endCoord: { x: x2, y: y2 },
        length: dimText ? `${dimText} (span ${len} u)` : `${len} units`,
        hvDelta: `ΔH = ${dxVal}, ΔV = ${dyVal}`,
        pointLabels: labels.length ? labels.slice(0, 4).join(', ') : '—',
        angleEn: ang.en,
        angleGu: ang.gu,
        instrumentEn: instrEn,
        instrumentGu: instrGu,
        geoVerifyEn: `Verified exact length ${len} units at ${ang.deg}° (ΔH=${dxVal}, ΔV=${dyVal}).`,
        geoVerifyGu: `ચોક્કસ લંબાઈ ${len} એકમ અને ખૂણો ${ang.deg}° (ΔH=${dxVal}, ΔV=${dyVal}) ચકાસાયેલ છે.`
      };
    }

    if (prim.type === 'circle') {
      const cx = +prim.cx || 0, cy = +prim.cy || 0, r = r1(prim.r);
      return {
        lineNumber: stepNumber,
        sequenceNum: seq.num,
        sequenceEn: seq.en,
        sequenceGu: seq.gu,
        startPoint: `Centre ${fmtPt(cx, cy)}${lblHint}`,
        endPoint: `Closed 360° circle (r = ${r})`,
        startCoord: { x: cx, y: cy },
        endCoord: { x: cx + (+prim.r || 0), y: cy },
        length: `Radius r = ${r} (Dia = ${r1(r * 2)})`,
        angleEn: '360° Full Circle',
        angleGu: '360° સંપૂર્ણ વર્તુળ',
        instrumentEn: 'Compass + H Pencil',
        instrumentGu: 'પરિકર (Compass) + H પેન્સિલ'
      };
    }

    if (prim.type === 'arc') {
      const cx = +prim.cx || 0, cy = +prim.cy || 0, r = +prim.r || 0;
      const a1 = +prim.startAngle || 0, a2 = +prim.endAngle || 90;
      const rad1 = a1 * Math.PI / 180, rad2 = a2 * Math.PI / 180;
      const sx = cx + r * Math.cos(rad1), sy = cy + r * Math.sin(rad1);
      const ex = cx + r * Math.cos(rad2), ey = cy + r * Math.sin(rad2);
      const sweep = r1(Math.abs(a2 - a1));
      return {
        lineNumber: stepNumber,
        sequenceNum: seq.num,
        sequenceEn: seq.en,
        sequenceGu: seq.gu,
        startPoint: `Start ${fmtPt(sx, sy)} | Centre ${fmtPt(cx, cy)}`,
        endPoint: `End ${fmtPt(ex, ey)}`,
        startCoord: { x: sx, y: sy },
        endCoord: { x: ex, y: ey },
        length: `Radius r = ${r1(r)} (Sweep ${sweep}°)`,
        angleEn: `Arc ${r1(a1)}° → ${r1(a2)}°`,
        angleGu: `ચાપ ${r1(a1)}° → ${r1(a2)}°`,
        instrumentEn: 'Compass (2H Arc)',
        instrumentGu: 'પરિકર (2H ચાપ)'
      };
    }

    if (prim.type === 'ellipse') {
      const cx = +prim.cx || 0, cy = +prim.cy || 0;
      const rx = r1(prim.rx || prim.r), ry = r1(prim.ry || prim.r);
      const rot = r1(prim.rotation || 0);
      return {
        lineNumber: stepNumber,
        sequenceNum: seq.num,
        sequenceEn: seq.en,
        sequenceGu: seq.gu,
        startPoint: `Centre ${fmtPt(cx, cy)}${lblHint}`,
        endPoint: `Closed ellipse (rx=${rx}, ry=${ry})`,
        startCoord: { x: cx, y: cy },
        endCoord: { x: cx + (+prim.rx || +prim.r || 0), y: cy },
        length: `Major/Minor: rx = ${rx}, ry = ${ry}`,
        angleEn: rot ? `360° Ellipse (Tilt ${rot}°)` : '360° Ellipse',
        angleGu: rot ? `360° ઉપવલય (ઢાળ ${rot}°)` : '360° ઉપવલય',
        instrumentEn: 'French Curve / Compass',
        instrumentGu: 'ફ્રેન્ચ કર્વ / પરિકર'
      };
    }

    if (prim.type === 'rect') {
      const x = +prim.x || 0, y = +prim.y || 0, w = +prim.width || 0, h = +prim.height || 0;
      return {
        lineNumber: stepNumber,
        sequenceNum: seq.num,
        sequenceEn: seq.en,
        sequenceGu: seq.gu,
        startPoint: `Top-Left ${fmtPt(x, y)}${lblHint}`,
        endPoint: `Bottom-Right ${fmtPt(x + w, y + h)}`,
        startCoord: { x, y },
        endCoord: { x: x + w, y: y + h },
        length: `Width ${r1(w)} × Height ${r1(h)}`,
        angleEn: '0° / 90° Orthogonal Box',
        angleGu: '0° / 90° લંબચોરસ',
        instrumentEn: 'Roller Scale + Set Square + H Pencil',
        instrumentGu: 'રોલર સ્કેલ + સેટ-સ્ક્વેર + H પેન્સિલ'
      };
    }

    if ((prim.type === 'polygon' || prim.type === 'polyline' || prim.type === 'hatch') && Array.isArray(prim.points) && prim.points.length) {
      const pts = prim.points;
      const p0 = pts[0], pn = pts[pts.length - 1];
      let perim = 0;
      for (let i = 1; i < pts.length; i++) {
        perim += Math.hypot((+pts[i][0] || 0) - (+pts[i - 1][0] || 0), (+pts[i][1] || 0) - (+pts[i - 1][1] || 0));
      }
      if (prim.type === 'polygon' && pts.length > 2) {
        perim += Math.hypot((+p0[0] || 0) - (+pn[0] || 0), (+p0[1] || 0) - (+pn[1] || 0));
      }
      const isHatch = prim.type === 'hatch';
      const isPoly = prim.type === 'polygon';
      return {
        lineNumber: stepNumber,
        sequenceNum: seq.num,
        sequenceEn: seq.en,
        sequenceGu: seq.gu,
        startPoint: `P1 ${fmtPt(p0[0], p0[1])}${lblHint}`,
        endPoint: isPoly || isHatch ? `Closes to P1 ${fmtPt(p0[0], p0[1])} (${pts.length} vertices)` : `End ${fmtPt(pn[0], pn[1])} (${pts.length} pts)`,
        startCoord: { x: +p0[0] || 0, y: +p0[1] || 0 },
        endCoord: { x: +pn[0] || 0, y: +pn[1] || 0 },
        length: isHatch ? `45° Hatch Region (${pts.length} vertices)` : `Total path = ${r1(perim)} units (${pts.length} pts)`,
        angleEn: isHatch ? '45° Parallel Section Lines' : (isPoly ? 'Closed Multi-Segment Outline' : 'Smooth Point-to-Point Curve'),
        angleGu: isHatch ? '45° સમાંતર સેક્શન લાઈન્સ' : (isPoly ? 'બંધ બહુકોણ આઉટલાઈન' : 'સ્મૂધ વક્ર રેખા'),
        instrumentEn: isHatch ? '45° Set Square + 2H Pencil' : (isPoly ? 'Scale + H Pencil' : 'French Curve + H Pencil'),
        instrumentGu: isHatch ? '45° સેટ-સ્ક્વેર + 2H પેન્સિલ' : (isPoly ? 'સ્કેલ + H પેન્સિલ' : 'ફ્રેન્ચ કર્વ + H પેન્સિલ')
      };
    }

    return {
      lineNumber: stepNumber,
      sequenceNum: seq.num,
      sequenceEn: seq.en,
      sequenceGu: seq.gu,
      startPoint: `Sheet origin${lblHint}`,
      endPoint: 'Target feature',
      startCoord: null,
      endCoord: null,
      length: 'As drawn',
      angleEn: 'Per view orientation',
      angleGu: 'વ્યૂ મુજબ દિશા',
      instrumentEn: 'Scale + H Pencil',
      instrumentGu: 'સ્કેલ + H પેન્સિલ'
    };
  }

  function describeOperation(prim, attachedTexts, stageTitle, stagePhase) {
    const labelStr = attachedTexts.map(t => String(t.text || '').trim()).filter(Boolean).slice(0, 2).join(', ');
    const tag = labelStr ? ` (${labelStr})` : '';
    const ctx = stageTitle ? ` — ${stageTitle}` : '';

    if (prim.type === 'line') {
      const len = Math.hypot((+prim.x2 || 0) - (+prim.x1 || 0), (+prim.y2 || 0) - (+prim.y1 || 0));
      const isHoriz = Math.abs((+prim.y2 || 0) - (+prim.y1 || 0)) < 1.5;
      const isVert = Math.abs((+prim.x2 || 0) - (+prim.x1 || 0)) < 1.5;
      if (isHoriz && (labelStr.includes('X') || labelStr.includes('Y')) && len > 180) {
        return {
          opType: 'ADD_DATUM_LINE',
          title: `Draw XY reference line${tag}`,
          instruction: `Start at ${fmtPt(prim.x1, prim.y1)} and draw the horizontal XY reference line to ${fmtPt(prim.x2, prim.y2)} cleanly across the sheet${ctx}.`
        };
      }
      if (prim.strokeDasharray && String(prim.strokeDasharray).includes('8') && String(prim.strokeDasharray).includes('2')) {
        return {
          opType: 'ADD_CENTRE_OR_CUTTING_LINE',
          title: `Draw centre / cutting-plane line${tag}`,
          instruction: `From ${fmtPt(prim.x1, prim.y1)} to ${fmtPt(prim.x2, prim.y2)}, draw chain-thin centre or section-plane trace line${tag}${ctx}.`
        };
      }
      if (prim.isConst || prim.strokeDasharray) {
        const kind = isVert ? 'vertical projector' : (isHoriz ? 'horizontal locus / projector' : 'construction line');
        return {
          opType: 'ADD_PROJECTOR',
          title: `Draw ${kind}${tag}`,
          instruction: `Start at ${fmtPt(prim.x1, prim.y1)} and draw thin 2H ${kind} to ${fmtPt(prim.x2, prim.y2)}${tag}${ctx}.`
        };
      }
      return {
        opType: 'ADD_LINE',
        title: `Draw straight line${tag}`,
        instruction: `Connect ${fmtPt(prim.x1, prim.y1)} to ${fmtPt(prim.x2, prim.y2)} in a single dark H/HB stroke${tag}${ctx}.`
      };
    }
    if (prim.type === 'circle') {
      const r = r1(prim.r);
      return {
        opType: 'ADD_CIRCLE',
        title: `Draw circle${tag || ` (r = ${r})`}`,
        instruction: `Place compass needle at exact centre ${fmtPt(prim.cx, prim.cy)}, set radius ${r}, and draw a complete 360° circle${tag}${ctx}.`
      };
    }
    if (prim.type === 'arc') {
      const r = r1(prim.r);
      return {
        opType: 'ADD_ARC',
        title: `Draw compass arc${tag || ` (r = ${r})`}`,
        instruction: `Place compass at centre ${fmtPt(prim.cx, prim.cy)} with radius ${r} and swing the arc cleanly${tag}${ctx}.`
      };
    }
    if (prim.type === 'ellipse') {
      return {
        opType: 'ADD_ELLIPSE',
        title: `Draw ellipse${tag}`,
        instruction: `About centre ${fmtPt(prim.cx, prim.cy)}, construct the smooth elliptical projection${tag}${ctx}.`
      };
    }
    if (prim.type === 'rect') {
      const w = r1(prim.width);
      const h = r1(prim.height);
      return {
        opType: 'ADD_RECT',
        title: `Draw rectangle${tag || ` (${w} × ${h})`}`,
        instruction: `Starting at ${fmtPt(prim.x, prim.y)}, draw the ${w} × ${h} rectangular outline${tag}${ctx}.`
      };
    }
    if (prim.type === 'polygon') {
      const n = Array.isArray(prim.points) ? prim.points.length : 0;
      return {
        opType: 'ADD_POLYGON',
        title: `Draw closed polygon${tag || ` (${n} vertices)`}`,
        instruction: `Connect all ${n} vertices in sequence to close the dark visible outline${tag}${ctx}.`
      };
    }
    if (prim.type === 'polyline') {
      return {
        opType: 'ADD_CURVE',
        title: `Draw smooth curve${tag}`,
        instruction: `Join the plotted points smoothly using a French curve${tag}${ctx}.`
      };
    }
    if (prim.type === 'hatch') {
      return {
        opType: 'ADD_HATCH',
        title: `Apply 45° section hatching${tag}`,
        instruction: `Using a 45° set square and 2H pencil, draw uniformly spaced section hatching strictly inside the cut boundary${tag}${ctx}.`
      };
    }
    if (prim.type === 'dimension') {
      const dt = String(prim.text || '').trim();
      return {
        opType: 'ADD_DIMENSION',
        title: `Add dimension: ${dt || 'reading'}`,
        instruction: `Draw thin extension lines, dimension line with 3:1 closed arrowheads, and write "${dt}" cleanly above the line${ctx}.`
      };
    }
    return {
      opType: 'ADD_OBJECT',
      title: `Draw ${prim.type}${tag}`,
      instruction: `Add ${prim.type} element${tag}${ctx}.`
    };
  }

  function decomposeToObjectSteps(model, qid) {
    if (!model || !Array.isArray(model.steps) || !model.steps.length) return model;
    if (model._objectStepsExpandedV407 && model._lineByLineSpecV411) return model;

    const newSteps = [];
    let stepCounter = 0;

    for (let sIdx = 0; sIdx < model.steps.length; sIdx++) {
      const srcStep = model.steps[sIdx] || {};
      const elems = Array.isArray(srcStep.elements) ? srcStep.elements : [];
      const removedIds = Array.isArray(srcStep.removedIds) ? srcStep.removedIds.slice() : [];

      const geoms = [];
      const annotations = [];
      for (let j = 0; j < elems.length; j++) {
        const el = elems[j];
        if (!el || !el.type) continue;
        if (GEOM_TYPES.has(el.type)) {
          geoms.push({ el, origIdx: j, attached: [] });
        } else {
          annotations.push({ el, origIdx: j });
        }
      }

      if (geoms.length === 0) {
        if (annotations.length > 0 || removedIds.length > 0) {
          stepCounter++;
          const opType = removedIds.length ? 'REMOVE_TEMPORARY' : 'ADD_ANNOTATIONS';
          const annTexts = annotations.filter(a => a.el.type === 'text').map(a => a.el);
          newSteps.push({
            stepNumber: stepCounter,
            sourceStage: sIdx + 1,
            phase: srcStep.phase || `Stage ${sIdx + 1}`,
            operationType: opType,
            title: srcStep.title || `Add annotations (Stage ${sIdx + 1})`,
            instruction: srcStep.instruction || `Add labels and reference points for Stage ${sIdx + 1}.`,
            formula: srcStep.formula || '',
            tip: srcStep.tip || '',
            lineSpec: buildLineSpec(null, annTexts, stepCounter, opType),
            removedIds: removedIds.length ? removedIds : undefined,
            elements: annotations.map((a, k) => Object.assign({}, a.el, {
              id: a.el.id || `${qid}-st${stepCounter}-ann${k}`
            }))
          });
        }
        continue;
      }

      for (const ann of annotations) {
        const pt = getElAnchor(ann.el);
        let bestIdx = 0, bestD = Infinity;
        for (let gIdx = 0; gIdx < geoms.length; gIdx++) {
          const d = distToGeom(pt, geoms[gIdx].el);
          if (d < bestD) { bestD = d; bestIdx = gIdx; }
        }
        geoms[bestIdx].attached.push(ann);
      }

      for (let gIdx = 0; gIdx < geoms.length; gIdx++) {
        stepCounter++;
        const g = geoms[gIdx];
        const attachedTexts = g.attached.filter(a => a.el.type === 'text').map(a => a.el);
        const desc = describeOperation(g.el, attachedTexts, srcStep.title || '', srcStep.phase || '');
        const lineSpec = buildLineSpec(g.el, attachedTexts, stepCounter, desc.opType);

        const stepElems = [
          Object.assign({}, g.el, { id: g.el.id || `${qid}-st${stepCounter}-g0` }),
          ...g.attached.map((a, k) => Object.assign({}, a.el, {
            id: a.el.id || `${qid}-st${stepCounter}-a${k}`
          }))
        ];

        const stepObj = {
          stepNumber: stepCounter,
          sourceStage: sIdx + 1,
          phase: srcStep.phase || lineSpec.sequenceEn,
          operationType: (gIdx === 0 && removedIds.length) ? `${desc.opType}+REMOVE_CUT_PORTION` : desc.opType,
          title: desc.title,
          instruction: desc.instruction,
          formula: srcStep.formula || '',
          tip: srcStep.tip || '',
          lineSpec,
          elements: stepElems
        };
        if (gIdx === 0 && removedIds.length) {
          stepObj.removedIds = removedIds;
        }
        newSteps.push(stepObj);
      }
    }

    const N = newSteps.length;
    const milestones = [];
    if (N <= 5) {
      for (let i = 1; i <= N; i++) milestones.push({ step: i, label: i === N ? `${N} Final` : `Step ${i}` });
    } else {
      const m1 = 1;
      const m2 = Math.max(2, Math.round(N * 0.25));
      const m3 = Math.max(m2 + 1, Math.round(N * 0.5));
      const m4 = Math.max(m3 + 1, Math.round(N * 0.75));
      milestones.push(
        { step: m1, label: '01 Start' },
        { step: m2, label: `${m2} Base` },
        { step: m3, label: `${m3} Mid` },
        { step: m4, label: `${m4} Detail` },
        { step: N, label: `${N} Final` }
      );
    }

    return Object.assign({}, model, {
      steps: newSteps,
      milestones,
      _objectStepsExpandedV407: true,
      _lineByLineSpecV411: true
    });
  }

  window.EGD_OBJECT_STEP_ENGINE_V407 = {
    version: '4.0.12',
    decomposeToObjectSteps
  };
})();
