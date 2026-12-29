import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { generateKeyPairSync } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';
import {
  handleAdminUpsertContent,
  handleAdminDeleteContent,
  handleListCentralizedContent,
  invalidateContentListCache
} from './src/production-v417.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function loadCloudinaryModuleInSandbox(relPath, MockXHR, MockFormData) {
  const fullPath = path.join(repoRoot, relPath);
  const code = fs.readFileSync(fullPath, 'utf8');
  const win = {
    FormData: MockFormData,
    XMLHttpRequest: MockXHR,
    atob: (b64) => Buffer.from(b64, 'base64').toString('binary'),
    fetch: async () => { throw new Error('unexpected fetch'); }
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    globalThis: win,
    FormData: MockFormData,
    XMLHttpRequest: MockXHR,
    Blob,
    Uint8Array,
    Promise,
    JSON,
    console
  });
  vm.runInContext(code, ctx, { filename: relPath });
  return win;
}

async function testCloudinaryModuleAndParity() {
  const paths = [
    'website/egd_cloudinary_upload_v470.js',
    'android/app/src/main/assets/egd_cloudinary_upload_v470.js',
    'android-developer/app/src/main/assets/egd_cloudinary_upload_v470.js'
  ];
  const contents = paths.map((p) => fs.readFileSync(path.join(repoRoot, p), 'utf8'));
  assert.equal(contents[0], contents[1], 'student copy must match website module');
  assert.equal(contents[0], contents[2], 'developer copy must match website module');

  const captured = [];
  class MockFormData {
    constructor() { this.entries = []; }
    append(k, v, name) { this.entries.push({ k, v, name }); }
  }
  class MockXHR {
    constructor() {
      this.upload = { onprogress: null };
      this.status = 0;
      this.responseText = '';
      this.onload = null;
      this.onerror = null;
      this.method = '';
      this.url = '';
    }
    open(method, url) { this.method = method; this.url = url; }
    send(body) {
      const rec = { method: this.method, url: this.url, body };
      captured.push(rec);
      if (this.upload && typeof this.upload.onprogress === 'function') {
        this.upload.onprogress({ lengthComputable: true, loaded: 45, total: 100 });
        this.upload.onprogress({ lengthComputable: true, loaded: 90, total: 100 });
      }
      const isPdf = body.entries.some((e) => String(e.name || '').endsWith('.pdf'));
      this.status = 200;
      this.responseText = JSON.stringify(
        isPdf
          ? {
              secure_url: 'https://res.cloudinary.com/hvbi7mc1/image/upload/v1735000000/egd/sheet1.pdf',
              public_id: 'egd/sheet1',
              resource_type: 'image',
              format: 'pdf',
              bytes: 12345,
              original_filename: 'sheet1'
            }
          : {
              secure_url: 'https://res.cloudinary.com/hvbi7mc1/image/upload/v1735000000/egd/diagram1.png',
              public_id: 'egd/diagram1',
              resource_type: 'image',
              format: 'png',
              bytes: 4567,
              original_filename: 'diagram1'
            }
      );
      if (this.onload) this.onload();
    }
  }

  const win = loadCloudinaryModuleInSandbox(paths[0], MockXHR, MockFormData);
  const cl = win.EGD_CLOUDINARY;
  assert.equal(cl.CLOUDINARY_CLOUD_NAME, 'hvbi7mc1');
  assert.equal(cl.CLOUDINARY_UPLOAD_PRESET, 'Engineering Graphics and Design');
  assert.equal(cl.CLOUDINARY_UPLOAD_URL, 'https://api.cloudinary.com/v1_1/hvbi7mc1/auto/upload');

  // Test PDF upload with progress tracking
  const pdfProgress = [];
  const pdfRes = await cl.uploadFile(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), {
    fileName: 'sheet1.pdf',
    onProgress: (p) => pdfProgress.push(p)
  });
  assert.equal(captured[0].method, 'POST');
  assert.equal(captured[0].url, 'https://api.cloudinary.com/v1_1/hvbi7mc1/auto/upload');
  assert.equal(captured[0].body.entries.find((e) => e.k === 'upload_preset')?.v, 'Engineering Graphics and Design');
  assert.ok(captured[0].body.entries.find((e) => e.k === 'file'));
  assert.deepEqual(pdfProgress, [0, 45, 90, 100]);
  assert.equal(pdfRes.secureUrl, 'https://res.cloudinary.com/hvbi7mc1/image/upload/v1735000000/egd/sheet1.pdf');
  assert.equal(pdfRes.publicId, 'egd/sheet1');
  assert.equal(pdfRes.thumbnailUrl, '', 'PDFs must not set thumbnailUrl to the PDF URL');
  assert.equal(pdfRes.fileProvider, 'cloudinary');

  // Test image upload via backward-compatible alias
  const imgUrl = await win.uploadDevAttachmentToStorage(new Blob(['png'], { type: 'image/png' }), '1', 'CNT_1');
  assert.equal(imgUrl, 'https://res.cloudinary.com/hvbi7mc1/image/upload/v1735000000/egd/diagram1.png');
  assert.equal(win.__egdLastCloudinaryUpload.thumbnailUrl, imgUrl);
  assert.equal(win.__egdLastCloudinaryUpload.publicId, 'egd/diagram1');

  // Test multi-provider URL classification
  const legacyFb = cl.classifyMediaUrl('https://firebasestorage.googleapis.com/v0/b/proj/o/chapters%2F1%2Fnotes.pdf?alt=media&token=abc', 'PDF');
  assert.equal(legacyFb.isPdf, true);
  assert.equal(legacyFb.isLegacyFirebase, true);
  assert.equal(legacyFb.provider, 'firebase_storage');

  const clImg = cl.classifyMediaUrl('https://res.cloudinary.com/hvbi7mc1/image/upload/v1/egd/sample_no_ext', '');
  assert.equal(clImg.isImage, true);
  assert.equal(clImg.isCloudinary, true);

  const clRaw = cl.classifyMediaUrl('https://res.cloudinary.com/hvbi7mc1/raw/upload/v1/egd/manual_doc', '');
  assert.equal(clRaw.isPdf, true);
  assert.equal(clRaw.isImage, false);

  const clPdfExt = cl.classifyMediaUrl('https://res.cloudinary.com/hvbi7mc1/image/upload/v1/egd/sheet.pdf', '');
  assert.equal(clPdfExt.isPdf, true);
  assert.equal(clPdfExt.isImage, false);

  const yt = cl.classifyMediaUrl('https://youtu.be/dQw4w9WgXcQ', '');
  assert.equal(yt.isYoutube, true);
  assert.equal(yt.videoId, 'dQw4w9WgXcQ');
  assert.equal(yt.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

  const gh = cl.classifyMediaUrl('https://github.com/user/repo/releases/download/v1/egd.pdf', '');
  assert.equal(gh.isPdf, true);
  assert.equal(gh.provider, 'github_releases');

  const gd = cl.classifyMediaUrl('https://drive.google.com/file/d/abc/view', '');
  assert.equal(gd.isDrive, true);
  assert.equal(gd.provider, 'google_drive');

  console.log('PASS [01]: Cloudinary unsigned upload module, exact constants, 0-100% progress, PDF/Image handling, and multi-provider URL classification.');
}

async function testWorkerPreservationAndSafeDelete() {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' }
  });
  const originalFetch = globalThis.fetch;
  const docs = new Map();
  const markers = new Map();
  const calls = [];

  // Seed a legacy Firebase Storage published item
  docs.set('LEGACY_001', {
    name: 'projects/egd-test/databases/(default)/documents/published_content/LEGACY_001',
    fields: {
      contentId: { stringValue: 'LEGACY_001' },
      chapterId: { stringValue: '2' },
      folderId: { stringValue: 'CONTENT_LEGACY_001' },
      customFolderId: { stringValue: '' },
      category: { stringValue: 'PDF' },
      title: { stringValue: 'Old Legacy Notes PDF' },
      statement: { stringValue: 'Existing description must survive edit.' },
      marks: { stringValue: '7' },
      attachmentUrl: { stringValue: 'https://firebasestorage.googleapis.com/v0/b/old-bucket/o/chapters%2F2%2Fold.pdf?alt=media&token=legacy' },
      thumbnailUrl: { stringValue: 'https://firebasestorage.googleapis.com/v0/b/old-bucket/o/chapters%2F2%2Fold_thumb.png?alt=media&token=thumb' },
      storagePath: { stringValue: 'chapters/2/CONTENT_LEGACY_001/old.pdf' },
      isPublished: { booleanValue: true },
      isLocked: { booleanValue: false },
      premiumOnly: { booleanValue: false },
      status: { stringValue: 'published' },
      createdBy: { stringValue: 'wndMxxj8LmOGBYkJX7gklU9J9ty1' },
      createdAt: { timestampValue: '2026-01-15T10:00:00.000Z' },
      updatedAt: { timestampValue: '2026-01-15T10:00:00.000Z' }
    }
  });

  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    const method = String(options.method || 'GET').toUpperCase();
    calls.push({ method, url: target });
    if (target.includes('firebasestorage.googleapis.com')) {
      throw new Error(`Worker must NEVER call Firebase Storage API: ${target}`);
    }
    if (target.includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'mock-tok', expires_in: 3600 }), { status: 200 });
    }
    const contentMatch = target.match(/\/published_content\/([^?]+)/);
    if (contentMatch) {
      const id = decodeURIComponent(contentMatch[1]);
      if (method === 'GET') {
        return docs.has(id)
          ? new Response(JSON.stringify(docs.get(id)), { status: 200 })
          : new Response(JSON.stringify({ error: 'NOT_FOUND' }), { status: 404 });
      }
      if (method === 'PATCH') {
        const body = JSON.parse(options.body);
        docs.set(id, { name: target, fields: body.fields });
        return new Response(JSON.stringify(docs.get(id)), { status: 200 });
      }
      if (method === 'DELETE') {
        docs.delete(id);
        return new Response('{}', { status: 200 });
      }
    }
    if (target.includes('/published_content?')) {
      return new Response(JSON.stringify({ documents: Array.from(docs.values()) }), { status: 200 });
    }
    const markerMatch = target.match(/\/public_folder_access\/([^?]+)/);
    if (markerMatch) {
      const fid = decodeURIComponent(markerMatch[1]);
      if (method === 'PATCH') {
        markers.set(fid, JSON.parse(options.body).fields);
        return new Response(JSON.stringify({ name: target }), { status: 200 });
      }
      if (method === 'DELETE') {
        markers.delete(fid);
        return new Response('{}', { status: 200 });
      }
    }
    throw new Error(`Unexpected fetch: ${method} ${target}`);
  };

  try {
    resetGoogleOAuthTokenCacheForTests();
    invalidateContentListCache();
    const env = {
      FIREBASE_CLIENT_EMAIL: 'svc@example.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: privateKey,
      FIREBASE_PROJECT_ID: 'egd-test',
      FIRESTORE_DATABASE_ID: '(default)'
    };
    const dev = { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' };

    // 1. Edit legacy item title without picking a new file -> preserves ALL legacy URLs & metadata!
    const editRes = await handleAdminUpsertContent({
      contentId: 'LEGACY_001',
      title: 'Old Legacy Notes PDF (Edited)',
      notifyStudents: false
    }, dev, env, new Headers());
    assert.equal(editRes.status, 200);
    const editJson = await editRes.json();
    assert.equal(editJson.preservedExistingFile, true);
    assert.equal(editJson.fileUrl, 'https://firebasestorage.googleapis.com/v0/b/old-bucket/o/chapters%2F2%2Fold.pdf?alt=media&token=legacy');
    assert.equal(editJson.attachmentUrl, editJson.fileUrl);
    assert.equal(editJson.thumbnailUrl, 'https://firebasestorage.googleapis.com/v0/b/old-bucket/o/chapters%2F2%2Fold_thumb.png?alt=media&token=thumb');
    assert.equal(editJson.fileProvider, 'firebase_storage');
    assert.equal(docs.get('LEGACY_001').fields.statement.stringValue, 'Existing description must survive edit.');
    assert.equal(docs.get('LEGACY_001').fields.marks.stringValue, '7');
    assert.equal(docs.get('LEGACY_001').fields.createdAt.timestampValue, '2026-01-15T10:00:00.000Z');
    assert.equal(docs.get('LEGACY_001').fields.storagePath.stringValue, 'chapters/2/CONTENT_LEGACY_001/old.pdf');

    // 2. Toggle Unpublish (draft) & Lock (Pro) without touching fileUrl
    const draftRes = await handleAdminUpsertContent({
      contentId: 'LEGACY_001',
      status: 'draft',
      isPublished: false,
      isLocked: true,
      notifyStudents: false
    }, dev, env, new Headers());
    assert.equal(draftRes.status, 200);
    const draftJson = await draftRes.json();
    assert.equal(draftJson.isPublished, false);
    assert.equal(draftJson.isLocked, true);
    assert.equal(draftJson.fileUrl, editJson.fileUrl);
    assert.equal(markers.get('CONTENT_LEGACY_001').visible.booleanValue, false);

    // 3. Create new Cloudinary image item
    const clRes = await handleAdminUpsertContent({
      contentId: 'CLD_001',
      subjectId: 'egd',
      chapterId: '3',
      category: 'IMAGE',
      title: 'Projection Line Diagram',
      fileUrl: 'https://res.cloudinary.com/hvbi7mc1/image/upload/v1/egd/line3.png',
      cloudinaryPublicId: 'egd/line3',
      fileProvider: 'cloudinary',
      status: 'published',
      isPublished: true,
      notifyStudents: false
    }, dev, env, new Headers());
    assert.equal(clRes.status, 200);
    const clJson = await clRes.json();
    assert.equal(clJson.fileUrl, 'https://res.cloudinary.com/hvbi7mc1/image/upload/v1/egd/line3.png');
    assert.equal(clJson.attachmentUrl, clJson.fileUrl);
    assert.equal(clJson.thumbnailUrl, clJson.fileUrl);
    assert.equal(clJson.cloudinaryPublicId, 'egd/line3');
    assert.equal(clJson.fileProvider, 'cloudinary');

    // 4. List returns BOTH legacy Firebase item and new Cloudinary item for Developer
    const listRes = await handleListCentralizedContent(
      new URL('https://worker.example/api/content/list'),
      dev,
      env,
      new Headers()
    );
    const listJson = await listRes.json();
    assert.equal(listJson.ok, true);
    assert.equal(listJson.items.length, 2);
    const listedLegacy = listJson.items.find((x) => x.contentId === 'LEGACY_001');
    const listedCld = listJson.items.find((x) => x.contentId === 'CLD_001');
    assert.equal(listedLegacy.fileProvider, 'firebase_storage');
    assert.equal(listedCld.fileProvider, 'cloudinary');
    assert.equal(listedCld.cloudinaryPublicId, 'egd/line3');

    // 5. Safe Delete on legacy item (with legacy storagePath) & new item (empty storagePath)
    const delLegacy = await handleAdminDeleteContent({ contentId: 'LEGACY_001', confirmed: true }, dev, env, new Headers());
    assert.equal(delLegacy.status, 200);
    const delLegacyJson = await delLegacy.json();
    assert.equal(delLegacyJson.ok, true);
    assert.equal(delLegacyJson.storageCleanupSkipped, true);
    assert.equal(docs.has('LEGACY_001'), false);
    assert.equal(markers.has('CONTENT_LEGACY_001'), false);

    const delCld = await handleAdminDeleteContent({ contentId: 'CLD_001', confirmed: true }, dev, env, new Headers());
    assert.equal(delCld.status, 200);
    assert.equal(docs.has('CLD_001'), false);

    assert.equal(calls.some((c) => c.url.includes('firebasestorage.googleapis.com')), false);
    console.log('PASS [02]: Worker preserves legacy Firebase Storage items on edit/toggle, syncs Cloudinary fileUrl+attachmentUrl+publicId, and safely deletes without touching Storage.');
  } finally {
    globalThis.fetch = originalFetch;
    resetGoogleOAuthTokenCacheForTests();
  }
}

function testStaticSafetyAndIsolation() {
  const activeFiles = [
    'website/index.html',
    'website/egd_production_v417.js',
    'website/egd_cloudinary_upload_v470.js',
    'android/app/src/main/assets/index.html',
    'android/app/src/main/assets/egd_production_v417.js',
    'android/app/src/main/assets/egd_cloudinary_upload_v470.js',
    'android/app/src/main/assets/egd_android_questions_folder_v422.js',
    'android-developer/app/src/main/assets/index.html',
    'android-developer/app/src/main/assets/egd_production_v417.js',
    'android-developer/app/src/main/assets/egd_cloudinary_upload_v470.js',
    'android-developer/app/src/main/assets/egd_android_questions_folder_v422.js',
    'worker/src/production-v417.js'
  ];

  for (const rel of activeFiles) {
    const text = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.ok(!text.includes('firebasestorage.googleapis.com/v0/b/'), `${rel} must not contain Firebase Storage multipart upload URL`);
    assert.ok(!text.includes('uploadBytesResumable'), `${rel} must not contain uploadBytesResumable`);
    assert.ok(!/\bputFile\s*\(/.test(text), `${rel} must not contain putFile()`);
    assert.ok(!/\bputBytes\s*\(/.test(text), `${rel} must not contain putBytes()`);
  }

  // Student App isolation check
  const stuHtml = fs.readFileSync(path.join(repoRoot, 'android/app/src/main/assets/index.html'), 'utf8');
  assert.ok(!stuHtml.includes('src="egd_production_v417.js"'), 'Student App must not load egd_production_v417.js');
  assert.ok(!stuHtml.includes('data-dev-toggle-pub'), 'Student App must not render developer Publish/Unpublish buttons');
  assert.ok(!stuHtml.includes('data-dev-delete'), 'Student App must not render developer Delete buttons');
  assert.ok(stuHtml.includes('src="egd_cloudinary_upload_v470.js"'), 'Student App must load egd_cloudinary_upload_v470.js');

  // Developer App & Website checks
  for (const rel of ['website/index.html', 'android-developer/app/src/main/assets/index.html']) {
    const html = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.ok(html.includes('src="egd_cloudinary_upload_v470.js"'), `${rel} must load egd_cloudinary_upload_v470.js`);
    assert.ok(html.includes('data-dev-toggle-pub'), `${rel} must include dev Publish/Unpublish control`);
    assert.ok(html.includes('data-dev-toggle-lock'), `${rel} must include dev Lock/Unlock control`);
    assert.ok(html.includes('data-dev-edit'), `${rel} must include dev Edit control`);
    assert.ok(html.includes('data-dev-delete'), `${rel} must include dev Delete control`);
    assert.ok(html.includes('egd_central_content_cache_v1'), `${rel} must persist central content cache locally`);
  }

  // Website Firestore offline persistence check
  const webHtml = fs.readFileSync(path.join(repoRoot, 'website/index.html'), 'utf8');
  assert.ok(webHtml.includes('enablePersistence({ synchronizeTabs: true })'), 'Website must enable Firestore persistent cache');

  // Android Kotlin checks
  const appKt = fs.readFileSync(path.join(repoRoot, 'android/app/src/main/kotlin/com/egd/app/EgdApplication.kt'), 'utf8');
  assert.ok(appKt.includes('PersistentCacheSettings'), 'EgdApplication.kt must enable Firestore persistent cache');

  for (const rel of [
    'android/app/src/main/kotlin/com/egd/app/ProtectedPdfViewerDialog.kt',
    'android-developer/app/src/main/kotlin/com/egd/app/ProtectedPdfViewerDialog.kt'
  ]) {
    const kt = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.ok(kt.includes('vault.storeEncryptedAsset('), `${rel} must auto-cache PDFs in DrmEncryptedVault`);
  }

  for (const rel of [
    'android/app/src/main/kotlin/com/egd/app/MainActivity.kt',
    'android-developer/app/src/main/kotlin/com/egd/app/MainActivity.kt'
  ]) {
    const kt = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.ok(kt.includes('res.cloudinary.com'), `${rel} must support Cloudinary PDFs/images`);
    assert.ok(kt.includes('isYouTube'), `${rel} must exclude YouTube links from PDF interception`);
  }

  const dlKt = fs.readFileSync(path.join(repoRoot, 'android/app/src/main/kotlin/com/egd/app/SecureProAssetDownloader.kt'), 'utf8');
  assert.ok(dlKt.includes('HttpURLConnection'), 'SecureProAssetDownloader.kt must support direct HTTPS download');
  assert.ok(!dlKt.includes('putFile(') && !dlKt.includes('putBytes('), 'SecureProAssetDownloader.kt must have zero upload calls');

  console.log('PASS [03]: Static safety scan, Student App isolation, Kotlin persistent caching, and zero Firebase Storage upload logic verified.');
}

await testCloudinaryModuleAndParity();
await testWorkerPreservationAndSafeDelete();
testStaticSafetyAndIsolation();
console.log('ALL CLOUDINARY MIGRATION & PRESERVATION TESTS PASSED (3/3).');
