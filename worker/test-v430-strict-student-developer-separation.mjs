import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker, {
  resolveCorsHeaders,
  STUDENT_APP_DEVELOPER_BLOCKED_MSG,
  DEVELOPER_APP_STUDENT_BLOCKED_MSG
} from './src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const PROJECT_ID = 'gen-lang-client-0312185195';
const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
const DEV_EMAIL = 'shivangmanvar2009@gmail.com';
const STU_UID = 'student_uid_egd_001';
const STU_EMAIL = 'student1@example.com';

async function setupSignedJwtHelper() {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256'
    },
    true,
    ['sign', 'verify']
  );
  const pubJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  pubJwk.kid = 'test-egd-kid-1';
  pubJwk.alg = 'RS256';
  pubJwk.use = 'sig';

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url || '');
    if (u.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify({ keys: [pubJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return origFetch(url, init);
  };

  async function signJwt(claims) {
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-egd-kid-1' })).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(
      JSON.stringify({
        aud: PROJECT_ID,
        iss: `https://securetoken.google.com/${PROJECT_ID}`,
        iat: now - 10,
        exp: now + 3600,
        ...claims
      })
    ).toString('base64url');
    const data = new TextEncoder().encode(`${header}.${payload}`);
    const sigBuf = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, data);
    const sig = Buffer.from(sigBuf).toString('base64url');
    return `${header}.${payload}.${sig}`;
  }

  return { signJwt, restoreFetch: () => { globalThis.fetch = origFetch; } };
}

const baseEnv = {
  ADMIN_UIDS: DEV_UID,
  ADMIN_EMAILS: DEV_EMAIL,
  FIREBASE_PROJECT_ID: PROJECT_ID
};

async function runTests() {
  const { signJwt, restoreFetch } = await setupSignedJwtHelper();
  try {
    const devToken = await signJwt({ sub: DEV_UID, email: DEV_EMAIL, email_verified: true });
    const stuToken = await signJwt({ sub: STU_UID, email: STU_EMAIL, email_verified: true });

    // TEST A: Student App blocks Developer login on /api/auth/verify-role
    {
      const req = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/auth/verify-role?appChannel=student', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${devToken}`,
          'X-EGD-App-Channel': 'student'
        }
      });
      const res = await worker.fetch(req, baseEnv);
      assert.equal(res.status, 403, 'Developer MUST receive HTTP 403 on student app verify-role');
      const data = await res.json();
      assert.equal(data.ok, false);
      assert.equal(data.allowed, false);
      assert.equal(data.code, 'DEVELOPER_BLOCKED_IN_STUDENT_APP');
      assert.equal(data.error, STUDENT_APP_DEVELOPER_BLOCKED_MSG);
      console.log('✅ Test A1: Worker blocks Developer on Student App verify-role (HTTP 403 + exact message)');
    }

    // TEST B1: Student App allows verified Student on /api/auth/verify-role
    {
      const req = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/auth/verify-role?appChannel=student', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${stuToken}`,
          'X-EGD-App-Channel': 'student'
        }
      });
      const res = await worker.fetch(req, baseEnv);
      assert.equal(res.status, 200, 'Student MUST be allowed on student app verify-role');
      const data = await res.json();
      assert.equal(data.ok, true);
      assert.equal(data.allowed, true);
      assert.equal(data.role, 'student');
      assert.equal(data.isDeveloper, false);
      console.log('✅ Test B1: Worker allows Student on Student App verify-role (HTTP 200)');
    }

    // TEST B2: Worker rejects /api/admin/* calls from Student App channel even with Developer token
    {
      const req = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/admin/notifications', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${devToken}`,
          'X-EGD-App-Channel': 'student'
        }
      });
      const res = await worker.fetch(req, baseEnv);
      assert.equal(res.status, 403, 'Student app channel MUST be rejected on /api/admin/*');
      const data = await res.json();
      assert.equal(data.code, 'APP_ROLE_MISMATCH');
      console.log('✅ Test B2: Worker blocks /api/admin/* when X-EGD-App-Channel: student (HTTP 403)');
    }

    // TEST C: Developer App allows verified Developer on /api/auth/verify-role
    {
      const req = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/auth/verify-role?appChannel=developer', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${devToken}`,
          'X-EGD-App-Channel': 'developer'
        }
      });
      const res = await worker.fetch(req, baseEnv);
      assert.equal(res.status, 200, 'Developer MUST be allowed on developer app verify-role');
      const data = await res.json();
      assert.equal(data.ok, true);
      assert.equal(data.allowed, true);
      assert.equal(data.role, 'developer');
      assert.equal(data.isDeveloper, true);
      console.log('✅ Test C1: Worker allows Developer on Developer App verify-role (HTTP 200)');
    }

    // TEST D: Developer App blocks Student login on /api/auth/verify-role
    {
      const req = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/auth/verify-role?appChannel=developer', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${stuToken}`,
          'X-EGD-App-Channel': 'developer'
        }
      });
      const res = await worker.fetch(req, baseEnv);
      assert.equal(res.status, 403, 'Student MUST receive HTTP 403 on developer app verify-role');
      const data = await res.json();
      assert.equal(data.ok, false);
      assert.equal(data.allowed, false);
      assert.equal(data.code, 'STUDENT_BLOCKED_IN_DEVELOPER_APP');
      assert.equal(data.error, DEVELOPER_APP_STUDENT_BLOCKED_MSG);
      console.log('✅ Test D1: Worker blocks Student on Developer App verify-role (HTTP 403 + exact message)');
    }

    // TEST E: Static separation verification (Package IDs, App Names, UI modules, Security hygiene)
    {
      const stuGradle = fs.readFileSync(path.join(repoRoot, 'android/app/build.gradle'), 'utf8');
      const devGradle = fs.readFileSync(path.join(repoRoot, 'android-developer/app/build.gradle'), 'utf8');
      assert.match(stuGradle, /applicationId\s+"com\.egd\.app"/);
      assert.match(devGradle, /applicationId\s+"com\.egd360\.app"/);

      const stuStrings = fs.readFileSync(path.join(repoRoot, 'android/app/src/main/res/values/strings.xml'), 'utf8');
      const devStrings = fs.readFileSync(path.join(repoRoot, 'android-developer/app/src/main/res/values/strings.xml'), 'utf8');
      assert.ok(stuStrings.includes('<string name="app_name">EGD Drafting Studio</string>'));
      assert.ok(devStrings.includes('<string name="app_name">EGD Drafting Studio Developer</string>'));

      const stuHtml = fs.readFileSync(path.join(repoRoot, 'android/app/src/main/assets/index.html'), 'utf8');
      const devHtml = fs.readFileSync(path.join(repoRoot, 'android-developer/app/src/main/assets/index.html'), 'utf8');

      // Student App must have student channel gate and MUST NOT load developer admin scripts
      assert.ok(stuHtml.includes("window.EGD_APP_CHANNEL = 'student'"));
      assert.ok(stuHtml.includes('src="egd_app_role_gate_v430.js"'));
      assert.ok(!stuHtml.includes('src="egd_production_v417.js"'), 'Student App must not load egd_production_v417.js');
      assert.ok(!stuHtml.includes('src="egd_plus_folder_controller_v422.js"'), 'Student App must not load egd_plus_folder_controller_v422.js');
      assert.ok(!stuHtml.includes('src="egd_upi_payment_v413.js"'), 'Student App must not load egd_upi_payment_v413.js');
      assert.ok(stuHtml.includes('src="egd_android_questions_folder_v422.js"'), 'Student App keeps QUESTIONS folder module');
      assert.ok(stuHtml.includes('src="egd_notifications_v416.js"'), 'Student App keeps Student Notifications Inbox');

      // Developer App must have developer channel gate and load ALL developer admin modules
      assert.ok(devHtml.includes("window.EGD_APP_CHANNEL = 'developer'"));
      assert.ok(devHtml.includes('src="egd_app_role_gate_v430.js"'));
      assert.ok(devHtml.includes('src="egd_production_v417.js"'));
      assert.ok(devHtml.includes('src="egd_plus_folder_controller_v422.js"'));
      assert.ok(devHtml.includes('src="egd_upi_payment_v413.js"'));
      assert.ok(devHtml.includes('src="egd_notifications_v416.js"'));

      // Neither app bundles any service-account private key
      const roleGateJs = fs.readFileSync(path.join(repoRoot, 'android/app/src/main/assets/egd_app_role_gate_v430.js'), 'utf8');
      assert.ok(!roleGateJs.includes('BEGIN PRIVATE KEY'));
      assert.ok(roleGateJs.includes(STUDENT_APP_DEVELOPER_BLOCKED_MSG));
      assert.ok(roleGateJs.includes(DEVELOPER_APP_STUDENT_BLOCKED_MSG));

      console.log('✅ Test E: Package IDs, App Names, Student/Developer module isolation, and secret hygiene verified');
    }

    // TEST F: CORS header & legacy website verify-role compatibility
    {
      const corsReq = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/auth/verify-role', {
        method: 'OPTIONS',
        headers: { Origin: 'https://egd360drawing.web.app' }
      });
      const cors = resolveCorsHeaders(corsReq, baseEnv);
      const hdrs = cors.headers || cors;
      assert.ok(String(hdrs['Access-Control-Allow-Headers'] || '').includes('X-EGD-App-Channel'));

      const webReq = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/auth/verify-role', {
        method: 'GET',
        headers: { Authorization: `Bearer ${devToken}` }
      });
      const webRes = await worker.fetch(webReq, baseEnv);
      assert.equal(webRes.status, 200);
      const webData = await webRes.json();
      assert.equal(webData.isDeveloper, true);
      console.log('✅ Test F: CORS X-EGD-App-Channel header & Website verify-role compatibility verified');
    }

    console.log('\n🎉 ALL STRICT STUDENT/DEVELOPER SEPARATION TESTS PASSED (6/6 SUITES)!');
  } finally {
    restoreFetch();
  }
}

runTests().catch((err) => {
  console.error('❌ Separation test failed:', err);
  process.exit(1);
});
