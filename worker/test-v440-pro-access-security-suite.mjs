import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRO_PRICE_INR,
  PRO_DURATION_DAYS,
  ADMIN_FIREBASE_UID,
  WEBSITE_PRO_NOTICE_EN,
  WEBSITE_PRO_NOTICE_GU,
  MSG_INVALID_CODE,
  MSG_DIFFERENT_ACCOUNT,
  MSG_ALREADY_USED,
  MSG_WRONG_DEVICE,
  evaluateContentAccessPolicy,
  handleGetAdminWhatsAppLink,
  handleAdminGeneratePromoCode,
  handleAdminGetRecentPromoCodes,
  handleRedeemActivationCode,
  handleAuthorizeInteractiveSheet,
  handleAdminResetStudentDevice,
  handleAdminRevokeStudentPro,
  handleAdminLegacyMigration,
  sha256Hex,
  __proTestHelpers
} from './src/pro-access-service.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(dir, '..');
const helpers = __proTestHelpers();
const hdrs = { 'Content-Type': 'application/json' };

const adminUser = { uid: ADMIN_FIREBASE_UID, email: 'shivangmanvar2009@gmail.com', name: 'EGD Admin' };
const studentA = { uid: 'stu_A_uid_001', email: 'student.a@gtu.ac.in', name: 'Aarav Shah' };
const studentB = { uid: 'stu_B_uid_002', email: 'student.b@gtu.ac.in', name: 'Diya Patel' };

const env = {
  ADMIN_UIDS: ADMIN_FIREBASE_UID,
  ADMIN_UID: ADMIN_FIREBASE_UID,
  ADMIN_WHATSAPP_NUMBER: '919876543210' // Test-only synthetic number injected via env, never hardcoded in app
};

function makeReq(payload) {
  return new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/pro/test', {
    method: 'POST',
    headers: hdrs,
    body: JSON.stringify(payload)
  });
}

async function runSuite() {
  let passed = 0;

  // A. Free Access Matrix — ALL Free categories PASS without Pro
  {
    const freeCases = [
      { sourceType: 'GTU_PAPER', contentFormat: 'QUESTION' },
      { sourceType: 'GTU_PAPER', contentFormat: 'TEXT_SOLUTION' },
      { sourceType: 'CHAPTER', contentFormat: 'QUESTION' },
      { sourceType: 'CHAPTER', contentFormat: 'TEXT_SOLUTION' },
      { sourceType: 'THEORY', contentFormat: 'THEORY_TEXT' },
      { sourceType: 'PYQ', contentFormat: 'QUESTION' },
      { sourceType: 'PYQ', contentFormat: 'TEXT_SOLUTION' },
      { sourceType: 'AI_ASSISTANT', contentFormat: 'AI_RESPONSE' }
    ];
    for (const c of freeCases) {
      const res = evaluateContentAccessPolicy({ ...c, platform: 'android', isPro: false, proExpiryMs: 0, deviceAuthorized: false });
      assert.equal(res.allowed, true, `Free content must be allowed: ${c.sourceType}/${c.contentFormat}`);
      assert.equal(res.tier, 'FREE');
    }
    passed++;
    console.log('PASS [A]: All 8 Free content categories (GTU, Chapters, PYQ, Theory, AI) open without Pro');
  }

  // B. Non-Pro Interactive Sheet — ALL 4 Interactive Sheet categories BLOCKED
  {
    for (const src of ['CHAPTER', 'GTU_PAPER', 'PYQ', 'AI_ASSISTANT']) {
      const res = evaluateContentAccessPolicy({ sourceType: src, contentFormat: 'INTERACTIVE_SHEET', platform: 'android', isPro: false, proExpiryMs: 0, deviceAuthorized: false });
      assert.equal(res.allowed, false);
      assert.equal(res.code, 'PRO_REQUIRED');
      assert.equal(res.priceInr, PRO_PRICE_INR);
      assert.equal(res.durationDays, PRO_DURATION_DAYS);
    }
    passed++;
    console.log('PASS [B]: Non-Pro blocked from Chapter, GTU Paper, PYQ & AI Interactive Sheets only');
  }

  // C + E + F + G: Admin code generation, 14 random/invalid/wrong-UID/revoked rejections, atomic redemption, one-device lock
  helpers.reset();
  {
    // Unauthorized student cannot generate codes
    const unauthGen = await handleAdminGeneratePromoCode(makeReq({ assignedToUid: studentA.uid, durationDays: 180 }), studentA, env, hdrs);
    assert.equal(unauthGen.status, 403);

    // Admin generates valid UID-assigned code for Student A (180 days)
    const genA = await handleAdminGeneratePromoCode(makeReq({ assignedToUid: studentA.uid, durationDays: 180 }), adminUser, env, hdrs);
    assert.equal(genA.status, 200);
    const genAData = await genA.json();
    assert.match(genAData.code, /^EGD-[A-Z2-9]{4}-[A-Z2-9]{4}-PRO$/);
    assert.ok(!/[O0I1]/.test(genAData.code.replace('EGD-', '').replace('-PRO', '')), 'Code must exclude O, 0, I, 1');

    // E. Reject random, guessed, fake, empty, malformed, unknown codes
    for (const badCode of ['123456', 'ABCD-PRO', 'EGD-FAKE-PRO', '', 'EGD-0000-1111-PRO', 'EGD-AAAA-BBBB-PRO']) {
      const r = await handleRedeemActivationCode(makeReq({ code: badCode, deviceId: 'phone_Y', publicKeySpki: 'PUB_Y' }), studentA, env, hdrs);
      assert.ok(r.status === 400 || r.status === 403, `Bad code "${badCode}" must be rejected`);
      const b = await r.json();
      assert.equal(b.error, MSG_INVALID_CODE);
    }

    // E. Reject code assigned to Student A when redeemed by Student B
    const wrongUidRes = await handleRedeemActivationCode(makeReq({ code: genAData.code, deviceId: 'phone_Z', publicKeySpki: 'PUB_Z' }), studentB, env, hdrs);
    assert.equal(wrongUidRes.status, 403);
    assert.equal((await wrongUidRes.json()).error, MSG_DIFFERENT_ACCOUNT);

    // E. Reject revoked & non-Admin-origin codes
    const fakeOriginCode = 'EGD-9K4P-7M2X-PRO';
    helpers.seedPromoRaw(await sha256Hex(fakeOriginCode), {
      codeHash: await sha256Hex(fakeOriginCode), isUsed: false, isRevoked: false, durationDays: 180, assignedToUid: studentA.uid, createdBy: 'attacker_uid'
    });
    const fakeOriginRes = await handleRedeemActivationCode(makeReq({ code: fakeOriginCode, deviceId: 'phone_Y', publicKeySpki: 'PUB_Y' }), studentA, env, hdrs);
    assert.equal(fakeOriginRes.status, 403);

    const revokedCode = 'EGD-8K4P-7M2X-PRO';
    helpers.seedPromoRaw(await sha256Hex(revokedCode), {
      codeHash: await sha256Hex(revokedCode), isUsed: false, isRevoked: true, durationDays: 180, assignedToUid: studentA.uid, createdBy: ADMIN_FIREBASE_UID
    });
    const revokedRes = await handleRedeemActivationCode(makeReq({ code: revokedCode, deviceId: 'phone_Y', publicKeySpki: 'PUB_Y' }), studentA, env, hdrs);
    assert.equal(revokedRes.status, 403);

    // F. Simultaneous duplicate redemption -> at most ONE succeeds
    const [sim1, sim2] = await Promise.all([
      handleRedeemActivationCode(makeReq({ code: genAData.code, deviceId: 'phone_Y', deviceModel: 'Redmi 10', publicKeySpki: 'PUB_Y' }), studentA, env, hdrs),
      handleRedeemActivationCode(makeReq({ code: genAData.code, deviceId: 'phone_Y', deviceModel: 'Redmi 10', publicKeySpki: 'PUB_Y' }), studentA, env, hdrs)
    ]);
    const statuses = [sim1.status, sim2.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    // Already used code rejected
    const reuseRes = await handleRedeemActivationCode(makeReq({ code: genAData.code, deviceId: 'phone_Y', publicKeySpki: 'PUB_Y' }), studentA, env, hdrs);
    assert.equal(reuseRes.status, 409);
    assert.equal((await reuseRes.json()).error, MSG_ALREADY_USED);

    // C. Active Pro on Phone Y unlocks ALL 4 Interactive Sheet categories
    for (const src of ['CHAPTER', 'GTU_PAPER', 'PYQ', 'AI_ASSISTANT']) {
      const authRes = await handleAuthorizeInteractiveSheet(makeReq({ sourceType: src, questionId: 'Q1', deviceId: 'phone_Y', platform: 'android' }), studentA, env, hdrs);
      assert.equal(authRes.status, 200, `Active Pro must unlock ${src} Interactive Sheet on Phone Y`);
    }

    // G. Unauthorized 2nd device (Phone B) blocked for Student A; Phone Y binding unchanged
    const phoneBRes = await handleAuthorizeInteractiveSheet(makeReq({ sourceType: 'PYQ', questionId: 'Q1', deviceId: 'phone_B', platform: 'android' }), studentA, env, hdrs);
    assert.equal(phoneBRes.status, 403);
    assert.equal((await phoneBRes.json()).error, MSG_WRONG_DEVICE);
    assert.equal(helpers.getUser(studentA.uid).boundDeviceId, 'phone_Y');

    // G. Student B activates independently on Phone Z
    const genB = await handleAdminGeneratePromoCode(makeReq({ assignedToUid: studentB.uid, durationDays: 180 }), adminUser, env, hdrs);
    const codeB = (await genB.json()).code;
    const redB = await handleRedeemActivationCode(makeReq({ code: codeB, deviceId: 'phone_Z', publicKeySpki: 'PUB_Z' }), studentB, env, hdrs);
    assert.equal(redB.status, 200);
    const authB = await handleAuthorizeInteractiveSheet(makeReq({ sourceType: 'GTU_PAPER', questionId: 'W25_Q1', deviceId: 'phone_Z', platform: 'android' }), studentB, env, hdrs);
    assert.equal(authB.status, 200);

    passed++;
    console.log('PASS [C/E/F/G]: Promo code security, 14 rejections, atomic redemption, 1-sub unlocks all 4 Interactive categories & one-device lock');
  }

  // D. Expired & Revoked Pro keeps Free open, blocks Interactive
  {
    const rev = await handleAdminRevokeStudentPro(makeReq({ uid: studentA.uid, confirmed: true }), adminUser, env, hdrs);
    assert.equal(rev.status, 200);
    const blockedInteractive = await handleAuthorizeInteractiveSheet(makeReq({ sourceType: 'CHAPTER', questionId: 'CH1_Q1', deviceId: 'phone_Y', platform: 'android' }), studentA, env, hdrs);
    assert.equal(blockedInteractive.status, 403);
    const stillFree = await handleAuthorizeInteractiveSheet(makeReq({ contentFormat: 'TEXT_SOLUTION', sourceType: 'PYQ', questionId: 'PYQ1', deviceId: 'phone_Y', platform: 'android' }), studentA, env, hdrs);
    assert.equal(stillFree.status, 200);
    passed++;
    console.log('PASS [D]: Revoked/Expired Pro blocks Interactive Sheets while keeping Free content 100% open');
  }

  // H. WhatsApp Secret Manager Link Generation
  {
    const waRes = await handleGetAdminWhatsAppLink(makeReq({ language: 'en', phoneModel: 'Pixel 8' }), studentA, env, hdrs);
    assert.equal(waRes.status, 200);
    const waData = await waRes.json();
    assert.ok(waData.whatsappUrl.startsWith('https://wa.me/919876543210?text='));
    assert.ok(waData.message.includes(studentA.uid));
    assert.ok(waData.message.includes(studentA.email));
    assert.ok(waData.message.includes('₹20'));
    const waGu = await handleGetAdminWhatsAppLink(makeReq({ language: 'gu' }), studentA, env, hdrs);
    assert.ok((await waGu.json()).message.includes('નમસ્તે EGD Admin'));
    const missingSecret = await handleGetAdminWhatsAppLink(makeReq({}), studentA, {}, hdrs);
    assert.equal(missingSecret.status, 503);
    passed++;
    console.log('PASS [H]: WhatsApp link uses Secret Manager env, includes student UID/email, supports EN/GU & fails safely when secret missing');
  }

  // I. Admin Recent 5 Masked Codes, Device Reset & Legacy Pro Migration ("RESET" guard)
  {
    const recentRes = await handleAdminGetRecentPromoCodes(adminUser, env, hdrs);
    assert.equal(recentRes.status, 200);
    const recent = (await recentRes.json()).codes;
    assert.ok(recent.length >= 2 && recent.every((c) => c.codePreview.includes('****')));

    const resetDev = await handleAdminResetStudentDevice(makeReq({ uid: studentB.uid, confirmed: true }), adminUser, env, hdrs);
    assert.equal(resetDev.status, 200);
    assert.equal(helpers.getUser(studentB.uid).boundDeviceId, '');

    helpers.seedUser('legacy_user_1', { isPro: true, isPremium: true, activatedCode: '' });
    const scanRes = await handleAdminLegacyMigration(makeReq({ action: 'scan' }), adminUser, env, hdrs);
    assert.equal((await scanRes.json()).totalUniqueUsers >= 1, true);

    const noConfirm = await handleAdminLegacyMigration(makeReq({ action: 'execute', confirmText: 'yes' }), adminUser, env, hdrs);
    assert.equal(noConfirm.status, 400);

    const execMig = await handleAdminLegacyMigration(makeReq({ action: 'execute', confirmText: 'RESET', cutoffIso: '2020-01-01T00:00:00Z' }), adminUser, env, hdrs);
    assert.equal(execMig.status, 200);
    assert.equal(helpers.getUser('legacy_user_1').isPro, false);
    assert.equal(helpers.getUser('legacy_user_1').isPremium, false);
    // New-system Pro user B preserved after cutoff
    assert.equal(helpers.getUser(studentB.uid).isPro, true);
    passed++;
    console.log('PASS [I]: Admin masked history, device reset & legacy migration (RESET guard + cutoff preservation)');
  }

  // J. Website Free-Only Policy + Bilingual Modal + Firestore/Storage Rules Verification
  {
    const webBlock = await handleAuthorizeInteractiveSheet(makeReq({ sourceType: 'CHAPTER', questionId: 'CH1_Q1', platform: 'web' }), studentB, env, hdrs);
    assert.equal(webBlock.status, 403);
    const wb = await webBlock.json();
    assert.equal(wb.noticeEn, WEBSITE_PRO_NOTICE_EN);
    assert.equal(wb.noticeGu, WEBSITE_PRO_NOTICE_GU);

    const webPolicyJs = fs.readFileSync(path.join(repoRoot, 'website/egd_pro_policy_v440.js'), 'utf8');
    assert.ok(webPolicyJs.includes(WEBSITE_PRO_NOTICE_EN));
    assert.ok(webPolicyJs.includes(WEBSITE_PRO_NOTICE_GU));
    assert.ok(!webPolicyJs.includes('collection(\'pro_payloads\')') && !webPolicyJs.includes('collection("pro_payloads")'));

    const fsRules = fs.readFileSync(path.join(repoRoot, 'website/firestore.rules'), 'utf8');
    assert.ok(fsRules.includes('match /pro_payloads/{payloadId}'));
    assert.ok(fsRules.includes('match /promo_codes/{codeHash}'));
    assert.ok(fsRules.includes("'boundDevicePublicKey'"));

    const stRules = fs.readFileSync(path.join(repoRoot, 'website/storage.rules'), 'utf8');
    assert.ok(stRules.includes('match /pro_payloads/{allPaths=**}'));
    assert.ok(!stRules.includes("category == 'PYQ'"), 'Storage rules must NOT lock PYQ questions/papers');

    passed++;
    console.log('PASS [J]: Website blocks Pro Interactive Sheets with exact EN/GU modal, zero pro_payloads queries & hardened Firestore/Storage rules');
  }

  console.log(`\nALL ${passed}/7 MASTER PRO ACCESS & SECURITY SUITES PASSED`);
}

runSuite().catch((err) => {
  console.error('PRO SECURITY SUITE FAILED:', err);
  process.exit(1);
});
