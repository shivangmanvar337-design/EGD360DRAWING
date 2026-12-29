import { handleAdminListAllAuthUsers, handleListCentralizedContent, handleAdminUpsertContent, handleAdminDeleteContent } from './production-v417.js';
import { setNotificationReadStatus, markAllNotificationsReadForUser, publishSharedNotificationEvent, listAdminNotificationsWithLogs } from './notification-center-v416.js';
import {
  handleCreateOrder,
  handleSubmitUtr,
  handleVerifyPayment,
  handlePaymentWebhook,
  handleGetPaymentStatus,
  handleGetUserEntitlements,
  handleAdminListPayments,
  handleAdminReconcilePayment,
  handleAdminPremiumDashboard,
  handleAdminManageEntitlement,
  handleSyncUserProfile,
  handleAdminMigrateExistingUsers,
  verifyPremiumContentAccess,
  handleContentAccessCheck
} from './payment-service.js';
import { requireAuthenticatedUser } from './auth.js';
import { isAuthorizedAdmin } from './admin-service.js';
import { upsertUserDevice, deactivateUserDevice, writeNotificationLog, listPermanentNotifications, markNotificationReadForUser } from './firestore.js';
import { dispatchNotifications } from './notification-service.js';
import { validateDevicePayload, validateNotificationPayload } from './validation.js';
import { checkRateLimit, isDuplicateBroadcast } from './rate-limit.js';
import { handleSecureAuthRoute } from './secure-auth.js';
import { handleUnifiedAuthRoute, checkAndNormalizeAccountLock, trackTrustedDeviceAndAlert, BLOCK_PRIMARY_MESSAGE, BLOCK_SECONDARY_MESSAGE } from './unified-auth-security.js';
import { getUpdateManifest, publishUpdateManifest, evaluateClientUpdate } from './auto-update.js';
import { handleAiSolve, handleAiSolveStream } from './ai-service.js';
import { handleEgdAiTutor, reserveUserAiQuota, refundUserAiQuota } from './ai-egd-tutor-v450.js';
import { handleReceiptRoutes } from './receipt-service-v460.js';
import { handleRazorpayCreateOrder, handleRazorpayVerifyPayment, handleRazorpayWebhook } from './razorpay-checkout-v470.js';
import {
  handleGetAdminWhatsAppLink,
  handleAdminGeneratePromoCode,
  handleAdminGetRecentPromoCodes,
  handleRedeemActivationCode,
  handleAuthorizeInteractiveSheet,
  handleAdminResetStudentDevice,
  handleAdminRevokeStudentPro,
  handleAdminLegacyMigration
} from './pro-access-service.js';
import {
  handleDrmDeviceRegister,
  handleDrmIssueLicense,
  handleAdminRevokeDrmDevice,
  handleAdminListDrmSecurityEvents
} from './drm-service.js';
import { listFolders, upsertFolder, renameFolder, copyFolder, setFolderPublishState, setFolderLockState, getFolderPreview, getStudentFolderContents, deleteFolderCascade } from './folder-service.js';
import {
  handleGetSubjectsCatalog,
  handleAdminSeedSubjects,
  handleAdminUpsertSubject,
  handleAdminDeleteSubject,
  handleAdminUpsertSubjectChapter,
  handleAdminDeleteSubjectChapter
} from './gtu-subjects-v480.js';
import {
  handleAdminGtuDashboard,
  handleAdminGtuStudentPro,
  handleAdminGtuGenerateCode,
  handleAdminGtuDeleteCode,
  handleAdminGtuRevokeReceipt,
  handleStudentMyReceipts,
  handleStudentRedeemGtuCode
} from './gtu-monetization-v481.js';
import {
  handleGetQuizLeaderboard,
  handlePostQuizLeaderboard
} from './gtu-maths1-quiz-v482.js';

const UNIFIED_AUTH_PATHS = new Set([
  '/api/auth/unified-signup',
  '/api/auth/unified-login',
  '/api/auth/lock-status'
]);

const SECURE_AUTH_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/send-otp',
  '/api/auth/resend-otp',
  '/api/auth/verify-otp',
  '/api/auth/complete-login',
  '/api/auth/logout',
  '/api/auth/verify-session'
]);

export const STUDENT_APP_DEVELOPER_BLOCKED_MSG =
  'Developer accounts cannot access the Student Application. Please use EGD Drafting Studio Developer.';
export const DEVELOPER_APP_STUDENT_BLOCKED_MSG =
  'This application is restricted to authorized Developer accounts. Please use EGD Drafting Studio Student.';

export function resolveAppChannel(req, url, body = null) {
  const raw = String(
    req?.headers?.get?.('X-EGD-App-Channel') ||
    url?.searchParams?.get?.('appChannel') ||
    (body && typeof body === 'object' ? body.appChannel : '') ||
    ''
  ).trim().toLowerCase();
  if (raw === 'student' || raw === 'developer' || raw === 'web') return raw;
  return '';
}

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

const DEFAULT_ALLOWED_ORIGINS = [
  'https://egd360drawing.web.app',
  'https://egd360drawing.firebaseapp.com',
  'https://gen-lang-client-0312185195.web.app',
  'https://gen-lang-client-0312185195.firebaseapp.com',
  'https://appassets.androidplatform.net',
  'http://localhost',
  'capacitor://localhost'
];

export function resolveCorsHeaders(req, env = {}) {
  const allowedList = String(env?.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowedSet = new Set(allowedList.length > 0 ? allowedList : DEFAULT_ALLOWED_ORIGINS);
  const origin = req.headers.get('Origin');

  const baseHeaders = {
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-EGD-App-Channel,X-Recaptcha-Token',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Vary': 'Origin'
  };

  if (origin) {
    // Android WebView loaded via file:///android_asset/index.html sends Origin: null.
    // Allow Origin: null ONLY without Access-Control-Allow-Credentials (Bearer-token routes only).
    if (origin === 'null') {
      return {
        allowed: true,
        headers: {
          ...baseHeaders,
          'Access-Control-Allow-Origin': 'null'
        }
      };
    }
    if (!allowedSet.has(origin)) {
      return { allowed: false, headers: baseHeaders };
    }
    return {
      allowed: true,
      headers: {
        ...baseHeaders,
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Credentials': 'true'
      }
    };
  }
  return { allowed: true, headers: baseHeaders };
}

export function computeHealthStatus(env = {}) {
  const firebaseAuthReady = Boolean(env?.FIREBASE_WEB_API_KEY && env?.FIREBASE_PROJECT_ID && env?.FIREBASE_CLIENT_EMAIL && env?.FIREBASE_PRIVATE_KEY);
  const recaptchaReady = Boolean(env?.RECAPTCHA_SECRET_KEY);
  const otpHmacReady = String(env?.OTP_HMAC_SECRET || '').trim().length >= 32;
  const emailRelayReady = Boolean(((env?.GMAIL_GAS_WEBHOOK_URL || env?.GMAIL_GAS_URL) && env?.GMAIL_GAS_SECRET) || env?.RESEND_API_KEY);
  const authKvBound = Boolean(env?.AUTH_KV);
  const aiConfigured = Boolean(env?.GEMINI_API_KEY);
  const folderBackendReady = Boolean(env?.FIREBASE_PROJECT_ID && env?.FIRESTORE_DATABASE_ID && env?.FIREBASE_CLIENT_EMAIL && env?.FIREBASE_PRIVATE_KEY);
  const secureAuthEnabled = firebaseAuthReady && recaptchaReady && otpHmacReady && emailRelayReady;
  const missing = [];
  if (!env?.FIREBASE_WEB_API_KEY) missing.push('FIREBASE_WEB_API_KEY');
  if (!env?.FIREBASE_CLIENT_EMAIL) missing.push('FIREBASE_CLIENT_EMAIL');
  if (!env?.FIREBASE_PRIVATE_KEY) missing.push('FIREBASE_PRIVATE_KEY');
  if (!recaptchaReady) missing.push('RECAPTCHA_SECRET_KEY');
  if (!otpHmacReady) missing.push('OTP_HMAC_SECRET (>=32 chars)');
  if (!emailRelayReady) missing.push('GMAIL_GAS_WEBHOOK_URL+GMAIL_GAS_SECRET or RESEND_API_KEY');
  if (!authKvBound) missing.push('AUTH_KV (recommended durable KV binding)');
  if (!aiConfigured) missing.push('GEMINI_API_KEY');

  return {
    status: secureAuthEnabled && folderBackendReady ? 'ok' : 'degraded',
    version: '4.2.2',
    workerBuild: '4.2.2-professional-role-folder-auth',
    authUsersScopesStrategy: ['identitytoolkit', 'firebase', 'cloud-platform'],
    sparkPlanCompatible: true,
    secureAuthEnabled,
    firebaseAuthReady,
    recaptchaReady,
    recaptchaV3Configured: Boolean(env?.RECAPTCHA_V3_SECRET_KEY),
    otpHmacReady,
    emailRelayReady,
    authKvBound,
    aiAssistantEnabled: true,
    aiConfigured,
    folderBackendReady,
    autoUpdateEnabled: true,
    syllabusDeepLinkEnabled: true,
    missingConfig: missing
  };
}

export default {
  async fetch(req, env) {
    const cors = resolveCorsHeaders(req, env);
    const hdrs = cors.headers;
    if (!cors.allowed) {
      return new Response(JSON.stringify({ error: 'Forbidden origin', code: 'CORS_ORIGIN_DENIED' }), { status: 404, headers: hdrs });
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: hdrs });
    const url = new URL(req.url);

    if (url.pathname === '/api/razorpay/webhook') {
      if (req.method === 'GET') {
        return new Response(JSON.stringify({ ok: true, service: 'EGD Razorpay Webhook Active' }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST') {
        return handleRazorpayWebhook(req, env, hdrs);
      }
      return new Response(JSON.stringify({ ok: false, error: 'Method Not Allowed' }), { status: 405, headers: { ...hdrs, Allow: 'GET, POST' } });
    }
    if (url.pathname === '/health') {
      const health = computeHealthStatus(env);
      return new Response(JSON.stringify(health), { status: 200, headers: hdrs });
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

    // Unified Website + Android Auth APIs (Optional Email Verification + 4-Attempt 15-Min Lockout + New Device Alert)
    if (UNIFIED_AUTH_PATHS.has(url.pathname)) {
      return handleUnifiedAuthRoute(req, env, url, hdrs);
    }

    // Secure 3-Step Authentication APIs (Credentials + reCAPTCHA + Registered Email OTP)
    if (SECURE_AUTH_PATHS.has(url.pathname)) {
      return handleSecureAuthRoute(req, env, url, hdrs);
    }

    // Razorpay Signed Webhook — excluded from Firebase Bearer token auth (verified via X-Razorpay-Signature HMAC-SHA256 on raw body)
    if (url.pathname === '/api/payment/webhook') {
      if (req.method === 'GET') {
        return new Response(
          JSON.stringify({ ok: true, message: 'Webhook endpoint active. POST request required.' }),
          { status: 200, headers: hdrs }
        );
      }
      if (req.method === 'POST') {
        return handlePaymentWebhook(req, env, hdrs);
      }
      return new Response(
        JSON.stringify({ ok: false, error: 'Method not allowed. POST request required.' }),
        { status: 405, headers: { ...hdrs, Allow: 'POST, GET, OPTIONS' } }
      );
    }

    // Authenticated User / AI / Admin / FCM / Auto-Update Publish routes
    try {
      const user = await requireAuthenticatedUser(req, env);
      const reqAppChannel = resolveAppChannel(req, url);
      if (url.pathname.startsWith('/api/admin/') && reqAppChannel === 'student') {
        return new Response(JSON.stringify({
          ok: false,
          allowed: false,
          code: 'APP_ROLE_MISMATCH',
          appChannel: 'student',
          error: STUDENT_APP_DEVELOPER_BLOCKED_MSG
        }), { status: 403, headers: hdrs });
      }
      // Role verification is called during login, app resume and screen transitions.
      // Give it a dedicated per-user bucket so normal UI refreshes cannot exhaust
      // the general authenticated API quota and lock the Developer UI with HTTP 429.
      const isRoleVerificationRequest = (req.method === 'GET' || req.method === 'POST') && url.pathname === '/api/auth/verify-role';
      const roleRate = isRoleVerificationRequest
        ? checkRateLimit(`role-verify:${user.uid}`, 60, 60000)
        : checkRateLimit(user.uid);
      if (!roleRate.allowed) {
        const roleLimited = isRoleVerificationRequest;
        return new Response(JSON.stringify({
          error: roleLimited ? 'Developer role verification is temporarily rate limited. Retry shortly.' : 'Rate limit exceeded',
          code: roleLimited ? 'ROLE_VERIFY_RATE_LIMITED' : 'RATE_LIMITED',
          retryAfterSec: 2
        }), { status: 429, headers: { ...hdrs, 'Retry-After': '2' } });
      }
      // Enforce centralized 15-minute account lock across ALL protected EGD endpoints (prevents direct client SDK bypass)
      if (!url.pathname.startsWith('/api/admin/')) {
        const acctLock = await checkAndNormalizeAccountLock(env, { uid: user.uid, email: user.email || '' }).catch(() => ({ isLocked: false }));
        if (acctLock && acctLock.isLocked) {
          return new Response(JSON.stringify({
            ok: false,
            code: 'ACCOUNT_LOCKED',
            isLocked: true,
            remainingSec: acctLock.remainingSec,
            lockedUntil: acctLock.lockedUntil,
            lockedUntilMs: acctLock.lockedUntilMs,
            serverNowMs: acctLock.serverNowMs,
            blockMessage: BLOCK_PRIMARY_MESSAGE,
            blockSubMessage: BLOCK_SECONDARY_MESSAGE,
            error: `${BLOCK_PRIMARY_MESSAGE} ${BLOCK_SECONDARY_MESSAGE}`
          }), { status: 423, headers: hdrs });
        }
      }
      if (req.method === 'POST' && url.pathname === '/api/auth/device-login') {
        const devBody = await req.json().catch(() => ({}));
        const deviceInfo = await trackTrustedDeviceAndAlert(env, {
          uid: user.uid,
          email: user.email || devBody.email || '',
          deviceId: devBody.deviceId || '',
          platform: devBody.platform || 'website',
          deviceLabel: devBody.deviceLabel || ''
        });
        return new Response(JSON.stringify({ ok: true, uid: user.uid, device: deviceInfo }), { status: 200, headers: hdrs });
      }
      // Authenticated UPI QR Payment & UTR Verification routes
      if (req.method === 'POST' && url.pathname === '/api/create-order') {
        return handleRazorpayCreateOrder(req, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/verify-payment') {
        return handleRazorpayVerifyPayment(req, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/payment/create-order') {
        return new Response(JSON.stringify({ ok: false, error: 'Legacy Pro Code / manual UPI activation has been retired. Use official Razorpay Checkout (/api/create-order).' }), { status: 410, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/payment/submit-utr') {
        return new Response(JSON.stringify({ ok: false, error: 'Legacy Pro Code / manual UPI activation has been retired. Use official Razorpay Checkout (/api/create-order).' }), { status: 410, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/payment/verify') {
        return handleVerifyPayment(req, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname.startsWith('/api/payment/status/')) {
        const orderId = decodeURIComponent(url.pathname.slice('/api/payment/status/'.length));
        return handleGetPaymentStatus(orderId, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/payment/entitlements') {
        return handleGetUserEntitlements(user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/payments') {
        return handleAdminListPayments(user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/payments/reconcile') {
        return handleAdminReconcilePayment(req, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/premium/dashboard') {
        return handleAdminPremiumDashboard(url, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/premium/entitlement') {
        return handleAdminManageEntitlement(req, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/user/sync-profile') {
        return handleSyncUserProfile(req, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/auth-users') {
        return handleAdminListAllAuthUsers(url, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/content/list') {
        return handleListCentralizedContent(url, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/subjects/catalog') {
        return handleGetSubjectsCatalog(url, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/subjects/seed') {
        const sBody = await req.json().catch(() => ({}));
        return handleAdminSeedSubjects(sBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/subjects/upsert') {
        const sBody = await req.json().catch(() => ({}));
        return handleAdminUpsertSubject(sBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/subjects/delete') {
        const sBody = await req.json().catch(() => ({}));
        return handleAdminDeleteSubject(sBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/subject-chapters/upsert') {
        const sBody = await req.json().catch(() => ({}));
        return handleAdminUpsertSubjectChapter(sBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/subject-chapters/delete') {
        const sBody = await req.json().catch(() => ({}));
        return handleAdminDeleteSubjectChapter(sBody, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/gtu/dashboard') {
        return handleAdminGtuDashboard(url, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/gtu/student-pro') {
        const gBody = await req.json().catch(() => ({}));
        return handleAdminGtuStudentPro(gBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/gtu/codes/generate') {
        const gBody = await req.json().catch(() => ({}));
        return handleAdminGtuGenerateCode(gBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/gtu/codes/delete') {
        const gBody = await req.json().catch(() => ({}));
        return handleAdminGtuDeleteCode(gBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/gtu/receipts/revoke') {
        const gBody = await req.json().catch(() => ({}));
        return handleAdminGtuRevokeReceipt(gBody, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/gtu/my-receipts') {
        return handleStudentMyReceipts(url, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/gtu/pro/redeem') {
        const gBody = await req.json().catch(() => ({}));
        return handleStudentRedeemGtuCode(gBody, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/quiz/leaderboard') {
        return handleGetQuizLeaderboard(url, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/quiz/leaderboard') {
        const qBody = await req.json().catch(() => ({}));
        return handlePostQuizLeaderboard(qBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/content/upsert') {
        const cBody = await req.json().catch(() => ({}));
        return handleAdminUpsertContent(cBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/content/delete') {
        const cBody = await req.json().catch(() => ({}));
        return handleAdminDeleteContent(cBody, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/users/migrate') {
        return handleAdminMigrateExistingUsers(req, user, env, hdrs);
      }

      if (req.method === 'POST' && url.pathname === '/api/pro/whatsapp-link') {
        return new Response(JSON.stringify({ ok: false, error: 'Legacy Pro Code / manual UPI activation has been retired. Use official Razorpay Checkout (/api/create-order).' }), { status: 410, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/ai/egd-tutor') {
        return handleEgdAiTutor(req, user, env, hdrs);
      }
      if (req.method === 'POST' && (url.pathname === '/api/pro/redeem-code' || url.pathname === '/api/pro/redeem')) {
        return new Response(JSON.stringify({ ok: false, error: 'Legacy Pro Code / manual UPI activation has been retired. Use official Razorpay Checkout (/api/create-order).' }), { status: 410, headers: hdrs });
      }
      if (url.pathname.startsWith('/api/receipts/')) {
        const receiptResp = await handleReceiptRoutes(req, url, user, env, hdrs);
        if (receiptResp) return receiptResp;
      }
      if (req.method === 'POST' && url.pathname === '/api/pro/authorize-interactive') {
        return handleAuthorizeInteractiveSheet(req, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/pro/generate-code') {
        return handleAdminGeneratePromoCode(req, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/pro/recent-codes') {
        return handleAdminGetRecentPromoCodes(user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/pro/reset-device') {
        return handleAdminResetStudentDevice(req, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/pro/revoke') {
        return handleAdminRevokeStudentPro(req, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/pro/legacy-migration') {
        return handleAdminLegacyMigration(req, user, env, hdrs);
      }

      if (req.method === 'POST' && url.pathname === '/api/drm/device/register') {
        return handleDrmDeviceRegister(req, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/drm/license/issue') {
        return handleDrmIssueLicense(req, user, env, hdrs);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/drm/devices/revoke') {
        return handleAdminRevokeDrmDevice(req, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/drm/security-events') {
        return handleAdminListDrmSecurityEvents(user, env, hdrs);
      }

      const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

      if (req.method === 'POST' && url.pathname === '/api/ai/solve-stream') {
        const quota = await reserveUserAiQuota(env, user);
        if (!quota.allowed) {
          return new Response(JSON.stringify({
            ok: false,
            errorCode: 'DAILY_QUOTA_EXCEEDED',
            error: quota.isPro
              ? `Today's Pro AI limit reached (${quota.usedQuota}/${quota.maxLimit}). Resets tomorrow (UTC).`
              : `Today's Free AI limit reached (${quota.usedQuota}/${quota.maxLimit}). Upgrade to Pro for 50 AI questions/day!`,
            tier: quota.tier,
            usedQuota: quota.usedQuota,
            remainingQuota: 0,
            maxLimit: quota.maxLimit
          }), { status: 429, headers: hdrs });
        }
        const qHdrs = {
          ...hdrs,
          'X-AI-Quota-Tier': quota.tier,
          'X-AI-Quota-Used': String(quota.usedQuota),
          'X-AI-Quota-Remaining': String(quota.remainingQuota),
          'X-AI-Quota-Limit': String(quota.maxLimit)
        };
        const streamResp = await handleAiSolveStream(body, env, qHdrs);
        if (streamResp.status >= 400) await refundUserAiQuota(env, user.uid);
        return streamResp;
      }

      if (req.method === 'POST' && url.pathname === '/api/ai/solve') {
        const quota = await reserveUserAiQuota(env, user);
        if (!quota.allowed) {
          return new Response(JSON.stringify({
            ok: false,
            errorCode: 'DAILY_QUOTA_EXCEEDED',
            error: quota.isPro
              ? `Today's Pro AI limit reached (${quota.usedQuota}/${quota.maxLimit}). Resets tomorrow (UTC).`
              : `Today's Free AI limit reached (${quota.usedQuota}/${quota.maxLimit}). Upgrade to Pro for 50 AI questions/day!`,
            tier: quota.tier,
            usedQuota: quota.usedQuota,
            remainingQuota: 0,
            maxLimit: quota.maxLimit
          }), { status: 429, headers: hdrs });
        }
        const result = await handleAiSolve(body, env);
        if (result.status >= 400) {
          await refundUserAiQuota(env, user.uid);
          return new Response(JSON.stringify(result.data), { status: result.status, headers: hdrs });
        }
        return new Response(JSON.stringify({
          ...(result.data || {}),
          tier: quota.tier,
          usedQuota: quota.usedQuota,
          remainingQuota: quota.remainingQuota,
          maxLimit: quota.maxLimit
        }), { status: result.status, headers: hdrs });
      }

      if ((req.method === 'GET' || req.method === 'POST') && url.pathname === '/api/auth/verify-role') {
        const isDev = isAuthorizedAdmin(user, env);
        const role = isDev ? 'developer' : 'student';
        const appChannel = resolveAppChannel(req, url, body);
        if (appChannel === 'student' && isDev) {
          return new Response(JSON.stringify({
            ok: false,
            allowed: false,
            code: 'DEVELOPER_BLOCKED_IN_STUDENT_APP',
            uid: user.uid,
            email: user.email || '',
            isDeveloper: true,
            role: 'developer',
            appChannel: 'student',
            error: STUDENT_APP_DEVELOPER_BLOCKED_MSG
          }), { status: 403, headers: hdrs });
        }
        if (appChannel === 'developer' && !isDev) {
          return new Response(JSON.stringify({
            ok: false,
            allowed: false,
            code: 'STUDENT_BLOCKED_IN_DEVELOPER_APP',
            uid: user.uid,
            email: user.email || '',
            isDeveloper: false,
            role: 'student',
            appChannel: 'developer',
            error: DEVELOPER_APP_STUDENT_BLOCKED_MSG
          }), { status: 403, headers: hdrs });
        }
        return new Response(JSON.stringify({
          ok: true,
          allowed: true,
          uid: user.uid,
          email: user.email || '',
          isDeveloper: isDev,
          role,
          appChannel: appChannel || 'web'
        }), { status: 200, headers: hdrs });
      }

      if (req.method === 'POST' && url.pathname === '/api/admin/publish-update') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 404, headers: hdrs });
        const updated = await publishUpdateManifest(env, body, user.uid);
        return new Response(JSON.stringify({ ok: true, manifest: updated }), { status: 200, headers: hdrs });
      }

      if (req.method === 'GET' && url.pathname === '/api/folders') {
        const isDev = reqAppChannel === 'student' ? false : isAuthorizedAdmin(user, env);
        const ch = url.searchParams.get('chapterId');
        const folders = await listFolders(env, { isDeveloper: isDev, chapterId: ch });
        return new Response(JSON.stringify({ ok: true, isDeveloper: isDev, folders }), { status: 200, headers: hdrs });
      }
      if (req.method === 'GET' && url.pathname === '/api/content/access-check') {
        return handleContentAccessCheck(url, user, env, hdrs);
      }
      if (req.method === 'GET' && url.pathname === '/api/folders/content') {
        // Content Access Policy: GTU Papers, Chapter Questions, PYQ Questions, Theory & Text Solutions are ALWAYS FREE.
        // Only Interactive Sheet Step-by-Step Solutions require Pro via /api/pro/authorize-interactive.
        const fid = url.searchParams.get('folderId') || '';
        const res = await getStudentFolderContents(env, fid);
        return new Response(JSON.stringify({ ok: res.allowed, ...res }), { status: res.status || 200, headers: hdrs });
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/folders/preview') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 404, headers: hdrs });
        const fid = url.searchParams.get('folderId') || '';
        const preview = await getFolderPreview(env, fid);
        return new Response(JSON.stringify({ ok: true, ...preview }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/create') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ ok: false, error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 403, headers: hdrs });
        const res = await upsertFolder(env, body, user.uid);
        let notification = null;
        // A folder is announced only after all student-facing mirrors/visibility markers synced.
        // The UI defaults this option to true so a successful create is actually visible to students.
        if (res?.folder?.effectiveStudentVisible === true && res?.syncStatus === 'synced') {
          const chId = String(res.folder.chapterId || body.chapterId || '1');
          const name = String(res.folder.name || body.name || 'New Folder');
          try {
            notification = await publishSharedNotificationEvent(env, {
              eventId: `pub_folder_${String(res.folder.folderId)}`,
              contentId: String(res.folder.folderId),
              folderId: String(res.folder.folderId),
              notificationType: 'FOLDER',
              title: '📚 New EGD Folder Published!',
              message: chId === 'ALL' ? `New study folder published: ${name}` : `New study folder published in Chapter ${chId}: ${name}`,
              category: 'Content Update',
              targetChapterId: chId,
              targetFolder: name,
              deepLink: `https://egd360drawing.web.app/?chapter=${encodeURIComponent(chId)}&folder=${encodeURIComponent(name)}&folderId=${encodeURIComponent(res.folder.folderId)}&type=FOLDER&notificationId=${encodeURIComponent(`pub_folder_${res.folder.folderId}`)}`,
              createdBy: user.uid
            });
          } catch (notificationError) {
            notification = { ok: false, error: String(notificationError?.message || 'Notification dispatch failed') };
          }
        }
        return new Response(JSON.stringify({ ok: true, ...res, notification }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/rename') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 404, headers: hdrs });
        const res = await renameFolder(env, body.folderId, body.name, user.uid);
        return new Response(JSON.stringify({ ok: true, ...res }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/copy') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 404, headers: hdrs });
        const res = await copyFolder(env, body.folderId, user.uid);
        return new Response(JSON.stringify({ ok: true, ...res }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/publish') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 404, headers: hdrs });
        const res = await setFolderPublishState(env, body.folderId, Boolean(body.published), user.uid);
        let notif = null;
        if (Boolean(body.published) && res?.folder?.effectiveStudentVisible === true && res?.syncStatus === 'synced') {
          const chId = String(res?.folder?.chapterId || body.chapterId || '1');
          const fname = String(res?.folder?.name || body.folderName || 'New Folder');
          notif = await publishSharedNotificationEvent(env, {
            eventId: `pub_folder_${String(body.folderId || Date.now())}`,
            contentId: String(body.folderId || ''),
            folderId: String(body.folderId || ''),
            notificationType: 'FOLDER',
            title: '📚 New EGD Folder Published!',
            message: `New study folder published in Chapter ${chId}: ${fname}`,
            category: 'Content Update',
            targetChapterId: chId,
            targetFolder: fname,
            deepLink: `https://egd360drawing.web.app/?chapter=${encodeURIComponent(chId)}&folder=${encodeURIComponent(fname)}&folderId=${encodeURIComponent(body.folderId || '')}&type=FOLDER&notificationId=${encodeURIComponent(`pub_folder_${String(body.folderId || '')}`)}`,
            createdBy: user.uid
          });
        }
        return new Response(JSON.stringify({ ok: true, ...res, notification: notif }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/lock') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 404, headers: hdrs });
        const res = await setFolderLockState(env, body.folderId, Boolean(body.locked), user.uid);
        return new Response(JSON.stringify({ ok: true, ...res }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/folders/delete') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 404, headers: hdrs });
        if (body.confirmed !== true) return new Response(JSON.stringify({ error: 'Explicit confirmed: true is required to delete a folder.', code: 'CONFIRMATION_REQUIRED' }), { status: 400, headers: hdrs });
        const res = await deleteFolderCascade(env, body.folderId, { confirmed: true });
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
        const ok = await setNotificationReadStatus(env, user.uid, nid, true);
        return new Response(JSON.stringify({ ok, notificationId: nid, read: true }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/notifications/unread') {
        const nid = String(body.notificationId || '').trim();
        if (!nid) return new Response(JSON.stringify({ error: 'notificationId required' }), { status: 400, headers: hdrs });
        const ok = await setNotificationReadStatus(env, user.uid, nid, false);
        return new Response(JSON.stringify({ ok, notificationId: nid, read: false }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/notifications/mark-all-read') {
        const res = await markAllNotificationsReadForUser(env, user.uid);
        return new Response(JSON.stringify(res), { status: 200, headers: hdrs });
      }
      if (req.method === 'GET' && url.pathname === '/api/admin/notifications') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required' }), { status: 403, headers: hdrs });
        const items = await listAdminNotificationsWithLogs(env, 50);
        return new Response(JSON.stringify({ ok: true, items }), { status: 200, headers: hdrs });
      }

      if (req.method === 'POST' && url.pathname === '/api/devices/register') {
        const err = validateDevicePayload(body); if (err) return new Response(JSON.stringify({ error: err }), { status: 400, headers: hdrs });
        return new Response(JSON.stringify({ ok: await upsertUserDevice(env, user.uid, body) }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/devices/logout') {
        return new Response(JSON.stringify({ ok: await deactivateUserDevice(env, user.uid, body.deviceId) }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/publish-content') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 404, headers: hdrs });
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
        const autoEventId = `pub_${cid}`;
        const autoType = isSyllabus ? 'SYLLABUS' : (isPyq ? 'PYQ' : String(body.type || 'CONTENT'));
        const report = await dispatchNotifications(env, {
          title: autoTitle, message: autoMsg, platform: 'both', audience: 'all',
          topic: 'all_users', notificationId: autoEventId, type: autoType,
          chapterId: isSyllabus ? '8' : (body.chapterId || 1),
          targetChapterId: isSyllabus ? '8' : (body.chapterId || 1),
          targetFolder: body.folderName || (isSyllabus ? 'Syllabus' : 'Sheet Questions'),
          folderId: body.folderId || '', contentId: cid, destination: deepLink, deepLink
        });
        const logId = await writeNotificationLog(env, {
          title: autoTitle, message: autoMsg, targetPlatform: 'both', recipientType: 'all_users', targetUid: 'all',
          createdBy: user.uid, status: report.failureCount > 0 && report.successCount === 0 ? 'failed' : 'fcm_accepted',
          successCount: report.successCount || 0, failureCount: report.failureCount || 0
        });
        return new Response(JSON.stringify({ ok: true, contentId: cid, status: 'published', notificationTriggered: true, logId, deepLink, report }), { status: 200, headers: hdrs });
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/send-notification') {
        if (!isAuthorizedAdmin(user, env)) return new Response(JSON.stringify({ error: 'Forbidden: Developer authorization required', code: 'ADMIN_FORBIDDEN' }), { status: 404, headers: hdrs });
        const err = validateNotificationPayload(body); if (err) return new Response(JSON.stringify({ error: err }), { status: 400, headers: hdrs });
        const rawUidAlias = String(body.targetUid || body.selectedUid || body.uid || body.studentUid || body.recipientUid || '').trim();
        const singleTargetUid = rawUidAlias || (Array.isArray(body.targetUids) && body.targetUids.length === 1 ? String(body.targetUids[0] || '').trim() : '');
        const resolvedTargetUids = Array.isArray(body.targetUids) && body.targetUids.length
          ? [...new Set(body.targetUids.map((x) => String(x || '').trim()).filter((x) => x && x.toLowerCase() !== 'all'))]
          : (singleTargetUid && singleTargetUid.toLowerCase() !== 'all' ? [singleTargetUid] : null);
        const rawAudience = String(body.audience || body.targetAudience || body.recipientType || '').trim().toLowerCase();
        const requestsIndividual = rawAudience === 'individual' || rawAudience === 'user' || rawAudience === 'single';
        const requestsSelected = rawAudience === 'selected' || rawAudience === 'selected_users';
        if (requestsIndividual && (!singleTargetUid || singleTargetUid.toLowerCase() === 'all')) {
          return new Response(JSON.stringify({ error: 'targetUid is required for individual audience', code: 'MISSING_TARGET_UID' }), { status: 400, headers: hdrs });
        }
        if (requestsSelected && (!resolvedTargetUids || resolvedTargetUids.length === 0)) {
          return new Response(JSON.stringify({ error: 'targetUid or targetUids is required for selected audience', code: 'MISSING_TARGET_UIDS' }), { status: 400, headers: hdrs });
        }
        const audience = (requestsIndividual || (resolvedTargetUids && resolvedTargetUids.length === 1))
          ? 'individual'
          : (resolvedTargetUids && resolvedTargetUids.length > 1
              ? 'selected'
              : (requestsSelected ? 'selected' : (rawAudience.startsWith('topic') ? 'topic' : (rawAudience === 'all_users' || rawAudience === 'all_students' || !rawAudience ? 'all' : rawAudience))));
        const dedupTarget = audience === 'individual'
          ? (singleTargetUid || (resolvedTargetUids && resolvedTargetUids[0]) || '')
          : (audience === 'selected' ? (resolvedTargetUids || []).join(',') : String(body.topic || 'all'));
        if (isDuplicateBroadcast(`${user.uid}:${audience}:${dedupTarget}:${body.title}:${body.message}`)) return new Response(JSON.stringify({ error: 'Duplicate broadcast blocked' }), { status: 409, headers: hdrs });
        const isAppUpdateNotif = String(body.targetChapterId || '').toUpperCase() === 'APP_UPDATE' || String(body.targetFolder || '').toUpperCase() === 'APP_UPDATE' || String(body.type || '').toUpperCase() === 'APP_UPDATE';
        const explicitCustomLink = String(body.apkDownloadUrl || body.targetUrl || body.deepLink || '').trim();
        const hasValidCustomLink = /^https?:\/\//i.test(explicitCustomLink);
        const resolvedLink = isAppUpdateNotif
          ? (hasValidCustomLink ? explicitCustomLink : 'https://github.com/shivangmanvar337-design/EGD360DRAWING/releases/download/v4.2.5/EGD-PRO-RELEASE.apk')
          : (hasValidCustomLink ? explicitCustomLink : resolveNotificationDeepLink(body));
        const finalTargetUid = audience === 'individual' ? (singleTargetUid || (resolvedTargetUids && resolvedTargetUids[0]) || '') : '';
        const normalizedPayload = {
          ...body,
          audience,
          targetUid: finalTargetUid,
          targetUids: audience === 'selected' ? (resolvedTargetUids || []) : (finalTargetUid ? [finalTargetUid] : undefined),
          notificationId: body.notificationId || `manual_${Date.now()}`,
          type: isAppUpdateNotif ? 'APP_UPDATE' : (body.type || body.category || 'GENERAL'),
          chapterId: isAppUpdateNotif ? 'APP_UPDATE' : (body.chapterId || body.targetChapterId || '1'),
          targetFolder: isAppUpdateNotif ? 'APP_UPDATE' : String(body.targetFolder || ''),
          folderId: String(body.folderId || ''),
          apkDownloadUrl: isAppUpdateNotif ? resolvedLink : '',
          destination: resolvedLink,
          deepLink: resolvedLink
        };
        if (audience === 'individual' || audience === 'selected') {
          delete normalizedPayload.topic;
        }
        const recipientType = audience === 'individual'
          ? 'individual'
          : (audience === 'selected' ? 'selected_users' : (body.recipientType || 'all_users'));
        const report = await dispatchNotifications(env, normalizedPayload);
        const logId = await writeNotificationLog(env, {
          title: body.title, message: body.message, imageUrl: body.imageUrl || '', deepLink: normalizedPayload.deepLink, targetUrl: normalizedPayload.deepLink, apkDownloadUrl: normalizedPayload.apkDownloadUrl, targetChapterId: isAppUpdateNotif ? 'APP_UPDATE' : (body.targetChapterId || '1'), targetFolder: normalizedPayload.targetFolder, folderId: normalizedPayload.folderId, category: body.category || (isAppUpdateNotif ? 'App and Website Updates' : 'General Announcements'),
          targetPlatform: body.platform || 'both',
          recipientType,
          targetUid: audience === 'individual' ? finalTargetUid : (audience === 'all' ? 'all' : ''),
          targetUids: audience === 'selected' ? (resolvedTargetUids || []) : [],
          createdBy: user.uid,
          status: report.failureCount > 0 && report.successCount === 0 ? 'failed' : (report.failureCount > 0 ? 'partial_fcm_accepted' : 'fcm_accepted'),
          totalRecipients: report.totalRecipients ?? report.total ?? 0,
          successCount: report.successCount || 0,
          failureCount: report.failureCount || 0,
          invalidTokenCount: report.invalidTokenCount || 0,
          errorCode: report.errorCode || report.topicErrorCode || '',
          failureReason: report.failureReason || report.topicError || ''
        });
        return new Response(JSON.stringify({ ok: true, logId, audience, targetUid: finalTargetUid || (audience === 'all' ? 'all' : ''), deepLink: normalizedPayload.deepLink, note: 'FCM acceptance confirmed by server; actual device display depends on client OS state.', report }), { status: 200, headers: hdrs });
      }
      return new Response(JSON.stringify({ error: 'Not Found' }), { status: 404, headers: hdrs });
    } catch (e) {
      return new Response(JSON.stringify({ error: e.message || 'Unauthorized' }), { status: 404, headers: hdrs });
    }
  }
};
