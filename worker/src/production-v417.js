import { getGoogleOAuthToken } from './firebase-token.js';
import { isAuthorizedAdmin } from './admin-service.js';
import { dispatchNotifications } from './notification-service.js';
import { listPermanentNotifications } from './firestore.js';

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
  const token = await getGoogleOAuthToken(env);

  const allAuthUsers = [];
  let nextPageToken = '';
  let guard = 0;
  do {
    const qs = new URLSearchParams({ maxResults: '1000' });
    if (nextPageToken) qs.set('nextPageToken', nextPageToken);
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/accounts:batchGet?${qs.toString()}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      return json({ ok: false, error: `Firebase Auth listUsers failed (HTTP ${r.status}): ${txt.slice(0, 140)}` }, 502, hdrs);
    }
    const data = await r.json().catch(() => ({}));
    if (Array.isArray(data.users)) {
      allAuthUsers.push(...data.users);
    }
    nextPageToken = data.nextPageToken || '';
    guard++;
  } while (nextPageToken && guard < 25);

  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
  const roleFilter = String(url.searchParams.get('role') || 'ALL').toUpperCase();
  const providerFilter = String(url.searchParams.get('provider') || 'ALL').toLowerCase();
  const statusFilter = String(url.searchParams.get('status') || 'ALL').toUpperCase();
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const pageSize = Math.min(200, Math.max(10, parseInt(url.searchParams.get('pageSize') || '50', 10) || 50));

  const mapped = allAuthUsers.map((u) => {
    const uid = String(u.localId || '');
    const providers = Array.isArray(u.providerUserInfo)
      ? u.providerUserInfo.map((p) => String(p.providerId || '')).filter(Boolean)
      : [];
    const primaryProvider = providers.includes('google.com')
      ? 'Google Sign-In'
      : (providers.includes('phone') ? 'Phone' : 'Email/Password');
    const isDev = uid === PRIMARY_DEV_UID;
    const disabled = Boolean(u.disabled);
    const createdMs = Number(u.createdAt || 0);
    const lastLoginMs = Number(u.lastLoginAt || 0);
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
    users: paged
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
    englishOverview: f.englishOverview?.stringValue || '',
    gujaratiOverview: f.gujaratiOverview?.stringValue || '',
    formulas: f.formulas?.stringValue || '',
    examples: f.examples?.stringValue || '',
    attachmentUrl: f.attachmentUrl?.stringValue || '',
    isPublished: Boolean(f.isPublished?.booleanValue ?? (f.status?.stringValue === 'published')),
    isLocked: Boolean(f.isLocked?.booleanValue),
    status: f.status?.stringValue || 'published',
    createdBy: f.createdBy?.stringValue || '',
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || ''
  };
}

export async function handleListCentralizedContent(url, user, env, hdrs) {
  const isDev = isAuthorizedAdmin(user, env);
  const chapterFilter = String(url.searchParams.get('chapterId') || '').trim();
  const categoryFilter = String(url.searchParams.get('category') || '').trim().toUpperCase();
  const t = await getGoogleOAuthToken(env);
  const r = await fetch(`${fsBase(env)}/published_content?pageSize=300`, {
    headers: { Authorization: `Bearer ${t}` }
  });
  if (!r.ok) return json({ ok: true, items: [], counts: {} }, 200, hdrs);
  const data = await r.json().catch(() => ({}));
  let items = (data.documents || []).map(parseContentDoc);

  // Strict student visibility rule: NEVER filter by developer UID; filter ONLY by publish & lock state
  if (!isDev) {
    items = items.filter((it) => it.isPublished === true && it.status === 'published');
  }
  if (chapterFilter) items = items.filter((it) => String(it.chapterId) === chapterFilter);
  if (categoryFilter) items = items.filter((it) => it.category === categoryFilter);
  items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  const counts = {
    total: items.length,
    published: items.filter((x) => x.isPublished).length,
    SHEET_QUESTION: items.filter((x) => x.category === 'SHEET_QUESTION').length,
    ASSIGNMENT_QUESTION: items.filter((x) => x.category === 'ASSIGNMENT_QUESTION').length,
    PYQ: items.filter((x) => x.category === 'PYQ').length,
    THEORY: items.filter((x) => x.category === 'THEORY').length
  };
  return json({ ok: true, isDeveloper: isDev, counts, items }, 200, hdrs);
}

export async function handleAdminUpsertContent(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const VALID_CATS = new Set(['SHEET_QUESTION', 'ASSIGNMENT_QUESTION', 'PYQ', 'THEORY']);
  const category = String(body.category || 'SHEET_QUESTION').toUpperCase();
  if (!VALID_CATS.has(category)) {
    return json({ ok: false, error: 'Invalid category. Must be SHEET_QUESTION, ASSIGNMENT_QUESTION, PYQ, or THEORY.' }, 400, hdrs);
  }
  const title = String(body.title || '').trim();
  const chapterId = String(body.chapterId || '1').trim();
  if (!title) return json({ ok: false, error: 'Title is required.' }, 400, hdrs);

  const t = await getGoogleOAuthToken(env);
  const now = new Date().toISOString();
  const contentId = String(body.contentId || `CNT_${category}_${chapterId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).replace(/[^A-Za-z0-9._-]/g, '_');
  const isPublished = body.status !== 'draft' && body.isPublished !== false;
  const isLocked = Boolean(body.isLocked);

  const fields = {
    contentId: fsStr(contentId),
    chapterId: fsStr(chapterId),
    folderId: fsStr(body.folderId || ''),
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
      const deepLink = `https://egd360drawing.web.app/?chapter=${encodeURIComponent(chapterId)}&category=${encodeURIComponent(category)}&contentId=${encodeURIComponent(contentId)}`;
      const notifTitle = `📚 New ${folderLabel} Published (Ch. ${chapterId})`;
      const notifMsg = `${title} is now available in Chapter ${chapterId} → ${folderLabel}.`;
      const report = await dispatchNotifications(env, {
        title: notifTitle,
        message: notifMsg,
        platform: 'both',
        audience: 'all',
        topic: 'all_users',
        targetChapterId: chapterId,
        targetFolder: folderLabel,
        contentId,
        category,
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

  return json({ ok: true, contentId, status: isPublished ? 'published' : 'draft', notification: notifResult }, 200, hdrs);
}

export async function handleAdminDeleteContent(body, user, env, hdrs) {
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
