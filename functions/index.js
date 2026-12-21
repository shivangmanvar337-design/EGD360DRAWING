import crypto from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';

// Existing verified Firebase project & named Firestore database — DO NOT CHANGE
export const ADMIN_FIREBASE_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
export const FIRESTORE_DATABASE_ID = 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9';
export const PRO_PRICE_INR = 20;
export const PRO_DURATION_DAYS = 180;
export const ALLOWED_INTERACTIVE_SOURCES = new Set(['CHAPTER', 'GTU_PAPER', 'PYQ', 'AI_ASSISTANT']);
export const FREE_CONTENT_FORMATS = new Set(['QUESTION', 'TEXT_SOLUTION', 'THEORY_TEXT', 'AI_RESPONSE']);

// Google Cloud Secret Manager binding — Admin enters private WhatsApp number via Cloud Shell
export const ADMIN_WHATSAPP_NUMBER = defineSecret('ADMIN_WHATSAPP_NUMBER');

if (!getApps().length) {
  initializeApp();
}

function db() {
  return getFirestore(FIRESTORE_DATABASE_ID);
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function normalizePromoCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excludes O, 0, I, 1
export function generateSecurePromoCodeString() {
  const randomChars = (len) => {
    const bytes = crypto.randomBytes(len * 2);
    let out = '';
    for (let i = 0; i < bytes.length && out.length < len; i++) {
      out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    return out;
  };
  return `EGD-${randomChars(4)}-${randomChars(4)}-PRO`;
}

function requireAuth(request) {
  const uid = request?.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Firebase authentication is required.');
  }
  return {
    uid,
    email: String(request.auth.token?.email || ''),
    name: String(request.auth.token?.name || '')
  };
}

function requireAdmin(request) {
  const caller = requireAuth(request);
  if (caller.uid !== ADMIN_FIREBASE_UID) {
    throw new HttpsError('permission-denied', 'Authorized Developer UID is required.');
  }
  return caller;
}

async function writeAuditLog(action, adminUid, targetUid, result, metadata = {}) {
  try {
    await db().collection('admin_audit_logs').add({
      action,
      adminUid: String(adminUid || ''),
      targetUid: String(targetUid || ''),
      result: String(result || 'OK'),
      metadata,
      createdAt: FieldValue.serverTimestamp()
    });
  } catch (_) {
    // Non-blocking audit persistence
  }
}

function verifyDeviceEcdsaSignature(publicKeySpkiBase64, challenge, signatureBase64) {
  if (!publicKeySpkiBase64 || !challenge || !signatureBase64) return false;
  try {
    const spkiDer = Buffer.from(publicKeySpkiBase64, 'base64');
    const keyObj = crypto.createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
    const sigBuf = Buffer.from(signatureBase64, 'base64');
    return crypto.verify('sha256', Buffer.from(challenge, 'utf8'), keyObj, sigBuf);
  } catch (_) {
    return false;
  }
}

// 1. Student WhatsApp Pro Purchase Link (Secret Manager bound)
export const getAdminWhatsAppLink = onCall(
  { secrets: [ADMIN_WHATSAPP_NUMBER], region: 'asia-south1' },
  async (request) => {
    const caller = requireAuth(request);
    const adminNumber = String(ADMIN_WHATSAPP_NUMBER.value() || '').trim();
    if (!/^91[6-9][0-9]{9}$/.test(adminNumber)) {
      throw new HttpsError('failed-precondition', 'Admin WhatsApp configuration is currently unavailable.');
    }

    const lang = String(request.data?.language || 'en').toLowerCase();
    const phoneModel = String(request.data?.phoneModel || 'Android Device').slice(0, 80);
    const userDoc = await db().collection('users').doc(caller.uid).get().catch(() => null);
    const displayName = String(userDoc?.data()?.name || caller.name || caller.email.split('@')[0] || 'Student').slice(0, 60);
    const email = caller.email || String(userDoc?.data()?.email || '');

    const englishMsg = [
      'Hello EGD Admin,',
      '',
      'I want to purchase EGD Pro.',
      `Price: ₹${PRO_PRICE_INR} INR`,
      `Validity: 6 Months (${PRO_DURATION_DAYS} Days)`,
      '',
      'Pro Features Included:',
      '1. All Chapters Interactive Sheet Step-by-Step Solutions.',
      '2. GTU Papers Interactive Sheet Step-by-Step Solutions.',
      '3. PYQ Interactive Sheet Step-by-Step Solutions.',
      '',
      `Student Name: ${displayName}`,
      `Student Email: ${email}`,
      `Student Firebase UID: ${caller.uid}`,
      `Phone Model: ${phoneModel}`,
      '',
      'Please share the payment QR code / UPI instructions.',
      'Thank you.',
      'EGD Drafting Studio'
    ].join('\n');

    const gujaratiMsg = [
      'નમસ્તે EGD Admin,',
      '',
      'મારે EGD Pro ખરીદવું છે.',
      `કિંમત: ₹${PRO_PRICE_INR}`,
      `સમયગાળો: 6 મહિના (${PRO_DURATION_DAYS} દિવસ)`,
      '',
      'Pro માં મળતી સુવિધાઓ:',
      '1. All Chapters Interactive Sheet Step-by-Step Solutions.',
      '2. GTU Papers Interactive Sheet Step-by-Step Solutions.',
      '3. PYQ Interactive Sheet Step-by-Step Solutions.',
      '',
      `Student Name: ${displayName}`,
      `Student Email: ${email}`,
      `Student Firebase UID: ${caller.uid}`,
      '',
      'કૃપા કરીને Payment QR Code અથવા UPI Payment Instructions મોકલશો.',
      'આભાર.',
      'EGD Drafting Studio'
    ].join('\n');

    const message = lang === 'gu' ? gujaratiMsg : englishMsg;
    const encoded = encodeURIComponent(message);
    return {
      ok: true,
      priceInr: PRO_PRICE_INR,
      durationDays: PRO_DURATION_DAYS,
      whatsappUrl: `https://wa.me/${adminNumber}?text=${encoded}`,
      whatsappWebUrl: `https://web.whatsapp.com/send?phone=${adminNumber}&text=${encoded}`,
      message
    };
  }
);

// 2. Admin: Search Student by Email or UID
export const searchStudent = onCall({ region: 'asia-south1' }, async (request) => {
  const admin = requireAdmin(request);
  const query = String(request.data?.query || '').trim();
  if (!query) {
    throw new HttpsError('invalid-argument', 'Student email or Firebase UID is required.');
  }

  let authUser = null;
  try {
    authUser = query.includes('@')
      ? await getAuth().getUserByEmail(query.toLowerCase())
      : await getAuth().getUser(query);
  } catch (_) {
    throw new HttpsError('not-found', 'No registered Firebase student found for this email/UID.');
  }

  const snap = await db().collection('users').doc(authUser.uid).get();
  const data = snap.exists ? snap.data() : {};
  await writeAuditLog('SEARCH_STUDENT', admin.uid, authUser.uid, 'OK');

  return {
    ok: true,
    student: {
      uid: authUser.uid,
      email: authUser.email || data.email || '',
      name: authUser.displayName || data.name || '',
      isPro: Boolean(data.isPro),
      isPremium: Boolean(data.isPremium),
      proExpiry: data.proExpiry?.toDate ? data.proExpiry.toDate().toISOString() : (data.proExpiry || null),
      boundDeviceId: String(data.boundDeviceId || ''),
      boundDeviceModel: String(data.boundDeviceModel || ''),
      hasBoundPublicKey: Boolean(data.boundDevicePublicKey),
      activatedCode: String(data.activatedCode || '')
    }
  };
});

// 3. Admin: Generate UID-Assigned Promo Code (Default 180 Days)
export const generatePromoCode = onCall({ region: 'asia-south1' }, async (request) => {
  const admin = requireAdmin(request);
  const targetUid = String(request.data?.assignedToUid || '').trim();
  const durationDays = Number(request.data?.durationDays || PRO_DURATION_DAYS);

  if (!targetUid) {
    throw new HttpsError('invalid-argument', 'Target student Firebase UID is required.');
  }
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 730) {
    throw new HttpsError('invalid-argument', 'Duration must be between 1 and 730 days.');
  }

  // Confirm target student actually exists in Firebase Auth
  try {
    await getAuth().getUser(targetUid);
  } catch (_) {
    throw new HttpsError('not-found', 'Assigned Firebase student UID does not exist.');
  }

  let rawCode = '';
  let codeHash = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateSecurePromoCodeString();
    const hash = sha256Hex(candidate);
    const existing = await db().collection('promo_codes').doc(hash).get();
    if (!existing.exists) {
      rawCode = candidate;
      codeHash = hash;
      break;
    }
  }
  if (!rawCode) {
    throw new HttpsError('internal', 'Unable to allocate unique activation code.');
  }

  const record = {
    codeHash,
    codePreview: `EGD-****-${rawCode.slice(-8)}`,
    isUsed: false,
    isRevoked: false,
    durationDays,
    assignedToUid: targetUid,
    usedByUid: '',
    usedOnDeviceId: '',
    usedAt: null,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: admin.uid,
    codeVersion: 1
  };
  await db().collection('promo_codes').doc(codeHash).set(record);
  await writeAuditLog('GENERATE_PROMO_CODE', admin.uid, targetUid, 'OK', { codePreview: record.codePreview, durationDays });

  // Return full raw code ONCE to authorized Admin
  return {
    ok: true,
    code: rawCode,
    codePreview: record.codePreview,
    assignedToUid: targetUid,
    durationDays
  };
});

// 4. Admin: Get Last 5 Masked Promo Codes
export const getRecentPromoCodes = onCall({ region: 'asia-south1' }, async (request) => {
  requireAdmin(request);
  const snap = await db().collection('promo_codes').orderBy('createdAt', 'desc').limit(5).get();
  const items = snap.docs.map((d) => {
    const x = d.data();
    return {
      codePreview: x.codePreview || 'EGD-****-****-PRO',
      assignedToUid: x.assignedToUid || '',
      durationDays: x.durationDays || PRO_DURATION_DAYS,
      isUsed: Boolean(x.isUsed),
      isRevoked: Boolean(x.isRevoked),
      usedByUid: x.usedByUid || '',
      createdAt: x.createdAt?.toDate ? x.createdAt.toDate().toISOString() : null
    };
  });
  return { ok: true, codes: items };
});

// 5. Device Enrollment & Cryptographic Challenge
export const requestProDeviceChallenge = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = requireAuth(request);
  const nonce = crypto.randomBytes(24).toString('base64url');
  const expiresAtMs = Date.now() + 5 * 60 * 1000;
  await db().collection('device_challenges').doc(caller.uid).set({
    uid: caller.uid,
    nonce,
    expiresAtMs,
    createdAt: FieldValue.serverTimestamp()
  });
  return { ok: true, challenge: nonce, expiresAtMs };
});

export const registerProDevice = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = requireAuth(request);
  const deviceId = String(request.data?.deviceId || '').trim();
  const deviceModel = String(request.data?.deviceModel || 'Android').trim().slice(0, 80);
  const publicKeySpki = String(request.data?.publicKeySpki || '').trim();
  const challenge = String(request.data?.challenge || '').trim();
  const signature = String(request.data?.signature || '').trim();

  if (!deviceId || !publicKeySpki || !challenge || !signature) {
    throw new HttpsError('invalid-argument', 'Device identity proof is required.');
  }

  const chDoc = await db().collection('device_challenges').doc(caller.uid).get();
  if (!chDoc.exists || chDoc.data().nonce !== challenge || Date.now() > Number(chDoc.data().expiresAtMs || 0)) {
    throw new HttpsError('permission-denied', 'Invalid or expired device challenge.');
  }
  if (!verifyDeviceEcdsaSignature(publicKeySpki, challenge, signature)) {
    throw new HttpsError('permission-denied', 'Hardware device signature verification failed.');
  }

  const userRef = db().collection('users').doc(caller.uid);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const data = snap.exists ? snap.data() : {};
    if (data.boundDeviceId && data.boundDeviceId !== deviceId) {
      throw new HttpsError('permission-denied', 'This Pro subscription is already linked to another mobile phone.');
    }
    tx.set(userRef, {
      boundDeviceId: deviceId,
      boundDeviceModel: deviceModel,
      boundDevicePublicKey: publicKeySpki,
      deviceRegisteredAt: FieldValue.serverTimestamp(),
      lastDeviceVerificationAt: FieldValue.serverTimestamp()
    }, { merge: true });
  });

  await db().collection('device_challenges').doc(caller.uid).delete().catch(() => {});
  return { ok: true, boundDeviceId: deviceId, boundDeviceModel: deviceModel };
});

// 6. Student: Atomic Pro Activation Code Redemption
export const redeemActivationCode = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = requireAuth(request);
  const normalized = normalizePromoCode(request.data?.code);
  const deviceId = String(request.data?.deviceId || '').trim();
  const deviceModel = String(request.data?.deviceModel || 'Android').trim().slice(0, 80);
  const publicKeySpki = String(request.data?.publicKeySpki || '').trim();
  const challenge = String(request.data?.challenge || '').trim();
  const signature = String(request.data?.signature || '').trim();

  if (!normalized || !/^EGD-[A-Z2-9]{4}-[A-Z2-9]{4}-PRO$/.test(normalized)) {
    throw new HttpsError('invalid-argument', 'Invalid activation code. Please check your code and try again.');
  }
  if (!deviceId || !publicKeySpki || !challenge || !signature) {
    throw new HttpsError('invalid-argument', 'Valid device authorization proof is required.');
  }

  const chDoc = await db().collection('device_challenges').doc(caller.uid).get();
  if (!chDoc.exists || chDoc.data().nonce !== challenge || Date.now() > Number(chDoc.data().expiresAtMs || 0)) {
    throw new HttpsError('permission-denied', 'Device challenge expired. Please try again.');
  }
  if (!verifyDeviceEcdsaSignature(publicKeySpki, challenge, signature)) {
    throw new HttpsError('permission-denied', 'Device cryptographic verification failed.');
  }

  const codeHash = sha256Hex(normalized);
  const codeRef = db().collection('promo_codes').doc(codeHash);
  const userRef = db().collection('users').doc(caller.uid);

  const result = await db().runTransaction(async (tx) => {
    const [codeSnap, userSnap] = await Promise.all([tx.get(codeRef), tx.get(userRef)]);
    if (!codeSnap.exists) {
      throw new HttpsError('not-found', 'Invalid activation code. Please check your code and try again.');
    }
    const codeData = codeSnap.data();
    if (codeData.createdBy !== ADMIN_FIREBASE_UID) {
      throw new HttpsError('permission-denied', 'Invalid activation code. Please check your code and try again.');
    }
    if (codeData.assignedToUid !== caller.uid) {
      throw new HttpsError('permission-denied', 'This activation code is assigned to a different student account.');
    }
    if (codeData.isUsed) {
      throw new HttpsError('already-exists', 'This activation code has already been used.');
    }
    if (codeData.isRevoked) {
      throw new HttpsError('permission-denied', 'Invalid activation code. Please check your code and try again.');
    }
    const durationDays = Number(codeData.durationDays || 0);
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 730) {
      throw new HttpsError('failed-precondition', 'Invalid activation duration.');
    }

    const userData = userSnap.exists ? userSnap.data() : {};
    if (userData.boundDeviceId && userData.boundDeviceId !== deviceId) {
      throw new HttpsError('permission-denied', 'This Pro subscription is already linked to another mobile phone.');
    }

    const nowMs = Date.now();
    const curExpMs = userData.proExpiry?.toMillis ? userData.proExpiry.toMillis() : 0;
    const baseMs = Math.max(curExpMs, nowMs);
    const newExpiryMs = baseMs + durationDays * 24 * 60 * 60 * 1000;

    tx.update(codeRef, {
      isUsed: true,
      usedByUid: caller.uid,
      usedOnDeviceId: deviceId,
      usedAt: FieldValue.serverTimestamp()
    });

    tx.set(userRef, {
      isPro: true,
      isPremium: false,
      proExpiry: Timestamp.fromMillis(newExpiryMs),
      boundDeviceId: deviceId,
      boundDeviceModel: deviceModel,
      boundDevicePublicKey: publicKeySpki,
      activatedCode: codeData.codePreview || 'EGD-****-PRO',
      deviceRegisteredAt: userData.deviceRegisteredAt || FieldValue.serverTimestamp(),
      lastDeviceVerificationAt: FieldValue.serverTimestamp()
    }, { merge: true });

    return { newExpiryIso: new Date(newExpiryMs).toISOString(), durationDays };
  });

  await db().collection('device_challenges').doc(caller.uid).delete().catch(() => {});
  await writeAuditLog('REDEEM_PROMO_CODE', caller.uid, caller.uid, 'OK', { deviceModel, durationDays: result.durationDays });

  return {
    ok: true,
    isPro: true,
    proExpiry: result.newExpiryIso,
    message: 'Congratulations! EGD Pro is activated for 6 months. All Chapters, GTU Papers and PYQ Interactive Sheet Solutions are now unlocked.'
  };
});

// 7. Verify Pro Device Access & Authorize Interactive Sheet Payload ONLY
export const verifyProDeviceAccess = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = requireAuth(request);
  const deviceId = String(request.data?.deviceId || '').trim();
  const snap = await db().collection('users').doc(caller.uid).get();
  const data = snap.exists ? snap.data() : {};

  if (caller.uid === ADMIN_FIREBASE_UID) {
    return { ok: true, allowed: true, role: 'developer', isPro: true };
  }
  const expMs = data.proExpiry?.toMillis ? data.proExpiry.toMillis() : 0;
  const active = Boolean(data.isPro) && expMs > Date.now();
  if (!active) {
    return { ok: true, allowed: false, code: expMs > 0 ? 'PRO_EXPIRED' : 'NOT_PRO', isPro: false };
  }
  if (!deviceId || (data.boundDeviceId && data.boundDeviceId !== deviceId)) {
    return { ok: true, allowed: false, code: 'WRONG_DEVICE', error: 'This Pro subscription is already linked to another mobile phone.' };
  }
  return { ok: true, allowed: true, isPro: true, proExpiry: new Date(expMs).toISOString() };
});

export const verifyProDeviceChallenge = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = requireAuth(request);
  const challenge = String(request.data?.challenge || '').trim();
  const signature = String(request.data?.signature || '').trim();
  const snap = await db().collection('users').doc(caller.uid).get();
  const data = snap.exists ? snap.data() : {};
  const chDoc = await db().collection('device_challenges').doc(caller.uid).get();

  if (!chDoc.exists || chDoc.data().nonce !== challenge || Date.now() > Number(chDoc.data().expiresAtMs || 0)) {
    throw new HttpsError('permission-denied', 'Invalid or expired device challenge.');
  }
  const verified = verifyDeviceEcdsaSignature(data.boundDevicePublicKey, challenge, signature);
  if (!verified) {
    throw new HttpsError('permission-denied', 'This Pro subscription is already linked to another mobile phone.');
  }
  await db().collection('users').doc(caller.uid).set({ lastDeviceVerificationAt: FieldValue.serverTimestamp() }, { merge: true });
  await db().collection('device_challenges').doc(caller.uid).delete().catch(() => {});
  return { ok: true, verified: true };
});

export const authorizeInteractiveSheet = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = requireAuth(request);
  const sourceType = String(request.data?.sourceType || '').trim().toUpperCase();
  const questionId = String(request.data?.questionId || '').trim();
  const deviceId = String(request.data?.deviceId || '').trim();
  const platform = String(request.data?.platform || 'android').trim().toLowerCase();

  if (platform === 'web') {
    throw new HttpsError(
      'permission-denied',
      '🔒 Pro Content is Protected! Please download our official Android Application and log in to your account to access Pro version content.'
    );
  }
  if (!ALLOWED_INTERACTIVE_SOURCES.has(sourceType) || !questionId) {
    throw new HttpsError('invalid-argument', 'Valid sourceType (CHAPTER, GTU_PAPER, PYQ, AI_ASSISTANT) and questionId are required.');
  }

  if (caller.uid !== ADMIN_FIREBASE_UID) {
    const snap = await db().collection('users').doc(caller.uid).get();
    const u = snap.exists ? snap.data() : {};
    const expMs = u.proExpiry?.toMillis ? u.proExpiry.toMillis() : 0;
    if (!u.isPro || expMs <= Date.now()) {
      throw new HttpsError('permission-denied', 'EGD Pro (₹20 / 6 Months) is required to open Interactive Sheet Step-by-Step Solutions.');
    }
    if (!deviceId || !u.boundDeviceId || u.boundDeviceId !== deviceId) {
      throw new HttpsError('permission-denied', 'This Pro subscription is already linked to another mobile phone.');
    }
  }

  const payloadSnap = await db().collection('pro_payloads').doc(questionId).get();
  return {
    ok: true,
    authorized: true,
    sourceType,
    questionId,
    payload: payloadSnap.exists ? payloadSnap.data() : null,
    authorizedAt: new Date().toISOString()
  };
});

// 8. Admin: Reset Device Lock
export const resetStudentDevice = onCall({ region: 'asia-south1' }, async (request) => {
  const admin = requireAdmin(request);
  const targetUid = String(request.data?.uid || '').trim();
  if (!targetUid || request.data?.confirmed !== true) {
    throw new HttpsError('invalid-argument', 'Target UID and explicit confirmation are required.');
  }
  await db().collection('users').doc(targetUid).set({
    boundDeviceId: '',
    boundDeviceModel: '',
    boundDevicePublicKey: null
  }, { merge: true });
  await writeAuditLog('RESET_STUDENT_DEVICE', admin.uid, targetUid, 'OK');
  return { ok: true, uid: targetUid };
});

// 9. Admin: Revoke Student Pro (Free content remains intact)
export const revokeStudentPro = onCall({ region: 'asia-south1' }, async (request) => {
  const admin = requireAdmin(request);
  const targetUid = String(request.data?.uid || '').trim();
  if (!targetUid || request.data?.confirmed !== true) {
    throw new HttpsError('invalid-argument', 'Target UID and explicit confirmation are required.');
  }
  await db().collection('users').doc(targetUid).set({
    isPro: false,
    isPremium: false,
    proExpiry: null,
    boundDeviceId: '',
    boundDeviceModel: '',
    boundDevicePublicKey: null,
    activatedCode: ''
  }, { merge: true });
  await writeAuditLog('REVOKE_STUDENT_PRO', admin.uid, targetUid, 'OK');
  return { ok: true, uid: targetUid };
});

// 10. Admin: Legacy Pro Scan & Batched Reset Migration (requires typed "RESET")
export const scanLegacyProUsers = onCall({ region: 'asia-south1' }, async (request) => {
  requireAdmin(request);
  const cutoffIso = String(request.data?.cutoffIso || '');
  const cutoffMs = cutoffIso ? Date.parse(cutoffIso) : Number.MAX_SAFE_INTEGER;
  const [proSnap, premSnap] = await Promise.all([
    db().collection('users').where('isPro', '==', true).get(),
    db().collection('users').where('isPremium', '==', true).get()
  ]);

  const unique = new Map();
  let legacyProCount = 0;
  let legacyPremiumCount = 0;
  for (const d of proSnap.docs) {
    const data = d.data();
    const regMs = data.deviceRegisteredAt?.toMillis ? data.deviceRegisteredAt.toMillis() : 0;
    if (data.activatedCode && regMs > cutoffMs) continue;
    legacyProCount++;
    unique.set(d.id, true);
  }
  for (const d of premSnap.docs) {
    legacyPremiumCount++;
    unique.set(d.id, true);
  }

  return {
    ok: true,
    totalUniqueUsers: unique.size,
    legacyIsProCount: legacyProCount,
    legacyIsPremiumCount: legacyPremiumCount
  };
});

export const resetLegacyProUsers = onCall({ region: 'asia-south1' }, async (request) => {
  const admin = requireAdmin(request);
  if (String(request.data?.confirmText || '').trim() !== 'RESET') {
    throw new HttpsError('failed-precondition', 'You must manually type RESET to execute legacy Pro migration.');
  }
  const cutoffIso = String(request.data?.cutoffIso || '');
  const cutoffMs = cutoffIso ? Date.parse(cutoffIso) : Number.MAX_SAFE_INTEGER;
  const migrationId = `mig_${Date.now()}`;
  const migRef = db().collection('admin_migrations').doc(migrationId);

  await migRef.set({
    migrationId,
    adminUid: admin.uid,
    version: '4.4.0',
    startedAt: FieldValue.serverTimestamp(),
    status: 'RUNNING',
    scannedCount: 0,
    updatedCount: 0,
    failedCount: 0
  });

  const [proSnap, premSnap] = await Promise.all([
    db().collection('users').where('isPro', '==', true).get(),
    db().collection('users').where('isPremium', '==', true).get()
  ]);
  const targets = new Map();
  for (const d of [...proSnap.docs, ...premSnap.docs]) {
    const data = d.data();
    const regMs = data.deviceRegisteredAt?.toMillis ? data.deviceRegisteredAt.toMillis() : 0;
    if (data.activatedCode && regMs > cutoffMs) continue;
    targets.set(d.id, d.ref);
  }

  const refs = Array.from(targets.values());
  let updatedCount = 0;
  const BATCH_LIMIT = 450;
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const slice = refs.slice(i, i + BATCH_LIMIT);
    const batch = db().batch();
    for (const ref of slice) {
      batch.set(ref, {
        isPro: false,
        isPremium: false,
        proExpiry: null,
        boundDeviceId: '',
        boundDeviceModel: '',
        boundDevicePublicKey: null,
        activatedCode: '',
        legacyResetAt: FieldValue.serverTimestamp()
      }, { merge: true });
    }
    await batch.commit();
    updatedCount += slice.length;
  }

  await migRef.set({
    completedAt: FieldValue.serverTimestamp(),
    status: 'COMPLETED',
    scannedCount: refs.length,
    updatedCount,
    failedCount: 0
  }, { merge: true });
  await writeAuditLog('LEGACY_PRO_RESET_MIGRATION', admin.uid, 'BATCH', 'OK', { migrationId, updatedCount });

  return { ok: true, migrationId, scannedCount: refs.length, updatedCount, failedCount: 0 };
});
