import { getGoogleOAuthToken } from './firebase-token.js';
import { isAuthorizedAdmin } from './admin-service.js';
import { dispatchNotifications } from './notification-service.js';
import { listPermanentNotifications } from './firestore.js';
import { verifyPremiumContentAccess } from './payment-service.js';
import { listFolders } from './folder-service.js';
import { normalizeSubjectId, getSubjectDisplayName } from './gtu-subjects-v480.js';

const PRIMARY_DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
const fsBase = (env) =>
  `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195'}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;


const CANONICAL_SHEET_ID_RE = /^(CH[1-7]-(Q\d+|P\d+)|SHEET_CH[1-7]_Q\d{3}|BC-P[12]|SH1-Q[1-4])$/i;
function isValidCanonicalSheetId(val) {
  const s = String(val || '').trim().toUpperCase();
  return CANONICAL_SHEET_ID_RE.test(s) ? s : '';
}
function isLikelyPdfUrl(url, mimeType, category) {
  const u = String(url || '').trim();
  if (!u) return false;
  if (/youtu\.be|youtube\.com/i.test(u)) return false;
  const clean = u.split('?')[0].split('#')[0].toLowerCase();
  if (/\.(png|jpe?g|webp|gif|mp4|webm|mov|zip)$/i.test(clean)) return false;
  if (/^data:image\/|^data:video\//i.test(u)) return false;
  const mime = String(mimeType || '').trim().toLowerCase();
  if (mime === 'application/pdf') return true;
  if (/^data:application\/pdf/i.test(u)) return true;
  if (clean.endsWith('.pdf')) return true;
  if (u.includes('res.cloudinary.com') && u.includes('/raw/upload/')) return true;
  if (String(category || '').toUpperCase() === 'PDF') return true;
  return false;
}
function parseJsonStepsArray(field) {
  if (!field) return null;
  if (field.arrayValue && Array.isArray(field.arrayValue.values)) {
    const arr = field.arrayValue.values
      .map((v) => v?.mapValue?.fields || null)
      .filter(Boolean);
    return arr.length ? arr : null;
  }
  if (field.stringValue) {
    try {
      const parsed = JSON.parse(field.stringValue);
      if (Array.isArray(parsed) && parsed.length && parsed.every((x) => x && typeof x === 'object')) return parsed;
    } catch (_) {}
  }
  return null;
}
function classifyContentMeta({ fileUrl, pdfUrl, mimeType, category, contentType, interactiveSheetId, interactiveSteps }) {
  const resolvedPdfUrl = String(pdfUrl || (isLikelyPdfUrl(fileUrl, mimeType, category) ? fileUrl : '') || '').trim();
  const hasValidPdf = Boolean(resolvedPdfUrl) && isLikelyPdfUrl(resolvedPdfUrl, mimeType, category);
  const validSheetId = isValidCanonicalSheetId(interactiveSheetId);
  const hasValidSteps = Array.isArray(interactiveSteps) && interactiveSteps.length > 0 && interactiveSteps.every((s) => s && typeof s === 'object');
  const hasValidInteractiveSheet = Boolean(validSheetId || hasValidSteps);
  let resolvedType = String(contentType || '').trim().toUpperCase();
  if (hasValidPdf && hasValidInteractiveSheet) resolvedType = 'PDF_AND_INTERACTIVE';
  else if (hasValidPdf && !hasValidInteractiveSheet) resolvedType = 'PDF';
  else if (!hasValidPdf && hasValidInteractiveSheet) resolvedType = 'INTERACTIVE_SHEET';
  else if (!resolvedType || resolvedType === 'INTERACTIVE_SHEET') resolvedType = String(category || '').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'CONTENT';
  return {
    contentType: resolvedType,
    pdfUrl: hasValidPdf ? resolvedPdfUrl : '',
    mimeType: hasValidPdf ? (String(mimeType || '').trim() || 'application/pdf') : String(mimeType || '').trim(),
    interactiveSheetId: validSheetId || null,
    hasValidPdf,
    hasValidInteractiveSheet
  };
}

function json(data, status, hdrs) {
  return new Response(JSON.stringify(data), { status, headers: hdrs });
}

// ----------------------------------------------------------------------------
// 1. ALL REGISTERED FIREBASE AUTH USERS (PAGINATED BEYOND 1,000, ADMIN ONLY)
// Uses Identity Toolkit Admin REST API (accounts:batchGet) with Service Account OAuth
// ----------------------------------------------------------------------------
export async function handleAdminListAllAuthUsers(url, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const projectId = env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195';
  const firstPageUrl = () => {
    const qs = new URLSearchParams({ maxResults: '1000' });
    return `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/accounts:batchGet?${qs.toString()}`;
  };
  const acceptedScopes = [
    'https://www.googleapis.com/auth/identitytoolkit',
    'https://www.googleapis.com/auth/firebase',
    'https://www.googleapis.com/auth/cloud-platform'
  ];
  let token = '';
  let firstResponse = null;
  let firstPageData = null;
  let selectedScope = '';
  let lastScopeFailure = null;

  // Identity Toolkit accepts any one of these scopes. Requesting a focused token
  // per attempt avoids a token with an unrelated/mixed scope set being rejected.
  for (const scope of acceptedScopes) {
    try {
      token = await getGoogleOAuthToken(env, [scope]);
    } catch (error) {
      return json({
        ok: false,
        code: 'FIREBASE_AUTH_OAUTH_TOKEN_FAILED',
        error: String(error?.message || 'Could not obtain a Google OAuth token.'),
        requiredIamPermission: 'firebaseauth.users.get'
      }, 502, hdrs);
    }
    firstResponse = await fetch(firstPageUrl(), {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (firstResponse.ok) {
      firstPageData = await firstResponse.json().catch(() => null);
      selectedScope = scope;
      break;
    }
    const raw = await firstResponse.text().catch(() => '');
    let upstream = {};
    try { upstream = JSON.parse(raw); } catch (_) {}
    const upstreamMessage = String(
      upstream?.error?.message || upstream?.error_description || raw || 'Unknown Firebase Authentication error'
    ).replace(/[\r\n]+/g, ' ').slice(0, 500);
    const scopeDenied = firstResponse.status === 403 && /insufficient authentication scopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient.*scope/i.test(upstreamMessage);
    if (scopeDenied) {
      lastScopeFailure = { status: firstResponse.status, message: upstreamMessage, scope };
      firstResponse = null;
      continue;
    }
    const iamDenied = firstResponse.status === 403 && /permission|not authorized|forbidden|access denied/i.test(upstreamMessage);
    return json({
      ok: false,
      code: iamDenied ? 'FIREBASE_AUTH_IAM_PERMISSION_DENIED' : 'FIREBASE_AUTH_LIST_USERS_FAILED',
      error: iamDenied
        ? 'Firebase Authentication rejected the service account. Grant roles/firebaseauth.viewer (firebaseauth.users.get) to the Worker service account on this Firebase project.'
        : `Firebase Auth listUsers failed (HTTP ${firstResponse.status}).`,
      upstreamStatus: firstResponse.status,
      upstreamMessage,
      requiredIamPermission: 'firebaseauth.users.get',
      workerServiceAccount: String(env.FIREBASE_CLIENT_EMAIL || '')
    }, iamDenied ? 403 : 502, hdrs);
  }

  if (!firstResponse || !firstResponse.ok) {
    return json({
      ok: false,
      code: 'FIREBASE_AUTH_OAUTH_SCOPE_INSUFFICIENT',
      error: 'All accepted Identity Toolkit OAuth scopes were rejected. Deploy the latest Worker build and verify that FIREBASE_CLIENT_EMAIL is the intended service account.',
      upstreamStatus: lastScopeFailure?.status || 403,
      upstreamMessage: lastScopeFailure?.message || 'OAuth scope rejected',
      attemptedScopes: acceptedScopes,
      workerServiceAccount: String(env.FIREBASE_CLIENT_EMAIL || '')
    }, 502, hdrs);
  }

  if (!firstPageData || !Array.isArray(firstPageData.users)) {
    return json({ ok: false, code: 'FIREBASE_AUTH_INVALID_LIST_RESPONSE', error: 'Firebase Authentication returned an invalid users response.' }, 502, hdrs);
  }

  const allAuthUsers = [...firstPageData.users];
  let nextPageToken = String(firstPageData.nextPageToken || '');
  let guard = 1;
  while (nextPageToken) {
    const qs = new URLSearchParams({ maxResults: '1000', nextPageToken });
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/accounts:batchGet?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!r.ok) {
      const raw = await r.text().catch(() => '');
      let upstream = {};
      try { upstream = JSON.parse(raw); } catch (_) {}
      const upstreamMessage = String(upstream?.error?.message || raw || 'Unknown Firebase Authentication error').replace(/[\r\n]+/g, ' ').slice(0, 500);
      const iamDenied = r.status === 403 && /permission|not authorized|forbidden|access denied/i.test(upstreamMessage);
      return json({
        ok: false,
        code: iamDenied ? 'FIREBASE_AUTH_IAM_PERMISSION_DENIED' : 'FIREBASE_AUTH_LIST_USERS_FAILED',
        error: iamDenied
          ? 'Firebase Authentication user pagination was denied. Grant roles/firebaseauth.viewer (firebaseauth.users.get) to the Worker service account.'
          : `Firebase Auth listUsers failed while fetching page ${guard + 1} (HTTP ${r.status}).`,
        upstreamStatus: r.status,
        upstreamMessage,
        page: guard + 1,
        requiredIamPermission: 'firebaseauth.users.get'
      }, iamDenied ? 403 : 502, hdrs);
    }
    const data = await r.json().catch(() => ({}));
    if (!Array.isArray(data.users)) {
      return json({ ok: false, code: 'FIREBASE_AUTH_INVALID_LIST_RESPONSE', error: 'Firebase Authentication returned an invalid users response.' }, 502, hdrs);
    }
    allAuthUsers.push(...data.users);
    nextPageToken = String(data.nextPageToken || '');
    guard++;
    if (nextPageToken && guard >= 1000) {
      return json({ ok: false, code: 'FIREBASE_AUTH_PAGINATION_LIMIT', error: 'The Firebase Auth user-list pagination limit was reached. No partial user list was returned.', pagesFetched: guard }, 502, hdrs);
    }
  }

  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
  const roleFilter = String(url.searchParams.get('role') || 'ALL').toUpperCase();
  const providerFilter = String(url.searchParams.get('provider') || 'ALL').toLowerCase();
  const statusFilter = String(url.searchParams.get('status') || 'ALL').toUpperCase();
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const pageSize = Math.min(200, Math.max(10, parseInt(url.searchParams.get('pageSize') || '50', 10) || 50));

  const mapped = allAuthUsers.map((u) => {
    const uid = String(u.localId || '');
    const providers = Array.isArray(u.providerUserInfo)
      ? [...new Set(u.providerUserInfo.map((p) => String(p.providerId || '')).filter(Boolean))]
      : [];
    const providerLabels = {
      'password': 'Email/Password',
      'google.com': 'Google Sign-In',
      'phone': 'Phone',
      'facebook.com': 'Facebook',
      'apple.com': 'Apple',
      'github.com': 'GitHub',
      'twitter.com': 'X/Twitter',
      'microsoft.com': 'Microsoft'
    };
    const providerNames = providers.map((providerId) => providerLabels[providerId] || providerId);
    const primaryProvider = providerNames.length
      ? providerNames.join(', ')
      : (u.phoneNumber ? 'Phone' : (u.email ? 'Email/Password' : 'Not Available'));
    const isDev = uid === PRIMARY_DEV_UID;
    const disabled = Boolean(u.disabled);
    const createdMs = Number(u.createdAt || 0);
    const lastLoginMs = Number(u.lastLoginAt || u.lastRefreshAt || 0);
    return {
      uid,
      displayName: String(u.displayName || '').trim() || 'Not Available',
      email: String(u.email || '').trim() || 'Not Available',
      phoneNumber: String(u.phoneNumber || '').trim() || 'Not Available',
      provider: primaryProvider,
      providers,
      createdAt: createdMs > 0 ? new Date(createdMs).toISOString() : null,
      lastSignInAt: lastLoginMs > 0 ? new Date(lastLoginMs).toISOString() : null,
      emailVerified: Boolean(u.emailVerified),
      disabled,
      status: disabled ? 'DISABLED' : 'ACTIVE',
      role: isDev ? 'DEVELOPER' : 'STUDENT'
    };
  });

  const stats = {
    totalUsers: mapped.length,
    totalStudents: mapped.filter((x) => x.role === 'STUDENT').length,
    totalDevelopers: mapped.filter((x) => x.role === 'DEVELOPER').length,
    activeAccounts: mapped.filter((x) => !x.disabled).length,
    disabledAccounts: mapped.filter((x) => x.disabled).length,
    verifiedAccounts: mapped.filter((x) => x.emailVerified).length,
    unverifiedAccounts: mapped.filter((x) => !x.emailVerified).length
  };

  const filtered = mapped.filter((u) => {
    if (q && !(u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q))) return false;
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (providerFilter !== 'all' && !u.provider.toLowerCase().includes(providerFilter)) return false;
    if (statusFilter === 'ACTIVE' && u.disabled) return false;
    if (statusFilter === 'DISABLED' && !u.disabled) return false;
    return true;
  });

  filtered.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  const start = (page - 1) * pageSize;
  const paged = filtered.slice(start, start + pageSize);

  return json({
    ok: true,
    stats,
    totalFiltered: filtered.length,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    users: paged,
    complete: true,
    authPagesFetched: guard,
    oauthScopeUsed: selectedScope
  }, 200, hdrs);
}

// ----------------------------------------------------------------------------
// 2. CENTRALIZED PUBLISHED CONTENT (ALL 4 CATEGORIES, ALL CHAPTERS, ALL STUDENTS)
// Categories: SHEET_QUESTION | ASSIGNMENT_QUESTION | PYQ | THEORY
// ----------------------------------------------------------------------------
function fsStr(v) { return { stringValue: String(v ?? '') }; }
function fsBool(v) { return { booleanValue: Boolean(v) }; }
function fsInt(v) { return { integerValue: String(Number(v || 0)) }; }

function inferFileProvider(url) {
  const clean = String(url || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (lower.startsWith('data:')) return 'data_url';
  if (lower.includes('res.cloudinary.com')) return 'cloudinary';
  if (lower.includes('firebasestorage.googleapis.com') || lower.includes('storage.googleapis.com')) return 'firebase_storage';
  if (lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('youtube-nocookie.com')) return 'youtube';
  if (lower.includes('drive.google.com') || lower.includes('docs.google.com')) return 'google_drive';
  if (lower.includes('github.com') || lower.includes('githubusercontent.com')) return 'github_releases';
  if (/^https?:\/\//i.test(clean)) return 'external_url';
  return '';
}

function isLikelyImageUrl(url, category) {
  const clean = String(url || '').trim();
  if (!clean) return false;
  const lower = clean.toLowerCase();
  const pathOnly = lower.split('#')[0].split('?')[0];
  const catUpper = String(category || '').trim().toUpperCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return false;
  if (/\.pdf$/i.test(pathOnly) || /%2f[^?&]*\.pdf(?:[?&]|$)/i.test(lower) || (lower.includes('res.cloudinary.com') && lower.includes('/raw/upload/'))) {
    return false;
  }
  if (/^data:image\//i.test(clean)) return true;
  if (/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(pathOnly) || /%2f[^?&]*\.(png|jpe?g|webp|gif|bmp|svg)(?:[?&]|$)/i.test(lower)) return true;
  if (lower.includes('res.cloudinary.com') && lower.includes('/image/upload/') && catUpper !== 'PDF') return true;
  return catUpper === 'IMAGE' && !lower.includes('drive.google.com');
}

const LEGACY_EGD_CATEGORIES = new Set(['SHEET_QUESTION', 'ASSIGNMENT_QUESTION', 'PYQ', 'THEORY', 'PDF', 'IMAGE']);
const RESERVED_SUBJECT_WILDCARDS = new Set(['all', 'all_subjects', 'allsubjects', 'any', 'global', 'general', 'none', 'null', 'undefined', 'uncategorized']);

export function normalizeContentSubjectId(raw) {
  return normalizeSubjectId(raw);
}

export function resolveContentSubjectId({ rawSubjectId, rawSubjectName, rawSubjectChapterId, category, chapterId, storagePath, folderId } = {}) {
  const cleanRaw = String(rawSubjectId || '').trim().toLowerCase();
  if (cleanRaw) {
    if (RESERVED_SUBJECT_WILDCARDS.has(cleanRaw) || RESERVED_SUBJECT_WILDCARDS.has(cleanRaw.replace(/[^a-z0-9]/g, ''))) {
      return 'uncategorized';
    }
    return normalizeSubjectId(cleanRaw) || 'uncategorized';
  }
  const byName = normalizeSubjectId(rawSubjectName);
  if (byName) return byName;

  const sc = String(rawSubjectChapterId || '').trim().toLowerCase();
  if (sc.includes('_')) {
    const prefix = normalizeSubjectId(sc.split('_')[0]);
    return prefix === 'egd' ? 'egd' : 'uncategorized';
  }
  // Only preserve unambiguous legacy pre-6-subject EGD docs inside EGD (never leak into other subjects)
  const cat = String(category || '').trim().toUpperCase();
  const chNum = String(chapterId || '').trim();
  const sp = String(storagePath || '').trim().toLowerCase();
  const fid = String(folderId || '').trim().toUpperCase();
  const isEgdChapter = /^[1-8]$/.test(chNum);
  const hasLegacyEgdMarker = sp.startsWith('chapters/') || fid.startsWith('CONTENT_') || fid.startsWith('LEGACY_') || cat === 'SHEET_QUESTION' || cat === 'ASSIGNMENT_QUESTION';
  if (LEGACY_EGD_CATEGORIES.has(cat) && isEgdChapter && (hasLegacyEgdMarker || (!sc && !rawSubjectName))) {
    return 'egd';
  }
  return 'uncategorized';
}

function inferContentTab(category, fileUrl, rawTab) {
  const t = String(rawTab || '').trim().toLowerCase();
  if (t === 'notes' || t === 'pyq' || t === 'lab' || t === 'videos') return t;
  const cat = String(category || '').trim().toUpperCase();
  const lower = String(fileUrl || '').trim().toLowerCase();
  if (cat === 'VIDEO' || lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('youtube-nocookie.com')) return 'videos';
  if (cat === 'PYQ') return 'pyq';
  if (cat === 'LAB' || cat === 'ASSIGNMENT_QUESTION' || cat === 'SHEET_QUESTION') return 'lab';
  return 'notes';
}

function parseContentDoc(doc) {
  const f = doc.fields || {};
  const fileUrl = f.fileUrl?.stringValue || f.attachmentUrl?.stringValue || '';
  const attachmentUrl = f.attachmentUrl?.stringValue || fileUrl;
  const category = f.category?.stringValue || 'SHEET_QUESTION';
  const rawThumb = f.thumbnailUrl?.stringValue || '';
  const thumbnailUrl = rawThumb || (isLikelyImageUrl(fileUrl, category) ? fileUrl : '');
  const storagePath = f.storagePath?.stringValue || '';
  const folderId = f.folderId?.stringValue || '';
  const cloudinaryPublicId = f.cloudinaryPublicId?.stringValue || '';
  const fileProvider = f.fileProvider?.stringValue || inferFileProvider(fileUrl);
  const chapterId = f.chapterId?.stringValue || '1';
  const rawSubjectChapterId = f.subjectChapterId?.stringValue || '';
  const rawSubjectName = f.subjectName?.stringValue || '';
  const subjectId = resolveContentSubjectId({
    rawSubjectId: f.subjectId?.stringValue,
    rawSubjectName,
    rawSubjectChapterId,
    category,
    chapterId,
    storagePath,
    folderId
  });
  const subjectName = rawSubjectName || (subjectId !== 'uncategorized' ? getSubjectDisplayName(subjectId) : 'Uncategorized');
  const subjectChapterId = rawSubjectChapterId || (subjectId !== 'egd' && subjectId !== 'uncategorized' && !chapterId.includes('_') ? `${subjectId}_ch${chapterId}` : chapterId);
  const contentTab = inferContentTab(category, fileUrl, f.contentTab?.stringValue);
  const rawStatus = String(f.status?.stringValue || '').trim().toLowerCase();
  const isDeleted = Boolean(f.isDeleted?.booleanValue || f.isArchived?.booleanValue || f.__deleted?.booleanValue || rawStatus === 'deleted' || rawStatus === 'archived');
  const hasExplicitFalse = isDeleted || f.isPublished?.booleanValue === false || f.published?.booleanValue === false || rawStatus === 'draft' || rawStatus === 'unpublished' || rawStatus === 'hidden';
  const normalizedPublished = !hasExplicitFalse && (f.isPublished?.booleanValue === true || f.published?.booleanValue === true || rawStatus === 'published' || (f.isPublished === undefined && f.published === undefined && !rawStatus));
  const isLocked = Boolean(f.isLocked?.booleanValue || f.isPro?.booleanValue);
  const premiumOnly = Boolean(f.premiumOnly?.booleanValue || f.requiresPremium?.booleanValue || f.isPro?.booleanValue);
  return {
    contentId: f.contentId?.stringValue || (doc.name ? doc.name.split('/').pop() : ''),
    subjectId,
    subjectName,
    subjectChapterId,
    contentTab,
    chapterId,
    folderId,
    customFolderId: f.customFolderId?.stringValue || '',
    category,
    questionNumber: f.questionNumber?.stringValue || '',
    assignmentNumber: f.assignmentNumber?.stringValue || '',
    title: f.title?.stringValue || '',
    statement: f.statement?.stringValue || '',
    dimensions: f.dimensions?.stringValue || '',
    angles: f.angles?.stringValue || '',
    solutionText: f.solutionText?.stringValue || '',
    stepsText: f.stepsText?.stringValue || '',
    examYear: f.examYear?.stringValue || '',
    examSession: f.examSession?.stringValue || '',
    marks: f.marks?.stringValue || '',
    verifiedPyq: Boolean(f.verifiedPyq?.booleanValue),
    interactiveSheetId: isValidCanonicalSheetId(f.interactiveSheetId?.stringValue || f.diagramId?.stringValue || f.cadId?.stringValue || f.sheetId?.stringValue || '') || null,
    cadId: isValidCanonicalSheetId(f.cadId?.stringValue || '') || '',
    sheetId: isValidCanonicalSheetId(f.sheetId?.stringValue || '') || '',
    diagramId: isValidCanonicalSheetId(f.diagramId?.stringValue || '') || '',
    mimeType: f.mimeType?.stringValue || (isLikelyPdfUrl(fileUrl, '', category) ? 'application/pdf' : ''),
    pdfUrl: f.pdfUrl?.stringValue || (isLikelyPdfUrl(fileUrl, f.mimeType?.stringValue, category) ? fileUrl : ''),
    interactiveSteps: parseJsonStepsArray(f.interactiveSteps),
    ...(() => {
      const _cls = classifyContentMeta({
        fileUrl,
        pdfUrl: f.pdfUrl?.stringValue || '',
        mimeType: f.mimeType?.stringValue || '',
        category,
        contentType: f.contentType?.stringValue || '',
        interactiveSheetId: f.interactiveSheetId?.stringValue || f.diagramId?.stringValue || f.cadId?.stringValue || f.sheetId?.stringValue || '',
        interactiveSteps: parseJsonStepsArray(f.interactiveSteps)
      });
      return {
        contentType: _cls.contentType,
        hasValidPdf: _cls.hasValidPdf,
        hasValidInteractiveSheet: _cls.hasValidInteractiveSheet,
        interactiveSheetEnabled: f.interactiveSheetEnabled?.booleanValue === true && _cls.hasValidInteractiveSheet
      };
    })(),
    englishOverview: f.englishOverview?.stringValue || '',
    gujaratiOverview: f.gujaratiOverview?.stringValue || '',
    formulas: f.formulas?.stringValue || '',
    examples: f.examples?.stringValue || '',
    fileUrl,
    attachmentUrl,
    thumbnailUrl,
    cloudinaryPublicId,
    storagePath,
    fileProvider,
    premiumOnly,
    isPro: isLocked || premiumOnly,
    isPublished: normalizedPublished,
    published: normalizedPublished,
    isLocked,
    isDeleted,
    isArchived: isDeleted,
    deletedAt: f.deletedAt?.timestampValue || f.deletedAt?.stringValue || '',
    status: isDeleted ? 'archived' : (normalizedPublished ? 'published' : (rawStatus || 'draft')),
    createdBy: f.createdBy?.stringValue || '',
    publishedAt: f.publishedAt?.timestampValue || f.publishedAt?.stringValue || f.createdAt?.timestampValue || f.createdAt?.stringValue || '',
    createdAt: f.createdAt?.timestampValue || f.createdAt?.stringValue || '',
    updatedAt: f.updatedAt?.timestampValue || f.updatedAt?.stringValue || ''
  };
}

const CONTENT_LIST_CACHE_TTL_MS = 120000;
let contentListCache = { key: '', fetchRef: null, ts: 0, docs: null, pagesFetched: 0 };
export function invalidateContentListCache() { contentListCache = { key: '', fetchRef: null, ts: 0, docs: null, pagesFetched: 0 }; }

export async function handleListCentralizedContent(url, user, env, hdrs) {
  const isDev = isAuthorizedAdmin(user, env);
  const hasSubjectParam = url.searchParams.has('subjectId');
  const subjectFilterRaw = String(url.searchParams.get('subjectId') || '').trim().toLowerCase();
  const chapterFilter = String(url.searchParams.get('chapterId') || '').trim();
  const categoryFilter = String(url.searchParams.get('category') || '').trim().toUpperCase();
  const customFolderFilter = String(url.searchParams.get('folderId') || url.searchParams.get('customFolderId') || '').trim();
  if (hasSubjectParam && !normalizeContentSubjectId(subjectFilterRaw)) {
    return json({
      ok: true,
      isDeveloper: isDev,
      code: 'STRICT_SUBJECT_REQUIRED',
      counts: { total: 0, published: 0, bySubject: {} },
      items: [],
      totalRecordsScanned: 0,
      pagesFetched: 0
    }, 200, hdrs);
  }
  if (customFolderFilter && !isDev) {
    const visibleFolders = await listFolders(env, { isDeveloper: false, chapterId: chapterFilter || null });
    const visibleFolder = visibleFolders.find((f) => String(f.folderId) === customFolderFilter);
    if (!visibleFolder) {
      return json({ ok: false, code: 'FOLDER_NOT_AVAILABLE', error: 'This folder is unpublished, locked, deleted, or unavailable.' }, 403, hdrs);
    }
  }
  const cacheKey = `${env?.FIREBASE_PROJECT_ID || ''}:${env?.FIRESTORE_DATABASE_ID || ''}`;
  let allDocs = [];
  let pageGuard = 0;
  if (contentListCache.docs && contentListCache.key === cacheKey && contentListCache.fetchRef === globalThis.fetch && (Date.now() - contentListCache.ts) < CONTENT_LIST_CACHE_TTL_MS) {
    allDocs = contentListCache.docs;
    pageGuard = contentListCache.pagesFetched;
  } else {
    const t = await getGoogleOAuthToken(env);
    let pageToken = '';
    do {
      const qs = new URLSearchParams({ pageSize: '1000' });
      if (pageToken) qs.set('pageToken', pageToken);
      const r = await fetch(`${fsBase(env)}/published_content?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${t}` }
      });
      if (!r.ok) return json({ ok: false, error: `Unable to load published content from Firestore (HTTP ${r.status}).`, items: [], counts: {} }, 502, hdrs);
      const data = await r.json().catch(() => ({}));
      allDocs.push(...(Array.isArray(data.documents) ? data.documents : []));
      pageToken = String(data.nextPageToken || '');
      pageGuard++;
    } while (pageToken && pageGuard < 20);

    if (pageToken) {
      return json({ ok: false, error: 'Content pagination exceeded the safe 20-page limit. Narrow the chapter/category filter or archive old content.', items: [], counts: {}, pagesFetched: pageGuard }, 502, hdrs);
    }
    contentListCache = { key: cacheKey, fetchRef: globalThis.fetch, ts: Date.now(), docs: allDocs, pagesFetched: pageGuard };
  }

  let items = allDocs.map(parseContentDoc);
  // Strict subject-wise isolation: exact match only (zero all_subjects / uncategorized leakage)
  if (hasSubjectParam) {
    const targetSub = normalizeContentSubjectId(subjectFilterRaw);
    items = items.filter((it) => it.subjectId === targetSub);
  }
  if (chapterFilter) items = items.filter((it) => String(it.chapterId) === chapterFilter || String(it.subjectChapterId) === chapterFilter);
  if (categoryFilter) items = items.filter((it) => it.category === categoryFilter);
  if (customFolderFilter) items = items.filter((it) => String(it.customFolderId || '') === customFolderFilter);

  const includeArchived = isDev && url.searchParams.get('includeArchived') === 'true';
  if (!includeArchived) {
    items = items.filter((it) => !it.isDeleted && !it.isArchived);
  }

  // Student access is based on publish and lock state, never on who uploaded content or course/branch/batch/semester.
  if (!isDev) {
    items = items.filter((it) => {
      const st = String(it.status || '').trim().toLowerCase();
      const pub = it.isPublished === true || it.published === true || st === 'published' || (it.isPublished === undefined && it.published === undefined && !st);
      return !it.isDeleted && !it.isArchived && it.subjectId !== 'uncategorized' && pub && st !== 'draft' && st !== 'unpublished' && st !== 'hidden' && st !== 'archived' && st !== 'deleted' && it.isLocked !== true && it.isPro !== true;
    });
    // Deduplicate entitlement checks per (chapterId, category, contentId) and run in parallel
    const gateCache = new Map();
    const checks = await Promise.all(items.map(async (item) => {
      const cat = String(item.category || '').toUpperCase();
      if (cat !== 'PYQ' && item.premiumOnly !== true) return { item, allowed: true };
      const gateKey = cat === 'PYQ' ? `PYQ:${item.subjectId}:${item.chapterId}` : `PREM:${item.subjectId}:${item.chapterId}:${item.contentId}`;
      if (!gateCache.has(gateKey)) {
        gateCache.set(gateKey, verifyPremiumContentAccess(user, env, {
          folderId: item.folderId,
          chapterId: item.chapterId,
          category: cat === 'PYQ' ? 'PYQ' : 'SHEET_QUESTION',
          questionId: item.contentId,
          contentType: item.contentType || (item.hasValidPdf ? 'PDF' : (cat === 'PYQ' ? 'PYQ' : 'CONTENT'))
        }));
      }
      const gate = await gateCache.get(gateKey);
      return { item, allowed: Boolean(gate && gate.allowed) };
    }));
    items = checks.filter((x) => x.allowed).map((x) => x.item);
  }
  items.sort((a, b) => String(b.publishedAt || b.createdAt || b.updatedAt || '').localeCompare(String(a.publishedAt || a.createdAt || a.updatedAt || '')));

  const bySubject = {};
  for (const it of items) {
    const sid = it.subjectId || 'uncategorized';
    bySubject[sid] = (bySubject[sid] || 0) + 1;
  }
  const counts = {
    total: items.length,
    published: items.filter((x) => x.isPublished).length,
    SHEET_QUESTION: items.filter((x) => x.category === 'SHEET_QUESTION').length,
    ASSIGNMENT_QUESTION: items.filter((x) => x.category === 'ASSIGNMENT_QUESTION').length,
    PYQ: items.filter((x) => x.category === 'PYQ').length,
    THEORY: items.filter((x) => x.category === 'THEORY').length,
    PDF: items.filter((x) => x.category === 'PDF').length,
    IMAGE: items.filter((x) => x.category === 'IMAGE').length,
    NOTES: items.filter((x) => x.category === 'NOTES').length,
    LAB: items.filter((x) => x.category === 'LAB').length,
    VIDEO: items.filter((x) => x.category === 'VIDEO').length,
    bySubject
  };
  return json({ ok: true, isDeveloper: isDev, counts, items, totalRecordsScanned: allDocs.length, pagesFetched: pageGuard }, 200, hdrs);
}

export async function handleAdminUpsertContent(body, user, env, hdrs) {
  invalidateContentListCache();
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const VALID_CATS = new Set(['SHEET_QUESTION', 'ASSIGNMENT_QUESTION', 'PYQ', 'THEORY', 'PDF', 'IMAGE', 'NOTES', 'LAB', 'VIDEO']);
  const requestedId = String(body.contentId || '').trim();
  const safeRequestedId = requestedId ? requestedId.replace(/[^A-Za-z0-9._-]/g, '_') : '';

  const t = await getGoogleOAuthToken(env);
  let existing = null;
  if (safeRequestedId) {
    try {
      const existingRes = await fetch(`${fsBase(env)}/published_content/${encodeURIComponent(safeRequestedId)}`, {
        headers: { Authorization: `Bearer ${t}` }
      });
      if (existingRes && existingRes.ok) {
        const existingDoc = await existingRes.json().catch(() => null);
        if (existingDoc && existingDoc.fields && typeof existingDoc.fields === 'object') {
          existing = parseContentDoc(existingDoc);
        }
      }
    } catch (_) {
      existing = null;
    }
  }

  const category = body.category !== undefined
    ? String(body.category || 'SHEET_QUESTION').toUpperCase()
    : (existing?.category || 'SHEET_QUESTION');
  if (!VALID_CATS.has(category)) {
    return json({ ok: false, error: 'Invalid category. Must be SHEET_QUESTION, ASSIGNMENT_QUESTION, PYQ, THEORY, PDF, IMAGE, NOTES, LAB, or VIDEO.' }, 400, hdrs);
  }
  let subjectId = '';
  if (body.subjectId !== undefined) {
    subjectId = normalizeContentSubjectId(body.subjectId);
    if (!subjectId) {
      return json({ ok: false, code: 'SUBJECT_REQUIRED', error: 'A valid target subject (subjectId) must be explicitly selected. Wildcards like all_subjects are not allowed.' }, 400, hdrs);
    }
  } else if (!existing && body.subjectName !== undefined) {
    subjectId = normalizeContentSubjectId(body.subjectName);
    if (!subjectId) {
      return json({ ok: false, code: 'SUBJECT_REQUIRED', error: 'A valid target subject (subjectId or subjectName) must be explicitly selected before publishing.' }, 400, hdrs);
    }
  } else if (existing) {
    subjectId = (existing.subjectId && existing.subjectId !== 'uncategorized')
      ? normalizeContentSubjectId(existing.subjectId)
      : '';
    if (!subjectId) {
      return json({ ok: false, code: 'SUBJECT_REQUIRED', error: 'Existing item has no valid subject tag. Please explicitly select a target subject before saving.' }, 400, hdrs);
    }
  } else {
    return json({ ok: false, code: 'SUBJECT_REQUIRED', error: 'A valid target subject (subjectId) must be explicitly selected before publishing.' }, 400, hdrs);
  }
  const subjectName = (body.subjectName !== undefined && String(body.subjectName || '').trim())
    ? String(body.subjectName).trim()
    : (existing?.subjectName && existing.subjectId === subjectId ? existing.subjectName : getSubjectDisplayName(subjectId));
  const title = body.title !== undefined
    ? String(body.title || '').trim()
    : String(existing?.title || '').trim();
  const chapterId = body.chapterId !== undefined
    ? String(body.chapterId || '1').trim()
    : String(existing?.chapterId || '1').trim();
  const subjectChapterId = body.subjectChapterId !== undefined
    ? String(body.subjectChapterId || '').trim()
    : (existing?.subjectChapterId || (subjectId !== 'egd' && !chapterId.includes('_') ? `${subjectId}_ch${chapterId}` : chapterId));
  const customFolderId = body.customFolderId !== undefined
    ? String(body.customFolderId || '').trim()
    : String(existing?.customFolderId || '').trim();
  if (!title) return json({ ok: false, error: 'Title is required.' }, 400, hdrs);

  if (subjectId === 'egd' && customFolderId && (!existing || customFolderId !== existing.customFolderId || body.validateFolder === true)) {
    const chapterFolders = await listFolders(env, { isDeveloper: true, chapterId }, fetch);
    const targetFolder = chapterFolders.find((f) => String(f.folderId) === customFolderId);
    if (!targetFolder || String(targetFolder.chapterId) !== chapterId) {
      return json({ ok: false, error: 'Selected custom folder does not exist in this chapter.' }, 400, hdrs);
    }
    if (targetFolder.deleting === true) {
      return json({ ok: false, error: 'Selected custom folder is being deleted.' }, 409, hdrs);
    }
  }

  const now = new Date().toISOString();
  const contentId = safeRequestedId || `CNT_${subjectId !== 'egd' ? subjectId.toUpperCase() + '_' : ''}${category}_${chapterId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  let isPublished;
  if (body.status !== undefined) {
    isPublished = String(body.status).toLowerCase() !== 'draft' && body.isPublished !== false;
  } else if (body.isPublished !== undefined) {
    isPublished = Boolean(body.isPublished);
  } else if (existing) {
    isPublished = existing.isPublished;
  } else {
    isPublished = true;
  }

  const isLocked = body.isLocked !== undefined ? Boolean(body.isLocked) : Boolean(existing?.isLocked);
  const premiumOnly = (body.premiumOnly !== undefined || body.requiresPremium !== undefined)
    ? Boolean(body.premiumOnly || body.requiresPremium)
    : Boolean(existing?.premiumOnly);
  const folderId = String(body.folderId || existing?.folderId || `CONTENT_${contentId}`).replace(/[^A-Za-z0-9._-]/g, '_');

  // Preserve legacy fileUrl / attachmentUrl / thumbnailUrl / storagePath untouched when editing without a new file.
  const preserveExisting = body.preserveExistingFile !== false;
  const incomingFileUrl = body.fileUrl !== undefined
    ? String(body.fileUrl || '').trim()
    : (body.attachmentUrl !== undefined ? String(body.attachmentUrl || '').trim() : '');
  const existingFileUrl = existing ? String(existing.fileUrl || existing.attachmentUrl || '').trim() : '';
  const hasNewFileUrl = Boolean(incomingFileUrl);
  const finalFileUrl = hasNewFileUrl ? incomingFileUrl : ((preserveExisting && existingFileUrl) ? existingFileUrl : '');
  const preservedExistingFile = Boolean(!hasNewFileUrl && preserveExisting && existingFileUrl);

  let finalCloudinaryPublicId = '';
  if (hasNewFileUrl) {
    if (body.cloudinaryPublicId !== undefined) {
      finalCloudinaryPublicId = String(body.cloudinaryPublicId || '').trim();
    } else if (incomingFileUrl === existingFileUrl) {
      finalCloudinaryPublicId = String(existing?.cloudinaryPublicId || '').trim();
    }
  } else if (preserveExisting && existing) {
    finalCloudinaryPublicId = String(existing.cloudinaryPublicId || '').trim();
  }

  let finalStoragePath = '';
  if (body.storagePath !== undefined) {
    finalStoragePath = String(body.storagePath || '').trim();
  } else if (existing && (!hasNewFileUrl || incomingFileUrl === existingFileUrl) && preserveExisting) {
    finalStoragePath = String(existing.storagePath || '').trim();
  }

  let finalThumbnailUrl = '';
  if (body.thumbnailUrl !== undefined && String(body.thumbnailUrl || '').trim()) {
    finalThumbnailUrl = String(body.thumbnailUrl || '').trim();
  } else if (preserveExisting && existing?.thumbnailUrl && (!hasNewFileUrl || incomingFileUrl === existingFileUrl)) {
    finalThumbnailUrl = String(existing.thumbnailUrl || '').trim();
  } else if (isLikelyImageUrl(finalFileUrl, category)) {
    finalThumbnailUrl = finalFileUrl;
  }

  const finalFileProvider = hasNewFileUrl
    ? (String(body.fileProvider || '').trim() || inferFileProvider(finalFileUrl))
    : ((preserveExisting && existing?.fileProvider) || inferFileProvider(finalFileUrl));

  const pickStr = (key, fallback = '') => (body[key] !== undefined ? String(body[key] ?? '') : (existing ? String(existing[key] ?? fallback) : fallback));
  const pickBool = (key, fallback = false) => (body[key] !== undefined ? Boolean(body[key]) : (existing ? Boolean(existing[key]) : fallback));

  const contentTab = inferContentTab(category, finalFileUrl, body.contentTab || existing?.contentTab);

  const fields = {
    contentId: fsStr(contentId),
    subjectId: fsStr(subjectId),
    subjectName: fsStr(subjectName),
    subjectChapterId: fsStr(subjectChapterId),
    contentTab: fsStr(contentTab),
    chapterId: fsStr(chapterId),
    folderId: fsStr(folderId),
    customFolderId: fsStr(customFolderId),
    category: fsStr(category),
    questionNumber: fsStr(pickStr('questionNumber')),
    assignmentNumber: fsStr(pickStr('assignmentNumber')),
    title: fsStr(title),
    statement: fsStr(pickStr('statement')),
    dimensions: fsStr(pickStr('dimensions')),
    angles: fsStr(pickStr('angles')),
    solutionText: fsStr(pickStr('solutionText')),
    stepsText: fsStr(pickStr('stepsText')),
    examYear: fsStr(pickStr('examYear')),
    examSession: fsStr(pickStr('examSession')),
    marks: fsStr(pickStr('marks')),
    verifiedPyq: fsBool(pickBool('verifiedPyq', false)),
    ...(() => {
      const explicitDetach = body.detachInteractiveSheet === true || (body.interactiveSheetId !== undefined && !String(body.interactiveSheetId || '').trim());
      const incomingRawSheetId = body.interactiveSheetId !== undefined
        ? body.interactiveSheetId
        : (body.diagramId !== undefined ? body.diagramId : (body.cadId !== undefined ? body.cadId : body.sheetId));
      const existingSheetId = existing ? (existing.interactiveSheetId || existing.diagramId || existing.cadId || existing.sheetId || '') : '';
      const resolvedSheetIdRaw = explicitDetach ? '' : (incomingRawSheetId !== undefined ? incomingRawSheetId : existingSheetId);
      const validSheetId = isValidCanonicalSheetId(resolvedSheetIdRaw);
      const incomingSteps = Array.isArray(body.interactiveSteps) && body.interactiveSteps.length && body.interactiveSteps.every((s) => s && typeof s === 'object')
        ? body.interactiveSteps
        : null;
      const resolvedSteps = explicitDetach ? null : (body.interactiveSteps !== undefined ? incomingSteps : (existing?.interactiveSteps || null));
      const sameFileAsExisting = Boolean(!hasNewFileUrl || incomingFileUrl === existingFileUrl);
      const incomingMime = String(body.mimeType || '').trim().toLowerCase();
      const effectiveMime = incomingMime || (sameFileAsExisting ? String(existing?.mimeType || '').trim().toLowerCase() : '');
      const candidatePdfUrl = body.pdfUrl !== undefined ? String(body.pdfUrl || '').trim() : finalFileUrl;
      const resolvedPdfUrl = isLikelyPdfUrl(candidatePdfUrl, effectiveMime, category) ? candidatePdfUrl : '';
      const cls = classifyContentMeta({
        fileUrl: finalFileUrl,
        pdfUrl: resolvedPdfUrl,
        mimeType: effectiveMime,
        category,
        contentType: body.contentType || '',
        interactiveSheetId: validSheetId,
        interactiveSteps: resolvedSteps
      });
      return {
        contentType: fsStr(cls.contentType),
        mimeType: fsStr(cls.mimeType),
        pdfUrl: fsStr(cls.pdfUrl),
        interactiveSheetId: cls.interactiveSheetId ? fsStr(cls.interactiveSheetId) : { nullValue: null },
        diagramId: fsStr(cls.interactiveSheetId || ''),
        cadId: fsStr(cls.interactiveSheetId || ''),
        sheetId: fsStr(cls.interactiveSheetId || ''),
        interactiveSteps: resolvedSteps ? fsStr(JSON.stringify(resolvedSteps)) : { nullValue: null },
        interactiveSheetEnabled: fsBool(Boolean(cls.hasValidInteractiveSheet))
      };
    })(),
    englishOverview: fsStr(pickStr('englishOverview')),
    gujaratiOverview: fsStr(pickStr('gujaratiOverview')),
    formulas: fsStr(pickStr('formulas')),
    examples: fsStr(pickStr('examples')),
    fileUrl: fsStr(finalFileUrl),
    attachmentUrl: fsStr(finalFileUrl),
    thumbnailUrl: fsStr(finalThumbnailUrl),
    cloudinaryPublicId: fsStr(finalCloudinaryPublicId),
    storagePath: fsStr(finalStoragePath),
    fileProvider: fsStr(finalFileProvider),
    premiumOnly: fsBool(premiumOnly),
    isPro: fsBool(isLocked || premiumOnly),
    published: fsBool(isPublished),
    isPublished: fsBool(isPublished),
    isLocked: fsBool(isLocked),
    isDeleted: fsBool(Boolean(body.isDeleted ?? body.isArchived ?? false)),
    isArchived: fsBool(Boolean(body.isArchived ?? body.isDeleted ?? false)),
    deletedAt: fsStr(body.isDeleted || body.isArchived ? (body.deletedAt || now) : ''),
    status: fsStr((body.isDeleted || body.isArchived) ? 'archived' : (isPublished ? 'published' : 'draft')),
    createdBy: fsStr(existing?.createdBy || user.uid),
    ...(isPublished || existing?.publishedAt ? { publishedAt: { timestampValue: body.publishedAt || existing?.publishedAt || now } } : {}),
    createdAt: { timestampValue: body.createdAt || existing?.createdAt || now },
    updatedAt: { timestampValue: now }
  };

  const wr = await fetch(`${fsBase(env)}/published_content/${encodeURIComponent(contentId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  if (!wr.ok) {
    return json({ ok: false, error: `Failed to save content (HTTP ${wr.status})` }, 502, hdrs);
  }

  // Server-written per-content visibility marker; drafts and locked content
  // cannot expose legacy or external attachments publicly.
  const markerFields = {
    visible: fsBool(isPublished && !isLocked),
    subjectId: fsStr(subjectId),
    chapterId: fsStr(chapterId),
    category: fsStr(category),
    contentId: fsStr(contentId),
    customFolderId: fsStr(customFolderId),
    premiumOnly: fsBool(premiumOnly),
    updatedAt: { timestampValue: now }
  };
  const markerResponse = await fetch(`${fsBase(env)}/public_folder_access/${encodeURIComponent(folderId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: markerFields })
  });
  if (!markerResponse.ok) {
    return json({ ok: false, error: `Content saved, but attachment visibility marker failed (HTTP ${markerResponse.status}); retry this same contentId.` }, 502, hdrs);
  }

  let notifResult = null;
  if (isPublished && body.notifyStudents !== false) {
    const catLabels = {
      SHEET_QUESTION: 'Sheet Questions',
      ASSIGNMENT_QUESTION: 'Assignment Questions',
      PYQ: 'PYQ',
      THEORY: 'Theory',
      PDF: 'PDF Documents',
      IMAGE: 'Images & Diagrams',
      NOTES: 'Notes / PDF',
      LAB: 'Lab / Assignments',
      VIDEO: 'Videos'
    };
    const folderLabel = catLabels[category] || 'Notes / PDF';
    const subPrefix = subjectId !== 'egd' && subjectId !== 'all_subjects' ? `${subjectId.toUpperCase()} • ` : '';
    const eventId = `pub_${contentId}`;
    const existingNotif = await fetch(`${fsBase(env)}/app_notifications/${encodeURIComponent(eventId)}`, {
      headers: { Authorization: `Bearer ${t}` }
    });
    if (!existingNotif.ok) {
      const deepLink = `https://egd360drawing.web.app/?subject=${encodeURIComponent(subjectId)}&chapter=${encodeURIComponent(chapterId)}&folder=${encodeURIComponent(folderLabel)}&category=${encodeURIComponent(category)}&type=${encodeURIComponent(category)}&contentId=${encodeURIComponent(contentId)}&folderId=${encodeURIComponent(folderId)}&notificationId=${encodeURIComponent(eventId)}`;
      const notifTitle = `📚 New ${subPrefix}${folderLabel} Published (Ch. ${chapterId})`;
      const notifMsg = `${title} is now available in ${subPrefix}Chapter ${chapterId} → ${folderLabel}.`;
      const report = await dispatchNotifications(env, {
        title: notifTitle,
        message: notifMsg,
        platform: 'both',
        audience: 'all',
        topic: 'all_users',
        notificationId: eventId,
        type: category,
        chapterId,
        folderId,
        targetChapterId: chapterId,
        targetFolder: folderLabel,
        contentId,
        category,
        destination: deepLink,
        deepLink
      });
      const nFields = {
        notificationId: fsStr(eventId),
        eventId: fsStr(eventId),
        type: fsStr(category),
        subjectId: fsStr(subjectId),
        contentId: fsStr(contentId),
        chapterId: fsStr(chapterId),
        targetChapterId: fsStr(chapterId),
        targetFolder: fsStr(folderLabel),
        category: fsStr(folderLabel),
        destination: fsStr(deepLink),
        targetUrl: fsStr(deepLink),
        title: fsStr(notifTitle),
        message: fsStr(notifMsg),
        targetAudience: fsStr('all'),
        recipientType: fsStr('all_users'),
        targetUid: fsStr('all'),
        createdBy: fsStr(user.uid),
        createdAt: { timestampValue: now },
        status: fsStr(report.failureCount > 0 && report.successCount === 0 ? 'failed' : 'fcm_accepted'),
        successCount: fsInt(report.successCount || 0),
        failureCount: fsInt(report.failureCount || 0)
      };
      await Promise.all([
        fetch(`${fsBase(env)}/app_notifications/${encodeURIComponent(eventId)}`, { method: 'PATCH', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: nFields }) }),
        fetch(`${fsBase(env)}/notifications/${encodeURIComponent(eventId)}`, { method: 'PATCH', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: nFields }) }),
        fetch(`${fsBase(env)}/notificationLogs/${encodeURIComponent(eventId)}`, { method: 'PATCH', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: nFields }) })
      ]).catch(() => {});
      notifResult = { eventId, sent: true, report };
    }
  }

  return json({
    ok: true,
    contentId,
    subjectId,
    subjectName,
    subjectChapterId,
    contentTab,
    folderId,
    customFolderId,
    category,
    chapterId,
    fileUrl: finalFileUrl,
    attachmentUrl: finalFileUrl,
    thumbnailUrl: finalThumbnailUrl,
    cloudinaryPublicId: finalCloudinaryPublicId,
    fileProvider: finalFileProvider,
    isPublished,
    isLocked,
    premiumOnly,
    preservedExistingFile,
    status: isPublished ? 'published' : 'draft',
    notification: notifResult
  }, 200, hdrs);
}

export async function handleAdminDeleteContent(body, user, env, hdrs) {
  invalidateContentListCache();
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const cid = String(body.contentId || '').trim();
  if (!cid || body.confirmed !== true) {
    return json({ ok: false, error: 'contentId and confirmed: true are required.' }, 400, hdrs);
  }
  const t = await getGoogleOAuthToken(env);

  // Safely look up folderId for visibility marker cleanup.
  // Never call Firebase Storage SDK/API during delete so null/empty/legacy storagePath never crashes.
  let markerFolderId = String(body.folderId || '').trim();
  if (!markerFolderId) {
    try {
      const existingRes = await fetch(`${fsBase(env)}/published_content/${encodeURIComponent(cid)}`, {
        headers: { Authorization: `Bearer ${t}` }
      });
      if (existingRes && existingRes.ok) {
        const existingDoc = await existingRes.json().catch(() => null);
        markerFolderId = String(existingDoc?.fields?.folderId?.stringValue || '').trim();
      }
    } catch (_) {}
  }

  if (body.softDelete === true) {
    const now = new Date().toISOString();
    const mask = ['isDeleted', 'isArchived', 'isPublished', 'published', 'status', 'deletedAt', 'updatedAt']
      .map((k) => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
    const pr = await fetch(`${fsBase(env)}/published_content/${encodeURIComponent(cid)}?${mask}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          isDeleted: fsBool(true),
          isArchived: fsBool(true),
          isPublished: fsBool(false),
          published: fsBool(false),
          status: fsStr('archived'),
          deletedAt: fsStr(now),
          updatedAt: { timestampValue: now }
        }
      })
    });
    if (markerFolderId) {
      try {
        await fetch(`${fsBase(env)}/public_folder_access/${encodeURIComponent(markerFolderId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${t}` }
        });
      } catch (_) {}
    }
    return json({ ok: pr.ok || pr.status === 404, contentId: cid, archived: true, storageCleanupSkipped: true }, 200, hdrs);
  }

  const r = await fetch(`${fsBase(env)}/published_content/${encodeURIComponent(cid)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${t}` }
  });

  if (markerFolderId) {
    try {
      await fetch(`${fsBase(env)}/public_folder_access/${encodeURIComponent(markerFolderId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${t}` }
      });
    } catch (_) {}
  }

  return json({
    ok: r.ok || r.status === 404,
    contentId: cid,
    storageCleanupSkipped: true
  }, 200, hdrs);
}
