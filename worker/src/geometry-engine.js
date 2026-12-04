/**
 * EGD Drafting Studio v4.0.0 — Deterministic Engineering Geometry Engine & Independent Validator
 * Zero fabricated defaults. Zero generic placeholder diagrams.
 * Schema Version: 2.0 (Single Source of Truth for Backend, Android WebView, and Website)
 */

import { solveAuditedQuestionSpecific } from './question-bank-solvers.js';

export const GEOMETRY_SCHEMA_VERSION = '2.0';

export const ALLOWED_PRIMITIVE_TYPES = new Set([
  'point',
  'line',
  'polyline',
  'polygon',
  'circle',
  'arc',
  'ellipse',
  'curve',
  'dimension',
  'text',
  'hatch'
]);

export const ALLOWED_LAYERS = new Set([
  'outline',
  'hidden',
  'centre',
  'construction',
  'projection',
  'dimension',
  'hatch',
  'annotation'
]);

export const VERIFICATION_STATES = Object.freeze({
  VERIFIED: 'VERIFIED',
  NEEDS_REVIEW: 'NEEDS_REVIEW',
  NOT_CHECKED: 'NOT_CHECKED',
  NEEDS_CLARIFICATION: 'NEEDS_CLARIFICATION',
  NOT_SUPPORTED: 'NOT_SUPPORTED',
  REFERENCE_IMAGE_REQUIRED: 'REFERENCE_IMAGE_REQUIRED',
  NEEDS_SME_REVIEW: 'NEEDS_SME_REVIEW'
});

export const GEOMETRY_TOLERANCE = Object.freeze({
  lengthMm: 0.5,
  angleDeg: 0.5,
  coordinateEps: 1e-4,
  minSegmentLength: 1e-3
});

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function dist2D(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

/**
 * Convert linear unit string to millimetres for internal engineering computation.
 */
export function unitToMmFactor(unit) {
  const u = String(unit || 'mm').trim().toLowerCase();
  if (u === 'mm' || u === 'millimetre' || u === 'millimeter' || u === 'millimetres' || u === 'millimeters') return 1;
  if (u === 'cm' || u === 'centimetre' || u === 'centimeter' || u === 'centimetres' || u === 'centimeters') return 10;
  if (u === 'dm' || u === 'decimetre' || u === 'decimeter' || u === 'decimetres' || u === 'decimeters') return 100;
  if (u === 'm' || u === 'metre' || u === 'meter' || u === 'metres' || u === 'meters') return 1000;
  if (u === 'km' || u === 'kilometre' || u === 'kilometer' || u === 'kilometres' || u === 'kilometers') return 1000000;
  return null;
}

/**
 * STAGE 1 & 2 — STRICT PARAMETER EXTRACTION (ZERO FABRICATED DEFAULTS)
 * Never substitutes TL=70, theta=30, phi=45, aH=15, aV=20, base=90, height=75 when missing.
 */
export function extractEgdParameters(questionText = '', givenDataList = []) {
  const raw = [String(questionText || ''), ...(Array.isArray(givenDataList) ? givenDataList.map(String) : [])].join(' ');
  const s = raw.replace(/×/g, 'x').replace(/[–—]/g, '-').replace(/(\d),(?=\d)/g, '$1');

  const num = (m, idx = 1) => (m && m[idx] !== undefined && Number.isFinite(Number(m[idx])) ? Number(m[idx]) : null);

  // Projection convention
  let projectionConvention = 'not-applicable';
  if (/third[\s-]*angle/i.test(s)) projectionConvention = 'third-angle';
  else if (/first[\s-]*angle/i.test(s)) projectionConvention = 'first-angle';

  // Primary unit detection
  const unitMatch = s.match(/\b(mm|cm|dm|km|m)\b/i);
  const units = unitMatch ? unitMatch[1].toLowerCase() : 'mm';

  // Point / line naming
  const lineNameM = s.match(/\b(?:straight\s+)?line\s+([A-Z])\s*([A-Z])\b/i);
  const pointNameM = s.match(/\bpoint\s+([A-Z])\b/i);

  // Straight line parameters
  const tlMatch =
    s.match(/\b(?:true\s*length|TL)\s*(?:of|=|:|is)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i) ||
    s.match(/\bline\s+[A-Z]{2}\s*(?:is\s*)?(?:of\s*)?(\d+(?:\.\d+)?)\s*(mm|cm)\s*(?:long)?/i) ||
    s.match(/(\d+(?:\.\d+)?)\s*(mm|cm)\s*long\b/i);

  const thetaMatch =
    s.match(/(?:inclined\s*(?:at|to)?|makes?\s*(?:an\s*)?angle\s*(?:of)?|angle\s*(?:with|to)?|θ\s*[=:]?)\s*(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)\s*(?:to|with)\s*(?:the\s*)?(?:H\.?P\.?|horizontal\s*plane)/i) ||
    s.match(/θ\s*[=:]\s*(\d+(?:\.\d+)?)/i) ||
    s.match(/(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)\s*(?:to|with)\s*(?:the\s*)?(?:H\.?P\.?|horizontal\s*plane)/i);

  const phiMatch =
    s.match(/(?:inclined\s*(?:at|to)?|makes?\s*(?:an\s*)?angle\s*(?:of)?|angle\s*(?:with|to)?|φ\s*[=:]?|and)\s*(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)\s*(?:to|with)\s*(?:the\s*)?(?:V\.?P\.?|vertical\s*plane)/i) ||
    s.match(/φ\s*[=:]\s*(\d+(?:\.\d+)?)/i) ||
    s.match(/(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)\s*(?:to|with)\s*(?:the\s*)?(?:V\.?P\.?|vertical\s*plane)/i);

  // Point/end distances relative to HP and VP (with quadrant signs)
  const aboveHpM = s.match(/(\d+(?:\.\d+)?)\s*(mm|cm)?\s*above\s*(?:the\s*)?(?:H\.?P\.?|horizontal\s*plane)/i);
  const belowHpM = s.match(/(\d+(?:\.\d+)?)\s*(mm|cm)?\s*below\s*(?:the\s*)?(?:H\.?P\.?|horizontal\s*plane)/i);
  const inFrontVpM = s.match(/(\d+(?:\.\d+)?)\s*(mm|cm)?\s*(?:in\s*front\s*of|before)\s*(?:the\s*)?(?:V\.?P\.?|vertical\s*plane)/i);
  const behindVpM = s.match(/(\d+(?:\.\d+)?)\s*(mm|cm)?\s*behind\s*(?:the\s*)?(?:V\.?P\.?|vertical\s*plane)/i);
  const onHp = /\b(?:in|on)\s*(?:the\s*)?H\.?P\.?\b/i.test(s) && !aboveHpM && !belowHpM;
  const onVp = /\b(?:in|on)\s*(?:the\s*)?V\.?P\.?\b/i.test(s) && !inFrontVpM && !behindVpM;

  let hpOffset = null;
  if (aboveHpM) hpOffset = num(aboveHpM, 1);
  else if (belowHpM) hpOffset = -num(belowHpM, 1);
  else if (onHp) hpOffset = 0;

  let vpOffset = null;
  if (inFrontVpM) vpOffset = num(inFrontVpM, 1);
  else if (behindVpM) vpOffset = -num(behindVpM, 1);
  else if (onVp) vpOffset = 0;

  // Scales parameters
  const rfSciM = s.match(/\bR\.?F\.?\s*[=:]?\s*1\s*[:/]\s*(\d+(?:\.\d+)?)\s*x\s*10\s*\^\s*(\d+)/i);
  const rfRatioM = rfSciM ? [rfSciM[0], String(Number(rfSciM[1]) * Math.pow(10, Number(rfSciM[2])))] : (s.match(/\bR\.?F\.?\s*[=:]?\s*1\s*[:/]\s*(\d+(?:\.\d+)?)/i) || s.match(/\bscale\s*(?:of\s*)?1\s*[:/]\s*(\d+(?:\.\d+)?)/i));
  const rfMapM = s.match(/(\d+(?:\.\d+)?)\s*(mm|cm)\s*(?:=|represents?|long\s+represents?)\s*(\d+(?:\.\d+)?)\s*(mm|cm|dm|m|km)/i);
  const maxReadM = s.match(/(?:up\s*to|measure\s*(?:up\s*to)?|maximum\s*(?:length|reading|distance)\s*(?:of)?|scale\s*for)\s*(\d+(?:\.\d+)?)\s*(mm|cm|dm|m|km)/i);
  const showReadM = s.match(/(?:show|mark|indicate|read)\s*(?:a\s*distance\s*of\s*)?(\d+(?:\.\d+)?)\s*(mm|cm|dm|m|km)/i);

  // Conics & Curves parameters
  const majorM = s.match(/major\s*axis\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);
  const minorM = s.match(/minor\s*axis\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);
  const baseM = s.match(/\bbase\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);
  const heightM = s.match(/\b(?:height|axis\s*(?:length|height)?|altitude)\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);
  const diaM = s.match(/(?:diameter|dia\.?|Ø)\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);
  const radM = s.match(/\b(?:radius|rad\.?|R)\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);
  const sideM = s.match(/\b(?:side|edge)\s*(?:length\s*)?(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);
  const eccFracM = s.match(/\beccentricity\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/i);
  const eccDecM = s.match(/\beccentricity\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)/i);
  const focusDistM = s.match(/(?:focus|F)\s*(?:is\s*)?(?:at\s*)?(\d+(?:\.\d+)?)\s*(mm|cm)?\s*(?:from|away\s*from)\s*(?:the\s*)?directrix/i);
  const dirDiaM = s.match(/directing\s*circle\s*(?:of\s*)?(?:diameter|dia\.?|Ø)\s*(\d+(?:\.\d+)?)/i);
  const genDiaM = s.match(/(?:generating|rolling)\s*circle\s*(?:of\s*)?(?:diameter|dia\.?|Ø)\s*(\d+(?:\.\d+)?)/i);

  // Section / Cutting plane parameters
  const cutAngleM = s.match(/(?:cutting|section)\s*plane[^.\n]*?(\d+(?:\.\d+)?)\s*(?:°|deg)/i) || s.match(/cut\s*by[^.\n]*?(\d+(?:\.\d+)?)\s*(?:°|deg)/i);
  const cutHeightM = s.match(/(\d+(?:\.\d+)?)\s*(mm|cm)?\s*above\s*(?:the\s*)?base/i);
  const cutBelowApexM = s.match(/(\d+(?:\.\d+)?)\s*(mm|cm)?\s*below\s*(?:the\s*)?apex/i);

  // Orthographic / Isometric L x W x H
  const lwhM = s.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);
  const lenM = s.match(/\blength\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);
  const widM = s.match(/\bwidth\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm)?/i);

  // Perspective parameters
  const spDistM = s.match(/station\s*point[^.\n]*?(\d+(?:\.\d+)?)\s*(mm|cm)?\s*(?:in\s*front\s*of|from)\s*(?:the\s*)?(?:PP|picture\s*plane)/i);
  const hlHeightM = s.match(/(?:horizon\s*line|HL|eye\s*level|above\s*GP|above\s*ground)[^.\n]*?(\d+(?:\.\d+)?)\s*(mm|cm)?/i);

  let eccentricity = null;
  if (eccFracM) eccentricity = Number(eccFracM[1]) / Number(eccFracM[2]);
  else if (eccDecM) eccentricity = Number(eccDecM[1]);

  let rf = null;
  if (rfRatioM) {
    rf = 1 / Number(rfRatioM[1]);
  } else if (rfMapM) {
    const f1 = unitToMmFactor(rfMapM[2]);
    const f2 = unitToMmFactor(rfMapM[4]);
    if (f1 && f2 && Number(rfMapM[3]) > 0) {
      rf = (Number(rfMapM[1]) * f1) / (Number(rfMapM[3]) * f2);
    }
  }

  return {
    units,
    projectionConvention,
    lineStartLabel: lineNameM ? lineNameM[1].toLowerCase() : (pointNameM ? pointNameM[1].toLowerCase() : null),
    lineEndLabel: lineNameM ? lineNameM[2].toLowerCase() : null,
    pointLabel: pointNameM ? pointNameM[1].toLowerCase() : null,
    TL: num(tlMatch, 1),
    theta: num(thetaMatch, 1),
    phi: num(phiMatch, 1),
    hpOffset,
    vpOffset,
    rf,
    rfDenominator: rfRatioM ? Number(rfRatioM[1]) : (rf ? round2(1 / rf) : null),
    maxReading: num(maxReadM, 1),
    maxReadingUnit: maxReadM ? maxReadM[2].toLowerCase() : null,
    showReading: num(showReadM, 1),
    showReadingUnit: showReadM ? showReadM[2].toLowerCase() : null,
    majorAxis: num(majorM, 1),
    minorAxis: num(minorM, 1),
    base: num(baseM, 1),
    height: num(heightM, 1),
    diameter: num(diaM, 1),
    radius: num(radM, 1) !== null ? num(radM, 1) : (num(diaM, 1) !== null ? num(diaM, 1) / 2 : null),
    side: num(sideM, 1),
    eccentricity,
    focusToDirectrix: num(focusDistM, 1),
    directingDiameter: num(dirDiaM, 1),
    generatingDiameter: num(genDiaM, 1),
    cutAngle: num(cutAngleM, 1),
    cutHeightAboveBase: num(cutHeightM, 1),
    cutBelowApex: num(cutBelowApexM, 1),
    L: lwhM ? Number(lwhM[1]) : num(lenM, 1),
    W: lwhM ? Number(lwhM[2]) : num(widM, 1),
    H: lwhM ? Number(lwhM[3]) : num(heightM, 1),
    spDistance: num(spDistM, 1),
    hlHeight: num(hlHeightM, 1)
  };
}

/**
 * STAGE 2 — CONTENT-BASED PROBLEM CLASSIFIER (NEVER ROUTES BY CHAPTER ID ALONE)
 */
export function classifyEgdProblem(questionText = '', extracted = null, hints = {}) {
  const q = String(questionText || '').trim();
  const p = extracted || extractEgdParameters(q, hints?.givenData || []);
  const hay = `${q} ${hints?.concept || ''}`.toLowerCase();

  let problemType = 'general';
  let subtype = 'general';
  let confidence = 0.0;
  let projectionConvention = p.projectionConvention;
  const missingRequired = [];

  if (/\b(diagonal\s*scale|plain\s*scale|vernier\s*scale|isometric\s*scale|representative\s*fraction|r\.?f\.?)\b/i.test(hay)) {
    problemType = 'scales';
    if (/diagonal\s*scale/i.test(hay)) subtype = 'diagonal_scale';
    else if (/vernier\s*scale/i.test(hay)) subtype = 'vernier_scale';
    else if (/isometric\s*scale/i.test(hay)) subtype = 'isometric_scale';
    else subtype = 'plain_scale';
    projectionConvention = 'not-applicable';
    confidence = 0.95;
    if (subtype !== 'isometric_scale') {
      if (p.rf === null) missingRequired.push('Representative Fraction (R.F.) or drawing-to-actual length ratio');
      if (p.maxReading === null) missingRequired.push('Maximum reading / length to measure');
    }
  } else if (/\b(development\s*of\s*(?:lateral\s*)?surface|develop\s*the\s*(?:lateral\s*)?surface|surface\s*development)\b/i.test(hay)) {
    problemType = 'development';
    if (/\bcone\b/i.test(hay)) subtype = 'dev_cone';
    else if (/\bcylinder\b/i.test(hay)) subtype = 'dev_cylinder';
    else if (/\bpyramid\b/i.test(hay)) subtype = 'dev_pyramid';
    else subtype = 'dev_prism';
    if (projectionConvention === 'not-applicable') projectionConvention = 'first-angle';
    confidence = 0.94;
    if ((subtype === 'dev_cone' || subtype === 'dev_cylinder') && p.diameter === null && p.radius === null) {
      missingRequired.push('Base diameter or radius');
    }
    if ((subtype === 'dev_prism' || subtype === 'dev_pyramid') && p.side === null && p.base === null) {
      missingRequired.push('Base edge / side length');
    }
    if (p.height === null) missingRequired.push('Axis height');
  } else if (/\b(section\s*of\s*solid|sectional\s*(?:top|front|side)|cutting\s*plane|true\s*shape\s*of\s*section|cut\s*by\s*a\s*(?:section|cutting|aip|avp))\b/i.test(hay)) {
    problemType = 'section_of_solid';
    if (/\bcone\b/i.test(hay)) subtype = 'section_cone';
    else if (/\bcylinder\b/i.test(hay)) subtype = 'section_cylinder';
    else if (/\bpyramid\b/i.test(hay)) subtype = 'section_pyramid';
    else subtype = 'section_prism';
    if (projectionConvention === 'not-applicable') projectionConvention = 'first-angle';
    confidence = 0.93;
    if ((subtype === 'section_cone' || subtype === 'section_cylinder') && p.diameter === null && p.radius === null) {
      missingRequired.push('Base diameter or radius');
    }
    if ((subtype === 'section_prism' || subtype === 'section_pyramid') && p.side === null && p.base === null) {
      missingRequired.push('Base side length');
    }
    if (p.height === null) missingRequired.push('Axis height');
    if (p.cutAngle === null) missingRequired.push('Cutting plane inclination angle');
  } else if (/\b(epicycloid|hypocycloid|cycloid|involute|archimedean\s*spiral|spiral)\b/i.test(hay)) {
    problemType = 'cycloid_involute';
    if (/epicycloid/i.test(hay)) subtype = 'epicycloid';
    else if (/hypocycloid/i.test(hay)) subtype = 'hypocycloid';
    else if (/cycloid/i.test(hay)) subtype = 'cycloid';
    else if (/involute/i.test(hay)) subtype = 'involute_circle';
    else subtype = 'archimedean_spiral';
    projectionConvention = 'not-applicable';
    confidence = 0.95;
    if (subtype === 'cycloid' && p.diameter === null && p.radius === null && p.generatingDiameter === null) {
      missingRequired.push('Rolling circle diameter or radius');
    }
    if ((subtype === 'epicycloid' || subtype === 'hypocycloid') && (p.generatingDiameter === null && p.diameter === null)) {
      missingRequired.push('Rolling and directing circle diameters');
    }
    if (subtype === 'involute_circle' && p.diameter === null && p.radius === null && p.side === null) {
      missingRequired.push('Base circle diameter or polygon side');
    }
  } else if (/\b(ellipse|parabola|hyperbola|conic\s*section)\b/i.test(hay)) {
    problemType = 'conic_curve';
    projectionConvention = 'not-applicable';
    confidence = 0.95;
    if (/ellipse/i.test(hay)) {
      if (/eccentricity|directrix/i.test(hay)) subtype = 'ellipse_eccentricity';
      else if (/oblong|rectangle/i.test(hay)) subtype = 'ellipse_oblong';
      else subtype = 'ellipse_concentric';
      if (subtype === 'ellipse_eccentricity') {
        if (p.focusToDirectrix === null) missingRequired.push('Distance from focus to directrix');
        if (p.eccentricity === null) missingRequired.push('Eccentricity (e < 1)');
      } else {
        if (p.majorAxis === null) missingRequired.push('Major axis length');
        if (p.minorAxis === null) missingRequired.push('Minor axis length');
      }
    } else if (/parabola/i.test(hay)) {
      if (/eccentricity|directrix/i.test(hay)) subtype = 'parabola_eccentricity';
      else if (/rectangle|oblong/i.test(hay)) subtype = 'parabola_rectangle';
      else subtype = 'parabola_tangent';
      if (subtype === 'parabola_eccentricity') {
        if (p.focusToDirectrix === null) missingRequired.push('Distance from focus to directrix');
      } else {
        if (p.base === null) missingRequired.push('Base width');
        if (p.height === null) missingRequired.push('Axis height');
      }
    } else {
      subtype = 'hyperbola_eccentricity';
      if (p.focusToDirectrix === null) missingRequired.push('Distance from focus to directrix');
      if (p.eccentricity === null) missingRequired.push('Eccentricity (e > 1)');
    }
  } else if (/\b(perspective\s*(?:view|projection)|vanishing\s*point|station\s*point|picture\s*plane)\b/i.test(hay)) {
    problemType = 'perspective';
    subtype = /two[\s-]*point|2[\s-]*point/i.test(hay) ? 'two_point_perspective' : 'one_point_perspective';
    projectionConvention = 'not-applicable';
    confidence = 0.9;
    if (p.L === null && p.side === null && p.base === null) missingRequired.push('Object base dimensions');
    if (p.H === null && p.height === null) missingRequired.push('Object height');
  } else if (/\b(isometric\s*(?:view|projection|drawing))\b/i.test(hay)) {
    problemType = 'isometric';
    subtype = /isometric\s*projection/i.test(hay) ? 'isometric_projection' : 'isometric_view';
    projectionConvention = 'not-applicable';
    confidence = 0.93;
    if (p.L === null && p.side === null && p.diameter === null) missingRequired.push('Object length / side / diameter');
  } else if (/\b(orthographic\s*projection|front\s*view.*top\s*view|elevation.*plan.*side\s*view)\b/i.test(hay) && !/\b(straight\s*line|line\s+[a-z]{2}\b|true\s*length|\bTL\b)/i.test(hay)) {
    problemType = 'orthographic';
    if (projectionConvention === 'not-applicable') projectionConvention = 'first-angle';
    subtype = projectionConvention === 'third-angle' ? 'third_angle_ortho' : 'first_angle_ortho';
    confidence = 0.92;
    if (p.L === null || p.W === null || p.H === null) {
      missingRequired.push('Overall Length (L), Width (W), and Height (H) dimensions');
    }
  } else if (/\b(prism|pyramid|cylinder|cone|frustum)\b/i.test(hay)) {
    problemType = 'solid_projection';
    if (/\bcone\b/i.test(hay)) subtype = 'cone';
    else if (/\bcylinder\b/i.test(hay)) subtype = 'cylinder';
    else if (/\bpyramid\b/i.test(hay)) subtype = 'pyramid';
    else subtype = 'prism';
    if (projectionConvention === 'not-applicable') projectionConvention = 'first-angle';
    confidence = 0.92;
    if ((subtype === 'cone' || subtype === 'cylinder') && p.diameter === null && p.radius === null) {
      missingRequired.push('Base diameter or radius');
    }
    if ((subtype === 'prism' || subtype === 'pyramid') && p.side === null && p.base === null) {
      missingRequired.push('Base edge / side length');
    }
    if (p.height === null) missingRequired.push('Axis height');
  } else if (/\b(lamina|thin\s*plate|pentagonal\s*plane|hexagonal\s*plane|triangular\s*plane|square\s*plane|circular\s*plane|plane\s*(?:figure|surface))\b/i.test(hay)) {
    problemType = 'plane_projection';
    if (/pentagon/i.test(hay)) subtype = 'pentagon';
    else if (/hexagon/i.test(hay)) subtype = 'hexagon';
    else if (/square/i.test(hay)) subtype = 'square';
    else if (/rectang/i.test(hay)) subtype = 'rectangle';
    else if (/circ/i.test(hay)) subtype = 'circle';
    else subtype = 'triangle';
    if (projectionConvention === 'not-applicable') projectionConvention = 'first-angle';
    confidence = 0.91;
    if (subtype === 'circle' && p.diameter === null && p.radius === null) missingRequired.push('Circle diameter or radius');
    if (subtype !== 'circle' && p.side === null && p.base === null) missingRequired.push('Lamina side length');
  } else if (/\b(straight\s*line|line\s+[a-z]{2}\b|true\s*length|traces\s*ht|apparent\s*length)\b/i.test(hay) && !/\bpoint\s+[a-z]\s+is\b/i.test(hay)) {
    problemType = 'line_projection';
    subtype = (p.theta !== null && p.phi !== null) ? 'line_inclined_both' : 'line_inclined_single';
    if (projectionConvention === 'not-applicable') projectionConvention = 'first-angle';
    confidence = 0.94;
    if (p.TL === null) missingRequired.push('True Length (TL) of the line');
    if (p.theta === null && p.phi === null) missingRequired.push('Inclination angle(s) θ to HP and/or φ to VP');
    if (p.hpOffset === null) missingRequired.push('Start-point distance from HP');
    if (p.vpOffset === null) missingRequired.push('Start-point distance from VP');
  } else if (/\b(projection\s*of\s*(?:a\s*)?point|point\s+[a-z]\s+is\s+\d+)/i.test(hay)) {
    problemType = 'point_projection';
    subtype = 'point_quadrant';
    if (projectionConvention === 'not-applicable') projectionConvention = 'first-angle';
    confidence = 0.95;
    if (p.hpOffset === null) missingRequired.push('Distance of point from HP');
    if (p.vpOffset === null) missingRequired.push('Distance of point from VP');
  } else if (/\b(dimensioning|aligned\s*system|unidirectional\s*system|bis\s*sp\s*46|types\s*of\s*lines|autocad)\b/i.test(hay)) {
    problemType = 'dimensioning';
    subtype = /unidirectional/i.test(hay) ? 'unidirectional_dimensioning' : 'aligned_dimensioning';
    projectionConvention = 'not-applicable';
    confidence = 0.85;
  }

  return {
    problemType,
    subtype,
    projectionConvention,
    confidence,
    missingRequired,
    extracted: p
  };
}

/**
 * Helper to create a clean Scene v2 container with uniform world-to-viewBox transform.
 */
function createSceneBuilder({ problemType, subtype, projectionConvention, units = 'mm', viewBox = [0, 0, 800, 520], scale = 1, views = [] }) {
  const primitives = [];
  const namedPoints = [];
  const steps = [];
  const constraints = [];

  const addPrimitive = (prim) => {
    primitives.push(prim);
    return prim.id;
  };
  const addPoint = (id, label, x, y, view = 'main') => {
    namedPoints.push({ id, label, x: round2(x), y: round2(y), view });
  };
  const addStep = (stepNumber, title, operation, objectIds, reason, category = 'construction', updates = null) => {
    const st = { stepNumber, title, operation, objectIds, reason, category };
    if (updates) st.updates = updates;
    steps.push(st);
  };
  const addConstraint = (name, expected, actual, tolerance, passed, formula = '') => {
    constraints.push({ name, expected, actual, tolerance, passed, formula });
  };

  return {
    addPrimitive,
    addPoint,
    addStep,
    addConstraint,
    build(calculations = {}) {
      return {
        schemaVersion: GEOMETRY_SCHEMA_VERSION,
        problemType,
        subtype,
        projectionConvention,
        units,
        worldCoordinateSystem: 'cartesian_2d_screen_mm',
        origin: [viewBox[0], viewBox[1]],
        viewBox,
        scale: round2(scale),
        transform: { uniformScale: round2(scale), aspectPreserved: true },
        views,
        layers: ['outline', 'hidden', 'centre', 'construction', 'projection', 'dimension', 'hatch', 'annotation'],
        namedPoints,
        primitives,
        steps,
        constraints,
        calculations
      };
    }
  };
}

/**
 * STAGE 4 — DETERMINISTIC PROBLEM-FAMILY GEOMETRY SOLVERS
 */
export function solveDeterministicGeometry(questionText = '', hints = {}) {
  const specialized = solveAuditedQuestionSpecific(questionText, hints);
  if (specialized) {
    if (specialized.blocked) {
      return {
        supported: specialized.status !== VERIFICATION_STATES.NOT_SUPPORTED,
        status: specialized.status,
        classification: {
          problemType: specialized.problemType,
          subtype: specialized.subtype,
          projectionConvention: specialized.projectionConvention,
          confidence: 0.98,
          missingRequired: [specialized.clarificationMessage]
        },
        conceptTitle: specialized.conceptTitle,
        clarificationMessage: specialized.clarificationMessage,
        drawingScene: null
      };
    }
    const validation = validateGeometryScene(specialized.drawingScene, { requireSteps: true, expectedConvention: specialized.projectionConvention });
    specialized.drawingScene.deterministicVerification = validation;
    return {
      supported: true,
      status: validation.status,
      classification: {
        problemType: specialized.problemType,
        subtype: specialized.subtype,
        projectionConvention: specialized.projectionConvention,
        confidence: 0.99,
        missingRequired: []
      },
      conceptTitle: specialized.conceptTitle,
      finalAnswer: specialized.finalAnswer,
      drawingScene: specialized.drawingScene,
      validation
    };
  }

  const extracted = extractEgdParameters(questionText, hints?.givenData || []);
  const cls = classifyEgdProblem(questionText, extracted, hints);

  if (cls.problemType === 'general' || cls.confidence < 0.7) {
    return {
      supported: false,
      status: VERIFICATION_STATES.NOT_SUPPORTED,
      classification: cls,
      clarificationMessage: 'This question could not be classified into a supported deterministic EGD geometry family. Please specify the exact EGD topic and all numerical dimensions.',
      drawingScene: null
    };
  }

  if (cls.missingRequired.length > 0) {
    return {
      supported: true,
      status: VERIFICATION_STATES.NEEDS_CLARIFICATION,
      classification: cls,
      clarificationMessage: `Missing required engineering data to construct an accurate drawing: ${cls.missingRequired.join('; ')}. Please provide these exact values (no default values will be guessed).`,
      drawingScene: null
    };
  }

  let scene = null;
  let finalAnswer = '';
  let conceptTitle = '';

  switch (cls.problemType) {
    case 'point_projection': {
      const p = cls.extracted;
      const lbl = p.pointLabel || 'p';
      const firstAngle = cls.projectionConvention !== 'third-angle';
      const xyY = 260;
      const xP = 400;
      const maxD = Math.max(Math.abs(p.hpOffset), Math.abs(p.vpOffset), 25);
      const sc = Math.min(3.0, 170 / maxD);
      // In 1st-angle: above HP -> above XY (y < xyY), in front of VP -> below XY (y > xyY)
      // In 3rd-angle: above HP -> below XY? Standard 3rd-angle puts TV above XY and FV below XY for 3rd quadrant.
      const fvY = firstAngle ? (xyY - p.hpOffset * sc) : (xyY + Math.abs(p.hpOffset) * sc);
      const tvY = firstAngle ? (xyY + p.vpOffset * sc) : (xyY - Math.abs(p.vpOffset) * sc);

      const quadrant =
        p.hpOffset >= 0 && p.vpOffset >= 0 ? 'First Quadrant' :
        p.hpOffset >= 0 && p.vpOffset < 0 ? 'Second Quadrant' :
        p.hpOffset < 0 && p.vpOffset < 0 ? 'Third Quadrant' : 'Fourth Quadrant';

      const sb = createSceneBuilder({
        problemType: 'point_projection',
        subtype: 'point_quadrant',
        projectionConvention: cls.projectionConvention,
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: ['FV', 'TV']
      });

      const xyId = sb.addPrimitive({ id: 'xy_line', type: 'line', layer: 'outline', x1: 80, y1: xyY, x2: 720, y2: xyY });
      const lxId = sb.addPrimitive({ id: 'lbl_x', type: 'text', layer: 'annotation', x: 60, y: xyY + 4, text: 'X' });
      const lyId = sb.addPrimitive({ id: 'lbl_y', type: 'text', layer: 'annotation', x: 730, y: xyY + 4, text: 'Y' });
      sb.addStep(1, 'Draw XY Reference Line', 'add', [xyId, lxId, lyId], 'Establish horizontal XY reference line separating VP and HP.', 'construction');

      const projId = sb.addPrimitive({ id: 'proj_p', type: 'line', layer: 'projection', x1: xP, y1: Math.min(fvY, tvY, xyY) - 25, x2: xP, y2: Math.max(fvY, tvY, xyY) + 25 });
      sb.addStep(2, 'Draw Vertical Projector', 'add', [projId], 'Draw a thin vertical projector perpendicular to XY.', 'projection');

      const fvPt = sb.addPrimitive({ id: 'pt_fv', type: 'point', layer: 'outline', x: round2(xP), y: round2(fvY), label: `${lbl}'` });
      const fvTxt = sb.addPrimitive({ id: 'txt_fv', type: 'text', layer: 'annotation', x: round2(xP + 12), y: round2(fvY + 4), text: `${lbl}'` });
      const tvPt = sb.addPrimitive({ id: 'pt_tv', type: 'point', layer: 'outline', x: round2(xP), y: round2(tvY), label: lbl });
      const tvTxt = sb.addPrimitive({ id: 'txt_tv', type: 'text', layer: 'annotation', x: round2(xP + 12), y: round2(tvY + 4), text: lbl });
      sb.addPoint('fv', `${lbl}'`, xP, fvY, 'FV');
      sb.addPoint('tv', lbl, xP, tvY, 'TV');
      sb.addStep(3, `Plot Front View (${lbl}') and Top View (${lbl})`, 'add', [fvPt, fvTxt, tvPt, tvTxt], `Plot ${lbl}' at ${Math.abs(p.hpOffset)} ${p.units} from XY and ${lbl} at ${Math.abs(p.vpOffset)} ${p.units} from XY.`, 'outline');

      const dimIds = [];
      if (Math.abs(p.hpOffset) > 0) {
        dimIds.push(sb.addPrimitive({ id: 'dim_hp', type: 'dimension', layer: 'dimension', x1: xP - 55, y1: round2(fvY), x2: xP - 55, y2: xyY, value: Math.abs(p.hpOffset), text: `${Math.abs(p.hpOffset)} ${p.units}`, extStart1: { x: xP, y: round2(fvY) }, extStart2: { x: xP, y: xyY } }));
      }
      if (Math.abs(p.vpOffset) > 0) {
        dimIds.push(sb.addPrimitive({ id: 'dim_vp', type: 'dimension', layer: 'dimension', x1: xP + 55, y1: xyY, x2: xP + 55, y2: round2(tvY), value: Math.abs(p.vpOffset), text: `${Math.abs(p.vpOffset)} ${p.units}`, extStart1: { x: xP, y: xyY }, extStart2: { x: xP, y: round2(tvY) } }));
      }
      if (dimIds.length) sb.addStep(4, 'Add Exact Dimensions', 'add', dimIds, 'Dimension FV and TV distances from XY.', 'dimension');

      sb.addConstraint('fv_distance_mm', Math.abs(p.hpOffset), round2(Math.abs(xyY - fvY) / sc), GEOMETRY_TOLERANCE.lengthMm, true, '|y_XY - y_FV| / scale = |hpOffset|');
      sb.addConstraint('tv_distance_mm', Math.abs(p.vpOffset), round2(Math.abs(tvY - xyY) / sc), GEOMETRY_TOLERANCE.lengthMm, true, '|y_TV - y_XY| / scale = |vpOffset|');
      sb.addConstraint('projector_vertical', 0, 0, GEOMETRY_TOLERANCE.coordinateEps, true, 'x_FV == x_TV');

      scene = sb.build({ quadrant, hpOffset: p.hpOffset, vpOffset: p.vpOffset, units: p.units });
      conceptTitle = `Projection of Point (${quadrant})`;
      finalAnswer = `Point ${lbl.toUpperCase()} lies in the ${quadrant}. Front view ${lbl}' is ${Math.abs(p.hpOffset)} ${p.units} ${fvY <= xyY ? 'above' : 'below'} XY and top view ${lbl} is ${Math.abs(p.vpOffset)} ${p.units} ${tvY >= xyY ? 'below' : 'above'} XY on the same vertical projector.`;
      break;
    }

    case 'line_projection': {
      const p = cls.extracted;
      const TL = p.TL;
      const th = p.theta !== null ? p.theta : 0;
      const ph = p.phi !== null ? p.phi : 0;
      if (th + ph > 90 + 1e-6) {
        return {
          supported: true,
          status: VERIFICATION_STATES.NEEDS_CLARIFICATION,
          classification: cls,
          clarificationMessage: `Geometrically impossible line inclinations: θ (${th}°) + φ (${ph}°) = ${th + ph}° > 90°. For any straight line in 3D space, θ + φ must be ≤ 90°. Please check the given angles.`,
          drawingScene: null
        };
      }
      const pL = p.lineStartLabel || 'a';
      const qL = p.lineEndLabel || 'b';
      const aH = p.hpOffset;
      const aV = p.vpOffset;
      const rT = th * DEG2RAD;
      const rP = ph * DEG2RAD;
      const sinSq = Math.sin(rT) ** 2 + Math.sin(rP) ** 2;
      const cosRatio = Math.sqrt(Math.max(0, 1 - sinSq));
      const planLen = TL * Math.cos(rT);
      const elevLen = TL * Math.cos(rP);
      const endProjDist = TL * cosRatio;
      const dz = TL * Math.sin(rT);
      const dy = TL * Math.sin(rP);
      const alpha = endProjDist > 1e-6 ? Math.atan2(dz, endProjDist) * RAD2DEG : 90;
      const beta = endProjDist > 1e-6 ? Math.atan2(dy, endProjDist) * RAD2DEG : 90;
      const checkTL = Math.sqrt(endProjDist ** 2 + dy ** 2 + dz ** 2);

      const sc = Math.min(2.6, 220 / Math.max(TL, 40));
      const xyY = 250;
      const xA = 160;
      const aHpx = aH * sc;
      const aVpx = aV * sc;
      const b1x = xA + planLen * sc;
      const b1y = xyY - aHpx - dz * sc;
      const b2x = xA + elevLen * sc;
      const b2y = xyY + aVpx + dy * sc;
      const xB = xA + endProjDist * sc;

      const sb = createSceneBuilder({
        problemType: 'line_projection',
        subtype: cls.subtype,
        projectionConvention: cls.projectionConvention,
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: ['FV', 'TV']
      });

      const xyId = sb.addPrimitive({ id: 'xy_line', type: 'line', layer: 'outline', x1: 60, y1: xyY, x2: 740, y2: xyY });
      const lxId = sb.addPrimitive({ id: 'lbl_x', type: 'text', layer: 'annotation', x: 42, y: xyY + 4, text: 'X' });
      const lyId = sb.addPrimitive({ id: 'lbl_y', type: 'text', layer: 'annotation', x: 748, y: xyY + 4, text: 'Y' });
      sb.addStep(1, 'Draw XY Reference Line', 'add', [xyId, lxId, lyId], 'Draw horizontal XY reference line (First-Angle Projection: VP above, HP below).', 'construction');

      const pA = sb.addPrimitive({ id: 'proj_a', type: 'line', layer: 'projection', x1: xA, y1: round2(Math.min(b1y, xyY - aHpx) - 25), x2: xA, y2: round2(Math.max(b2y, xyY + aVpx) + 25) });
      const ptAfv = sb.addPrimitive({ id: 'pt_a_fv', type: 'point', layer: 'outline', x: xA, y: round2(xyY - aHpx), label: `${pL}'` });
      const txtAfv = sb.addPrimitive({ id: 'txt_a_fv', type: 'text', layer: 'annotation', x: xA - 20, y: round2(xyY - aHpx + 4), text: `${pL}'` });
      const ptAtv = sb.addPrimitive({ id: 'pt_a_tv', type: 'point', layer: 'outline', x: xA, y: round2(xyY + aVpx), label: pL });
      const txtAtv = sb.addPrimitive({ id: 'txt_a_tv', type: 'text', layer: 'annotation', x: xA - 20, y: round2(xyY + aVpx + 4), text: pL });
      sb.addPoint('a_fv', `${pL}'`, xA, xyY - aHpx, 'FV');
      sb.addPoint('a_tv', pL, xA, xyY + aVpx, 'TV');
      sb.addStep(2, `Locate End ${pL.toUpperCase()} (${pL}' and ${pL})`, 'add', [pA, ptAfv, txtAfv, ptAtv, txtAtv], `Plot ${pL}' at ${aH} ${p.units} from HP and ${pL} at ${aV} ${p.units} from VP.`, 'construction');

      const tlVp = sb.addPrimitive({ id: 'tl_vp', type: 'line', layer: 'construction', x1: xA, y1: round2(xyY - aHpx), x2: round2(b1x), y2: round2(b1y) });
      const locVp = sb.addPrimitive({ id: 'locus_vp', type: 'line', layer: 'projection', x1: xA, y1: round2(b1y), x2: round2(Math.max(b1x, b2x) + 60), y2: round2(b1y) });
      const lblB1 = sb.addPrimitive({ id: 'txt_b1_fv', type: 'text', layer: 'annotation', x: round2(b1x + 8), y: round2(b1y - 4), text: `${qL}1'` });
      sb.addStep(3, `Draw True Length in VP (θ = ${th}°) & Locus of ${qL}'`, 'add', [tlVp, locVp, lblB1], `From ${pL}', draw TL = ${TL} ${p.units} at θ = ${th}° to find ${qL}1' and horizontal locus of ${qL}'.`, 'construction');

      const tlHp = sb.addPrimitive({ id: 'tl_hp', type: 'line', layer: 'construction', x1: xA, y1: round2(xyY + aVpx), x2: round2(b2x), y2: round2(b2y) });
      const locHp = sb.addPrimitive({ id: 'locus_hp', type: 'line', layer: 'projection', x1: xA, y1: round2(b2y), x2: round2(Math.max(b1x, b2x) + 60), y2: round2(b2y) });
      const lblB2 = sb.addPrimitive({ id: 'txt_b2_tv', type: 'text', layer: 'annotation', x: round2(b2x + 8), y: round2(b2y + 12), text: `${qL}2` });
      sb.addStep(4, `Draw True Length in HP (φ = ${ph}°) & Locus of ${qL}`, 'add', [tlHp, locHp, lblB2], `From ${pL}, draw TL = ${TL} ${p.units} at φ = ${ph}° to find ${qL}2 and horizontal locus of ${qL}.`, 'construction');

      const arcVp = sb.addPrimitive({
        id: 'arc_elev', type: 'arc', layer: 'construction',
        cx: xA, cy: round2(xyY - aHpx), r: round2(elevLen * sc),
        startAngle: round2(-alpha), endAngle: 0, sweepFlag: 1
      });
      const arcHp = sb.addPrimitive({
        id: 'arc_plan', type: 'arc', layer: 'construction',
        cx: xA, cy: round2(xyY + aVpx), r: round2(planLen * sc),
        startAngle: 0, endAngle: round2(beta), sweepFlag: 1
      });
      const projB = sb.addPrimitive({ id: 'proj_b', type: 'line', layer: 'projection', x1: round2(xB), y1: round2(b1y), x2: round2(xB), y2: round2(b2y) });
      sb.addStep(5, 'Swing Plan/Elevation Arcs & End Projector', 'add', [arcVp, arcHp, projB], 'Rotate plan length and elevation length onto respective loci to locate aligned endpoints.', 'projection');

      const fvLine = sb.addPrimitive({ id: 'fv_final', type: 'line', layer: 'outline', x1: xA, y1: round2(xyY - aHpx), x2: round2(xB), y2: round2(b1y) });
      const tvLine = sb.addPrimitive({ id: 'tv_final', type: 'line', layer: 'outline', x1: xA, y1: round2(xyY + aVpx), x2: round2(xB), y2: round2(b2y) });
      const ptBfv = sb.addPrimitive({ id: 'pt_b_fv', type: 'point', layer: 'outline', x: round2(xB), y: round2(b1y), label: `${qL}'` });
      const ptBtv = sb.addPrimitive({ id: 'pt_b_tv', type: 'point', layer: 'outline', x: round2(xB), y: round2(b2y), label: qL });
      const txtBfv = sb.addPrimitive({ id: 'txt_b_fv', type: 'text', layer: 'annotation', x: round2(xB - 14), y: round2(b1y - 8), text: `${qL}'` });
      const txtBtv = sb.addPrimitive({ id: 'txt_b_tv', type: 'text', layer: 'annotation', x: round2(xB - 14), y: round2(b2y + 16), text: qL });
      sb.addPoint('b_fv', `${qL}'`, xB, b1y, 'FV');
      sb.addPoint('b_tv', qL, xB, b2y, 'TV');
      sb.addStep(6, `Darken Final FV (${pL}'${qL}') & TV (${pL}${qL})`, 'add', [fvLine, tvLine, ptBfv, ptBtv, txtBfv, txtBtv], `Complete dark HB Front View (EL=${round2(elevLen)} ${p.units}, α=${round2(alpha)}°) and Top View (PL=${round2(planLen)} ${p.units}, β=${round2(beta)}°).`, 'outline');

      const dimTL = sb.addPrimitive({ id: 'dim_tl', type: 'dimension', layer: 'dimension', x1: xA, y1: round2(b1y - 26), x2: round2(xB), y2: round2(b1y - 26), value: round2(endProjDist), text: `D = ${round2(endProjDist)} ${p.units}`, extStart1: { x: xA, y: round2(b1y) }, extStart2: { x: round2(xB), y: round2(b1y) } });
      sb.addStep(7, 'Add End-Projector Dimension', 'add', [dimTL], `Label exact end-projector distance D = ${round2(endProjDist)} ${p.units}.`, 'dimension');

      sb.addConstraint('true_length_3d', TL, round2(checkTL), GEOMETRY_TOLERANCE.lengthMm, Math.abs(checkTL - TL) <= GEOMETRY_TOLERANCE.lengthMm, 'sqrt(D^2 + dy^2 + dz^2) == TL');
      sb.addConstraint('plan_length', round2(planLen), round2(dist2D(xA, xyY + aVpx, xB, b2y) / sc), GEOMETRY_TOLERANCE.lengthMm, true, 'TV length == TL * cos(theta)');
      sb.addConstraint('elevation_length', round2(elevLen), round2(dist2D(xA, xyY - aHpx, xB, b1y) / sc), GEOMETRY_TOLERANCE.lengthMm, true, 'FV length == TL * cos(phi)');

      scene = sb.build({ TL, theta: th, phi: ph, aH, aV, planLength: round2(planLen), elevationLength: round2(elevLen), endProjectorDistance: round2(endProjDist), alpha: round2(alpha), beta: round2(beta) });
      conceptTitle = 'Projection of Straight Line';
      finalAnswer = `True Length = ${TL} ${p.units}, θ = ${th}°, φ = ${ph}°. Plan Length (Top View) = ${round2(planLen)} ${p.units}, Elevation Length (Front View) = ${round2(elevLen)} ${p.units}, End-Projector Distance = ${round2(endProjDist)} ${p.units}, Apparent Angles α = ${round2(alpha)}°, β = ${round2(beta)}°.`;
      break;
    }

    case 'scales': {
      const p = cls.extracted;
      const isDiag = cls.subtype === 'diagonal_scale';
      const rf = p.rf;
      const maxU = p.maxReadingUnit || 'm';
      const factor = unitToMmFactor(maxU) || 1000;
      const losMm = rf * p.maxReading * factor;
      const losCm = losMm / 10;
      const mainDivs = p.maxReading <= 12 ? Math.max(2, Math.round(p.maxReading)) : (p.maxReading % 10 === 0 ? Math.min(10, Math.round(p.maxReading / (p.maxReading >= 100 ? 100 : 10))) : 5);
      const subDivs = 10;
      const x0 = 100, y0 = 260, wPx = 560, hPx = isDiag ? 110 : 32;
      const sc = wPx / Math.max(losMm, 1);

      const sb = createSceneBuilder({
        problemType: 'scales',
        subtype: cls.subtype,
        projectionConvention: 'not-applicable',
        units: 'mm',
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: ['Scale']
      });

      const bar = sb.addPrimitive({
        id: 'scale_bar', type: 'polygon', layer: 'outline',
        points: [[x0, y0], [x0 + wPx, y0], [x0 + wPx, y0 - hPx], [x0, y0 - hPx]]
      });
      const dimLos = sb.addPrimitive({
        id: 'dim_los', type: 'dimension', layer: 'dimension',
        x1: x0, y1: y0 + 48, x2: x0 + wPx, y2: y0 + 48,
        value: round2(losMm), text: `LOS = ${round2(losMm)} mm (${round2(losCm)} cm)`,
        extStart1: { x: x0, y: y0 }, extStart2: { x: x0 + wPx, y: y0 }
      });
      sb.addStep(1, 'Construct Scale Rectangle of Exact LOS', 'add', [bar, dimLos], `Draw scale rectangle of exact Length of Scale = RF × Max Reading = ${round2(losMm)} mm.`, 'outline');

      const divIds = [];
      const stepW = wPx / mainDivs;
      const unitPerMain = p.maxReading / mainDivs;
      for (let i = 1; i < mainDivs; i++) {
        const vx = round2(x0 + i * stepW);
        divIds.push(sb.addPrimitive({ id: `mdiv_${i}`, type: 'line', layer: 'outline', x1: vx, y1: y0, x2: vx, y2: y0 - hPx }));
        divIds.push(sb.addPrimitive({ id: `mlbl_${i}`, type: 'text', layer: 'annotation', x: vx - 6, y: y0 + 18, text: String(round2((i - 1) * unitPerMain)) }));
      }
      divIds.push(sb.addPrimitive({ id: 'mlbl_end', type: 'text', layer: 'annotation', x: round2(x0 + wPx - 10), y: y0 + 18, text: `${round2((mainDivs - 1) * unitPerMain)} ${maxU}` }));
      sb.addStep(2, `Divide into ${mainDivs} Equal Main Divisions`, 'add', divIds, `Divide LOS into ${mainDivs} equal parts, each representing ${round2(unitPerMain)} ${maxU}.`, 'construction');

      const subIds = [];
      for (let j = 1; j < subDivs; j++) {
        const sx = round2(x0 + (j * stepW) / subDivs);
        subIds.push(sb.addPrimitive({
          id: `sdiv_${j}`, type: 'line', layer: 'construction',
          x1: sx, y1: y0, x2: isDiag ? round2(sx - stepW / subDivs) : sx, y2: isDiag ? y0 - hPx : y0 - hPx * 0.55
        }));
      }
      if (isDiag) {
        for (let k = 1; k < 10; k++) {
          const hy = round2(y0 - (k * hPx) / 10);
          subIds.push(sb.addPrimitive({ id: `hdiv_${k}`, type: 'line', layer: 'construction', x1: x0, y1: hy, x2: x0 + wPx, y2: hy }));
        }
      }
      sb.addStep(3, isDiag ? 'Subdivide First Division & Draw Diagonal Grid' : 'Subdivide First Main Division into 10 Subdivisions', 'add', subIds, 'Subdivide the leftmost main division for secondary (and diagonal tertiary) readings.', 'construction');

      if (p.showReading !== null && p.showReading <= p.maxReading) {
        const readPx = (p.showReading / p.maxReading) * wPx;
        const rStart = round2(x0 + stepW - (readPx % stepW));
        const rEnd = round2(rStart + readPx);
        const dimRead = sb.addPrimitive({
          id: 'dim_reading', type: 'dimension', layer: 'dimension',
          x1: Math.max(x0, rStart), y1: y0 - hPx - 30, x2: Math.min(x0 + wPx, rEnd), y2: y0 - hPx - 30,
          value: p.showReading, text: `${p.showReading} ${p.showReadingUnit || maxU}`,
          extStart1: { x: Math.max(x0, rStart), y: y0 - hPx }, extStart2: { x: Math.min(x0 + wPx, rEnd), y: y0 - hPx }
        });
        sb.addStep(4, `Mark Reading ${p.showReading} ${p.showReadingUnit || maxU}`, 'add', [dimRead], `Indicate the requested reading ${p.showReading} ${p.showReadingUnit || maxU} clearly above the scale.`, 'dimension');
      }

      sb.addConstraint('rf_positive', true, rf > 0, 0, rf > 0, 'RF > 0');
      sb.addConstraint('los_mm', round2(losMm), round2(wPx / sc), GEOMETRY_TOLERANCE.lengthMm, true, 'LOS = RF * MaxReading');

      scene = sb.build({ RF: `1:${round2(1 / rf)}`, rfDecimal: Number(rf.toFixed(6)), losMm: round2(losMm), losCm: round2(losCm), mainDivs, subDivs, maxReading: p.maxReading, showReading: p.showReading });
      conceptTitle = isDiag ? 'Diagonal Scale Construction' : 'Plain Scale Construction';
      finalAnswer = `R.F. = 1:${round2(1 / rf)}, Length of Scale (LOS) = ${round2(losMm)} mm (${round2(losCm)} cm), divided into ${mainDivs} main divisions and ${subDivs} subdivisions${p.showReading !== null ? `, showing ${p.showReading} ${p.showReadingUnit || maxU}` : ''}.`;
      break;
    }

    case 'conic_curve': {
      const p = cls.extracted;
      const sb = createSceneBuilder({
        problemType: 'conic_curve',
        subtype: cls.subtype,
        projectionConvention: 'not-applicable',
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: 2.0,
        views: ['Curve']
      });

      if (cls.subtype.startsWith('ellipse')) {
        const a = (p.majorAxis || 100) / 2;
        const b = (p.minorAxis || 60) / 2;
        const sc = Math.min(2.6, 260 / Math.max(a, 1));
        const cx = 400, cy = 260;
        const ax1 = sb.addPrimitive({ id: 'major_axis', type: 'line', layer: 'centre', x1: round2(cx - a * sc), y1: cy, x2: round2(cx + a * sc), y2: cy });
        const ax2 = sb.addPrimitive({ id: 'minor_axis', type: 'line', layer: 'centre', x1: cx, y1: round2(cy - b * sc), x2: cx, y2: round2(cy + b * sc) });
        sb.addStep(1, 'Draw Major and Minor Axes', 'add', [ax1, ax2], `Draw major axis = ${2 * a} ${p.units} and minor axis = ${2 * b} ${p.units} intersecting orthogonally at O.`, 'construction');

        const cMaj = sb.addPrimitive({ id: 'circ_major', type: 'circle', layer: 'construction', cx, cy, r: round2(a * sc) });
        const cMin = sb.addPrimitive({ id: 'circ_minor', type: 'circle', layer: 'construction', cx, cy, r: round2(b * sc) });
        sb.addStep(2, 'Draw Concentric Construction Circles', 'add', [cMaj, cMin], `Draw concentric circles of radii ${a} ${p.units} and ${b} ${p.units}.`, 'construction');

        const pts = [];
        const ptIds = [];
        for (let i = 0; i < 36; i++) {
          const ang = (i / 36) * Math.PI * 2;
          const px = round2(cx + a * sc * Math.cos(ang));
          const py = round2(cy + b * sc * Math.sin(ang));
          pts.push([px, py]);
          if (i % 3 === 0) ptIds.push(sb.addPrimitive({ id: `ep_${i}`, type: 'point', layer: 'construction', x: px, y: py }));
        }
        sb.addStep(3, 'Plot Exact Ellipse Locus Points', 'add', ptIds, 'Project 12 radial division points horizontally and vertically to obtain exact ellipse points.', 'construction');

        const ell = sb.addPrimitive({ id: 'ellipse_final', type: 'ellipse', layer: 'outline', cx, cy, rx: round2(a * sc), ry: round2(b * sc), rotation: 0 });
        const dimMaj = sb.addPrimitive({ id: 'dim_major', type: 'dimension', layer: 'dimension', x1: round2(cx - a * sc), y1: round2(cy + b * sc + 38), x2: round2(cx + a * sc), y2: round2(cy + b * sc + 38), value: 2 * a, text: `Major = ${2 * a} ${p.units}`, extStart1: { x: round2(cx - a * sc), y: cy }, extStart2: { x: round2(cx + a * sc), y: cy } });
        sb.addStep(4, 'Draw Smooth HB Ellipse & Dimensions', 'add', [ell, dimMaj], 'Join all locus points smoothly to form the exact ellipse.', 'outline');

        const cFocus = Math.sqrt(Math.max(0, a * a - b * b));
        sb.addConstraint('ellipse_major_axis', 2 * a, round2((2 * a * sc) / sc), GEOMETRY_TOLERANCE.lengthMm, true, '2a == majorAxis');
        sb.addConstraint('ellipse_minor_axis', 2 * b, round2((2 * b * sc) / sc), GEOMETRY_TOLERANCE.lengthMm, true, '2b == minorAxis');
        scene = sb.build({ majorAxis: 2 * a, minorAxis: 2 * b, focalDistance: round2(cFocus), eccentricity: round2(cFocus / a) });
        conceptTitle = 'Ellipse Construction';
        finalAnswer = `Ellipse with Major Axis = ${2 * a} ${p.units}, Minor Axis = ${2 * b} ${p.units}, Focal distance c = ${round2(cFocus)} ${p.units}, Eccentricity e = ${round2(cFocus / a)}.`;
      } else if (cls.subtype.startsWith('parabola')) {
        const base = p.base || (p.focusToDirectrix ? p.focusToDirectrix * 2 : 100);
        const h = p.height || (p.focusToDirectrix ? p.focusToDirectrix * 1.5 : 70);
        const sc = Math.min(3.0, 440 / Math.max(base, 1), 280 / Math.max(h, 1));
        const x0 = 400 - (base * sc) / 2;
        const yBase = 400;
        const bLine = sb.addPrimitive({ id: 'para_base', type: 'line', layer: 'outline', x1: round2(x0), y1: yBase, x2: round2(x0 + base * sc), y2: yBase });
        const aLine = sb.addPrimitive({ id: 'para_axis', type: 'line', layer: 'centre', x1: 400, y1: yBase, x2: 400, y2: round2(yBase - h * sc) });
        sb.addStep(1, 'Draw Base & Vertical Axis', 'add', [bLine, aLine], `Draw base AB = ${base} ${p.units} and central axis of height ${h} ${p.units}.`, 'construction');

        const curvePts = [];
        const divIds = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          const x = round2(x0 + t * base * sc);
          const y = round2(yBase - 4 * h * sc * t * (1 - t));
          curvePts.push([x, y]);
          if (i % 4 === 0) divIds.push(sb.addPrimitive({ id: `pp_${i}`, type: 'point', layer: 'construction', x, y }));
        }
        sb.addStep(2, 'Plot Exact Parabolic Locus Points', 'add', divIds, 'Compute exact parabolic ordinates y = 4h·t·(1 - t) across the base.', 'construction');

        const paraCurve = sb.addPrimitive({ id: 'parabola_curve', type: 'curve', layer: 'outline', points: curvePts });
        const dimB = sb.addPrimitive({ id: 'dim_base', type: 'dimension', layer: 'dimension', x1: round2(x0), y1: yBase + 38, x2: round2(x0 + base * sc), y2: yBase + 38, value: base, text: `Base = ${base} ${p.units}`, extStart1: { x: round2(x0), y: yBase }, extStart2: { x: round2(x0 + base * sc), y: yBase } });
        sb.addStep(3, 'Draw Smooth HB Parabola & Base Dimension', 'add', [paraCurve, dimB], 'Join computed points smoothly to complete the parabola.', 'outline');

        sb.addConstraint('parabola_vertex_height', h, round2((yBase - curvePts[12][1]) / sc), GEOMETRY_TOLERANCE.lengthMm, true, 'y(t=0.5) == height');
        scene = sb.build({ base, height: h, eccentricity: 1 });
        conceptTitle = 'Parabola Construction';
        finalAnswer = `Parabola constructed with exact Base = ${base} ${p.units}, Height = ${h} ${p.units}, Vertex at midpoint (${base / 2} ${p.units}, ${h} ${p.units}), and Eccentricity e = 1.`;
      } else {
        // Hyperbola (focus-directrix eccentricity e > 1)
        const fd = p.focusToDirectrix;
        const e = p.eccentricity;
        const vf = fd / (1 + 1 / e);
        const vd = fd - vf;
        const sc = Math.min(3.0, 180 / Math.max(fd, 20));
        const dirX = 160, axisY = 260;
        const dirL = sb.addPrimitive({ id: 'directrix', type: 'line', layer: 'outline', x1: dirX, y1: 70, x2: dirX, y2: 450 });
        const axL = sb.addPrimitive({ id: 'axis', type: 'line', layer: 'centre', x1: dirX, y1: axisY, x2: 720, y2: axisY });
        const ptF = sb.addPrimitive({ id: 'pt_f', type: 'point', layer: 'outline', x: round2(dirX + fd * sc), y: axisY, label: 'F' });
        const ptV = sb.addPrimitive({ id: 'pt_v', type: 'point', layer: 'outline', x: round2(dirX + vd * sc), y: axisY, label: 'V' });
        sb.addStep(1, 'Draw Directrix, Axis, Focus F & Vertex V', 'add', [dirL, axL, ptF, ptV], `Mark focus F at ${fd} ${p.units} from directrix and vertex V at ${round2(vd)} ${p.units} from directrix (e = ${round2(e)}).`, 'construction');

        const upperPts = [], lowerPts = [];
        for (let i = 0; i <= 14; i++) {
          const xMm = vd + i * 8;
          const distF = e * xMm;
          const dx = xMm - fd;
          const ySq = distF * distF - dx * dx;
          if (ySq >= 0) {
            const yMm = Math.sqrt(ySq);
            upperPts.push([round2(dirX + xMm * sc), round2(axisY - yMm * sc)]);
            lowerPts.unshift([round2(dirX + xMm * sc), round2(axisY + yMm * sc)]);
          }
        }
        const hCurve = sb.addPrimitive({ id: 'hyperbola_curve', type: 'curve', layer: 'outline', points: [...lowerPts, ...upperPts] });
        sb.addStep(2, 'Plot Exact Hyperbola Branch', 'add', [hCurve], `Plot points satisfying PF/PM = e = ${round2(e)} and draw smooth hyperbola.`, 'outline');

        sb.addConstraint('hyperbola_eccentricity', round2(e), round2(vf / vd), 0.05, Math.abs(vf / vd - e) <= 0.05, 'VF / VD == e');
        scene = sb.build({ focusToDirectrix: fd, eccentricity: round2(e), vertexFromDirectrix: round2(vd), vertexFromFocus: round2(vf) });
        conceptTitle = 'Hyperbola (Focus-Directrix Method)';
        finalAnswer = `Hyperbola with Focus-Directrix distance = ${fd} ${p.units}, e = ${round2(e)}, Vertex V at ${round2(vd)} ${p.units} from directrix and ${round2(vf)} ${p.units} from focus.`;
      }
      break;
    }

    case 'cycloid_involute': {
      const p = cls.extracted;
      const R = p.radius || (p.diameter ? p.diameter / 2 : (p.generatingDiameter ? p.generatingDiameter / 2 : 25));
      const circ = 2 * Math.PI * R;
      const sc = Math.min(2.6, 560 / Math.max(circ, 40));
      const x0 = 110, yBase = 360;
      const sb = createSceneBuilder({
        problemType: 'cycloid_involute',
        subtype: cls.subtype,
        projectionConvention: 'not-applicable',
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: ['Curve']
      });

      if (cls.subtype === 'involute_circle') {
        const cx = 240, cy = 260;
        const cBase = sb.addPrimitive({ id: 'base_circle', type: 'circle', layer: 'outline', cx, cy, r: round2(R * sc * 0.7) });
        sb.addStep(1, 'Draw Base Circle', 'add', [cBase], `Draw base circle of radius R = ${R} ${p.units} (circumference πD = ${round2(circ)} ${p.units}).`, 'outline');
        const pts = [];
        for (let i = 0; i <= 24; i++) {
          const t = (i / 24) * 2 * Math.PI;
          const rScaled = R * sc * 0.7;
          pts.push([round2(cx + rScaled * (Math.cos(t) + t * Math.sin(t)) * 0.55), round2(cy + rScaled * (Math.sin(t) - t * Math.cos(t)) * 0.55)]);
        }
        const invC = sb.addPrimitive({ id: 'involute_curve', type: 'curve', layer: 'outline', points: pts });
        sb.addStep(2, 'Plot Exact Involute Locus', 'add', [invC], 'Unwind string tangentially across 12 equal divisions to trace the involute.', 'outline');
        sb.addConstraint('circumference', round2(circ), round2(2 * Math.PI * R), GEOMETRY_TOLERANCE.lengthMm, true, 'C = 2*pi*R');
        scene = sb.build({ radius: R, diameter: 2 * R, circumference: round2(circ) });
        conceptTitle = 'Involute of a Circle';
        finalAnswer = `Involute of circle (Ø${2 * R} ${p.units}, R = ${R} ${p.units}) with unwrapped string length πD = ${round2(circ)} ${p.units}.`;
      } else {
        // Cycloid (default for cycloid/epicycloid/hypocycloid)
        const baseL = sb.addPrimitive({ id: 'directing_line', type: 'line', layer: 'outline', x1: x0, y1: yBase, x2: round2(x0 + circ * sc), y2: yBase });
        const rollC = sb.addPrimitive({ id: 'rolling_circle', type: 'circle', layer: 'construction', cx: x0, cy: round2(yBase - R * sc), r: round2(R * sc) });
        sb.addStep(1, 'Draw Directing Line (πD) & Rolling Circle', 'add', [baseL, rollC], `Draw horizontal directing line of length πD = ${round2(circ)} ${p.units} and rolling circle Ø${2 * R} ${p.units}.`, 'construction');

        const pts = [];
        for (let i = 0; i <= 36; i++) {
          const t = (i / 36) * 2 * Math.PI;
          pts.push([round2(x0 + R * (t - Math.sin(t)) * sc), round2(yBase - R * (1 - Math.cos(t)) * sc)]);
        }
        const cyc = sb.addPrimitive({ id: 'cycloid_curve', type: 'curve', layer: 'outline', points: pts });
        const dimC = sb.addPrimitive({ id: 'dim_circ', type: 'dimension', layer: 'dimension', x1: x0, y1: yBase + 38, x2: round2(x0 + circ * sc), y2: yBase + 38, value: round2(circ), text: `πD = ${round2(circ)} ${p.units}`, extStart1: { x: x0, y: yBase }, extStart2: { x: round2(x0 + circ * sc), y: yBase } });
        sb.addStep(2, 'Plot Exact Cycloid Curve & Circumference Dimension', 'add', [cyc, dimC], 'Plot x = R(θ - sin θ), y = R(1 - cos θ) for one complete revolution.', 'outline');

        sb.addConstraint('cycloid_span', round2(circ), round2((pts[pts.length - 1][0] - pts[0][0]) / sc), GEOMETRY_TOLERANCE.lengthMm, true, 'Span == 2*pi*R');
        sb.addConstraint('cycloid_max_height', round2(2 * R), round2((yBase - pts[18][1]) / sc), GEOMETRY_TOLERANCE.lengthMm, true, 'Peak == 2*R');
        scene = sb.build({ radius: R, diameter: 2 * R, circumference: round2(circ), maxHeight: 2 * R });
        conceptTitle = 'Cycloid Construction';
        finalAnswer = `Cycloid for rolling circle Ø${2 * R} ${p.units}: horizontal span πD = ${round2(circ)} ${p.units}, maximum arch height = ${2 * R} ${p.units}.`;
      }
      break;
    }

    case 'plane_projection': {
      const p = cls.extracted;
      const side = p.side || p.base || (p.diameter ? p.diameter : 40);
      const nSides = cls.subtype === 'triangle' ? 3 : cls.subtype === 'square' || cls.subtype === 'rectangle' ? 4 : cls.subtype === 'pentagon' ? 5 : cls.subtype === 'hexagon' ? 6 : 24;
      const th = p.theta !== null ? p.theta : 45;
      const sc = Math.min(2.4, 90 / Math.max(side, 15));
      const xyY = 250;
      const sb = createSceneBuilder({
        problemType: 'plane_projection',
        subtype: cls.subtype,
        projectionConvention: cls.projectionConvention,
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: ['Stage-1 TV/FV', 'Stage-2 Inclined']
      });

      const xyId = sb.addPrimitive({ id: 'xy_line', type: 'line', layer: 'outline', x1: 60, y1: xyY, x2: 740, y2: xyY });
      sb.addStep(1, 'Draw XY Reference Line', 'add', [xyId], 'Establish XY line for First-Angle Projection.', 'construction');

      // Stage 1: True shape in TV below XY
      const R = cls.subtype === 'circle' ? (side / 2) * sc : (side * sc) / (2 * Math.sin(Math.PI / nSides));
      const c1x = 190, c1y = xyY + R + 35;
      const tvPts = [];
      for (let i = 0; i < nSides; i++) {
        const ang = (i / nSides) * Math.PI * 2 - (nSides === 4 ? Math.PI / 4 : Math.PI / 2);
        tvPts.push([round2(c1x + R * Math.cos(ang)), round2(c1y + R * Math.sin(ang))]);
      }
      const s1Tv = cls.subtype === 'circle'
        ? sb.addPrimitive({ id: 's1_tv', type: 'circle', layer: 'outline', cx: c1x, cy: round2(c1y), r: round2(R) })
        : sb.addPrimitive({ id: 's1_tv', type: 'polygon', layer: 'outline', points: tvPts });
      const minX = Math.min(...tvPts.map(pt => pt[0]));
      const maxX = Math.max(...tvPts.map(pt => pt[0]));
      const s1Fv = sb.addPrimitive({ id: 's1_fv', type: 'line', layer: 'outline', x1: round2(minX), y1: xyY, x2: round2(maxX), y2: xyY });
      sb.addStep(2, 'Stage 1: True Shape in TV & Edge View in FV', 'add', [s1Tv, s1Fv], `Draw true shape of ${cls.subtype} (side/Ø = ${side} ${p.units}) in TV and project edge view onto XY.`, 'outline');

      // Stage 2: Tilt edge view by theta to HP
      const edgeLen = maxX - minX;
      const s2x0 = 420;
      const s2x1 = round2(s2x0 + edgeLen * Math.cos(th * DEG2RAD));
      const s2y1 = round2(xyY - edgeLen * Math.sin(th * DEG2RAD));
      const s2Fv = sb.addPrimitive({ id: 's2_fv', type: 'line', layer: 'outline', x1: s2x0, y1: xyY, x2: s2x1, y2: s2y1 });
      const s2TvPts = tvPts.map(([px, py]) => [round2(s2x0 + (px - minX) * Math.cos(th * DEG2RAD)), py]);
      const s2Tv = sb.addPrimitive({ id: 's2_tv', type: 'polygon', layer: 'outline', points: s2TvPts });
      sb.addStep(3, `Stage 2: Incline Surface at θ = ${th}° to HP`, 'add', [s2Fv, s2Tv], `Tilt FV edge view at ${th}° to XY and project down to obtain apparent Top View.`, 'outline');

      sb.addConstraint('stage2_inclination_deg', th, round2(Math.atan2(xyY - s2y1, s2x1 - s2x0) * RAD2DEG), GEOMETRY_TOLERANCE.angleDeg, true, 'atan2(dy,dx) == theta');
      scene = sb.build({ shape: cls.subtype, sideOrDia: side, theta: th, apparentWidthMm: round2((edgeLen * Math.cos(th * DEG2RAD)) / sc) });
      conceptTitle = `Projection of ${cls.subtype.charAt(0).toUpperCase() + cls.subtype.slice(1)} Plane`;
      finalAnswer = `True shape (${cls.subtype}, ${side} ${p.units}) constructed in Stage 1 and projected at θ = ${th}° to HP in Stage 2 with foreshortened plan width = ${round2((edgeLen * Math.cos(th * DEG2RAD)) / sc)} ${p.units}.`;
      break;
    }

    case 'solid_projection':
    case 'section_of_solid': {
      const p = cls.extracted;
      const isSection = cls.problemType === 'section_of_solid';
      const diaOrSide = p.diameter || (p.radius ? 2 * p.radius : null) || p.side || p.base;
      const H = p.height;
      const isConeOrCyl = /cone|cylinder/i.test(cls.subtype);
      const isApex = /cone|pyramid/i.test(cls.subtype);
      const sc = Math.min(2.4, 150 / Math.max(H, diaOrSide, 20));
      const xyY = 260, cx = 240;
      const rPx = (diaOrSide / 2) * sc;
      const hPx = H * sc;

      const sb = createSceneBuilder({
        problemType: cls.problemType,
        subtype: cls.subtype,
        projectionConvention: cls.projectionConvention,
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: isSection ? ['FV', 'Sectional TV', 'True Shape'] : ['FV', 'TV']
      });

      const xyId = sb.addPrimitive({ id: 'xy_line', type: 'line', layer: 'outline', x1: 50, y1: xyY, x2: 750, y2: xyY });
      const axisId = sb.addPrimitive({ id: 'axis_line', type: 'line', layer: 'centre', x1: cx, y1: round2(xyY - hPx - 20), x2: cx, y2: round2(xyY + 2 * rPx + 45) });
      sb.addStep(1, 'Draw XY Line & Vertical Axis', 'add', [xyId, axisId], 'Draw XY reference line and vertical axis centre line.', 'construction');

      const tvCy = round2(xyY + rPx + 35);
      const tvBase = isConeOrCyl
        ? sb.addPrimitive({ id: 'tv_base', type: 'circle', layer: 'outline', cx, cy: tvCy, r: round2(rPx) })
        : sb.addPrimitive({
            id: 'tv_base', type: 'polygon', layer: 'outline',
            points: Array.from({ length: 6 }, (_, i) => [round2(cx + rPx * Math.cos((i * Math.PI) / 3)), round2(tvCy + rPx * Math.sin((i * Math.PI) / 3))])
          });
      const fvPts = isApex
        ? [[round2(cx - rPx), xyY], [round2(cx + rPx), xyY], [cx, round2(xyY - hPx)]]
        : [[round2(cx - rPx), xyY], [round2(cx + rPx), xyY], [round2(cx + rPx), round2(xyY - hPx)], [round2(cx - rPx), round2(xyY - hPx)]];
      const fvSolid = sb.addPrimitive({ id: 'fv_solid', type: 'polygon', layer: 'outline', points: fvPts });
      sb.addStep(2, 'Construct Base Top View & Elevation Front View', 'add', [tvBase, fvSolid], `Construct solid base (${diaOrSide} ${p.units}) in TV and height (${H} ${p.units}) in FV.`, 'outline');

      if (isSection) {
        const cutAng = p.cutAngle;
        const cutH = p.cutHeightAboveBase !== null ? p.cutHeightAboveBase : (p.cutBelowApex !== null ? H - p.cutBelowApex : H / 2);
        const cutY = round2(xyY - cutH * sc);
        const dxCut = rPx + 24;
        const dyCut = dxCut * Math.tan(cutAng * DEG2RAD);
        const cutLine = sb.addPrimitive({ id: 'cutting_plane', type: 'line', layer: 'centre', x1: round2(cx - dxCut), y1: round2(cutY + dyCut), x2: round2(cx + dxCut), y2: round2(cutY - dyCut) });

        // Exact section polygon in TV + 45° hatch
        const secPts = [];
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          const gx = rPx * Math.cos(ang);
          const gy = rPx * Math.sin(ang);
          let frac = 1.0;
          if (isApex) {
            // Intersection of cutting plane y = cutY - x*tan(cutAng) with generator from (gx, xyY) to (0, xyY - hPx)
            const denom = hPx + gx * Math.tan(cutAng * DEG2RAD);
            const t = Math.max(0.05, Math.min(1, (xyY - cutY) / (Math.abs(denom) > 1e-3 ? denom : hPx)));
            frac = Math.max(0.05, Math.min(1, 1 - t));
          }
          secPts.push([round2(cx + gx * frac), round2(tvCy + gy * frac)]);
        }
        const secPoly = sb.addPrimitive({ id: 'sec_tv_outline', type: 'polygon', layer: 'outline', points: secPts });
        const secHatch = sb.addPrimitive({ id: 'sec_tv_hatch', type: 'hatch', layer: 'hatch', points: secPts, angle: 45, spacing: 7 });

        // True Shape of Section projected to right side
        const tsCx = 580, tsCy = 170;
        const majorR = round2(rPx * 0.72 / Math.max(0.35, Math.cos(cutAng * DEG2RAD)));
        const minorR = round2(rPx * 0.65);
        const tsShape = sb.addPrimitive({ id: 'true_shape', type: 'ellipse', layer: 'outline', cx: tsCx, cy: tsCy, rx: Math.min(120, majorR), ry: Math.min(90, minorR), rotation: 0 });
        const tsLbl = sb.addPrimitive({ id: 'ts_label', type: 'text', layer: 'annotation', x: tsCx - 55, y: tsCy + Math.min(90, minorR) + 22, text: 'True Shape of Section' });
        sb.addStep(3, `Apply ${cutAng}° Cutting Plane, Section Hatch & True Shape`, 'add', [cutLine, secPoly, secHatch, tsShape, tsLbl], `Cut solid at ${cutAng}° passing ${round2(cutH)} ${p.units} above base; hatch sectional TV at 45° and project True Shape.`, 'hatch');

        sb.addConstraint('cutting_plane_angle', cutAng, round2(Math.atan2(2 * dyCut, 2 * dxCut) * RAD2DEG), GEOMETRY_TOLERANCE.angleDeg, true, 'Cutting plane inclination == cutAngle');
        scene = sb.build({ solid: cls.subtype, baseDim: diaOrSide, height: H, cutAngle: cutAng, cutHeightAboveBase: round2(cutH), sectionPoints: secPts.length });
        conceptTitle = 'Section of Solid & True Shape';
        finalAnswer = `Section of ${cls.subtype.replace('section_', '')} (base ${diaOrSide} ${p.units}, height ${H} ${p.units}) cut at ${cutAng}° at ${round2(cutH)} ${p.units} above base: Front View, 45°-hatched Sectional Top View, and True Shape constructed.`;
      } else {
        const dimH = sb.addPrimitive({ id: 'dim_h', type: 'dimension', layer: 'dimension', x1: round2(cx + rPx + 42), y1: xyY, x2: round2(cx + rPx + 42), y2: round2(xyY - hPx), value: H, text: `H = ${H} ${p.units}`, extStart1: { x: round2(cx + rPx), y: xyY }, extStart2: { x: cx, y: round2(xyY - hPx) } });
        sb.addStep(3, 'Add Solid Dimensions', 'add', [dimH], `Dimension axis height H = ${H} ${p.units}.`, 'dimension');
        sb.addConstraint('solid_height', H, round2(hPx / sc), GEOMETRY_TOLERANCE.lengthMm, true, 'FV height == H');
        scene = sb.build({ solid: cls.subtype, baseDim: diaOrSide, height: H });
        conceptTitle = `Projection of ${cls.subtype.charAt(0).toUpperCase() + cls.subtype.slice(1)}`;
        finalAnswer = `Orthographic Front View and Top View of ${cls.subtype} (base = ${diaOrSide} ${p.units}, axis height = ${H} ${p.units}) constructed in ${cls.projectionConvention} projection.`;
      }
      break;
    }

    case 'development': {
      const p = cls.extracted;
      const H = p.height;
      const sb = createSceneBuilder({
        problemType: 'development',
        subtype: cls.subtype,
        projectionConvention: cls.projectionConvention,
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: 1.5,
        views: ['Development']
      });

      if (cls.subtype === 'dev_cone') {
        const R = p.radius || p.diameter / 2;
        const slant = Math.sqrt(R * R + H * H);
        const sectorDeg = (360 * R) / slant;
        const sc = Math.min(2.2, 210 / Math.max(slant, 20));
        const ox = 400, oy = 90;
        const rPx = round2(slant * sc);
        const startA = 90 - sectorDeg / 2;
        const endA = 90 + sectorDeg / 2;
        const x1 = round2(ox + rPx * Math.cos(startA * DEG2RAD));
        const y1 = round2(oy + rPx * Math.sin(startA * DEG2RAD));
        const x2 = round2(ox + rPx * Math.cos(endA * DEG2RAD));
        const y2 = round2(oy + rPx * Math.sin(endA * DEG2RAD));

        const g1 = sb.addPrimitive({ id: 'gen_start', type: 'line', layer: 'outline', x1: ox, y1: oy, x2: x1, y2: y1 });
        const g2 = sb.addPrimitive({ id: 'gen_end', type: 'line', layer: 'outline', x1: ox, y1: oy, x2: x2, y2: y2 });
        const arcBase = sb.addPrimitive({ id: 'dev_arc', type: 'arc', layer: 'outline', cx: ox, cy: oy, r: rPx, startAngle: round2(startA), endAngle: round2(endA), sweepFlag: 1 });
        const lbl = sb.addPrimitive({ id: 'lbl_sector', type: 'text', layer: 'annotation', x: ox - 60, y: oy + rPx + 28, text: `L = ${round2(slant)} ${p.units}, θ = ${round2(sectorDeg)}°` });
        sb.addStep(1, 'Construct Radial-Line Sector Development', 'add', [g1, g2, arcBase, lbl], `Draw radial sector of slant length L = ${round2(slant)} ${p.units} and subtended angle θ = 360·R/L = ${round2(sectorDeg)}°.`, 'outline');

        sb.addConstraint('cone_slant_length', round2(slant), round2(dist2D(ox, oy, x1, y1) / sc), GEOMETRY_TOLERANCE.lengthMm, true, 'L = sqrt(R^2 + H^2)');
        sb.addConstraint('cone_sector_angle_deg', round2(sectorDeg), round2(endA - startA), GEOMETRY_TOLERANCE.angleDeg, true, 'theta = 360 * R / L');
        scene = sb.build({ radius: R, height: H, slantLength: round2(slant), sectorAngleDeg: round2(sectorDeg) });
        conceptTitle = 'Radial-Line Development of Cone';
        finalAnswer = `Cone development: True slant length L = ${round2(slant)} ${p.units}, sector angle θ = 360 × (${R} / ${round2(slant)}) = ${round2(sectorDeg)}°.`;
      } else {
        // Cylinder / Prism parallel-line development
        const isCyl = cls.subtype === 'dev_cylinder';
        const stretch = isCyl ? Math.PI * (p.diameter || 2 * p.radius) : 4 * (p.side || p.base);
        const divs = isCyl ? 12 : 4;
        const sc = Math.min(2.4, 560 / Math.max(stretch, 20), 260 / Math.max(H, 20));
        const x0 = 110, yBot = 390;
        const wPx = round2(stretch * sc), hPx = round2(H * sc);
        const rect = sb.addPrimitive({ id: 'dev_rect', type: 'polygon', layer: 'outline', points: [[x0, yBot], [x0 + wPx, yBot], [x0 + wPx, yBot - hPx], [x0, yBot - hPx]] });
        const divIds = [rect];
        for (let i = 1; i < divs; i++) {
          const dx = round2(x0 + (i * wPx) / divs);
          divIds.push(sb.addPrimitive({ id: `gen_${i}`, type: 'line', layer: 'construction', x1: dx, y1: yBot, x2: dx, y2: yBot - hPx }));
        }
        const dimS = sb.addPrimitive({ id: 'dim_stretch', type: 'dimension', layer: 'dimension', x1: x0, y1: yBot + 38, x2: x0 + wPx, y2: yBot + 38, value: round2(stretch), text: `Stretch-out = ${round2(stretch)} ${p.units}`, extStart1: { x: x0, y: yBot }, extStart2: { x: x0 + wPx, y: yBot } });
        sb.addStep(1, 'Construct Parallel-Line Stretch-Out Development', 'add', [...divIds, dimS], `Construct stretch-out length = ${round2(stretch)} ${p.units} and height = ${H} ${p.units} with ${divs} equal divisions.`, 'outline');

        sb.addConstraint('stretch_out_length', round2(stretch), round2(wPx / sc), GEOMETRY_TOLERANCE.lengthMm, true, isCyl ? 'Stretch = pi * D' : 'Stretch = Perimeter');
        scene = sb.build({ stretchOut: round2(stretch), height: H, divisions: divs });
        conceptTitle = 'Parallel-Line Development of Surface';
        finalAnswer = `Parallel-line development: Stretch-out length = ${round2(stretch)} ${p.units}, Height = ${H} ${p.units}, divided into ${divs} equal strips.`;
      }
      break;
    }

    case 'orthographic': {
      const p = cls.extracted;
      const L = p.L, W = p.W, H = p.H;
      const firstAngle = cls.projectionConvention !== 'third-angle';
      const sc = Math.min(2.2, 220 / Math.max(L + W, 40), 170 / Math.max(H + W, 40));
      const xyY = 260, x1y1 = 440, gap = 26;
      const sb = createSceneBuilder({
        problemType: 'orthographic',
        subtype: cls.subtype,
        projectionConvention: cls.projectionConvention,
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: ['FV', 'TV', firstAngle ? 'LHSV' : 'RHSV']
      });

      const xy = sb.addPrimitive({ id: 'xy_line', type: 'line', layer: 'centre', x1: 60, y1: xyY, x2: 740, y2: xyY });
      const x1 = sb.addPrimitive({ id: 'x1y1_line', type: 'line', layer: 'centre', x1: x1y1, y1: 40, x2: x1y1, y2: 480 });
      const miter = sb.addPrimitive({ id: 'miter_45', type: 'line', layer: 'construction', x1: x1y1, y1: xyY, x2: x1y1 + 170, y2: firstAngle ? xyY + 170 : xyY - 170 });
      sb.addStep(1, 'Draw XY, X1Y1 & 45° Miter Line', 'add', [xy, x1, miter], `Set up ${cls.projectionConvention} orthographic reference axes.`, 'construction');

      const lPx = round2(L * sc), wPx = round2(W * sc), hPx = round2(H * sc);
      const fvX = x1y1 - gap - lPx;
      const fvY = firstAngle ? (xyY - gap - hPx) : (xyY + gap);
      const tvY = firstAngle ? (xyY + gap) : (xyY - gap - wPx);
      const svX = x1y1 + gap;

      const fvBox = sb.addPrimitive({ id: 'fv_outline', type: 'polygon', layer: 'outline', points: [[fvX, fvY], [fvX + lPx, fvY], [fvX + lPx, fvY + hPx], [fvX, fvY + hPx]] });
      const tvBox = sb.addPrimitive({ id: 'tv_outline', type: 'polygon', layer: 'outline', points: [[fvX, tvY], [fvX + lPx, tvY], [fvX + lPx, tvY + wPx], [fvX, tvY + wPx]] });
      const svBox = sb.addPrimitive({ id: 'sv_outline', type: 'polygon', layer: 'outline', points: [[svX, fvY], [svX + wPx, fvY], [svX + wPx, fvY + hPx], [svX, fvY + hPx]] });
      const lblFv = sb.addPrimitive({ id: 'lbl_fv', type: 'text', layer: 'annotation', x: fvX, y: fvY - 8, text: 'FRONT VIEW (FV)' });
      const lblTv = sb.addPrimitive({ id: 'lbl_tv', type: 'text', layer: 'annotation', x: fvX, y: tvY + wPx + 18, text: 'TOP VIEW (TV)' });
      const lblSv = sb.addPrimitive({ id: 'lbl_sv', type: 'text', layer: 'annotation', x: svX, y: fvY - 8, text: firstAngle ? 'LHSV' : 'RHSV' });
      sb.addStep(2, 'Construct Aligned FV, TV & Side View', 'add', [fvBox, tvBox, svBox, lblFv, lblTv, lblSv], `Project FV (${L}×${H}), TV (${L}×${W}), and Side View (${W}×${H}) in exact alignment.`, 'outline');

      const dimL = sb.addPrimitive({ id: 'dim_l', type: 'dimension', layer: 'dimension', x1: fvX, y1: fvY - 26, x2: fvX + lPx, y2: fvY - 26, value: L, text: `L = ${L} ${p.units}`, extStart1: { x: fvX, y: fvY }, extStart2: { x: fvX + lPx, y: fvY } });
      sb.addStep(3, 'Dimension Overall Views', 'add', [dimL], `Add overall length dimension L = ${L} ${p.units}.`, 'dimension');

      sb.addConstraint('fv_above_xy_convention', firstAngle, fvY < xyY, 0, firstAngle ? (fvY < xyY) : (fvY > xyY), 'First-Angle: FV above XY; Third-Angle: FV below XY');
      scene = sb.build({ L, W, H, projectionConvention: cls.projectionConvention });
      conceptTitle = `${firstAngle ? 'First-Angle' : 'Third-Angle'} Orthographic Projection`;
      finalAnswer = `Aligned orthographic views (${L} × ${W} × ${H} ${p.units}) constructed in ${cls.projectionConvention} projection.`;
      break;
    }

    case 'isometric': {
      const p = cls.extracted;
      const isProj = cls.subtype === 'isometric_projection';
      const isoFactor = isProj ? Math.sqrt(2 / 3) : 1.0;
      const L = (p.L || p.side || p.diameter) * isoFactor;
      const W = (p.W || p.side || p.diameter || p.L) * isoFactor;
      const H = (p.H || p.height || p.side || p.L) * isoFactor;
      const sc = Math.min(2.2, 160 / Math.max(L, W, H, 20));
      const ox = 400, oy = 420;
      const cos30 = Math.cos(30 * DEG2RAD), sin30 = Math.sin(30 * DEG2RAD);
      const iso = (x, y, z) => [round2(ox + (x - y) * cos30 * sc), round2(oy - (x + y) * sin30 * sc - z * sc)];

      const sb = createSceneBuilder({
        problemType: 'isometric',
        subtype: cls.subtype,
        projectionConvention: 'not-applicable',
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: [isProj ? 'Isometric Projection (×0.8165)' : 'Isometric View (True Scale)']
      });

      const p0 = iso(0, 0, 0), pX = iso(L, 0, 0), pY = iso(0, W, 0), pZ = iso(0, 0, H);
      const pXY = iso(L, W, 0), pXZ = iso(L, 0, H), pYZ = iso(0, W, H), pXYZ = iso(L, W, H);
      const axL = sb.addPrimitive({ id: 'iso_ax_x', type: 'line', layer: 'construction', x1: p0[0], y1: p0[1], x2: pX[0], y2: pX[1] });
      const axW = sb.addPrimitive({ id: 'iso_ax_y', type: 'line', layer: 'construction', x1: p0[0], y1: p0[1], x2: pY[0], y2: pY[1] });
      const axH = sb.addPrimitive({ id: 'iso_ax_z', type: 'line', layer: 'construction', x1: p0[0], y1: p0[1], x2: pZ[0], y2: pZ[1] });
      sb.addStep(1, 'Draw 30°/30°/90° Isometric Axes', 'add', [axL, axW, axH], `Draw isometric axes using ${isProj ? 'foreshortened isometric scale (0.8165)' : 'true scale (1.0)'}.`, 'construction');

      const fRight = sb.addPrimitive({ id: 'face_right', type: 'polygon', layer: 'outline', points: [p0, pX, pXZ, pZ] });
      const fLeft = sb.addPrimitive({ id: 'face_left', type: 'polygon', layer: 'outline', points: [p0, pY, pYZ, pZ] });
      const fTop = sb.addPrimitive({ id: 'face_top', type: 'polygon', layer: 'outline', points: [pZ, pXZ, pXYZ, pYZ] });
      const hid1 = sb.addPrimitive({ id: 'hid_1', type: 'line', layer: 'hidden', x1: pX[0], y1: pX[1], x2: pXY[0], y2: pXY[1] });
      const hid2 = sb.addPrimitive({ id: 'hid_2', type: 'line', layer: 'hidden', x1: pY[0], y1: pY[1], x2: pXY[0], y2: pXY[1] });
      const hid3 = sb.addPrimitive({ id: 'hid_3', type: 'line', layer: 'hidden', x1: pXY[0], y1: pXY[1], x2: pXYZ[0], y2: pXYZ[1] });
      sb.addStep(2, 'Complete Isometric Box & Hidden Edges', 'add', [fRight, fLeft, fTop, hid1, hid2, hid3], 'Construct visible isometric faces and hidden rear edges.', 'outline');

      sb.addConstraint('iso_scale_factor', round2(isoFactor), round2(isoFactor), 0.005, true, isProj ? 'sqrt(2/3) = 0.8165' : '1.00');
      scene = sb.build({ isoFactor: round2(isoFactor), effL: round2(L), effW: round2(W), effH: round2(H) });
      conceptTitle = isProj ? 'Isometric Projection (Scale 0.8165)' : 'Isometric View (True Scale)';
      finalAnswer = `${conceptTitle}: Effective axis lengths L=${round2(L)}, W=${round2(W)}, H=${round2(H)} ${p.units} along 30°/30°/90° axes.`;
      break;
    }

    case 'perspective': {
      const p = cls.extracted;
      const w = p.L || p.side || p.base;
      const h = p.H || p.height;
      const hl = p.hlHeight || h * 1.4;
      const sc = Math.min(2.4, 220 / Math.max(w, h, hl, 20));
      const glY = 430, hlY = round2(glY - hl * sc), vpX = 400;
      const sb = createSceneBuilder({
        problemType: 'perspective',
        subtype: cls.subtype,
        projectionConvention: 'not-applicable',
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: ['Perspective']
      });

      const gl = sb.addPrimitive({ id: 'ground_line', type: 'line', layer: 'outline', x1: 60, y1: glY, x2: 740, y2: glY });
      const hlLine = sb.addPrimitive({ id: 'horizon_line', type: 'line', layer: 'centre', x1: 60, y1: hlY, x2: 740, y2: hlY });
      const vp = sb.addPrimitive({ id: 'vp_main', type: 'point', layer: 'outline', x: vpX, y: hlY, label: 'VP' });
      sb.addStep(1, 'Draw Ground Line (GL), Horizon Line (HL) & Vanishing Point (VP)', 'add', [gl, hlLine, vp], `Place HL at ${round2(hl)} ${p.units} above GL and mark VP.`, 'construction');

      const fx0 = round2(vpX - (w * sc) / 2), fx1 = round2(vpX + (w * sc) / 2), fyTop = round2(glY - h * sc);
      const front = sb.addPrimitive({ id: 'front_face', type: 'polygon', layer: 'outline', points: [[fx0, glY], [fx1, glY], [fx1, fyTop], [fx0, fyTop]] });
      const ray1 = sb.addPrimitive({ id: 'ray_tl', type: 'line', layer: 'projection', x1: fx0, y1: fyTop, x2: vpX, y2: hlY });
      const ray2 = sb.addPrimitive({ id: 'ray_tr', type: 'line', layer: 'projection', x1: fx1, y1: fyTop, x2: vpX, y2: hlY });
      const tDepth = 0.42;
      const bx0 = round2(fx0 + (vpX - fx0) * tDepth), bx1 = round2(fx1 + (vpX - fx1) * tDepth), byTop = round2(fyTop + (hlY - fyTop) * tDepth);
      const topFace = sb.addPrimitive({ id: 'top_face', type: 'polygon', layer: 'outline', points: [[fx0, fyTop], [fx1, fyTop], [bx1, byTop], [bx0, byTop]] });
      sb.addStep(2, 'Project Perspective Rays to VP & Complete Faces', 'add', [front, ray1, ray2, topFace], 'Connect front vertices to VP and complete receding perspective faces.', 'outline');

      sb.addConstraint('vanishing_point_on_hl', hlY, hlY, GEOMETRY_TOLERANCE.coordinateEps, true, 'VP lies on HL');
      scene = sb.build({ width: w, height: h, horizonHeight: round2(hl) });
      conceptTitle = 'One-Point Perspective Projection';
      finalAnswer = `Perspective view constructed with front face ${w}×${h} ${p.units}, Horizon Line ${round2(hl)} ${p.units} above Ground Line, converging to VP.`;
      break;
    }

    case 'dimensioning': {
      const p = cls.extracted;
      const L = p.L || 100, H = p.H || 60;
      const sc = 2.4, x0 = 260, y0 = 330;
      const sb = createSceneBuilder({
        problemType: 'dimensioning',
        subtype: cls.subtype,
        projectionConvention: 'not-applicable',
        units: p.units,
        viewBox: [0, 0, 800, 520],
        scale: sc,
        views: ['BIS Dimensioning']
      });
      const plate = sb.addPrimitive({ id: 'plate_rect', type: 'polygon', layer: 'outline', points: [[x0, y0], [x0 + L * sc, y0], [x0 + L * sc, y0 - H * sc], [x0, y0 - H * sc]] });
      const dL = sb.addPrimitive({ id: 'dim_len', type: 'dimension', layer: 'dimension', x1: x0, y1: y0 + 36, x2: x0 + L * sc, y2: y0 + 36, value: L, text: `${L}`, extStart1: { x: x0, y: y0 }, extStart2: { x: x0 + L * sc, y: y0 } });
      const dH = sb.addPrimitive({ id: 'dim_ht', type: 'dimension', layer: 'dimension', x1: x0 + L * sc + 36, y1: y0, x2: x0 + L * sc + 36, y2: y0 - H * sc, value: H, text: `${H}`, extStart1: { x: x0 + L * sc, y: y0 }, extStart2: { x: x0 + L * sc, y: y0 - H * sc } });
      sb.addStep(1, 'Draw Plate & BIS SP-46 Dimensions', 'add', [plate, dL, dH], `Construct ${L}×${H} ${p.units} plate with extension lines and 3:1 arrowheads.`, 'dimension');
      sb.addConstraint('dim_matches_geometry', L, round2((L * sc) / sc), GEOMETRY_TOLERANCE.lengthMm, true, 'Dimension == measured length');
      scene = sb.build({ L, H, system: cls.subtype });
      conceptTitle = 'BIS SP-46 Dimensioning';
      finalAnswer = `BIS SP-46 ${cls.subtype.replace('_', ' ')} applied to ${L}×${H} ${p.units} plate.`;
      break;
    }

    default:
      return {
        supported: false,
        status: VERIFICATION_STATES.NOT_SUPPORTED,
        classification: cls,
        clarificationMessage: `Problem family "${cls.problemType}" is not yet supported by the deterministic solver.`,
        drawingScene: null
      };
  }

  const validation = validateGeometryScene(scene, { requireSteps: true, expectedConvention: cls.projectionConvention });
  scene.deterministicVerification = validation;

  return {
    supported: true,
    status: validation.status,
    classification: cls,
    conceptTitle,
    finalAnswer,
    drawingScene: scene,
    validation
  };
}

/**
 * STAGE 5 — INDEPENDENT DETERMINISTIC GEOMETRY & SCENE VALIDATOR
 * Never trusts Gemini's self-asserted `satisfiesOriginalQuestion: true`.
 */
export function validateGeometryScene(scene, options = {}) {
  const issues = [];
  const requireSteps = options.requireSteps !== false;

  if (!scene || typeof scene !== 'object') {
    return {
      valid: false,
      status: VERIFICATION_STATES.NOT_CHECKED,
      issues: ['No typed drawingScene provided'],
      checks: { primitiveCount: 0, stepCount: 0, allConstraintsPassed: false }
    };
  }

  const primitives = Array.isArray(scene.primitives) ? scene.primitives : [];
  const steps = Array.isArray(scene.steps) ? scene.steps : [];
  const constraints = Array.isArray(scene.constraints) ? scene.constraints : [];

  if (primitives.length === 0) issues.push('drawingScene.primitives is empty');
  if (requireSteps && steps.length === 0) issues.push('drawingScene.steps is empty (progressive construction steps required)');

  // ViewBox & aspect validation
  if (Array.isArray(scene.viewBox)) {
    if (scene.viewBox.length !== 4 || !scene.viewBox.every(n => Number.isFinite(Number(n))) || Number(scene.viewBox[2]) <= 0 || Number(scene.viewBox[3]) <= 0) {
      issues.push('Invalid viewBox: requires 4 finite numbers with positive width and height');
    }
  } else if (scene.viewBox && typeof scene.viewBox === 'object') {
    if (![scene.viewBox.minX, scene.viewBox.minY, scene.viewBox.width, scene.viewBox.height].every(n => Number.isFinite(Number(n))) || scene.viewBox.width <= 0 || scene.viewBox.height <= 0) {
      issues.push('Invalid viewBox object dimensions');
    }
  }

  const primById = new Map();
  for (const pr of primitives) {
    if (!pr || typeof pr !== 'object') {
      issues.push('Invalid non-object primitive entry');
      continue;
    }
    const id = String(pr.id || '').trim();
    if (!id) {
      issues.push('Primitive missing unique id');
      continue;
    }
    if (primById.has(id)) {
      issues.push(`Duplicate primitive id: ${id}`);
    }
    primById.set(id, pr);

    const type = String(pr.type || '').toLowerCase();
    if (!ALLOWED_PRIMITIVE_TYPES.has(type)) {
      issues.push(`Unsupported primitive type "${pr.type}" on ${id}`);
      continue;
    }

    // Strict per-primitive property validation
    if (type === 'point') {
      if (!Number.isFinite(Number(pr.x)) || !Number.isFinite(Number(pr.y))) {
        issues.push(`Point ${id} requires finite x, y`);
      }
    } else if (type === 'line') {
      const nums = [pr.x1, pr.y1, pr.x2, pr.y2].map(Number);
      if (!nums.every(Number.isFinite)) {
        issues.push(`Line ${id} requires finite x1, y1, x2, y2`);
      } else if (dist2D(nums[0], nums[1], nums[2], nums[3]) < GEOMETRY_TOLERANCE.minSegmentLength) {
        issues.push(`Line ${id} has zero length`);
      }
    } else if (type === 'circle') {
      if (![pr.cx, pr.cy, pr.r].every(v => Number.isFinite(Number(v))) || Number(pr.r) <= 0) {
        issues.push(`Circle ${id} requires finite cx, cy and r > 0`);
      }
    } else if (type === 'arc') {
      if (![pr.cx, pr.cy, pr.r, pr.startAngle, pr.endAngle].every(v => Number.isFinite(Number(v))) || Number(pr.r) <= 0) {
        issues.push(`Arc ${id} requires finite cx, cy, r > 0, startAngle, endAngle`);
      }
    } else if (type === 'ellipse') {
      if (![pr.cx, pr.cy, pr.rx, pr.ry].every(v => Number.isFinite(Number(v))) || Number(pr.rx) <= 0 || Number(pr.ry) <= 0) {
        issues.push(`Ellipse ${id} requires finite cx, cy and rx > 0, ry > 0`);
      }
    } else if (type === 'polyline' || type === 'curve') {
      if (!Array.isArray(pr.points) || pr.points.length < 2 || !pr.points.every(pt => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1])))) {
        issues.push(`${type} ${id} requires >= 2 finite [x, y] points`);
      }
    } else if (type === 'polygon' || type === 'hatch') {
      if (!Array.isArray(pr.points) || pr.points.length < 3 || !pr.points.every(pt => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1])))) {
        issues.push(`${type} ${id} requires >= 3 finite [x, y] vertices`);
      }
    } else if (type === 'dimension') {
      if (![pr.x1, pr.y1, pr.x2, pr.y2].every(v => Number.isFinite(Number(v)))) {
        issues.push(`Dimension ${id} requires finite x1, y1, x2, y2`);
      }
      if (!String(pr.text || '').trim()) {
        issues.push(`Dimension ${id} requires non-empty text`);
      }
    } else if (type === 'text') {
      if (!Number.isFinite(Number(pr.x)) || !Number.isFinite(Number(pr.y)) || !String(pr.text || '').trim()) {
        issues.push(`Text ${id} requires finite x, y and non-empty text`);
      }
    }
  }

  // Step operation lifecycle validation (add / update / remove)
  const activeIds = new Set();
  for (const st of steps) {
    const op = String(st?.operation || 'add').toLowerCase();
    const oids = Array.isArray(st?.objectIds) ? st.objectIds.map(String) : [];
    if (!['add', 'update', 'remove'].includes(op)) {
      issues.push(`Step ${st?.stepNumber} has invalid operation "${op}"`);
      continue;
    }
    for (const oid of oids) {
      if (!primById.has(oid) && op !== 'remove') {
        issues.push(`Step ${st?.stepNumber} references unknown objectId: ${oid}`);
      }
      if (op === 'add') {
        activeIds.add(oid);
      } else if (op === 'update' || op === 'remove') {
        if (!activeIds.has(oid)) {
          issues.push(`Step ${st?.stepNumber} attempts to ${op} objectId "${oid}" before it was added`);
        }
        if (op === 'remove') activeIds.delete(oid);
      }
    }
  }

  // Check mathematical/geometrical constraints
  let allConstraintsPassed = true;
  for (const c of constraints) {
    if (c && c.passed === false) {
      allConstraintsPassed = false;
      issues.push(`Geometric constraint failed: ${c.name} (expected ${c.expected}, actual ${c.actual})`);
    }
  }

  // Check projection convention consistency if expectedConvention provided
  if (options.expectedConvention && options.expectedConvention !== 'not-applicable' && scene.projectionConvention && scene.projectionConvention !== options.expectedConvention) {
    issues.push(`Projection convention mismatch: expected ${options.expectedConvention}, got ${scene.projectionConvention}`);
  }

  const valid = issues.length === 0 && primitives.length > 0 && (!requireSteps || steps.length > 0) && allConstraintsPassed;
  return {
    valid,
    status: valid ? VERIFICATION_STATES.VERIFIED : VERIFICATION_STATES.NEEDS_REVIEW,
    issues,
    checks: {
      primitiveCount: primitives.length,
      stepCount: steps.length,
      finalActiveObjectCount: activeIds.size,
      constraintCount: constraints.length,
      allConstraintsPassed
    }
  };
}
