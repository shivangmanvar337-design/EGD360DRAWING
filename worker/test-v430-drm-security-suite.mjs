import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import {
  DRM_INTEGRITY_DENIED_MSG,
  DRM_DEVICE_LIMIT_MSG,
  DRM_DEVICE_REVOKED_MSG,
  DRM_SUBSCRIPTION_EXPIRED_MSG,
  DRM_CLOCK_TAMPER_MSG,
  verifyDrmSignature,
  maskEmailForWatermark,
  handleDrmDeviceRegister,
  handleDrmIssueLicense,
  handleAdminRevokeDrmDevice,
  handleAdminListDrmSecurityEvents,
  __resetDrmMemoryStoreForTests
} from './src/drm-service.js';

const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
const STUDENT_UID = 'stu_drm_test_001';

const baseEnv = {
  DRM_USE_MEMORY_STORE: 'true',
  DRM_LICENSE_SIGNING_SECRET: 'test-only-ephemeral-signing-key-v430',
  DRM_MAX_DEVICES_PER_USER: '1',
  ADMIN_UIDS: DEV_UID
};

const studentUser = {
  uid: STUDENT_UID,
  email: 'student.patel@gtu.ac.in',
  name: 'Rohan Patel'
};

const devUser = {
  uid: DEV_UID,
  email: 'shivangmanvar2009@gmail.com',
  name: 'Shivang Manvar'
};

const hdrs = { 'Content-Type': 'application/json' };

function makeReq(payload) {
  return new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/drm/test', {
    method: 'POST',
    headers: hdrs,
    body: JSON.stringify(payload)
  });
}

async function runTests() {
  let passed = 0;

  // 1. Watermark email masking
  {
    const masked = maskEmailForWatermark('student.patel@gtu.ac.in');
    assert.equal(masked, 'st***@gtu.ac.in');
    passed++;
    console.log('PASS [1]: Watermark email masking');
  }

  // 2. Register primary student device (hardware-backed public key + installationId)
  __resetDrmMemoryStoreForTests();
  {
    const res = await handleDrmDeviceRegister(makeReq({
      installationId: 'inst-device-001',
      publicKeySpki: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE_TEST_PUBKEY_001',
      packageName: 'com.egd.app',
      deviceModel: 'Pixel 8',
      integritySignals: { isRooted: false, isEmulator: false, isDebuggable: false, isFridaDetected: false, isTestKeys: false }
    }), studentUser, baseEnv, hdrs);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.device.installationId, 'inst-device-001');
    assert.equal(body.device.status, 'ACTIVE');
    passed++;
    console.log('PASS [2]: Primary student device registration');
  }

  // 3. Reject 2nd unregistered device when DRM_MAX_DEVICES_PER_USER = 1
  {
    const res = await handleDrmDeviceRegister(makeReq({
      installationId: 'inst-device-002',
      publicKeySpki: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE_TEST_PUBKEY_002',
      packageName: 'com.egd.app',
      deviceModel: 'Galaxy S24',
      integritySignals: { isRooted: false, isEmulator: false, isDebuggable: false }
    }), studentUser, baseEnv, hdrs);
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'DEVICE_LIMIT_REACHED');
    assert.equal(body.error, DRM_DEVICE_LIMIT_MSG);
    passed++;
    console.log('PASS [3]: Second unauthorized device blocked (DEVICE_LIMIT_REACHED)');
  }

  // 4. Issue signed HMAC-SHA256 DRM license for registered device + verify cryptographic signature
  {
    const res = await handleDrmIssueLicense(makeReq({
      installationId: 'inst-device-001',
      packageName: 'com.egd.app',
      contentId: 'gtu-paper-winter-2025',
      contentType: 'PDF',
      category: 'THEORY',
      clientNowMs: Date.now(),
      integritySignals: { isRooted: false, isEmulator: false, isDebuggable: false }
    }), studentUser, baseEnv, hdrs);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.ok(body.license?.signature);
    assert.equal(body.license.uid, STUDENT_UID);
    assert.equal(body.license.installationId, 'inst-device-001');
    assert.equal(body.watermark.maskedEmail, 'st***@gtu.ac.in');
    assert.equal(body.watermark.brand, 'EGD Drafting Studio');
    assert.ok(body.shortLivedAccessToken);

    const { signature, ...unsignedLicense } = body.license;
    const sigValid = await verifyDrmSignature(unsignedLicense, signature, baseEnv);
    assert.equal(sigValid, true);

    const tampered = { ...unsignedLicense, uid: 'attacker_uid' };
    const tamperedValid = await verifyDrmSignature(tampered, signature, baseEnv);
    assert.equal(tamperedValid, false);
    passed++;
    console.log('PASS [4]: Signed HMAC-SHA256 license issuance, watermark & tamper verification');
  }

  // 5. Clock tampering detection (client clock shifted backward/forward beyond tolerance)
  {
    const skewedTimeMs = Date.now() - 45 * 60 * 1000; // 45 minutes behind server clock
    const res = await handleDrmIssueLicense(makeReq({
      installationId: 'inst-device-001',
      packageName: 'com.egd.app',
      contentId: 'gtu-paper-winter-2025',
      contentType: 'PDF',
      category: 'THEORY',
      clientNowMs: skewedTimeMs,
      integritySignals: { isRooted: false, isEmulator: false }
    }), studentUser, baseEnv, hdrs);
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.code, 'CLOCK_TAMPER_DETECTED');
    assert.equal(body.error, DRM_CLOCK_TAMPER_MSG);
    passed++;
    console.log('PASS [5]: Clock tampering detection');
  }

  // 6. Rooted / emulator / Frida device integrity failure blocked server-side
  {
    const res = await handleDrmIssueLicense(makeReq({
      installationId: 'inst-device-001',
      packageName: 'com.egd.app',
      contentId: 'gtu-paper-winter-2025',
      contentType: 'PDF',
      category: 'THEORY',
      clientNowMs: Date.now(),
      integritySignals: { isRooted: true, isEmulator: false, isDebuggable: false }
    }), studentUser, baseEnv, hdrs);
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.ok(body.code);
    assert.equal(body.error, DRM_INTEGRITY_DENIED_MSG);
    passed++;
    console.log('PASS [6]: Rooted/compromised device integrity failure denied server-side');
  }

  // 7. Admin revokes student device -> subsequent license request denied with DEVICE_REVOKED
  {
    const revRes = await handleAdminRevokeDrmDevice(makeReq({
      uid: STUDENT_UID,
      installationId: 'inst-device-001'
    }), devUser, baseEnv, hdrs);
    assert.equal(revRes.status, 200);
    const revBody = await revRes.json();
    assert.equal(revBody.device.status, 'REVOKED');

    const licRes = await handleDrmIssueLicense(makeReq({
      installationId: 'inst-device-001',
      packageName: 'com.egd.app',
      contentId: 'gtu-paper-winter-2025',
      contentType: 'PDF',
      category: 'THEORY',
      clientNowMs: Date.now(),
      integritySignals: { isRooted: false, isEmulator: false }
    }), studentUser, baseEnv, hdrs);
    assert.equal(licRes.status, 403);
    const licBody = await licRes.json();
    assert.equal(licBody.code, 'DEVICE_REVOKED');
    assert.equal(licBody.error, DRM_DEVICE_REVOKED_MSG);
    passed++;
    console.log('PASS [7]: Admin device revocation immediately blocks license issuance');
  }

  // 8. Student cannot read security audit logs (HTTP 403)
  {
    const res = await handleAdminListDrmSecurityEvents(studentUser, baseEnv, hdrs);
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.code, 'ADMIN_FORBIDDEN');
    passed++;
    console.log('PASS [8]: Student blocked from Developer-only DRM security audit logs');
  }

  // 9. Authorized Developer reads security audit logs + verify zero secret/password leakage
  {
    const res = await handleAdminListDrmSecurityEvents(devUser, baseEnv, hdrs);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.events) && body.events.length >= 4);
    const serialized = JSON.stringify(body.events);
    assert.ok(!serialized.includes(baseEnv.DRM_LICENSE_SIGNING_SECRET), 'Audit log must never leak signing secret');
    assert.ok(!serialized.includes('MFkwEwYHKoZIzj0'), 'Audit log must never leak key material');
    passed++;
    console.log(`PASS [9]: Developer audit logs accessible (${body.events.length} events) with zero secret leakage`);
  }

  // 10. Subscription expiry enforcement for premium/PYQ content
  {
    __resetDrmMemoryStoreForTests();
    await handleDrmDeviceRegister(makeReq({
      installationId: 'inst-sub-001',
      publicKeySpki: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE_TEST_PUBKEY_SUB',
      packageName: 'com.egd.app',
      integritySignals: { isRooted: false, isEmulator: false }
    }), studentUser, baseEnv, hdrs);

    const expiredEnv = {
      ...baseEnv,
      DRM_TEST_SUBSCRIPTION_EXPIRES_MS: String(Date.now() - 60000)
    };
    const res = await handleDrmIssueLicense(makeReq({
      installationId: 'inst-sub-001',
      packageName: 'com.egd.app',
      contentId: 'pyq-winter-2025-sol',
      contentType: 'PYQ',
      category: 'PYQ',
      clientNowMs: Date.now(),
      integritySignals: { isRooted: false, isEmulator: false }
    }), studentUser, expiredEnv, hdrs);
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'SUBSCRIPTION_EXPIRED');
    passed++;
    console.log('PASS [10]: Expired premium subscription denied for protected PYQ content');
  }

  console.log(`\nALL ${passed}/10 DRM SECURITY SUITE TESTS PASSED`);
}

runTests().catch((err) => {
  console.error('DRM SECURITY TEST FAILED:', err);
  process.exit(1);
});
