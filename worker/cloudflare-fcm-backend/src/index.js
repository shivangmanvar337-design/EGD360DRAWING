import { requireAuthenticatedUser } from './auth.js';
import { isAuthorizedAdmin } from './admin-service.js';
import { upsertUserDevice, deactivateUserDevice, writeNotificationLog, listPermanentNotifications, markNotificationReadForUser } from './firestore.js';
import { dispatchNotifications } from './notification-service.js';
import { validateDevicePayload, validateNotificationPayload } from './validation.js';
import { checkRateLimit, isDuplicateBroadcast } from './rate-limit.js';
import { handleSecureAuthRoute, mintFirebaseCustomToken } from './secure-auth.js';
import { getUpdateManifest, publishUpdateManifest, evaluateClientUpdate } from './auto-update.js';
import { handleAiSolve, handleAiSolveStream } from './ai-service.js';
import { listFolders, upsertFolder, renameFolder, copyFolder, setFolderPublishState, setFolderLockState, deleteFolderCascade, getFolderPreview, getStudentFolderContents } from './folder-service.js';

const SECURE_AUTH_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/send-otp',
  '/api/auth/resend-otp',
  '/api/auth/verify-otp',
  '/api/auth/complete-login',
  '/api/auth/logout',
  '/api/auth/verify-session'
]);

function resolveNotificationDeepLink(body) {
  if (body.deepLink) return body.deepLink;
  const ch = String(body.targetChapterId ?? '').trim().toUpperCase();
  if (ch === '8' || ch === 'SYLLABUS') {
    return 'https://egd360drawing.web.app/?chapter=8&screen=syllabus';
  }
  if (ch) {
    return `https://egd360drawing.web.app/?chapter=${encodeURIComponent(ch)}`;
  }
  return 'https://egd360drawing.web.app/';
}

export default {
  async fetch(req, env) {
    const requestOrigin = req.headers.get('Origin') || '';
    const allowedOrigins = String(env?.ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
    const originAllowed = !requestOrigin || allowedOrigins.includes(requestOrigin);
    const hdrs = {
      ...(requestOrigin && originAllowed ? { 'Access-Control-Allow-Origin': requestOrigin, 'Access-Control-Allow-Credentials': 'true', 'Vary': 'Origin' } : (!requestOrigin ? { 'Access-Control-Allow-Origin': '*' } : {})),
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: originAllowed ? 204 : 403, headers: hdrs });
    if (!originAllowed) return new Response(JSON.stringify({ ok: false, error: 'Origin not allowed.' }), { status: 403, headers: hdrs });
    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/health') {
      const emailProviderConfigured = Boolean(env?.GMAIL_GAS_WEBHOOK_URL || env?.RESEND_API_KEY || env?.BREVO_API_KEY);
      const authChecks = {
        firebaseWebApiKey: Boolean(env?.FIREBASE_WEB_API_KEY),
        recaptchaSecret: Boolean(env?.RECAPTCHA_SECRET_KEY),
        otpHmacSecret: Boolean(env?.OTP_HMAC_SECRET && String(env.OTP_HMAC_SECRET).length >= 32),
        emailProvider: emailProviderConfigured
      };
      const firebaseServiceAccountConfigured = Boolean(env?.FIREBASE_PROJECT_ID && env?.FIREBASE_CLIENT_EMAIL && env?.FIREBASE_PRIVATE_KEY);
      const authPersistenceConfigured = Boolean(env?.AUTH_KV);
      const secureAuthEnabled = Object.values(authChecks).every(Boolean) && authPersistenceConfigured;
      const aiConfigured = Boolean(env?.GEMINI_API_KEY);
      const folderManagementEnabled = firebaseServiceAccountConfigured && Boolean(env?.FIRESTORE_DATABASE_ID && env?.FIREBASE_RTDB_URL && env?.FIREBASE_STORAGE_BUCKET);
      const allFeaturesReady = secureAuthEnabled && folderManagementEnabled && aiConfigured;
      return new Response(JSON.stringify({
        status: allFeaturesReady ? 'ok' : 'degraded',
        version: '3.9.7',
        sparkPlanCompatible: true,
        secureAuthEnabled,
        authChecks,
        authPersistenceConfigured,
        autoUpdateEnabled: true,
        syllabusDeepLinkEnabled: true,
        aiAssistantEnabled: aiConfigured,
        aiConfigured,
        folderManagementEnabled,
        firebaseServiceAccountConfigured,
        developerAuthorizationConfigured: Boolean(env?.ADMIN_UID_ALLOWLIST && String(env.ADMIN_UID_ALLOWLIST).trim()),
        configuredOriginCount: allowedOrigins.length
      }), { status: allFeaturesReady ? 200 : 503, headers: hdrs });
    }

    if (req.method === 'GET' && url.pathname === '/api/ai/status') {
      return new Response(
        JSON.stringify({
          ok: true,
          configured: Boolean(env?.GEMINI_API_KEY),
          provider: 'Google Gemini API',
          model: String(env?.GEMINI_MODEL || 'gemini-3.8-flash')
        }),
        { status: 200, headers: hdrs }
      );
    }

    // Public Cross-Platform Auto-Update Check (Android APK & Website)
    if (req.method === 'GET' && url.pathname === '/api/app/version') {
      const manifest = await getUpdateManifest(env);
      const platform = url.searchParams.get('platform');
      const current = url.searchParams.get('current');
      if (platform) {
        return new Response(JSON.stringify(evaluateClientUpdate(manifest, platform, current)), { status: 200, headers: hdrs });
      }
      return new Response(JSON.stringify({ ok: true, ...manifest }), { status: 200, headers: hdrs });
    }

    // Secure 3-Step Authentication APIs (Credentials + reCAPTCHA + Registered Email OTP)
    if (SECURE_AUTH_PATHS.has(url.pathname)) {
      return handleSecureAuthRoute(req, env, url, hdrs);
    }

    // Authenticated User / AI / Admin / FCM / Auto-Update Publish routes
    try {
      const user = await requireAuthenticatedUser(req, env);
      if (!checkRateLimit(user.uid).allowed) return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), { status: 429, headers: hdrs });
      const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

      if (req.method === 'POST' && url.pathname === '/api/ai/solve-stream') {
        return handleAiSolveStream(body, env, hdrs);
      }

      if (req.method === 'POST' && url.pathname === '/api/ai/solve') {
        const result = await handleAiSolve(body, env);
        return new Response(JSON.stringify(result.data), { status: result.status, headers: hdrs });
      }

      if ((req.method === 'GET' || req.method === 'POST') && url.pathname === '/api/auth/verify-role') {
        const isDev = isAuthorizedAdmin(user, env);
        return new Response(JSON.stringify({ ok: true, uid: user.uid, email: user.email || '', isDeveloper: isDev, role: isDev ? 'developer' : 'student' }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/auth/firebase-custom-token') {
        // Exchange only the caller's already-verified Firebase ID token for a web SDK session.
        // No password is accepted or stored, and the UID cannot be selected by the client.
        if (!env?.FIREBASE_CLIENT_EMAIL || !env?.FIREBASE_PRIVATE_KEY) {
          return new Response(JSON.stringify({ ok: false, error: 'Firebase service-account signing is not configured.' }), { status: 503, headers: hdrs });
        }
        const customToken = await mintFirebaseCustomToken(env, user.uid, { authMethod: 'same_uid_realtime_sync' });
        return new Response(JSON.stringify({ ok: true, uid: user.uid, customToken }), { status: 200, headers: hdrs });
      }

      if (req.method === 'GET' && url.pathname === '/api/folders/content') {
        const folderId = String(url.searchParams.get('folderId') || '').trim();
        if (!folderId) return new Response(JSON.stringify({ ok: false, error: 'folderId is required.' }), { status: 400, headers: hdrs });
        const isDev = isAuthorizedAdmin(user, env);
        const preview = isDev ? await getFolderPreview(env, folderId) : await getStudentFolderContents(env, folderId);
        return new Response(JSON.stringify({ ok: true, preview }), { status: 200, headers: hdrs });
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/publish-update') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        const updated = await publishUpdateManifest(env, body, user.uid);
        return new Response(JSON.stringify({ ok: true, manifest: updated }), { status: 200, headers: hdrs });
      }

      if (req.method === 'GET' && url.pathname === '/api/admin/folders/preview') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        const folderId = String(url.searchParams.get('folderId') || '').trim();
        if (!folderId) return new Response(JSON.stringify({ ok: false, error: 'folderId is required.' }), { status: 400, headers: hdrs });
        const preview = await getFolderPreview(env, folderId);
        return new Response(JSON.stringify({ ok: true, preview }), { status: 200, headers: hdrs });
      }

      if (req.method === 'GET' && url.pathname === '/api/folders') {
        const isDev = isAuthorizedAdmin(user, env);
        const ch = url.searchParams.get('chapterId');
        const folders = await listFolders(env, { isDeveloper: isDev, chapterId: ch });
        return new Response(JSON.stringify({ ok: true, isDeveloper: isDev, folders }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/create') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        const folder = await upsertFolder(env, body, user.uid);
        return new Response(JSON.stringify({ ok: true, folder }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/rename') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        const folder = await renameFolder(env, body.folderId, body.name, user.uid);
        return new Response(JSON.stringify({ ok: true, folder }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/copy') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        const res = await copyFolder(env, body.folderId, user.uid);
        return new Response(JSON.stringify({ ok: true, ...res }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/publish') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        if (typeof body.published !== 'boolean') return new Response(JSON.stringify({ ok: false, error: 'published must be a boolean.' }), { status: 400, headers: hdrs });
        const folder = await setFolderPublishState(env, body.folderId, body.published, user.uid);
        return new Response(JSON.stringify({ ok: true, folder }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/lock') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        if (typeof body.locked !== 'boolean') return new Response(JSON.stringify({ ok: false, error: 'locked must be a boolean.' }), { status: 400, headers: hdrs });
        const folder = await setFolderLockState(env, body.folderId, body.locked, user.uid);
        return new Response(JSON.stringify({ ok: true, folder }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/delete') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        if (body.confirmed !== true) return new Response(JSON.stringify({ ok: false, error: 'Deletion confirmation is required.' }), { status: 400, headers: hdrs });
        const res = await deleteFolderCascade(env, body.folderId, fetch, true);
        return new Response(JSON.stringify({ ok: true, ...res }), { status: 200, headers: hdrs });
      }

      if (req.method === 'GET' && url.pathname === '/api/notifications') {
        const items = await listPermanentNotifications(env, user.uid, 50);
        const unreadCount = items.filter(x => !x.read).length;
        return new Response(JSON.stringify({ ok: true, unreadCount, items }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/notifications/read') {
        const nid = String(body.notificationId || '').trim();
        if (!nid) return new Response(JSON.stringify({ error: 'notificationId required' }), { status: 400, headers: hdrs });
        const ok = await markNotificationReadForUser(env, user.uid, nid);
        return new Response(JSON.stringify({ ok, notificationId: nid }), { status: 200, headers: hdrs });
      }

      if (req.method === 'POST' && url.pathname === '/api/devices/register') {
        const err = validateDevicePayload(body); if (err) return new Response(JSON.stringify({ error: err }), { status: 400, headers: hdrs });
        return new Response(JSON.stringify({ ok: await upsertUserDevice(env, user.uid, body) }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/devices/logout') {
        return new Response(JSON.stringify({ ok: await deactivateUserDevice(env, user.uid, body.deviceId) }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/publish-content') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        const status = body.status === 'draft' ? 'draft' : 'published';
        const cid = body.contentId || ('CNT_' + Date.now());
        if (status !== 'published') {
          return new Response(JSON.stringify({ ok: true, contentId: cid, status: 'draft', notificationTriggered: false }), { status: 200, headers: hdrs });
        }
        if (isDuplicateBroadcast(`pub:${cid}`)) {
          return new Response(JSON.stringify({ ok: true, contentId: cid, status: 'published', notificationTriggered: false, note: 'Duplicate notification prevented' }), { status: 200, headers: hdrs });
        }
        const isSyllabus = String(body.chapterId || '').toUpperCase() === 'SYLLABUS' || String(body.chapterId || '') === '8';
        const isPyq = String(body.folderName || '').toLowerCase().includes('pyq');
        const autoTitle = isSyllabus ? '📘 New Syllabus PDF Published!' : (isPyq ? '📢 New PYQ Available!' : '📚 New EGD Content Published!');
        const autoMsg = isSyllabus
          ? `New Syllabus PDF published: ${body.title || 'Updated Syllabus'}`
          : `New ${String(body.fileType || 'PDF').toUpperCase()} added in Chapter ${body.chapterId} (${body.chapterName || ''}) → ${body.folderName || 'Sheet Questions'}: ${body.title || 'New Material'}`;
        const deepLink = isSyllabus
          ? `https://egd360drawing.web.app/?chapter=8&screen=syllabus&contentId=${encodeURIComponent(cid)}`
          : `https://egd360drawing.web.app/?chapter=${encodeURIComponent(body.chapterId || 1)}&folder=${encodeURIComponent(body.folderName || 'Sheet Questions')}&contentId=${encodeURIComponent(cid)}`;
        const report = await dispatchNotifications(env, {
          title: autoTitle, message: autoMsg, platform: 'both', audience: 'all',
          topic: 'all_users', targetChapterId: isSyllabus ? '8' : (body.chapterId || 1),
          targetFolder: body.folderName || (isSyllabus ? 'Syllabus' : 'Sheet Questions'), contentId: cid, deepLink
        });
        const logId = await writeNotificationLog(env, {
          title: autoTitle, message: autoMsg, targetPlatform: 'both', recipientType: 'all_users',
          createdBy: user.uid, status: report.failureCount > 0 && report.successCount === 0 ? 'failed' : 'fcm_accepted',
          successCount: report.successCount || 0, failureCount: report.failureCount || 0
        });
        return new Response(JSON.stringify({ ok: true, contentId: cid, status: 'published', notificationTriggered: true, logId, deepLink, report }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/send-notification') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        const err = validateNotificationPayload(body); if (err) return new Response(JSON.stringify({ error: err }), { status: 400, headers: hdrs });
        if (isDuplicateBroadcast(`${user.uid}:${body.title}:${body.message}`)) return new Response(JSON.stringify({ error: 'Duplicate broadcast blocked' }), { status: 409, headers: hdrs });
        const normalizedPayload = { ...body, deepLink: resolveNotificationDeepLink(body) };
        const report = await dispatchNotifications(env, normalizedPayload);
        const logId = await writeNotificationLog(env, {
          title: body.title, message: body.message, imageUrl: body.imageUrl || '', deepLink: normalizedPayload.deepLink, targetChapterId: body.targetChapterId || '1', category: body.category || 'General Announcements',
          targetPlatform: body.platform || 'both',
          recipientType: body.recipientType || (body.targetUids ? 'selected_users' : 'all_users'),
          createdBy: user.uid,
          status: report.failureCount > 0 && report.successCount === 0 ? 'failed' : (report.failureCount > 0 ? 'partial_fcm_accepted' : 'fcm_accepted'),
          successCount: report.successCount || 0,
          failureCount: report.failureCount || 0
        });
        return new Response(JSON.stringify({ ok: true, logId, deepLink: normalizedPayload.deepLink, note: 'FCM acceptance confirmed by server; actual device display depends on client OS state.', report }), { status: 200, headers: hdrs });
      }
      return new Response(JSON.stringify({ error: 'Not Found' }), { status: 404, headers: hdrs });
    } catch (e) {
      const message = String(e?.message || 'Request failed.');
      const status = /missing bearer|invalid.*token|expired|unauthorized|firebase id token/i.test(message) ? 401
        : /not found/i.test(message) ? 404
        : /forbidden|developer authorization/i.test(message) ? 403
        : /required|invalid|cannot|must |unsupported|limit exceeded|cycle/i.test(message) ? 400
        : 500;
      return new Response(JSON.stringify({ ok: false, error: message }), { status, headers: hdrs });
    }
  }
};
