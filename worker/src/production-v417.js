import { getGoogleOAuthToken } from './firebase-token.js';
import { isAuthorizedAdmin } from './admin-service.js';
import { dispatchNotifications } from './notification-service.js';
import { listPermanentNotifications } from './firestore.js';
import { verifyPremiumContentAccess } from './payment-service.js';
import { listFolders } from './folder-service.js';

const PRIMARY_DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
const fsBase = (env) =>
  `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195'}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;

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

function parseContentDoc(doc) {
  const f = doc.fields || {};
  return {
    contentId: f.contentId?.stringValue || doc.name.split('/').pop(),
    chapterId: f.chapterId?.stringValue || '1',
    folderId: f.folderId?.stringValue || '',
    customFolderId: f.customFolderId?.stringValue || '',
    category: f.category?.stringValue || 'SHEET_QUESTION',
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
    interactiveSheetEnabled: f.interactiveSheetEnabled ? Boolean(f.interactiveSheetEnabled.booleanValue) : true,
    englishOverview: f.englishOverview?.stringValue || '',
    gujaratiOverview: f.gujaratiOverview?.stringValue || '',
    formulas: f.formulas?.stringValue || '',
    examples: f.examples?.stringValue || '',
    attachmentUrl: f.attachmentUrl?.stringValue || '',
    premiumOnly: Boolean(f.premiumOnly?.booleanValue || f.requiresPremium?.booleanValue),
    isPublished: Boolean(f.isPublished?.booleanValue ?? (f.status?.stringValue === 'published')),
    isLocked: Boolean(f.isLocked?.booleanValue),
    status: f.status?.stringValue || 'published',
    createdBy: f.createdBy?.stringValue || '',
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || ''
  };
}

const CONTENT_LIST_CACHE_TTL_MS = 120000;
let contentListCache = { key: '', fetchRef: null, ts: 0, docs: null, pagesFetched: 0 };
export function invalidateContentListCache() { contentListCache = { key: '', fetchRef: null, ts: 0, docs: null, pagesFetched: 0 }; }

export async function handleListCentralizedContent(url, user, env, hdrs) {
  const isDev = isAuthorizedAdmin(user, env);
  const chapterFilter = String(url.searchParams.get('chapterId') || '').trim();
  const categoryFilter = String(url.searchParams.get('category') || '').trim().toUpperCase();
  const customFolderFilter = String(url.searchParams.get('folderId') || url.searchParams.get('customFolderId') || '').trim();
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
      if (!r.ok) {
        if (r.status === 429 || r.status >= 500) {
          if (contentListCache.docs && contentListCache.key === cacheKey) {
            allDocs = contentListCache.docs;
            break;
          }
          try {
            const rtdbBaseUrl = String(env.FIREBASE_RTDB_URL || 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com').replace(/\/$/, '');
            const mr = await fetch(`${rtdbBaseUrl}/published_content_mirror.json?access_token=${encodeURIComponent(t)}`);
            if (mr && mr.ok) {
              const mObj = await mr.json().catch(() => null);
              let fItems = mObj && typeof mObj === 'object' ? Object.values(mObj).filter(Boolean) : [];
              if (chapterFilter) fItems = fItems.filter((it) => String(it.chapterId) === chapterFilter);
              if (categoryFilter) fItems = fItems.filter((it) => String(it.category || '').toUpperCase() === categoryFilter);
              if (customFolderFilter) fItems = fItems.filter((it) => String(it.customFolderId || '') === customFolderFilter);
              if (!isDev) fItems = fItems.filter((it) => it.isPublished === true && it.status === 'published' && it.isLocked !== true);
              return json({
                ok: true,
                isDeveloper: isDev,
                rtdbFallback: true,
                counts: {
                  total: fItems.length,
                  published: fItems.filter((x) => x.isPublished).length,
                  SHEET_QUESTION: fItems.filter((x) => x.category === 'SHEET_QUESTION').length,
                  ASSIGNMENT_QUESTION: fItems.filter((x) => x.category === 'ASSIGNMENT_QUESTION').length,
                  PYQ: fItems.filter((x) => x.category === 'PYQ').length,
                  THEORY: fItems.filter((x) => x.category === 'THEORY').length,
                  PDF: fItems.filter((x) => x.category === 'PDF').length,
                  IMAGE: fItems.filter((x) => x.category === 'IMAGE').length
                },
                items: fItems
              }, 200, hdrs);
            }
          } catch (_) {}
          return json({
            ok: true,
            isDeveloper: isDev,
            staleFallback: true,
            quotaLimited: r.status === 429,
            counts: { total: 0, published: 0, SHEET_QUESTION: 0, ASSIGNMENT_QUESTION: 0, PYQ: 0, THEORY: 0, PDF: 0, IMAGE: 0 },
            items: []
          }, 200, hdrs);
        }
        return json({ ok: false, error: `Unable to load published content from Firestore (HTTP ${r.status}).`, items: [], counts: {} }, 502, hdrs);
      }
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
  // Filter by target folder/chapter/category FIRST to avoid N+1 entitlement checks on unrelated chapters
  if (chapterFilter) items = items.filter((it) => String(it.chapterId) === chapterFilter);
  if (categoryFilter) items = items.filter((it) => it.category === categoryFilter);
  if (customFolderFilter) items = items.filter((it) => String(it.customFolderId || '') === customFolderFilter);

  // Student access is based on publish and lock state, never on who uploaded content.
  if (!isDev) {
    items = items.filter((it) => it.isPublished === true && it.status === 'published' && it.isLocked !== true);
    // Deduplicate entitlement checks per (chapterId, category, contentId) and run in parallel
    const gateCache = new Map();
    const checks = await Promise.all(items.map(async (item) => {
      const cat = String(item.category || '').toUpperCase();
      if (cat !== 'PYQ' && item.premiumOnly !== true) return { item, allowed: true };
      const gateKey = cat === 'PYQ' ? `PYQ:${item.chapterId}` : `PREM:${item.chapterId}:${item.contentId}`;
      if (!gateCache.has(gateKey)) {
        gateCache.set(gateKey, verifyPremiumContentAccess(user, env, {
          folderId: item.folderId,
          chapterId: item.chapterId,
          category: cat === 'PYQ' ? 'PYQ' : 'SHEET_QUESTION',
          questionId: item.contentId,
          contentType: cat === 'PYQ' ? 'PYQ' : 'INTERACTIVE_SHEET'
        }));
      }
      const gate = await gateCache.get(gateKey);
      return { item, allowed: Boolean(gate && gate.allowed) };
    }));
    items = checks.filter((x) => x.allowed).map((x) => x.item);
  }
  items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  const counts = {
    total: items.length,
    published: items.filter((x) => x.isPublished).length,
    SHEET_QUESTION: items.filter((x) => x.category === 'SHEET_QUESTION').length,
    ASSIGNMENT_QUESTION: items.filter((x) => x.category === 'ASSIGNMENT_QUESTION').length,
    PYQ: items.filter((x) => x.category === 'PYQ').length,
    THEORY: items.filter((x) => x.category === 'THEORY').length,
    PDF: items.filter((x) => x.category === 'PDF').length,
    IMAGE: items.filter((x) => x.category === 'IMAGE').length
  };
  return json({ ok: true, isDeveloper: isDev, counts, items, totalRecordsScanned: allDocs.length, pagesFetched: pageGuard }, 200, hdrs);
}

export async function handleAdminUpsertContent(body, user, env, hdrs) {
  invalidateContentListCache();
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const VALID_CATS = new Set(['SHEET_QUESTION', 'ASSIGNMENT_QUESTION', 'PYQ', 'THEORY', 'PDF', 'IMAGE']);
  const category = String(body.category || 'SHEET_QUESTION').toUpperCase();
  if (!VALID_CATS.has(category)) {
    return json({ ok: false, error: 'Invalid category. Must be SHEET_QUESTION, ASSIGNMENT_QUESTION, PYQ, THEORY, PDF, or IMAGE.' }, 400, hdrs);
  }
  const title = String(body.title || '').trim();
  const chapterId = String(body.chapterId || '1').trim();
  const customFolderId = String(body.customFolderId || '').trim();
  if (!title) return json({ ok: false, error: 'Title is required.' }, 400, hdrs);

  const t = await getGoogleOAuthToken(env);
  if (customFolderId) {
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
  const contentId = String(body.contentId || `CNT_${category}_${chapterId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).replace(/[^A-Za-z0-9._-]/g, '_');
  const isPublished = body.status !== 'draft' && body.isPublished !== false;
  const isLocked = Boolean(body.isLocked);
  const folderId = String(body.folderId || `CONTENT_${contentId}`).replace(/[^A-Za-z0-9._-]/g, '_');

  const fields = {
    contentId: fsStr(contentId),
    chapterId: fsStr(chapterId),
    folderId: fsStr(folderId),
    customFolderId: fsStr(customFolderId),
    category: fsStr(category),
    questionNumber: fsStr(body.questionNumber || ''),
    assignmentNumber: fsStr(body.assignmentNumber || ''),
    title: fsStr(title),
    statement: fsStr(body.statement || ''),
    dimensions: fsStr(body.dimensions || ''),
    angles: fsStr(body.angles || ''),
    solutionText: fsStr(body.solutionText || ''),
    stepsText: fsStr(body.stepsText || ''),
    examYear: fsStr(body.examYear || ''),
    examSession: fsStr(body.examSession || ''),
    marks: fsStr(body.marks || ''),
    verifiedPyq: fsBool(Boolean(body.verifiedPyq)),
    englishOverview: fsStr(body.englishOverview || ''),
    gujaratiOverview: fsStr(body.gujaratiOverview || ''),
    formulas: fsStr(body.formulas || ''),
    examples: fsStr(body.examples || ''),
    attachmentUrl: fsStr(body.attachmentUrl || ''),
    premiumOnly: fsBool(Boolean(body.premiumOnly || body.requiresPremium)),
    published: fsBool(isPublished),
    isPublished: fsBool(isPublished),
    isLocked: fsBool(isLocked),
    status: fsStr(isPublished ? 'published' : 'draft'),
    createdBy: fsStr(user.uid),
    createdAt: { timestampValue: body.createdAt || now },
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

  // Storage access is gated by a server-written per-content visibility marker;
  // drafts and locked content
  // cannot make their attachments publicly readable.
  const markerFields = {
    visible: fsBool(isPublished && !isLocked),
    chapterId: fsStr(chapterId),
    category: fsStr(category),
    contentId: fsStr(contentId),
    customFolderId: fsStr(customFolderId),
    premiumOnly: fsBool(Boolean(body.premiumOnly || body.requiresPremium)),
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
      THEORY: 'Theory'
    };
    const folderLabel = catLabels[category] || 'Sheet Questions';
    const eventId = `pub_${contentId}`;
    const existingNotif = await fetch(`${fsBase(env)}/app_notifications/${encodeURIComponent(eventId)}`, {
      headers: { Authorization: `Bearer ${t}` }
    });
    if (!existingNotif.ok) {
      const deepLink = `https://egd360drawing.web.app/?chapter=${encodeURIComponent(chapterId)}&folder=${encodeURIComponent(folderLabel)}&category=${encodeURIComponent(category)}&type=${encodeURIComponent(category)}&contentId=${encodeURIComponent(contentId)}&folderId=${encodeURIComponent(folderId)}&notificationId=${encodeURIComponent(eventId)}`;
      const notifTitle = `📚 New ${folderLabel} Published (Ch. ${chapterId})`;
      const notifMsg = `${title} is now available in Chapter ${chapterId} → ${folderLabel}.`;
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
        contentId: fsStr(contentId),
        chapterId: fsStr(chapterId),
        targetChapterId: fsStr(chapterId),
        targetFolder: fsStr(folderLabel),
        category: fsStr(folderLabel),
        destination: fsStr(deepLink),
        targetUrl: fsStr(deepLink),
        title: fsStr(notifTitle),
        message: fsStr(notifMsg),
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

  try {
    const rtdbBaseUrl = String(env.FIREBASE_RTDB_URL || 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com').replace(/\/$/, '');
    await fetch(`${rtdbBaseUrl}/published_content_mirror/${encodeURIComponent(contentId)}.json?access_token=${encodeURIComponent(t)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contentId, chapterId, folderId, customFolderId, category,
        questionNumber: String(body.questionNumber || ''),
        assignmentNumber: String(body.assignmentNumber || ''),
        title, statement: String(body.statement || ''),
        solutionText: String(body.solutionText || ''),
        stepsText: String(body.stepsText || ''),
        examYear: String(body.examYear || ''),
        examSession: String(body.examSession || ''),
        marks: String(body.marks || ''),
        attachmentUrl: String(body.attachmentUrl || ''),
        interactiveSheetEnabled: body.interactiveSheetEnabled !== false,
        published: isPublished, isPublished, isLocked,
        status: isPublished ? 'published' : 'draft',
        createdBy: user.uid, createdAt: body.createdAt || now, updatedAt: now
      })
    });
  } catch (_) {}
  return json({ ok: true, contentId, folderId, customFolderId, category, chapterId, status: isPublished ? 'published' : 'draft', notification: notifResult }, 200, hdrs);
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
  const r = await fetch(`${fsBase(env)}/published_content/${encodeURIComponent(cid)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${t}` }
  });
  return json({ ok: r.ok || r.status === 404, contentId: cid }, 200, hdrs);
}
