#!/usr/bin/env node
/**
 * EGD Drafting Studio — Android Project CI Validation Script
 * Validates applicationId, versionCode/versionName, fail-closed signing guard,
 * WebView HTML/JS assets, and ensures no keystores or secrets are committed.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const repoRoot = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const androidDir = path.join(repoRoot, 'android');

const errors = [];
let checkedScripts = 0;

function fail(msg) {
  errors.push(msg);
  console.error(`❌ ${msg}`);
}

function pass(msg) {
  console.log(`✅ ${msg}`);
}

function checkNodeSyntax(code, label) {
  const tmpFile = path.join(os.tmpdir(), `egd_and_chk_${process.pid}_${checkedScripts}.js`);
  try {
    fs.writeFileSync(tmpFile, code, 'utf8');
    execFileSync(process.execPath, ['--check', tmpFile], { stdio: 'pipe' });
    checkedScripts++;
    return true;
  } catch (err) {
    fail(`JS syntax error in ${label}: ${(err.stderr || err.message || '').toString().trim()}`);
    return false;
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

if (!fs.existsSync(androidDir)) {
  fail(`Missing android directory at ${androidDir}`);
  process.exit(1);
}

// 1. Validate Gradle files
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
if (!fs.existsSync(appGradlePath)) {
  fail('Missing android/app/build.gradle');
} else {
  const gradle = fs.readFileSync(appGradlePath, 'utf8');
  if (!/applicationId\s+["']com\.egd360\.app["']/.test(gradle)) {
    fail('android/app/build.gradle does not preserve applicationId "com.egd360.app"');
  } else {
    pass('Verified applicationId "com.egd360.app"');
  }

  const vcMatch = gradle.match(/versionCode\s+(\d+)/);
  const vnMatch = gradle.match(/versionName\s+["']([^"']+)["']/);
  if (!vcMatch || !vnMatch) {
    fail('android/app/build.gradle missing versionCode or versionName');
  } else {
    pass(`Verified Android version: versionName=${vnMatch[1]}, versionCode=${vcMatch[1]}`);
  }

  if (!gradle.includes('keystore.properties')) {
    fail('android/app/build.gradle missing keystore.properties signing configuration');
  } else {
    pass('Verified fail-closed keystore.properties signing config');
  }
}

// 2. Validate WebView assets
const assetsDir = path.join(androidDir, 'app', 'src', 'main', 'assets');
const indexPath = path.join(assetsDir, 'index.html');
if (!fs.existsSync(indexPath)) {
  fail('Missing android/app/src/main/assets/index.html');
} else {
  const html = fs.readFileSync(indexPath, 'utf8');
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  let idx = 0;
  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1] || '';
    const body = (match[2] || '').trim();
    if (/\bsrc\s*=/.test(attrs) || !body) continue;
    if (/type\s*=\s*["']application\/(ld\+json|json)["']/i.test(attrs)) continue;
    idx++;
    checkNodeSyntax(body, `android assets/index.html inline script #${idx}`);
  }
  pass(`Validated ${idx} inline <script> blocks in android/app/src/main/assets/index.html`);
}

if (fs.existsSync(assetsDir)) {
  const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
  for (const f of jsFiles) {
    checkNodeSyntax(fs.readFileSync(path.join(assetsDir, f), 'utf8'), `android assets/${f}`);
  }
  pass(`Validated ${jsFiles.length} JS asset files in android/app/src/main/assets/`);

  const hubPath = path.join(assetsDir, 'egd_study_hub_data.json');
  if (fs.existsSync(hubPath)) {
    try {
      const hub = JSON.parse(fs.readFileSync(hubPath, 'utf8'));
      const count = Array.isArray(hub) ? hub.length : Object.keys(hub || {}).length;
      if (count === 0) fail('android/app/src/main/assets/egd_study_hub_data.json is empty');
      else pass(`Valid android egd_study_hub_data.json (${count} top-level entries)`);
    } catch (err) {
      fail(`Invalid JSON in android egd_study_hub_data.json: ${err.message}`);
    }
  }
}

// 3. Secret & keystore hygiene check (never allow committed keystores or keystore.properties)
function walk(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['build', '.gradle', '.git', 'node_modules'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, list);
    else list.push(full);
  }
  return list;
}

for (const file of walk(androidDir)) {
  const rel = path.relative(androidDir, file);
  const base = path.basename(rel);
  if (/\.(jks|keystore|p12)$/i.test(base) || base === 'keystore.properties') {
    fail(`Forbidden signing file committed inside android/: ${rel}`);
  }
}

if (errors.length) {
  console.error(`\n❌ Android validation FAILED with ${errors.length} error(s).`);
  process.exit(1);
}

console.log(`\n✅ Android validation PASSED (${checkedScripts} scripts checked, 0 errors).`);
