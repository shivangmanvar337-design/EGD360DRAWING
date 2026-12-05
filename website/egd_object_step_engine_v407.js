// ============================================================================
// EGD DRAFTING STUDIO v4.0.7 — OBJECT-BY-OBJECT CUMULATIVE STEP ENGINE
// Decomposes broad stage buckets into genuine object-level engineering steps:
//   1 complete line = 1 step | 1 complete circle = 1 step | 1 complete arc = 1 step
//   1 complete projector/construction line = 1 step | 1 dimension = 1 step | 1 hatch = 1 step
// Preserves 100% exact coordinates, IDs, removedIds, and final-scene identity.
// ============================================================================
(function initEgdObjectStepEngineV407() {
  const GEOM_TYPES = new Set([
    'line', 'circle', 'arc', 'ellipse', 'rect', 'polygon', 'polyline', 'hatch', 'dimension'
  ]);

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
          instruction: `Draw the horizontal XY ground/reference line cleanly across the drawing sheet${ctx}.`
        };
      }
      if (prim.strokeDasharray && String(prim.strokeDasharray).includes('8') && String(prim.strokeDasharray).includes('2')) {
        return {
          opType: 'ADD_CENTRE_OR_CUTTING_LINE',
          title: `Draw centre / cutting-plane line${tag}`,
          instruction: `Draw chain-thin centre or section-plane trace line${tag}${ctx}.`
        };
      }
      if (prim.isConst || prim.strokeDasharray) {
        const kind = isVert ? 'vertical projector' : (isHoriz ? 'horizontal locus / projector' : 'construction line');
        return {
          opType: 'ADD_PROJECTOR',
          title: `Draw ${kind}${tag}`,
          instruction: `Draw thin 2H ${kind}${tag} retaining all prior geometry${ctx}.`
        };
      }
      return {
        opType: 'ADD_LINE',
        title: `Draw straight line${tag}`,
        instruction: `Draw complete straight line segment${tag} in dark HB weight${ctx}.`
      };
    }
    if (prim.type === 'circle') {
      const r = Math.round((+prim.r || 0) * 10) / 10;
      return {
        opType: 'ADD_CIRCLE',
        title: `Draw circle${tag || ` (r = ${r})`}`,
        instruction: `With compass at exact centre (${Math.round(+prim.cx || 0)}, ${Math.round(+prim.cy || 0)}), draw complete circle of radius ${r}${tag}${ctx}.`
      };
    }
    if (prim.type === 'arc') {
      const r = Math.round((+prim.r || 0) * 10) / 10;
      return {
        opType: 'ADD_ARC',
        title: `Draw compass arc${tag || ` (r = ${r})`}`,
        instruction: `Swing complete compass arc of radius ${r} from exact centre (${Math.round(+prim.cx || 0)}, ${Math.round(+prim.cy || 0)})${tag}${ctx}.`
      };
    }
    if (prim.type === 'ellipse') {
      return {
        opType: 'ADD_ELLIPSE',
        title: `Draw ellipse${tag}`,
        instruction: `Construct complete elliptical projection${tag}${ctx}.`
      };
    }
    if (prim.type === 'rect') {
      const w = Math.round((+prim.width || 0) * 10) / 10;
      const h = Math.round((+prim.height || 0) * 10) / 10;
      return {
        opType: 'ADD_RECT',
        title: `Draw rectangle${tag || ` (${w} × ${h})`}`,
        instruction: `Draw complete rectangular boundary (${w} × ${h})${tag}${ctx}.`
      };
    }
    if (prim.type === 'polygon') {
      const n = Array.isArray(prim.points) ? prim.points.length : 0;
      return {
        opType: 'ADD_POLYGON',
        title: `Draw closed polygon${tag || ` (${n} vertices)`}`,
        instruction: `Draw complete closed ${n}-sided outline/view polygon${tag}${ctx}.`
      };
    }
    if (prim.type === 'polyline') {
      return {
        opType: 'ADD_CURVE',
        title: `Draw smooth curve${tag}`,
        instruction: `Plot and join smooth engineering curve through computed points${tag}${ctx}.`
      };
    }
    if (prim.type === 'hatch') {
      return {
        opType: 'ADD_HATCH',
        title: `Apply 45° section hatching${tag}`,
        instruction: `Draw 45° uniformly spaced section hatching clipped strictly inside the closed cut boundary${tag}${ctx}.`
      };
    }
    if (prim.type === 'dimension') {
      const dt = String(prim.text || '').trim();
      return {
        opType: 'ADD_DIMENSION',
        title: `Add dimension: ${dt || 'reading'}`,
        instruction: `Draw extension lines, dimension line with 3:1 arrowheads, and dimension reading "${dt}"${ctx}.`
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
    if (model._objectStepsExpandedV407) return model;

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

      // If a stage has only annotations/points (rare), keep it as one step
      if (geoms.length === 0) {
        if (annotations.length > 0 || removedIds.length > 0) {
          stepCounter++;
          newSteps.push({
            stepNumber: stepCounter,
            sourceStage: sIdx + 1,
            phase: srcStep.phase || `Stage ${sIdx + 1}`,
            operationType: removedIds.length ? 'REMOVE_TEMPORARY' : 'ADD_ANNOTATIONS',
            title: srcStep.title || `Add annotations (Stage ${sIdx + 1})`,
            instruction: srcStep.instruction || `Add labels and reference points for Stage ${sIdx + 1}.`,
            formula: srcStep.formula || '',
            tip: srcStep.tip || '',
            removedIds: removedIds.length ? removedIds : undefined,
            elements: annotations.map((a, k) => Object.assign({}, a.el, {
              id: a.el.id || `${qid}-st${stepCounter}-ann${k}`
            }))
          });
        }
        continue;
      }

      // Attach each point/text annotation to its nearest geometric object in the same stage
      for (const ann of annotations) {
        const pt = getElAnchor(ann.el);
        let bestIdx = 0, bestD = Infinity;
        for (let gIdx = 0; gIdx < geoms.length; gIdx++) {
          const d = distToGeom(pt, geoms[gIdx].el);
          if (d < bestD) { bestD = d; bestIdx = gIdx; }
        }
        geoms[bestIdx].attached.push(ann);
      }

      // Emit ONE step per complete geometric object (retaining exact original render order within step)
      for (let gIdx = 0; gIdx < geoms.length; gIdx++) {
        stepCounter++;
        const g = geoms[gIdx];
        const attachedTexts = g.attached.filter(a => a.el.type === 'text').map(a => a.el);
        const desc = describeOperation(g.el, attachedTexts, srcStep.title || '', srcStep.phase || '');

        const stepElems = [
          Object.assign({}, g.el, { id: g.el.id || `${qid}-st${stepCounter}-g0` }),
          ...g.attached.map((a, k) => Object.assign({}, a.el, {
            id: a.el.id || `${qid}-st${stepCounter}-a${k}`
          }))
        ];

        const stepObj = {
          stepNumber: stepCounter,
          sourceStage: sIdx + 1,
          phase: srcStep.phase || `Stage ${sIdx + 1}`,
          operationType: (gIdx === 0 && removedIds.length) ? `${desc.opType}+REMOVE_CUT_PORTION` : desc.opType,
          title: desc.title,
          instruction: desc.instruction,
          formula: srcStep.formula || '',
          tip: srcStep.tip || '',
          elements: stepElems
        };
        if (gIdx === 0 && removedIds.length) {
          stepObj.removedIds = removedIds;
        }
        newSteps.push(stepObj);
      }
    }

    // Build 4-5 clean milestone chips spanning Step 1 .. Final Step N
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
      _objectStepsExpandedV407: true
    });
  }

  window.EGD_OBJECT_STEP_ENGINE_V407 = {
    version: '4.0.7',
    decomposeToObjectSteps
  };
})();
