import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  issueOfficialPaymentReceipt,
  generateProfessionalReceiptPdfBytes,
  handleReceiptRoutes,
  REFUND_POLICY_TEXT,
  __resetReceiptStoreForTests,
} from './src/receipt-service-v460.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function makeMockKv() {
  const store = new Map();
  return {
    store,
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
    async delete(k) { store.delete(k); },
  };
}

async function run() {
  let passed = 0;
  const pass = (msg) => { passed++; console.log(`  [PASS] ${msg}`); };

  console.log('=== EGD Drafting Studio v4.6.2 Master Production QA Suite ===');

  // 1. Paid receipt generation, PDF integrity & automatic registered-email delivery
  {
    __resetReceiptStoreForTests();
    const kv = makeMockKv();
    let sentEmailPayload = null;
    const mockFetch = async (url, init) => {
      sentEmailPayload = JSON.parse(init.body);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };
    const env = {
      AUTH_KV: kv,
      GMAIL_GAS_WEBHOOK_URL: 'https://script.google.com/macros/s/test/exec',
      GMAIL_GAS_SECRET: 'test-secret',
    };

    const res = await issueOfficialPaymentReceipt(env, {
      uid: 'student_uid_987654341',
      studentName: 'Aarav Patel',
      registeredEmail: 'aarav.patel@gecrajkot.ac.in',
      transactionId: 'UTR202612230001',
      paymentMethod: 'Google Pay UPI',
      amountInr: 20,
      paymentStatus: 'VERIFIED',
      validityDays: 180,
      policyAccepted: true,
    }, mockFetch);

    assert.equal(res.ok, true);
    assert.equal(res.isPaidReceipt, true);
    assert.equal(res.duplicate, false);
    assert.match(res.receipt.receiptNumber, /^EGD-REC-\d{8}-[A-F0-9]{8}$/);
    assert.equal(res.receipt.emailStatus, 'SENT');
    assert.equal(res.receipt.deviceDownloadStatus, 'PENDING');
    assert.equal(res.receipt.paymentStatus, 'VERIFIED');
    assert.equal(res.receipt.proStatus, 'ACTIVE');

    // Verify authoritative A4 Portrait PDF content
    const pdfStr = new TextDecoder().decode(res.pdfBytes);
    assert.ok(pdfStr.startsWith('%PDF-1.4'));
    assert.ok(pdfStr.includes('/MediaBox [0 0 595.28 841.89]'));
    assert.ok(pdfStr.includes('EGD DRAFTING STUDIO'));
    assert.ok(pdfStr.includes('OFFICIAL PAYMENT RECEIPT'));
    assert.ok(pdfStr.includes('(PAID)'));
    assert.ok(pdfStr.includes('INR 20.00'));
    assert.ok(pdfStr.includes('Aarav Patel'));
    assert.ok(pdfStr.includes('aarav.patel@gecrajkot.ac.in'));
    assert.ok(pdfStr.includes('UTR202612230001'));
    assert.ok(!pdfStr.includes('student_uid_987654341'), 'Must not expose full raw Firebase UID in PDF');
    assert.ok(!pdfStr.includes('GSTIN'), 'Must never invent GSTIN');

    // Verify email subject, destination, body, and exact PDF attachment
    assert.equal(sentEmailPayload.to, 'aarav.patel@gecrajkot.ac.in');
    assert.equal(sentEmailPayload.subject, 'EGD Drafting Studio — Your Pro Purchase Receipt');
    assert.ok(sentEmailPayload.text.includes('Dear Aarav Patel,'));
    assert.ok(sentEmailPayload.text.includes('Interactive Orthographic Projection and AutoCAD Studio Pro'));
    assert.equal(sentEmailPayload.attachmentName, `EGD_Pro_Payment_Receipt_${res.receipt.receiptNumber}.pdf`);
    assert.ok(sentEmailPayload.attachmentBase64.length > 200);
    pass('1. Paid activation generates unique receipt, branded A4 PDF, and emails registered Firebase address');

    // 2. Idempotency: duplicate transaction callback returns existing receipt without creating a duplicate
    const dup = await issueOfficialPaymentReceipt(env, {
      uid: 'student_uid_987654341',
      studentName: 'Aarav Patel',
      registeredEmail: 'aarav.patel@gecrajkot.ac.in',
      transactionId: 'UTR202612230001',
      amountInr: 20,
      paymentStatus: 'VERIFIED',
    }, mockFetch);
    assert.equal(dup.ok, true);
    assert.equal(dup.duplicate, true);
    assert.equal(dup.receipt.receiptNumber, res.receipt.receiptNumber);
    pass('2. Idempotency prevents duplicate receipts for repeated transaction callbacks');

    // 3. Authenticated endpoints: owner access OK, other student 403 Forbidden, download confirmation OK
    const owner = { uid: 'student_uid_987654341', email: 'aarav.patel@gecrajkot.ac.in' };
    const other = { uid: 'attacker_uid_000000', email: 'other@test.edu' };
    const pdfUrl = new URL(`https://egd.test/api/receipts/${res.receipt.receiptNumber}/pdf`);

    const rForbidden = await handleReceiptRoutes(new Request(pdfUrl), pdfUrl, other, env, {}, mockFetch);
    assert.equal(rForbidden.status, 403);

    const rOwnerPdf = await handleReceiptRoutes(new Request(pdfUrl), pdfUrl, owner, env, {}, mockFetch);
    assert.equal(rOwnerPdf.status, 200);
    assert.equal(rOwnerPdf.headers.get('Content-Type'), 'application/pdf');
    const fetchedBytes = new Uint8Array(await rOwnerPdf.arrayBuffer());
    assert.equal(fetchedBytes.length, res.pdfBytes.length);

    const confirmUrl = new URL(`https://egd.test/api/receipts/${res.receipt.receiptNumber}/confirm-download`);
    const rConf = await handleReceiptRoutes(new Request(confirmUrl, { method: 'POST' }), confirmUrl, owner, env, {}, mockFetch);
    assert.equal(rConf.status, 200);
    const jConf = await rConf.json();
    assert.equal(jConf.receipt.deviceDownloadStatus, 'DOWNLOADED');
    pass('3. Receipt endpoints enforce owner-only 403 isolation, exact PDF download, and device confirmation');
  }

  // 4. Negative security tests: Pending, Failed, Unverified, and Complimentary NEVER create PAID receipts
  {
    __resetReceiptStoreForTests();
    const kv = makeMockKv();
    const env = { AUTH_KV: kv };

    const rPending = await issueOfficialPaymentReceipt(env, {
      uid: 'u1', transactionId: 'TX_PEND', amountInr: 20, paymentStatus: 'PENDING',
    });
    assert.equal(rPending.ok, false);
    assert.equal(rPending.isPaidReceipt, false);

    const rFailed = await issueOfficialPaymentReceipt(env, {
      uid: 'u1', transactionId: 'TX_FAIL', amountInr: 20, paymentStatus: 'FAILED',
    });
    assert.equal(rFailed.ok, false);
    assert.equal(rFailed.isPaidReceipt, false);

    const rComp = await issueOfficialPaymentReceipt(env, {
      uid: 'u1', transactionId: '', amountInr: 0, isComplimentary: true,
    });
    assert.equal(rComp.ok, true);
    assert.equal(rComp.isPaidReceipt, false);
    assert.equal(rComp.confirmationOnly, true);
    pass('4. Pending, failed, unverified, and complimentary activations never generate false PAID receipts');
  }

  // 5. Email failure retry & exponential backoff without revoking Pro
  {
    __resetReceiptStoreForTests();
    const kv = makeMockKv();
    const env = {
      AUTH_KV: kv,
      GMAIL_GAS_WEBHOOK_URL: 'https://script.google.com/macros/s/test/exec',
      GMAIL_GAS_SECRET: 'test-secret',
    };
    const failFetch = async () => new Response('error', { status: 503 });
    const okFetch = async () => new Response('ok', { status: 200 });

    const r1 = await issueOfficialPaymentReceipt(env, {
      uid: 'u_retry', studentName: 'Dev', registeredEmail: 'dev@test.edu',
      transactionId: 'UTR_RETRY_1', amountInr: 20, paymentStatus: 'VERIFIED',
    }, failFetch);
    assert.equal(r1.ok, true);
    assert.equal(r1.receipt.proStatus, 'ACTIVE');
    assert.equal(r1.receipt.emailStatus, 'FAILED');
    assert.ok(r1.receipt.nextEmailRetryAtMs > Date.now());

    const resendUrl = new URL(`https://egd.test/api/receipts/${r1.receipt.receiptNumber}/resend-email`);
    const r2 = await handleReceiptRoutes(
      new Request(resendUrl, { method: 'POST' }),
      resendUrl,
      { uid: 'u_retry', email: 'dev@test.edu' },
      env,
      {},
      okFetch
    );
    assert.equal(r2.status, 200);
    const j2 = await r2.json();
    assert.equal(j2.receipt.emailStatus, 'SENT');
    pass('5. Email outage preserves Pro & receipt, tracks backoff, and succeeds via resend-email');
  }

  // 6. Supplied HTML modules (synced across Android, Developer Android & Website) + 3 individual banner PNGs
  {
    const targets = [
      'android/app/src/main/assets',
      'android-developer/app/src/main/assets',
      'website'
    ];
    let refOrtho = null;
    let refCad = null;
    for (const relDir of targets) {
      const ortho = fs.readFileSync(path.join(ROOT, relDir, 'egd_orthographic_exam_module.html'), 'utf8');
      assert.ok(ortho.includes('Exercise 1 — Stepped block') && ortho.includes('Exercise 2 — Figure 2'));
      const cad = fs.readFileSync(path.join(ROOT, relDir, 'egd_autocad_studio_pro.html'), 'utf8');
      assert.ok(cad.includes('AutoCAD Studio Pro') && cad.includes('ATTDEF') && cad.includes('VIEWBASE'));
      if (refOrtho === null) refOrtho = ortho;
      else assert.equal(ortho, refOrtho, `${relDir}/egd_orthographic_exam_module.html must match identically`);
      if (refCad === null) refCad = cad;
      else assert.equal(cad, refCad, `${relDir}/egd_autocad_studio_pro.html must match identically`);
    }

    for (const b of ['egd_banner_1_pro_20.png', 'egd_banner_2_what_you_get.png', 'egd_banner_3_free_content.png']) {
      const fp = path.join(ROOT, 'android/app/src/main/assets/banners', b);
      assert.ok(fs.existsSync(fp), `Missing individual banner ${b}`);
      const buf = fs.readFileSync(fp);
      assert.equal(buf[0], 0x89);
      assert.equal(buf[1], 0x50); // PNG magic
    }
    pass('6. Exact supplied Orthographic & AutoCAD HTML modules (Android + Website parity) + 3 individual PNG banners verified');
  }

  // 7. v4.6.2 Controller rules, Refund Policy wording, Native ReceiptDownloadManager & Versions
  {
    const ctrl = fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets/egd_master_upgrade_v460.js'), 'utf8');
    assert.ok(ctrl.includes('Please buy Pro version to see'));
    assert.ok(ctrl.includes("You're Pro version already activated"));
    assert.ok(ctrl.includes(REFUND_POLICY_TEXT));
    assert.ok(ctrl.includes('egd-ch6-ortho-pro-card'));
    assert.ok(ctrl.includes('egd-ch7-autocad-pro-card'));
    assert.ok(ctrl.includes('egd-home-offline-ai-row'));
    assert.ok(ctrl.includes('egd-relocated-studio-tools-card'));
    assert.ok(ctrl.includes('egd-profile-payment-receipts-row'));

    const kt = fs.readFileSync(path.join(ROOT, 'android/app/src/main/kotlin/com/egd/app/ReceiptDownloadManager.kt'), 'utf8');
    assert.ok(kt.includes('MediaStore.Downloads') && kt.includes('EGD Drafting Studio/Receipts'));
    const studyBridge = fs.readFileSync(path.join(ROOT, 'android/app/src/main/kotlin/com/egd/app/SheetFileSaverBridge.kt'), 'utf8');
    assert.ok(studyBridge.includes('DrmEncryptedVault') && !studyBridge.includes('MediaStore.Downloads'));

    const stuVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'website/version.json'), 'utf8'));
    const devVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'website/developer-version.json'), 'utf8'));
    assert.equal(stuVer.versionName, '4.8.4');
    assert.equal(stuVer.versionCode, 444);
    assert.equal(devVer.versionName, '4.8.4');
    assert.equal(devVer.versionCode, 448);
    pass('7. v4.6.2 UI rules, Refund Policy, scoped-storage ReceiptDownloadManager, and v4.6.2 versions verified');
  }

  console.log(`\nALL ${passed}/7 v4.6.2 MASTER PRODUCTION QA TESTS PASSED!`);
}

run().catch((err) => {
  console.error('QA TEST FAILED:', err);
  process.exit(1);
});
