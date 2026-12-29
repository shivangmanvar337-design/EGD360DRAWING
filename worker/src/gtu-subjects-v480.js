import { getGoogleOAuthToken } from './firebase-token.js';
import { isAuthorizedAdmin } from './admin-service.js';

const fsBase = (env) =>
  `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195'}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;

function json(data, status, hdrs) {
  return new Response(JSON.stringify(data), { status, headers: hdrs });
}

function fsStr(v) { return { stringValue: String(v ?? '') }; }
function fsBool(v) { return { booleanValue: Boolean(v) }; }
function fsInt(v) { return { integerValue: String(Math.round(Number(v || 0))) }; }

export const DEFAULT_SUBJECTS = [
  {
    subjectId: 'egd',
    code: 'BE01000061',
    altCodes: ['BE01R00061'],
    shortName: 'EGD',
    name: 'Engineering Graphics & Design',
    description: 'Full EGD Drafting Studio workspace, 7 GTU Units, Interactive Orthographic/3D views, AutoCAD Pro & all legacy published content.',
    accent: '#38BDF8',
    icon: '📐',
    syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01000061.pdf',
    localSyllabusPath: 'syllabus/BE01000061.pdf',
    isFlagshipWorkspace: true,
    isCore: true,
    sortOrder: 1,
    isPublished: true,
    isLocked: false
  },
  {
    subjectId: 'pps',
    code: 'BE01R00121',
    altCodes: ['BE01000121'],
    shortName: 'PPS',
    name: 'Programming for Problem Solving',
    description: 'C programming fundamentals, control flow, arrays, strings, functions, pointers, structures & file handling.',
    accent: '#10B981',
    icon: '💻',
    syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01R00121.pdf',
    localSyllabusPath: 'syllabus/BE01R00121.pdf',
    isFlagshipWorkspace: false,
    isCore: false,
    sortOrder: 2,
    isPublished: true,
    isLocked: false
  },
  {
    subjectId: 'physics',
    code: 'BE01RR0021',
    altCodes: ['BE01R00021'],
    shortName: 'PHYSICS',
    name: 'Engineering Physics',
    description: 'Elasticity, waves & acoustics, ultrasonics/NDT, superconductivity, lasers, fiber optics & quantum semiconductors.',
    accent: '#8B5CF6',
    icon: '🔬',
    syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01RR0021.pdf',
    localSyllabusPath: 'syllabus/BE01RR0021.pdf',
    isFlagshipWorkspace: false,
    isCore: false,
    sortOrder: 3,
    isPublished: true,
    isLocked: false
  },
  {
    subjectId: 'ipdc',
    code: 'BE01R00161',
    altCodes: [],
    shortName: 'IPDC',
    name: 'Integrated Personality Development Course',
    description: 'Thoughts & habits, resilience, financial wisdom, leadership, communication & social responsibility.',
    accent: '#F59E0B',
    icon: '🌟',
    syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01R00161.pdf',
    localSyllabusPath: 'syllabus/BE01R00161.pdf',
    isFlagshipWorkspace: false,
    isCore: false,
    sortOrder: 4,
    isPublished: true,
    isLocked: false
  },
  {
    subjectId: 'bee',
    code: 'BE01R00051',
    altCodes: [],
    shortName: 'BEE',
    name: 'Basic Electrical Engineering',
    description: 'DC/AC circuits, network theorems, transformers, electrical machines, earthing & electrical safety.',
    accent: '#EF4444',
    icon: '⚡',
    syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01R00051.pdf',
    localSyllabusPath: 'syllabus/BE01R00051.pdf',
    isFlagshipWorkspace: false,
    isCore: false,
    sortOrder: 5,
    isPublished: true,
    isLocked: false
  },
  {
    subjectId: 'maths',
    code: 'BE01R00041',
    altCodes: [],
    shortName: 'MATHS',
    name: 'Mathematics-I',
    description: 'Indeterminate forms, infinite series, Fourier series, partial differentiation, multiple integrals & matrices.',
    accent: '#EC4899',
    icon: '➗',
    syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01R00041.pdf',
    localSyllabusPath: 'syllabus/BE01R00041.pdf',
    isFlagshipWorkspace: false,
    isCore: false,
    sortOrder: 6,
    isPublished: true,
    isLocked: false
  }
];

function makeChapter(subjectId, chapterNumber, title) {
  return {
    chapterId: `${subjectId}_ch${chapterNumber}`,
    subjectId,
    chapterNumber,
    title,
    sortOrder: chapterNumber,
    isPublished: true,
    isLocked: false
  };
}

export const DEFAULT_CHAPTERS = [
  // EGD (7 flagship units metadata for live catalog counts; full interactive workspace lives in EGD Drafting Studio)
  makeChapter('egd', 1, 'Ch 1: Introduction & Engineering Scales'),
  makeChapter('egd', 2, 'Ch 2: Engineering Curves'),
  makeChapter('egd', 3, 'Ch 3: Projections of Points & Lines'),
  makeChapter('egd', 4, 'Ch 4: Projections of Planes'),
  makeChapter('egd', 5, 'Ch 5: Projections of Solids'),
  makeChapter('egd', 6, 'Ch 6: Orthographic Projections'),
  makeChapter('egd', 7, 'Ch 7: AutoCAD & Isometric Views'),

  // PPS (8 pre-seeded GTU syllabus chapters)
  makeChapter('pps', 1, 'Ch 1: Introduction to Computer & Programming'),
  makeChapter('pps', 2, 'Ch 2: Fundamentals of C (Operators, Data Types & I/O)'),
  makeChapter('pps', 3, 'Ch 3: Decision Making & Branching (if-else, switch)'),
  makeChapter('pps', 4, 'Ch 4: Looping & Control Structures (for, while, do-while)'),
  makeChapter('pps', 5, 'Ch 5: Arrays & Strings (1D, 2D & String Functions)'),
  makeChapter('pps', 6, 'Ch 6: User-Defined Functions & Recursion'),
  makeChapter('pps', 7, 'Ch 7: Pointers, Structures & Unions'),
  makeChapter('pps', 8, 'Ch 8: File Management & Dynamic Memory Allocation'),

  // PHYSICS (6 pre-seeded GTU syllabus chapters)
  makeChapter('physics', 1, 'Ch 1: Properties of Matter & Elasticity'),
  makeChapter('physics', 2, 'Ch 2: Waves, Motion & Acoustics'),
  makeChapter('physics', 3, 'Ch 3: Ultrasonic & Non-Destructive Testing (NDT)'),
  makeChapter('physics', 4, 'Ch 4: Superconductivity & Electronic Materials'),
  makeChapter('physics', 5, 'Ch 5: Lasers & Fiber Optics'),
  makeChapter('physics', 6, 'Ch 6: Quantum Mechanics & Semiconductors'),

  // IPDC (6 pre-seeded GTU syllabus chapters)
  makeChapter('ipdc', 1, 'Ch 1: Remaking Yourself & Restructuring Thoughts'),
  makeChapter('ipdc', 2, 'Ch 2: Power of Habits & Time Management'),
  makeChapter('ipdc', 3, 'Ch 3: Learning from Legends & Facing Failures'),
  makeChapter('ipdc', 4, 'Ch 4: Financial Wisdom & Career Planning'),
  makeChapter('ipdc', 5, 'Ch 5: Teamwork, Leadership & Communication Skills'),
  makeChapter('ipdc', 6, 'Ch 6: My India My Pride & Social Responsibility'),

  // BEE (5 pre-seeded GTU syllabus chapters)
  makeChapter('bee', 1, 'Ch 1: DC Circuits & Network Theorems'),
  makeChapter('bee', 2, 'Ch 2: AC Circuits (Single-Phase & Three-Phase)'),
  makeChapter('bee', 3, 'Ch 3: Transformers (Construction, Working & Efficiency)'),
  makeChapter('bee', 4, 'Ch 4: Electrical Machines (DC & Induction Motors)'),
  makeChapter('bee', 5, 'Ch 5: Electrical Installations, Earthing & Safety'),

  // MATHS (5 official GTU BE01R00041 syllabus modules, w.e.f. 2025-26)
  makeChapter('maths', 1, 'Module 1: Basic Calculus (Improper Integrals, Beta & Gamma, Volumes)'),
  makeChapter('maths', 2, 'Module 2: Single-variable Calculus (Taylor, Maclaurin, Extrema, L\'Hôpital)'),
  makeChapter('maths', 3, 'Module 3: Sequences and Series (Convergence Tests & Power Series)'),
  makeChapter('maths', 4, 'Module 4: Multivariable Calculus — Differentiation (Partial Diff, Gradient, Lagrange)'),
  makeChapter('maths', 5, 'Module 5: Multivariable Calculus — Integration (Double & Triple Integrals)')
];

const RESERVED_SUBJECT_WILDCARDS = new Set(['all', 'all_subjects', 'allsubjects', 'any', 'global', 'general', 'none', 'null', 'undefined', 'uncategorized']);
const SUBJECT_NAME_BY_ID = Object.fromEntries(DEFAULT_SUBJECTS.map((s) => [s.subjectId, s.name]));

export function normalizeSubjectId(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return '';
  if (RESERVED_SUBJECT_WILDCARDS.has(clean)) return '';
  const compact = clean.replace(/[^a-z0-9]/g, '');
  if (!compact || RESERVED_SUBJECT_WILDCARDS.has(compact)) return '';
  if (compact === 'egd' || compact === 'be01000061' || compact === 'be01r00061' || compact === 'be02100061' || compact.includes('engineeringgraphics')) return 'egd';
  if (compact === 'pps' || compact === 'be01r00121' || compact === 'be01000121' || compact.includes('programmingforproblem')) return 'pps';
  if (compact === 'physics' || compact === 'phy' || compact === 'be01rr0021' || compact === 'be01r00021' || compact.includes('engineeringphysics')) return 'physics';
  if (compact === 'ipdc' || compact === 'be01r00161' || compact.includes('personalitydevelopment')) return 'ipdc';
  if (compact === 'bee' || compact === 'be01r00051' || compact.includes('basicelectrical')) return 'bee';
  if (compact === 'maths' || compact === 'math' || compact === 'maths1' || compact === 'be01r00041' || compact.includes('mathematics')) return 'maths';
  const slug = clean.replace(/[^a-z0-9_-]/g, '');
  if (!slug || RESERVED_SUBJECT_WILDCARDS.has(slug)) return '';
  return slug;
}

export function getSubjectDisplayName(subjectId) {
  const sid = normalizeSubjectId(subjectId);
  return SUBJECT_NAME_BY_ID[sid] || (sid ? sid.toUpperCase() : '');
}

export function slugifyId(raw, fallback = 'item') {
  const s = String(raw || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return s || fallback;
}

function parseSubjectDoc(doc) {
  const f = doc.fields || {};
  const id = String(f.subjectId?.stringValue || (doc.name ? doc.name.split('/').pop() : '')).trim().toLowerCase();
  const altCodesRaw = f.altCodes?.arrayValue?.values || [];
  return {
    subjectId: id,
    code: f.code?.stringValue || id.toUpperCase(),
    altCodes: altCodesRaw.map((v) => v?.stringValue || '').filter(Boolean),
    shortName: f.shortName?.stringValue || id.toUpperCase(),
    name: f.name?.stringValue || id.toUpperCase(),
    description: f.description?.stringValue || '',
    accent: f.accent?.stringValue || '#38BDF8',
    icon: f.icon?.stringValue || '📘',
    syllabusPdfUrl: f.syllabusPdfUrl?.stringValue || '',
    localSyllabusPath: f.localSyllabusPath?.stringValue || '',
    isFlagshipWorkspace: Boolean(f.isFlagshipWorkspace?.booleanValue || id === 'egd'),
    isCore: Boolean(f.isCore?.booleanValue || id === 'egd'),
    sortOrder: Number(f.sortOrder?.integerValue ?? f.sortOrder?.doubleValue ?? 99),
    isPublished: f.isPublished !== undefined ? Boolean(f.isPublished.booleanValue) : true,
    isLocked: Boolean(f.isLocked?.booleanValue),
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || ''
  };
}

function parseChapterDoc(doc) {
  const f = doc.fields || {};
  const chapterId = String(f.chapterId?.stringValue || (doc.name ? doc.name.split('/').pop() : '')).trim();
  const prefixSub = chapterId.includes('_') ? chapterId.split('_')[0] : '';
  const subjectId = normalizeSubjectId(f.subjectId?.stringValue || prefixSub) || 'uncategorized';
  const isDeleted = Boolean(f.isDeleted?.booleanValue || f.isArchived?.booleanValue || f.__deleted?.booleanValue);
  const isLocked = Boolean(f.isLocked?.booleanValue || f.isPro?.booleanValue);
  return {
    chapterId,
    subjectId,
    chapterNumber: Number(f.chapterNumber?.integerValue ?? f.sortOrder?.integerValue ?? 1),
    title: f.title?.stringValue || 'Untitled Chapter',
    description: f.description?.stringValue || '',
    syllabusRef: f.syllabusRef?.stringValue || '',
    sortOrder: Number(f.sortOrder?.integerValue ?? f.chapterNumber?.integerValue ?? 1),
    isPublished: !isDeleted && (f.isPublished !== undefined ? Boolean(f.isPublished.booleanValue) : true),
    isLocked,
    isPro: isLocked,
    isDeleted,
    isArchived: isDeleted,
    deletedAt: f.deletedAt?.timestampValue || f.deletedAt?.stringValue || '',
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || ''
  };
}

function subjectToFields(s, now, createdBy) {
  return {
    subjectId: fsStr(s.subjectId),
    code: fsStr(s.code),
    altCodes: { arrayValue: { values: (s.altCodes || []).map((c) => fsStr(c)) } },
    shortName: fsStr(s.shortName),
    name: fsStr(s.name),
    description: fsStr(s.description || ''),
    accent: fsStr(s.accent || '#38BDF8'),
    icon: fsStr(s.icon || '📘'),
    syllabusPdfUrl: fsStr(s.syllabusPdfUrl || ''),
    localSyllabusPath: fsStr(s.localSyllabusPath || ''),
    isFlagshipWorkspace: fsBool(Boolean(s.isFlagshipWorkspace || s.subjectId === 'egd')),
    isCore: fsBool(Boolean(s.isCore || s.subjectId === 'egd')),
    sortOrder: fsInt(s.sortOrder ?? 99),
    isPublished: fsBool(s.isPublished !== false),
    isLocked: fsBool(Boolean(s.isLocked)),
    createdBy: fsStr(createdBy || 'system'),
    createdAt: { timestampValue: s.createdAt || now },
    updatedAt: { timestampValue: now }
  };
}

function chapterToFields(c, now, createdBy) {
  const isDeleted = Boolean(c.isDeleted || c.isArchived);
  const isLocked = Boolean(c.isLocked || c.isPro);
  return {
    chapterId: fsStr(c.chapterId),
    subjectId: fsStr(c.subjectId),
    chapterNumber: fsInt(c.chapterNumber ?? c.sortOrder ?? 1),
    title: fsStr(c.title),
    description: fsStr(c.description || ''),
    syllabusRef: fsStr(c.syllabusRef || ''),
    sortOrder: fsInt(c.sortOrder ?? c.chapterNumber ?? 1),
    isPublished: fsBool(!isDeleted && c.isPublished !== false),
    isLocked: fsBool(isLocked),
    isPro: fsBool(isLocked),
    isDeleted: fsBool(isDeleted),
    isArchived: fsBool(isDeleted),
    deletedAt: fsStr(c.deletedAt || ''),
    createdBy: fsStr(createdBy || 'system'),
    createdAt: { timestampValue: c.createdAt || now },
    updatedAt: { timestampValue: now }
  };
}

const CATALOG_CACHE_TTL_MS = 60000;
let catalogCache = { key: '', fetchRef: null, ts: 0, subjects: null, chapters: null };
export function invalidateSubjectsCatalogCache() {
  catalogCache = { key: '', fetchRef: null, ts: 0, subjects: null, chapters: null };
}

async function listCollectionDocs(env, token, collectionName) {
  const docs = [];
  let pageToken = '';
  let guard = 0;
  do {
    const qs = new URLSearchParams({ pageSize: '500' });
    if (pageToken) qs.set('pageToken', pageToken);
    const r = await fetch(`${fsBase(env)}/${collectionName}?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!r.ok) return { ok: false, status: r.status, docs: [] };
    const data = await r.json().catch(() => ({}));
    docs.push(...(Array.isArray(data.documents) ? data.documents : []));
    pageToken = String(data.nextPageToken || '');
    guard++;
  } while (pageToken && guard < 10);
  return { ok: true, status: 200, docs };
}

export async function seedDefaultSubjectsAndChapters(env, { force = false, userUid = 'system' } = {}) {
  const token = await getGoogleOAuthToken(env);
  const now = new Date().toISOString();

  if (!force) {
    const stateRes = await fetch(`${fsBase(env)}/app_config/gtu_seed_state`, {
      headers: { Authorization: `Bearer ${token}` }
    }).catch(() => ({ ok: false }));
    if (stateRes && stateRes.ok) {
      const stDoc = await stateRes.json().catch(() => ({}));
      if (stDoc?.fields?.subjectsV1Seeded?.booleanValue === true) {
        return { ok: true, skipped: true, subjectsSeeded: 0, chaptersSeeded: 0 };
      }
    }
  }

  const [existingSubRes, existingChRes] = await Promise.all([
    listCollectionDocs(env, token, 'subjects'),
    listCollectionDocs(env, token, 'subject_chapters')
  ]);
  const existingSubIds = new Set((existingSubRes.docs || []).map((d) => String(d.fields?.subjectId?.stringValue || d.name.split('/').pop()).toLowerCase()));
  const existingChIds = new Set((existingChRes.docs || []).map((d) => String(d.fields?.chapterId?.stringValue || d.name.split('/').pop())));

  const missingSubs = DEFAULT_SUBJECTS.filter((s) => !existingSubIds.has(s.subjectId));
  const missingChs = DEFAULT_CHAPTERS.filter((c) => !existingChIds.has(c.chapterId));

  // Idempotent writes: never overwrite existing docs that admin may have edited
  const writes = [];
  for (const s of missingSubs) {
    writes.push(
      fetch(`${fsBase(env)}/subjects/${encodeURIComponent(s.subjectId)}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: subjectToFields(s, now, userUid) })
      }).catch(() => null)
    );
  }
  for (const c of missingChs) {
    writes.push(
      fetch(`${fsBase(env)}/subject_chapters/${encodeURIComponent(c.chapterId)}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: chapterToFields(c, now, userUid) })
      }).catch(() => null)
    );
  }
  for (let i = 0; i < writes.length; i += 10) {
    await Promise.all(writes.slice(i, i + 10));
  }

  await fetch(`${fsBase(env)}/app_config/gtu_seed_state`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        subjectsV1Seeded: fsBool(true),
        seededAt: { timestampValue: now },
        seededBy: fsStr(userUid),
        defaultSubjectsCount: fsInt(DEFAULT_SUBJECTS.length),
        defaultChaptersCount: fsInt(DEFAULT_CHAPTERS.length)
      }
    })
  }).catch(() => null);

  invalidateSubjectsCatalogCache();
  return {
    ok: true,
    skipped: false,
    subjectsSeeded: missingSubs.length,
    chaptersSeeded: missingChs.length
  };
}

export async function handleGetSubjectsCatalog(url, user, env, hdrs) {
  const isDev = isAuthorizedAdmin(user, env);
  const cacheKey = `${env?.FIREBASE_PROJECT_ID || ''}:${env?.FIRESTORE_DATABASE_ID || ''}`;
  let subjects = null;
  let chapters = null;
  let seededNow = false;

  if (
    catalogCache.subjects &&
    catalogCache.chapters &&
    catalogCache.key === cacheKey &&
    catalogCache.fetchRef === globalThis.fetch &&
    (Date.now() - catalogCache.ts) < CATALOG_CACHE_TTL_MS
  ) {
    subjects = catalogCache.subjects;
    chapters = catalogCache.chapters;
  } else {
    const token = await getGoogleOAuthToken(env);
    let [subRes, chRes] = await Promise.all([
      listCollectionDocs(env, token, 'subjects'),
      listCollectionDocs(env, token, 'subject_chapters')
    ]);

    if (subRes.ok && subRes.docs.length === 0) {
      const seedOut = await seedDefaultSubjectsAndChapters(env, { force: false, userUid: user?.uid || 'auto' });
      seededNow = Boolean(seedOut && !seedOut.skipped);
      if (seededNow) {
        [subRes, chRes] = await Promise.all([
          listCollectionDocs(env, token, 'subjects'),
          listCollectionDocs(env, token, 'subject_chapters')
        ]);
      }
    }

    subjects = subRes.ok && subRes.docs.length > 0
      ? subRes.docs.map(parseSubjectDoc)
      : DEFAULT_SUBJECTS.map((s) => ({ ...s }));
    chapters = chRes.ok && chRes.docs.length > 0
      ? chRes.docs.map(parseChapterDoc)
      : DEFAULT_CHAPTERS.map((c) => ({ ...c }));

    // Guarantee core EGD flagship subject always exists
    if (!subjects.some((s) => s.subjectId === 'egd')) {
      subjects.unshift({ ...DEFAULT_SUBJECTS[0] });
    }

    subjects.sort((a, b) => (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name));
    chapters.sort((a, b) => (a.sortOrder - b.sortOrder) || (a.chapterNumber - b.chapterNumber) || a.title.localeCompare(b.title));

    catalogCache = { key: cacheKey, fetchRef: globalThis.fetch, ts: Date.now(), subjects, chapters };
  }

  // Filter visibility client/role-side in memory (zero composite index errors)
  const subjectFilterParam = url && url.searchParams && url.searchParams.has('subjectId')
    ? String(url.searchParams.get('subjectId') || '').trim()
    : '';
  let visibleSubjects = isDev ? subjects : subjects.filter((s) => s.isPublished === true);
  if (subjectFilterParam) {
    const strictSub = normalizeSubjectId(subjectFilterParam);
    visibleSubjects = strictSub ? visibleSubjects.filter((s) => s.subjectId === strictSub) : [];
  }
  const visibleSubjectIds = new Set(visibleSubjects.map((s) => s.subjectId));
  const visibleChapters = (isDev ? chapters : chapters.filter((c) => c.isPublished === true))
    .filter((c) => visibleSubjectIds.has(c.subjectId));

  // Count chapters per subject
  const chapterCounts = {};
  for (const ch of visibleChapters) {
    chapterCounts[ch.subjectId] = (chapterCounts[ch.subjectId] || 0) + 1;
  }

  const enrichedSubjects = visibleSubjects.map((s) => ({
    ...s,
    chapterCount: chapterCounts[s.subjectId] || 0
  }));

  return json({
    ok: true,
    isDeveloper: isDev,
    seeded: seededNow,
    subjects: enrichedSubjects,
    chapters: visibleChapters
  }, 200, hdrs);
}

export async function handleAdminSeedSubjects(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const out = await seedDefaultSubjectsAndChapters(env, { force: body?.force === true, userUid: user.uid });
  return json(out, 200, hdrs);
}

export async function handleAdminUpsertSubject(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const rawId = String(body.subjectId || body.shortName || body.code || '').trim();
  const subjectId = slugifyId(rawId, '');
  if (!subjectId) return json({ ok: false, error: 'subjectId or shortName is required.' }, 400, hdrs);

  const token = await getGoogleOAuthToken(env);
  const now = new Date().toISOString();

  let existing = null;
  try {
    const er = await fetch(`${fsBase(env)}/subjects/${encodeURIComponent(subjectId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (er.ok) existing = parseSubjectDoc(await er.json());
  } catch (_) {}

  const shortName = body.shortName !== undefined
    ? String(body.shortName || '').trim().toUpperCase()
    : (existing?.shortName || subjectId.toUpperCase());
  const name = body.name !== undefined
    ? String(body.name || '').trim()
    : (existing?.name || shortName);
  if (!name) return json({ ok: false, error: 'Subject name is required.' }, 400, hdrs);

  const merged = {
    subjectId,
    code: body.code !== undefined ? String(body.code || '').trim().toUpperCase() : (existing?.code || shortName),
    altCodes: Array.isArray(body.altCodes) ? body.altCodes : (existing?.altCodes || []),
    shortName,
    name,
    description: body.description !== undefined ? String(body.description || '') : (existing?.description || ''),
    accent: body.accent !== undefined ? String(body.accent || '#38BDF8') : (existing?.accent || '#38BDF8'),
    icon: body.icon !== undefined ? String(body.icon || '📘') : (existing?.icon || '📘'),
    syllabusPdfUrl: body.syllabusPdfUrl !== undefined ? String(body.syllabusPdfUrl || '').trim() : (existing?.syllabusPdfUrl || ''),
    localSyllabusPath: body.localSyllabusPath !== undefined ? String(body.localSyllabusPath || '').trim() : (existing?.localSyllabusPath || ''),
    isFlagshipWorkspace: subjectId === 'egd' || Boolean(existing?.isFlagshipWorkspace),
    isCore: subjectId === 'egd' || Boolean(existing?.isCore),
    sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : (existing?.sortOrder ?? 99),
    isPublished: body.isPublished !== undefined ? Boolean(body.isPublished) : (existing ? existing.isPublished : true),
    isLocked: body.isLocked !== undefined ? Boolean(body.isLocked) : Boolean(existing?.isLocked),
    createdAt: existing?.createdAt || now
  };

  const wr = await fetch(`${fsBase(env)}/subjects/${encodeURIComponent(subjectId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: subjectToFields(merged, now, existing?.createdBy || user.uid) })
  });
  if (!wr.ok) return json({ ok: false, error: `Failed to save subject (HTTP ${wr.status})` }, 502, hdrs);
  invalidateSubjectsCatalogCache();
  return json({ ok: true, subject: merged }, 200, hdrs);
}

export async function handleAdminDeleteSubject(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  // Reject invalid/wildcard subjectId on delete & guard core EGD
  const subjectId = normalizeSubjectId(body.subjectId);
  if (!subjectId || body.confirmed !== true) {
    return json({ ok: false, error: 'Valid subjectId and confirmed: true are required.' }, 400, hdrs);
  }
  if (subjectId === 'egd') {
    return json({ ok: false, code: 'CANNOT_DELETE_CORE_EGD', error: 'Core EGD Drafting Studio workspace cannot be deleted.' }, 400, hdrs);
  }
  const token = await getGoogleOAuthToken(env);
  const r = await fetch(`${fsBase(env)}/subjects/${encodeURIComponent(subjectId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  invalidateSubjectsCatalogCache();
  return json({ ok: r.ok || r.status === 404, subjectId }, 200, hdrs);
}

export async function handleAdminUpsertSubjectChapter(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const subjectId = normalizeSubjectId(body.subjectId);
  if (!subjectId) {
    return json({ ok: false, code: 'SUBJECT_REQUIRED', error: 'Valid subjectId is required.' }, 400, hdrs);
  }
  const requestedChId = String(body.chapterId || '').trim().replace(/[^A-Za-z0-9._-]/g, '_');
  const chNumRaw = Number(body.chapterNumber ?? body.sortOrder ?? 1);
  const chapterNumber = Number.isFinite(chNumRaw) && chNumRaw > 0 ? Math.round(chNumRaw) : 1;
  const chapterId = requestedChId || `${subjectId}_ch${chapterNumber}_${Date.now().toString(36).slice(-4)}`;

  const token = await getGoogleOAuthToken(env);
  const now = new Date().toISOString();

  let existing = null;
  try {
    const er = await fetch(`${fsBase(env)}/subject_chapters/${encodeURIComponent(chapterId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (er.ok) existing = parseChapterDoc(await er.json());
  } catch (_) {}

  const title = body.title !== undefined
    ? String(body.title || '').trim()
    : (existing?.title || '');
  if (!title) return json({ ok: false, error: 'Chapter title is required.' }, 400, hdrs);

  const isDeleted = body.isDeleted !== undefined ? Boolean(body.isDeleted) : (body.isArchived !== undefined ? Boolean(body.isArchived) : Boolean(existing?.isDeleted));
  const isLocked = body.isLocked !== undefined ? Boolean(body.isLocked) : (body.isPro !== undefined ? Boolean(body.isPro) : Boolean(existing?.isLocked));
  const merged = {
    chapterId,
    subjectId: existing?.subjectId || subjectId,
    chapterNumber: body.chapterNumber !== undefined ? chapterNumber : (existing?.chapterNumber ?? chapterNumber),
    title,
    description: body.description !== undefined ? String(body.description || '').trim() : (existing?.description || ''),
    syllabusRef: body.syllabusRef !== undefined ? String(body.syllabusRef || '').trim() : (existing?.syllabusRef || ''),
    sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : (existing?.sortOrder ?? chapterNumber),
    isPublished: isDeleted ? false : (body.isPublished !== undefined ? Boolean(body.isPublished) : (existing ? existing.isPublished : true)),
    isLocked,
    isPro: isLocked,
    isDeleted,
    isArchived: isDeleted,
    deletedAt: isDeleted ? (body.deletedAt || existing?.deletedAt || now) : '',
    createdAt: existing?.createdAt || now
  };

  const wr = await fetch(`${fsBase(env)}/subject_chapters/${encodeURIComponent(chapterId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: chapterToFields(merged, now, existing?.createdBy || user.uid) })
  });
  if (!wr.ok) return json({ ok: false, error: `Failed to save chapter (HTTP ${wr.status})` }, 502, hdrs);
  invalidateSubjectsCatalogCache();
  return json({ ok: true, chapter: merged }, 200, hdrs);
}

export async function handleAdminDeleteSubjectChapter(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const chapterId = String(body.chapterId || '').trim();
  if (!chapterId || body.confirmed !== true) {
    return json({ ok: false, error: 'chapterId and confirmed: true are required.' }, 400, hdrs);
  }
  const token = await getGoogleOAuthToken(env);
  if (body.softDelete === true) {
    const now = new Date().toISOString();
    const mask = ['isDeleted', 'isArchived', 'isPublished', 'deletedAt', 'updatedAt']
      .map((k) => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
    const pr = await fetch(`${fsBase(env)}/subject_chapters/${encodeURIComponent(chapterId)}?${mask}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          isDeleted: fsBool(true),
          isArchived: fsBool(true),
          isPublished: fsBool(false),
          deletedAt: fsStr(now),
          updatedAt: { timestampValue: now }
        }
      })
    });
    invalidateSubjectsCatalogCache();
    return json({ ok: pr.ok || pr.status === 404, chapterId, archived: true }, 200, hdrs);
  }
  const r = await fetch(`${fsBase(env)}/subject_chapters/${encodeURIComponent(chapterId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  invalidateSubjectsCatalogCache();
  return json({ ok: r.ok || r.status === 404, chapterId }, 200, hdrs);
}
