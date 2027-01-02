/* EGD Drafting Studio — Exact Parametric Question Router v5.2.0
 * Fail-closed routing + atomic cumulative drafting steps across all 123 verified
 * generators (45 core Study Hub + 72 GTU PYQ sheets + 6 Basic Concepts / SH1).
 * Load AFTER egd_verified_diagrams_v400.js, egd_pyq_diagrams_v414.js,
 * egd_basic_concepts_diagrams_v405.js, egd_interactive_sheet_v408.js,
 * and egd_gtu_interactive_engine_v428.js.
 */
(function installEGDParametricStepRouter(root) {
  'use strict';
  if (!root || (root.EGD_PARAMETRIC_STEP_ROUTER_V500 && root.EGD_PARAMETRIC_STEP_ROUTER_V500.version === '5.2.0')) return;

  const VERSION = '5.2.0';
  const VISUAL = new Set(['line', 'circle', 'rect', 'polygon', 'polyline', 'path', 'arc', 'ellipse', 'dimension', 'hatch', 'point', 'text']);
  const clean = (v) => String(v == null ? '' : v).trim();
  const keyOf = (v) => clean(v).toUpperCase().replace(/\s+/g, '');
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const r2 = (n) => (Number.isFinite(Number(n)) ? Number(Number(n).toFixed(2)) : null);
  const registry = new Map();

  function addRegistry(api, source) {
    if (!api) return;
    if (api.builders && typeof api.builders === 'object') {
      Object.keys(api.builders).forEach((id) => {
        const key = keyOf(id);
        if (!key || registry.has(key)) return;
        const fn = api.builders[id];
        if (typeof fn === 'function') {
          registry.set(key, { id, source, build: fn });
        }
      });
    }
    if (typeof api.listQuestionIds === 'function' && typeof api.getModel === 'function') {
      api.listQuestionIds().forEach((id) => {
        const key = keyOf(id);
        if (!key || registry.has(key)) return;
        registry.set(key, { id, source, build: () => api.getModel(id) });
      });
    }
  }

  // Register all 123 exact generators (v400 45 core + PYQ 72 sheets + BC 6 models)
  addRegistry(root.EGD_VERIFIED_DIAGRAMS_V400, 'verified-diagrams');
  addRegistry(root.EGD_PYQ_DIAGRAMS_V414, 'pyq-diagrams');
  addRegistry(root.EGD_BASIC_CONCEPTS_V405, 'basic-concepts');

  // Strict alias resolver for GTU_PYQ_BANK_2018_2026 IDs (e.g., PYQ-CH4-Q002 -> SHEET_CH4_Q002)
  function resolveExactAlias(rawKey) {
    if (!rawKey) return '';
    if (registry.has(rawKey)) return rawKey;
    const bank = root.GTU_PYQ_BANK_2018_2026;
    if (Array.isArray(bank)) {
      const hit = bank.find((p) => p && (keyOf(p.id) === rawKey || keyOf(p.sheetId) === rawKey || keyOf(p.ans && p.ans.cadId) === rawKey));
      if (hit) {
        if (hit.requiresDrawing === false) return '';
        const sid = keyOf(hit.sheetId || (hit.ans && hit.ans.cadId) || '');
        if (sid && registry.has(sid)) return sid;
      }
    }
    return '';
  }

  function hasValidCustomSteps(record) {
    if (!record || typeof record !== 'object') return false;
    if (record.customStudioModel && Array.isArray(record.customStudioModel.steps) && record.customStudioModel.steps.length > 0) return true;
    if (Array.isArray(record.interactiveSteps) && record.interactiveSteps.length > 0 && record.interactiveSteps.every((s) => s && typeof s === 'object')) return true;
    return false;
  }

  function splitPointList(el) {
    const pts = Array.isArray(el.points) ? el.points : [];
    if (pts.length < 2) return [el];
    const out = [];
    for (let i = 1; i < pts.length; i++) {
      out.push(Object.assign({}, el, {
        type: 'line',
        x1: pts[i - 1][0], y1: pts[i - 1][1],
        x2: pts[i][0], y2: pts[i][1],
        points: undefined, id: undefined
      }));
    }
    if (el.type === 'polygon' && pts.length > 2) {
      out.push(Object.assign({}, el, {
        type: 'line',
        x1: pts[pts.length - 1][0], y1: pts[pts.length - 1][1],
        x2: pts[0][0], y2: pts[0][1],
        points: undefined, id: undefined
      }));
    }
    return out;
  }

  function splitPath(el) {
    // Split simple M/L/Z polylines into individual drafting strokes. Curves
    // (C/Q/S/A) remain intact so compass/Bezier geometry is never altered.
    const d = clean(el.d);
    if (!d || /[CQSA]/i.test(d)) return [el];
    const tokens = d.match(/[MLZmlz]|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/ig) || [];
    const pts = [];
    let i = 0;
    let cmd = '';
    while (i < tokens.length) {
      if (/^[MLZ]$/i.test(tokens[i])) {
        cmd = tokens[i++].toUpperCase();
        if (cmd === 'Z') break;
      } else if (i + 1 < tokens.length) {
        const x = Number(tokens[i++]);
        const y = Number(tokens[i++]);
        if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
      } else {
        break;
      }
      if (cmd === 'M') cmd = 'L';
    }
    if (pts.length < 2) return [el];
    const out = [];
    for (let n = 1; n < pts.length; n++) {
      out.push(Object.assign({}, el, {
        type: 'line',
        x1: pts[n - 1][0], y1: pts[n - 1][1],
        x2: pts[n][0], y2: pts[n][1],
        d: undefined, id: undefined
      }));
    }
    if (/z/i.test(d) && pts.length > 2) {
      out.push(Object.assign({}, el, {
        type: 'line',
        x1: pts[pts.length - 1][0], y1: pts[pts.length - 1][1],
        x2: pts[0][0], y2: pts[0][1],
        d: undefined, id: undefined
      }));
    }
    return out.length ? out : [el];
  }

  function isXyDatumLine(e, stageTexts) {
    if (!e || e.type !== 'line') return '';
    const g = lineGeom(e);
    if (!g || g.len < 90) return '';
    const dash = String(e.strokeDasharray || e.dash || '').trim();
    if (dash) return '';
    const hasXY = stageTexts.some((t) => /^(X|Y|XY)$/i.test(t));
    const hasX1Y1 = stageTexts.some((t) => /^(X1|Y1|X₁|Y₁|X1Y1|X₁Y₁)$/i.test(t));
    if (hasXY && Math.abs(g.y2 - g.y1) <= 0.5) return 'XY';
    if (hasX1Y1 && Math.abs(g.x2 - g.x1) <= 0.5) return 'X1Y1';
    if (e.isDatum || e.isXY) return Math.abs(g.x2 - g.x1) <= 0.5 ? 'X1Y1' : 'XY';
    return '';
  }

  function classifyLineStyle(e, datumKind) {
    if (datumKind === 'XY') return { op: 'DATUM_XY_LINE', action: 'DRAW_XY_REFERENCE_LINE', style: 'continuous-thin-datum', grade: 'H', kindEn: 'XY reference datum line (First-Angle Projection)', kindGu: 'XY રેફરન્સ લાઈન (First-Angle Datum)', toolEn: 'Roller Scale / Mini-Drafter + H Pencil', toolGu: 'રોલર સ્કેલ / મિની-ડ્રાફ્ટર + H પેન્સિલ' };
    if (datumKind === 'X1Y1') return { op: 'DATUM_X1Y1_LINE', action: 'DRAW_X1Y1_REFERENCE_LINE', style: 'continuous-thin-datum', grade: 'H', kindEn: 'X₁Y₁ profile plane reference line', kindGu: 'X₁Y₁ પ્રોફાઇલ પ્લેન રેફરન્સ લાઈન', toolEn: 'Roller Scale / Mini-Drafter + H Pencil', toolGu: 'રોલર સ્કેલ / મિની-ડ્રાફ્ટર + H પેન્સિલ' };
    const dash = String(e.strokeDasharray || e.dash || '').trim();
    const sw = Number(e.strokeWidth || 1.6);
    if (e.isProjector) return { op: 'PROJECTOR_LINE', grade: '2H', action: 'DRAW_PROJECTOR_LINE', style: 'thin-projector', kindEn: 'thin projector line', kindGu: 'પાતળી projector line (2H)', toolEn: 'Roller Scale + 2H Pencil', toolGu: 'રોલર સ્કેલ + 2H પેન્સિલ' };
    if (e.isAxis || e.isCenter || (dash && /^\d+,\d+,\d+,\d+/.test(dash))) return { op: 'AXIS_LINE', grade: '2H', action: 'DRAW_AXIS_LINE', style: 'chain-thin', kindEn: 'chain-thin axis / center line', kindGu: 'ચેઈન-થીન axis / center line (2H)', toolEn: 'Roller Scale + 2H Pencil', toolGu: 'રોલર સ્કેલ + 2H પેન્સિલ' };
    if (e.isHidden || (dash && !e.isConst && !e.isConstruction && sw >= 1.3)) return { op: 'HIDDEN_LINE', grade: '2H', action: 'DRAW_HIDDEN_EDGE', style: 'medium-dashed', kindEn: 'dashed hidden edge line', kindGu: 'તૂટક (dashed) hidden edge line (2H)', toolEn: 'Scale + 2H Pencil (Dashed)', toolGu: 'સ્કેલ + 2H પેન્સિલ (તૂટક લાઈન)' };
    if (e.isConstruction || e.isConst || dash) return { op: 'CONSTRUCTION_LINE', grade: '2H', action: 'DRAW_CONSTRUCTION_OR_LOCUS_LINE', style: 'thin-light-continuous', kindEn: 'light construction / locus line', kindGu: 'આછી construction / locus line (2H)', toolEn: 'Roller Scale + 2H Pencil (Light)', toolGu: 'રોલર સ્કેલ + 2H પેન્સિલ (લાઈટ)' };
    return { op: 'DRAW_LINE', grade: 'H', action: 'DRAW_VISIBLE_EDGE', style: 'bold-continuous-hb', kindEn: 'continuous visible outline', kindGu: 'સતત ડાર્ક visible outline (H)', toolEn: 'Scale + H Pencil (Dark)', toolGu: 'સ્કેલ + H પેન્સિલ (ડાર્ક)' };
  }

  function lineGeom(e) {
    const x1 = Number(e.x1), y1 = Number(e.y1), x2 = Number(e.x2), y2 = Number(e.y2);
    if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
    const dx = x2 - x1, dy = -(y2 - y1);
    const len = Math.hypot(dx, dy);
    let deg = Math.atan2(dy, dx) * (180 / Math.PI);
    if (deg < 0) deg += 360;
    const dirEn = (Math.abs(dy) < 0.05) ? 'horizontal' : (Math.abs(dx) < 0.05 ? 'vertical' : `inclined at ${deg.toFixed(1)}°`);
    const dirGu = (Math.abs(dy) < 0.05) ? 'આડી (horizontal)' : (Math.abs(dx) < 0.05 ? 'ઊભી (vertical)' : `${deg.toFixed(1)}° ખૂણે ત્રાંસી`);
    return { x1, y1, x2, y2, len, deg, dirEn, dirGu };
  }

  function operationFor(e) {
    if (e.type === 'line') return classifyLineStyle(e).op;
    if (e.type === 'circle') return 'DRAW_CIRCLE';
    if (e.type === 'arc') return 'DRAW_ARC';
    if (e.type === 'ellipse') return 'DRAW_ELLIPSE';
    if (e.type === 'path') return 'DRAW_CURVE';
    if (e.type === 'rect') return 'DRAW_RECT';
    if (e.type === 'point') return 'MARK_POINT';
    if (e.type === 'text') return 'LABEL';
    if (e.type === 'dimension') return 'DIMENSION';
    if (e.type === 'hatch') return 'HATCH';
    return 'DRAW_OBJECT';
  }

  function gradeFor(e) {
    if (e.type === 'line') return classifyLineStyle(e).grade;
    if (e.type === 'arc' || e.type === 'dimension' || e.type === 'hatch' || e.isConstruction || e.isConst) return '2H';
    return 'H';
  }

  function atomicTitle(e, src, j, count, lang) {
    const base = clean(src.title) || clean(src.phase) || 'Drafting action';
    const part = count > 1 ? ` (${j + 1}/${count})` : '';
    if (e.type === 'line') {
      const ls = classifyLineStyle(e);
      if (lang === 'gu') {
        if (ls.op === 'PROJECTOR_LINE') return `પ્રોજેક્ટર લાઈન દોરો${part}`;
        if (ls.op === 'AXIS_LINE') return `એક્સિસ / સેન્ટર લાઈન દોરો${part}`;
        if (ls.op === 'HIDDEN_LINE') return `હિડન (તૂટક) ધાર દોરો${part}`;
        if (ls.op === 'CONSTRUCTION_LINE') return `કન્સ્ટ્રક્શન / લોકસ લાઈન દોરો${part}`;
        return `ડાર્ક આઉટલાઈન રેખા દોરો${part}`;
      }
      if (ls.op === 'PROJECTOR_LINE') return `Draw projector line${part}`;
      if (ls.op === 'AXIS_LINE') return `Draw axis / center line${part}`;
      if (ls.op === 'HIDDEN_LINE') return `Draw hidden dashed edge${part}`;
      if (ls.op === 'CONSTRUCTION_LINE') return `Draw construction / locus line${part}`;
      return `Draw visible outline edge${part}`;
    }
    if (e.type === 'point') return lang === 'gu' ? `બિંદુ અંકિત કરો${part}` : `Mark point${part}`;
    if (e.type === 'circle') return lang === 'gu' ? `પરિકરથી વર્તુળ દોરો${part}` : `Draw circle with compass${part}`;
    if (e.type === 'arc') return lang === 'gu' ? `પરિકરથી ચાપ (Arc) મારો${part}` : `Draw compass arc${part}`;
    if (e.type === 'ellipse') return lang === 'gu' ? `ઉપવલય (Ellipse) દોરો${part}` : `Draw ellipse${part}`;
    if (e.type === 'path') return lang === 'gu' ? `સરળ વક્ર (Smooth Curve) જોડો${part}` : `Draw smooth curve${part}`;
    if (e.type === 'rect') return lang === 'gu' ? `લંબચોરસ સીમા દોરો${part}` : `Draw rectangle envelope${part}`;
    if (e.type === 'dimension') return lang === 'gu' ? `માપ દર્શાવો: ${clean(e.text) || clean(e.label)}` : `Add dimension: ${clean(e.text) || clean(e.label)}`;
    if (e.type === 'text') return lang === 'gu' ? `લેબલ લખો: ${clean(e.text)}` : `Write label: ${clean(e.text)}`;
    if (e.type === 'hatch') return lang === 'gu' ? 'સેક્શન હેચિંગ લાઈન દોરો' : 'Add section hatching line';
    return `${base} — ${e.type}${part}`;
  }

  function atomicInstructions(e, src, prevStagePhase) {
    const phase = clean(src.phase) || 'Current stage';
    const why = clean(src.title) || phase;
    const refEn = prevStagePhase ? ` Reference prior geometry from ${prevStagePhase}.` : ' Start from the reference XY datum / origin.';
    const refGu = prevStagePhase ? ` અગાઉના તબક્કા (${prevStagePhase}) ની સાચી geometry નો આધાર લો.` : ' XY રેફરન્સ લાઈન / મૂળ બિંદુથી શરૂઆત કરો.';

    if (e.type === 'line') {
      const ls = classifyLineStyle(e);
      const g = lineGeom(e);
      const geomEn = g ? `from (${g.x1.toFixed(1)}, ${g.y1.toFixed(1)}) to (${g.x2.toFixed(1)}, ${g.y2.toFixed(1)}) [length ${g.len.toFixed(1)} u, ${g.dirEn}]` : 'between the specified points';
      const geomGu = g ? `(${g.x1.toFixed(1)}, ${g.y1.toFixed(1)}) થી (${g.x2.toFixed(1)}, ${g.y2.toFixed(1)}) સુધી [લંબાઈ ${g.len.toFixed(1)} u, ${g.dirGu}]` : 'આપેલા બિંદુઓ વચ્ચે';
      return {
        en: `Draw one ${ls.kindEn} (${ls.grade} pencil) ${geomEn} for "${why}". Keep this single segment distinct from adjacent edges.${refEn}`,
        gu: `"${why}" માટે ${ls.kindGu} ${geomGu} એક જ રેખાખંડ તરીકે દોરો. આ stroke ને બાજુની ધારથી અલગ રાખો.${refGu}`,
        lineSpec: g ? {
          startCoord: { x: r2(g.x1), y: r2(g.y1) },
          endCoord: { x: r2(g.x2), y: r2(g.y2) },
          startPoint: `(${g.x1.toFixed(1)}, ${g.y1.toFixed(1)})`,
          endPoint: `(${g.x2.toFixed(1)}, ${g.y2.toFixed(1)})`,
          length: `${g.len.toFixed(1)} u`,
          angleEn: `${g.deg.toFixed(1)}° (${g.dirEn})`,
          angleGu: `${g.deg.toFixed(1)}° (${g.dirGu})`,
          instrumentEn: ls.toolEn,
          instrumentGu: ls.toolGu,
          sequenceEn: phase,
          sequenceGu: phase
        } : null
      };
    }
    if (e.type === 'point') {
      const px = r2(e.x != null ? e.x : e.cx), py = r2(e.y != null ? e.y : e.cy);
      return {
        en: `Mark one precise point at (${px ?? '?'}, ${py ?? '?'}) for "${why}".${refEn}`,
        gu: `"${why}" માટે (${px ?? '?'}, ${py ?? '?'}) સ્થાન પર ચોક્કસ નાનું બિંદુ મૂકો.${refGu}`
      };
    }
    if (e.type === 'circle') {
      const cx = r2(e.cx), cy = r2(e.cy), rad = r2(e.r);
      return {
        en: `Using a compass, draw a circle centered at (${cx ?? '?'}, ${cy ?? '?'}) with radius ${rad ?? '?'} u as one continuous stroke for "${why}".${refEn}`,
        gu: `પરિકર વડે "${why}" માટે (${cx ?? '?'}, ${cy ?? '?'}) કેન્દ્ર અને ${rad ?? '?'} u ત્રિજ્યાનું વર્તુળ એક સતત stroke માં દોરો.${refGu}`
      };
    }
    if (e.type === 'arc') {
      return {
        en: `Using a compass, swing the specified construction arc (2H light) for "${why}", keeping the exact center and radius from the drawing stage.${refEn}`,
        gu: `પરિકર વડે "${why}" માટે 2H લાઈટ પેન્સિલથી ચોક્કસ કેન્દ્ર અને ત્રિજ્યા જાળવીને ચાપ (Arc) દોરો.${refGu}`
      };
    }
    if (e.type === 'ellipse') {
      const cx = r2(e.cx), cy = r2(e.cy), rx = r2(e.rx), ry = r2(e.ry);
      return {
        en: `Draw the ellipse centered at (${cx ?? '?'}, ${cy ?? '?'}) (semi-axes ${rx ?? '?'} × ${ry ?? '?'} u) smoothly in one stroke for "${why}".${refEn}`,
        gu: `"${why}" માટે (${cx ?? '?'}, ${cy ?? '?'}) કેન્દ્ર અને (${rx ?? '?'} × ${ry ?? '?'} u) અર્ધ-અક્ષ સાથે ઉપવલય (Ellipse) સરળતાથી દોરો.${refGu}`
      };
    }
    if (e.type === 'rect') {
      return {
        en: `Draw the rectangle (${r2(e.width) ?? '?'} × ${r2(e.height) ?? '?'} u) at (${r2(e.x) ?? '?'}, ${r2(e.y) ?? '?'}) for "${why}", preserving any indicated shading/boundary.${refEn}`,
        gu: `"${why}" માટે (${r2(e.x) ?? '?'}, ${r2(e.y) ?? '?'}) પર (${r2(e.width) ?? '?'} × ${r2(e.height) ?? '?'} u) લંબચોરસ સીમા/શેડિંગ જાળવીને દોરો.${refGu}`
      };
    }
    if (e.type === 'dimension') {
      const txt = clean(e.text || e.label);
      return {
        en: `Add dimension "${txt}" (2H thin extension lines + closed 3:1 arrowheads) parallel to the measured edge for "${why}". Keep text clear of object lines.${refEn}`,
        gu: `"${why}" માટે માપેલી ધારને સમાંતર 2H extension lines અને 3:1 arrowheads સાથે "${txt}" માપ દર્શાવો.${refGu}`
      };
    }
    if (e.type === 'text') {
      const txt = clean(e.text);
      return {
        en: `Letter "${txt}" neatly at (${r2(e.x) ?? '?'}, ${r2(e.y) ?? '?'}) for "${why}" without overlapping object or construction lines.${refEn}`,
        gu: `"${why}" માટે (${r2(e.x) ?? '?'}, ${r2(e.y) ?? '?'}) સ્થાન પર "${txt}" સ્પષ્ટ અક્ષરોમાં લખો; કોઈ રેખા ઢંકાય નહીં.${refGu}`
      };
    }
    if (e.type === 'hatch') {
      return {
        en: `Add one uniform 2H section-hatching stroke inside the cut surface for "${why}".${refEn}`,
        gu: `"${why}" માટે કાપેલી સપાટીની અંદર 2H પેન્સિલથી સમાન અંતરે એક હેચિંગ (hatching) રેખા દોરો.${refGu}`
      };
    }
    return {
      en: `Draw this ${e.type} curve/shape smoothly as one continuous action for "${why}".${refEn}`,
      gu: `"${why}" માટે આ ${e.type} વક્ર/આકાર એક સતત ક્રિયા તરીકે સરળતાથી દોરો.${refGu}`
    };
  }

  function computeValidationMeta(key, model) {
    const gm = (model && model.geometryMeta) || {};
    const qs = String((model && model.qualityStatus) || '');
    if (gm.sourceGeometryVerified === false) {
      return {
        validationStatus: 'VALIDATION_PENDING',
        validationNote: `Source object figure for ${key} was not embedded in text-only syllabus data; shown geometry is illustrative and pending manual figure verification.`
      };
    }
    if (gm.internalDetailsVerified === false) {
      return {
        validationStatus: 'VALIDATION_PENDING',
        validationNote: `Outer 60×60×60 mm envelope for ${key} matches specification; internal step/ramp details remain illustrative pending verification against original Fig. 8.2.`
      };
    }
    if (gm.sourceTextConflict || /conflict/i.test(qs)) {
      return {
        validationStatus: 'VALIDATION_PENDING',
        validationNote: `${key} has a source statement conflict (9 km² -> R.F. 1/25,000, L.O.S. 40 cm vs printed working 36 km² -> R.F. 1/50,000, L.O.S. 20 cm). Primary model follows the 9 km² statement; confirm with faculty.`
      };
    }
    if (gm.conventionalAssumption || /assumption/i.test(qs)) {
      return {
        validationStatus: 'VALIDATION_PENDING',
        validationNote: gm.family === 'solid_section_pyramid' ? `${key} assumes cutting plane perpendicular to VP (trace not stated in scan).` : `${key} is calculated accurately (TL = 1.7385 m ≈ 1.74 m) using the explicit wall-face offset assumption.`
      };
    }
    return {
      validationStatus: 'PASSED',
      validationNote: ''
    };
  }

  function atomicize(model, question) {
    const sourceSteps = Array.isArray(model.steps) ? model.steps : [];
    const out = [];
    const qKey = keyOf((question && (question.diagramId || question.id || question.questionId)) || model.diagramId || model.questionId || 'EGD');
    let prevPhase = '';

    sourceSteps.forEach((src, stageIndex) => {
      if (!src || typeof src !== 'object') return;
      const elements = Array.isArray(src.elements) ? src.elements : [];
      const phase = clean(src.phase) || `Stage ${stageIndex + 1}`;
      const stageTexts = elements.filter((x) => x && x.type === 'text' && x.text).map((x) => clean(x.text));
      const stageLabels = stageTexts.filter((t) => t.length <= 8);
      let emittedForStage = 0;
      let xyMarked = false;
      let x1y1Marked = false;

      elements.forEach((element, elementIndex) => {
        if (!element || !VISUAL.has(element.type)) return;
        const pieces = (element.type === 'polygon' || element.type === 'polyline')
          ? splitPointList(element)
          : (element.type === 'path' ? splitPath(element) : [element]);

        pieces.forEach((piece, pieceIndex) => {
          const n = out.length + 1;
          let datumKind = '';
          if (piece.type === 'line') {
            const dk = isXyDatumLine(piece, stageTexts);
            if (dk === 'XY' && !xyMarked) { datumKind = 'XY'; xyMarked = true; }
            else if (dk === 'X1Y1' && !x1y1Marked) { datumKind = 'X1Y1'; x1y1Marked = true; }
          }
          const ls = piece.type === 'line' ? classifyLineStyle(piece, datumKind) : null;
          const baseTitleEn = datumKind === 'XY' ? 'Draw XY reference line (First-Angle Datum)'
            : (datumKind === 'X1Y1' ? 'Draw X₁Y₁ profile plane reference line' : atomicTitle(piece, src, pieceIndex, pieces.length, 'en'));
          const baseTitleGu = datumKind === 'XY' ? 'XY રેફરન્સ લાઈન દોરો (First-Angle Datum)'
            : (datumKind === 'X1Y1' ? 'X₁Y₁ પ્રોફાઇલ પ્લેન રેફરન્સ લાઈન દોરો' : atomicTitle(piece, src, pieceIndex, pieces.length, 'gu'));
          const info = atomicInstructions(piece, src, prevPhase);
          const grade = ls ? ls.grade : gradeFor(piece);
          const gLine = piece.type === 'line' ? lineGeom(piece) : null;
          const geometryParameters = gLine
            ? { x1: r2(gLine.x1), y1: r2(gLine.y1), x2: r2(gLine.x2), y2: r2(gLine.y2), length: r2(gLine.len), angleDeg: r2(gLine.deg) }
            : (piece.type === 'circle' ? { cx: r2(piece.cx), cy: r2(piece.cy), r: r2(piece.r) }
              : (piece.type === 'ellipse' ? { cx: r2(piece.cx), cy: r2(piece.cy), rx: r2(piece.rx), ry: r2(piece.ry) }
              : (piece.type === 'rect' ? { x: r2(piece.x), y: r2(piece.y), width: r2(piece.width), height: r2(piece.height) }
              : (piece.type === 'point' ? { x: r2(piece.x != null ? piece.x : piece.cx), y: r2(piece.y != null ? piece.y : piece.cy) }
              : (piece.type === 'text' ? { x: r2(piece.x), y: r2(piece.y), text: clean(piece.text) }
              : { type: piece.type })))));
          const lineStyle = {
            style: ls ? ls.style : (piece.isConstruction || piece.isConst ? 'thin-light-continuous' : (piece.type === 'dimension' || piece.type === 'hatch' ? 'thin-2h' : 'bold-continuous-hb')),
            pencilGrade: grade,
            strokeWidth: Number(piece.strokeWidth || (grade === 'H' ? 1.8 : 1.0)),
            strokeDasharray: piece.strokeDasharray || piece.dash || null,
            color: piece.stroke || piece.fill || (grade === 'H' ? '#0f172a' : '#64748b')
          };
          const drawingAction = ls ? ls.action : operationFor(piece);
          const stepLabels = piece.type === 'text' && piece.text ? [clean(piece.text)] : stageLabels.slice(0, 8);
          const stepObj = {
            stepNumber: n,
            totalSteps: 0,
            sourceStage: stageIndex + 1,
            sourceElementIndex: elementIndex,
            phase,
            operationType: ls ? ls.op : operationFor(piece),
            drawingAction,
            geometryParameters,
            lineStyle,
            pointLabels: stepLabels,
            grade,
            title: baseTitleEn,
            titleGu: baseTitleGu,
            instruction_gu: datumKind === 'XY'
              ? `રોલર સ્કેલ / મિની-ડ્રાફ્ટર અને H પેન્સિલથી (${gLine.x1.toFixed(1)}, ${gLine.y1.toFixed(1)}) થી (${gLine.x2.toFixed(1)}, ${gLine.y2.toFixed(1)}) સુધી આડી XY રેફરન્સ લાઈન દોરો. First-Angle Projection મુજબ Front View ઉપર (VP) અને Top View નીચે (HP) રહેશે.`
              : (datumKind === 'X1Y1'
                ? `રોલર સ્કેલ અને H પેન્સિલથી (${gLine.x1.toFixed(1)}, ${gLine.y1.toFixed(1)}) થી (${gLine.x2.toFixed(1)}, ${gLine.y2.toFixed(1)}) સુધી ઊભી X₁Y₁ પ્રોફાઇલ પ્લેન રેફરન્સ લાઈન દોરો.`
                : info.gu),
            instruction_en: datumKind === 'XY'
              ? `Using a mini-drafter / roller scale and H pencil, draw the horizontal XY reference line from (${gLine.x1.toFixed(1)}, ${gLine.y1.toFixed(1)}) to (${gLine.x2.toFixed(1)}, ${gLine.y2.toFixed(1)}). Per First-Angle Projection, VP (Front View) lies above XY and HP (Top View) below XY.`
              : (datumKind === 'X1Y1'
                ? `Using a mini-drafter and H pencil, draw the vertical X₁Y₁ profile plane line from (${gLine.x1.toFixed(1)}, ${gLine.y1.toFixed(1)}) to (${gLine.x2.toFixed(1)}, ${gLine.y2.toFixed(1)}) for the side view projection.`
                : info.en),
            instructionGu: '',
            gu: '',
            en: '',
            instruction: '',
            formula: clean(src.formula),
            tip: clean(src.tip),
            elements: [Object.assign({}, clone(piece), { id: piece.id ? String(piece.id) : `${qKey}-s${n}` })],
            activeElementIndex: 0
          };
          stepObj.instructionGu = stepObj.instruction_gu;
          stepObj.gu = stepObj.instruction_gu;
          stepObj.en = stepObj.instruction_en;
          stepObj.instruction = stepObj.instruction_en;
          if (info.lineSpec) {
            info.lineSpec.lineNumber = n;
            info.lineSpec.sequenceNum = stageIndex + 1;
            stepObj.lineSpec = info.lineSpec;
          }
          out.push(stepObj);
          emittedForStage++;
        });
      });

      if ((src.removedIds && src.removedIds.length) || (!emittedForStage && (src.instruction || src.instruction_gu || src.gu))) {
        const n = out.length + 1;
        const noteEn = clean(src.instruction) || `Complete the specified construction action for ${phase}.`;
        const noteGu = clean(src.instruction_gu || src.gu) || `${phase} ની નોંધ મુજબ જરૂરી રચના પૂર્ણ કરો.`;
        out.push({
          stepNumber: n,
          totalSteps: 0,
          sourceStage: stageIndex + 1,
          phase,
          operationType: (src.removedIds && src.removedIds.length) ? 'REMOVE_TEMPORARY' : 'ANNOTATION',
          grade: '2H',
          title: clean(src.title) || `Complete ${phase}`,
          titleGu: clean(src.titleGu || src.title) || `${phase} પૂર્ણ કરો`,
          instruction_gu: noteGu,
          instruction_en: noteEn,
          instructionGu: noteGu,
          gu: noteGu,
          en: noteEn,
          instruction: noteEn,
          formula: clean(src.formula),
          tip: clean(src.tip),
          elements: [],
          removedIds: Array.isArray(src.removedIds) ? clone(src.removedIds) : []
        });
      }
      prevPhase = phase;
    });

    out.forEach((s) => {
      s.totalSteps = out.length;
      if (!/^Step \d+ of \d+/i.test(s.title)) {
        s.title = `Step ${s.stepNumber} of ${out.length}: ${s.title}`;
      }
      if (!/^પગલું \d+/.test(s.titleGu || '')) {
        s.titleGu = `પગલું ${s.stepNumber} / ${out.length}: ${s.titleGu || s.title}`;
      }
      if (!s.drawingAction) s.drawingAction = s.operationType || 'ANNOTATION';
      if (!s.geometryParameters) s.geometryParameters = {};
      if (!s.lineStyle) s.lineStyle = { style: 'note', pencilGrade: s.grade || '2H', strokeWidth: 0, strokeDasharray: null, color: '#64748b' };
      if (!Array.isArray(s.pointLabels)) s.pointLabels = [];
    });

    const vMeta = computeValidationMeta(qKey, model);
    return Object.assign({}, model, {
      steps: out,
      totalSteps: out.length,
      _egdAtomicV500: true,
      _egdAtomicV510: true,
      _egdAtomicV520: true,
      questionId: clean((question && (question.id || question.questionId)) || model.questionId || qKey),
      diagramId: qKey,
      sourceQuestionText: clean((question && (question.questionText || question.statement)) || model.sourceQuestionText || model.questionText),
      sourceSolutionText: clean((question && (question.solutionText || question.stepsText)) || model.sourceSolutionText || model.solutionText),
      validationStatus: vMeta.validationStatus,
      validationNote: vMeta.validationNote
    });
  }

  function getModel(questionId, questionRecord) {
    const rec = questionRecord || {};
    const candidates = [
      questionId,
      rec.interactiveSheetId,
      rec.diagramId,
      rec.sheetId,
      rec.cadId,
      rec.modelId,
      rec.canonicalQuestionId,
      rec.questionId,
      rec.id
    ].map(keyOf).filter(Boolean);

    let matchedKey = '';
    for (const c of candidates) {
      const resolved = resolveExactAlias(c);
      if (resolved) { matchedKey = resolved; break; }
    }

    if (matchedKey) {
      const item = registry.get(matchedKey);
      let model;
      try {
        model = item.build(rec);
      } catch (err) {
        return { ok: false, code: 'GENERATOR_ERROR', questionId: matchedKey, message: String((err && err.message) || err) };
      }
      if (!model || !Array.isArray(model.steps) || !model.steps.length) {
        return { ok: false, code: 'EMPTY_MODEL', questionId: matchedKey, message: 'Registered generator returned no construction steps.' };
      }
      const atomic = atomicize(model, Object.assign({}, rec, { id: matchedKey, questionId: matchedKey, diagramId: matchedKey }));
      if (!atomic.steps.length) {
        return { ok: false, code: 'NO_ATOMIC_STEPS', questionId: matchedKey, message: 'No renderable geometry found in source model.' };
      }
      atomic.diagramId = matchedKey;
      atomic.routerSource = item.source;
      atomic.solutionVersion = VERSION;
      return {
        ok: true,
        model: atomic,
        questionId: clean(questionId || rec.id || matchedKey),
        diagramId: matchedKey,
        source: item.source,
        stepCount: atomic.steps.length,
        validationStatus: atomic.validationStatus,
        validationNote: atomic.validationNote
      };
    }

    // Verified explicitly attached custom steps (never empty arrays!)
    if (hasValidCustomSteps(rec)) {
      const rawCustom = rec.customStudioModel && Array.isArray(rec.customStudioModel.steps) && rec.customStudioModel.steps.length
        ? rec.customStudioModel
        : { title: rec.title || 'Custom Interactive Sheet', viewBox: { minX: 0, minY: 0, width: 720, height: 420 }, steps: rec.interactiveSteps };
      const customKey = keyOf(rec.contentId || rec.id || 'CUSTOM_SHEET');
      const atomic = atomicize(rawCustom, Object.assign({}, rec, { diagramId: customKey }));
      if (atomic.steps.length) {
        atomic.routerSource = 'custom-attached-steps';
        atomic.solutionVersion = VERSION;
        atomic.validationStatus = 'VALIDATION_PENDING';
        atomic.validationNote = 'Rendered from explicitly attached custom interactive steps.';
        return { ok: true, model: atomic, questionId: customKey, diagramId: customKey, source: 'custom-attached-steps', stepCount: atomic.steps.length, validationStatus: atomic.validationStatus, validationNote: atomic.validationNote };
      }
    }

    const reqId = candidates[0] || '';
    return {
      ok: false,
      code: 'NO_EXACT_DIAGRAM',
      questionId: reqId,
      message: 'No verified exact drawing generator exists for this question. Generic placeholder fallback is strictly disabled.'
    };
  }

  function auditQuestionList(questions) {
    const rows = (Array.isArray(questions) ? questions : []).map((q) => {
      const id = clean(q.interactiveSheetId || q.diagramId || q.sheetId || q.questionId || q.contentId || q.id);
      const isExplicitNonDrawing = q.requiresDrawing === false || q.contentType === 'PDF' || q.contentType === 'VIDEO' || q.contentType === 'THEORY' || q.qType === 'THEORY';
      if (isExplicitNonDrawing && !hasValidCustomSteps(q) && !resolveExactAlias(keyOf(q.interactiveSheetId || q.diagramId || q.sheetId || ''))) {
        return { questionId: clean(q.id || q.contentId || id), diagramId: null, status: 'NOT_APPLICABLE', source: null, stepCount: 0, reason: q.contentType === 'PDF' ? 'PDF-only item' : 'Theory / non-drawing item' };
      }
      const result = getModel(id, q);
      if (!result.ok) {
        return { questionId: clean(q.id || q.contentId || id), diagramId: null, status: 'MISSING_GENERATOR', code: result.code, source: null, stepCount: 0, reason: result.message };
      }
      return {
        questionId: clean(q.id || q.contentId || id),
        diagramId: result.diagramId,
        status: result.validationStatus || 'PASSED',
        source: result.source,
        stepCount: result.stepCount,
        reason: result.validationNote || ''
      };
    });
    const eligible = rows.filter((x) => x.status !== 'NOT_APPLICABLE');
    return {
      version: VERSION,
      total: rows.length,
      eligible: eligible.length,
      matched: eligible.filter((x) => x.status === 'PASSED' || x.status === 'VALIDATION_PENDING').length,
      passed: rows.filter((x) => x.status === 'PASSED').length,
      validationPending: rows.filter((x) => x.status === 'VALIDATION_PENDING').length,
      notApplicable: rows.filter((x) => x.status === 'NOT_APPLICABLE').length,
      missing: rows.filter((x) => x.status === 'MISSING_GENERATOR'),
      rows
    };
  }

  function auditLocalDatabases() {
    const combined = [];
    const seen = new Set();
    const pushItem = (q) => {
      if (!q || typeof q !== 'object') return;
      const k = `${q._src || 'item'}:${clean(q.id || q.contentId || q.questionId)}`;
      if (seen.has(k)) return;
      seen.add(k);
      combined.push(q);
    };
    const studyHub = (typeof root.EGD_STUDY_HUB_DATA !== 'undefined' && Array.isArray(root.EGD_STUDY_HUB_DATA.questions))
      ? root.EGD_STUDY_HUB_DATA.questions
      : [];
    studyHub.forEach((q) => pushItem(Object.assign({ _src: 'study_hub' }, q)));
    (Array.isArray(root.GTU_PYQ_BANK_2018_2026) ? root.GTU_PYQ_BANK_2018_2026 : []).forEach((p) => {
      pushItem(Object.assign({ _src: 'pyq_bank', diagramId: p.sheetId || (p.ans && p.ans.cadId) || '' }, p));
    });
    return auditQuestionList(combined);
  }

  function openForQuestion(question, mountStep) {
    const qIn = question || {};
    const id = qIn.interactiveSheetId || qIn.diagramId || qIn.sheetId || qIn.cadId || qIn.questionId || qIn.contentId || qIn.id;
    const result = getModel(id, qIn);
    if (!result.ok) {
      if (root.console && console.warn) console.warn('[EGD exact router v5.2.0]', result);
      return result;
    }
    const mount = root.EGD_INTERACTIVE_SHEET_V408 && root.EGD_INTERACTIVE_SHEET_V408.mountExactSheetV408;
    if (typeof mount !== 'function') {
      return { ok: false, code: 'RENDERER_UNAVAILABLE', questionId: id, message: 'Load egd_interactive_sheet_v408.js before opening a sheet.' };
    }
    const q = {
      id: result.questionId || result.diagramId,
      questionId: result.diagramId,
      diagramId: result.diagramId,
      chapterId: qIn.chapterId || qIn.chapter || qIn.unit || 'EGD',
      title: qIn.title || result.model.title || result.diagramId,
      questionText: qIn.questionText || qIn.statement || qIn.title || '',
      solutionText: qIn.solutionText || qIn.stepsText || ''
    };
    mount(q, result.model, Number(mountStep) || 1);
    return {
      ok: true,
      questionId: q.id,
      diagramId: result.diagramId,
      source: result.source,
      stepCount: result.stepCount,
      validationStatus: result.validationStatus
    };
  }

  const api = {
    version: VERSION,
    registry,
    registeredIds: () => Array.from(registry.keys()).sort(),
    getModel,
    auditQuestionList,
    auditLocalDatabases,
    openForQuestion,
    atomicize
  };
  root.EGD_PARAMETRIC_STEP_ROUTER_V500 = api;

  // Replace public question-open entry point with fail-closed exact v5.2.0 router
  // while preserving resolveRegisteredDiagram from legacy engine.
  root.egdInteractiveSheet = Object.assign(root.egdInteractiveSheet || {}, {
    version: VERSION,
    buildGtuQuestionSpecificSheetModel: function (item) {
      const id = item && (item.interactiveSheetId || item.diagramId || item.sheetId || item.cadId || item.questionId || item.contentId || item.id);
      const result = getModel(id, item || {});
      if (!result.ok) throw new Error(`[EGD ${result.code}] ${result.questionId}: ${result.message}`);
      return result.model;
    },
    openForQuestion: function (item, mountStep) {
      return openForQuestion(item || {}, mountStep || 1);
    }
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
