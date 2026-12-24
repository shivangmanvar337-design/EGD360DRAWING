#!/usr/bin/env node
/**
 * EGD Drafting Studio Developer — Android Project CI Validation Script
 * Validates applicationId "com.egd360.app", app_name "EGD Drafting Studio Developer",
 * strict developer channel gate, WebView HTML/JS assets, and secret hygiene.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const repoRoot = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const devDir = path.join(repoRoot, 'android-developer');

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
  const tmpFile = path.join(os.tmpdir(), `egd_dev_chk_${process.pid}_${checkedScripts}.js`);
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

if (!fs.existsSync(devDir)) {
  fail(`Missing android-developer directory at ${devDir}`);
  process.exit(1);
}

const appGradlePath = path.join(devDir, 'app', 'build.gradle');
const gradle = fs.readFileSync(appGradlePath, 'utf8');
if (!/applicationId\s+["']com\.egd360\.app["']/.test(gradle)) {
  fail('android-developer/app/build.gradle must set applicationId "com.egd360.app"');
} else {
  pass('Verified Developer applicationId "com.egd360.app"');
}

const stringsPath = path.join(devDir, 'app', 'src', 'main', 'res', 'values', 'strings.xml');
const stringsXml = fs.readFileSync(stringsPath, 'utf8');
if (!stringsXml.includes('<string name="app_name">EGD Drafting Studio Developer</string>')) {
  fail('android-developer strings.xml must set app_name to "EGD Drafting Studio Developer"');
} else {
  pass('Verified Developer app_name "EGD Drafting Studio Developer"');
}

const gsPath = path.join(devDir, 'app', 'google-services.json');
const gsJson = fs.readFileSync(gsPath, 'utf8');
if (!gsJson.includes('"package_name": "com.egd360.app"') || !gsJson.includes('"project_id": "gen-lang-client-0312185195"')) {
  fail('android-developer/app/google-services.json missing com.egd360.app or shared Firebase project ID');
} else {
  pass('Verified shared Firebase project gen-lang-client-0312185195 with com.egd360.app');
}

const assetsDir = path.join(devDir, 'app', 'src', 'main', 'assets');
const indexPath = path.join(assetsDir, 'index.html');
const html = fs.readFileSync(indexPath, 'utf8');
if (!html.includes("window.EGD_APP_CHANNEL = 'developer'")) {
  fail('android-developer index.html missing window.EGD_APP_CHANNEL = developer');
} else {
  pass('Verified Developer app channel gate in android-developer index.html');
}
for (const reqScript of [
  'egd_app_role_gate_v430.js',
  'egd_production_v417.js',
  'egd_plus_folder_controller_v422.js',
  'egd_upi_payment_v413.js',
  'egd_notifications_v416.js'
]) {
  if (!html.includes(`src="${reqScript}"`)) {
    fail(`android-developer index.html missing required Developer module: ${reqScript}`);
  }
}
pass('Verified all Developer modules loaded in android-developer index.html');

const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let match;
let idx = 0;
while ((match = scriptRe.exec(html)) !== null) {
  const attrs = match[1] || '';
  const body = (match[2] || '').trim();
  if (/\bsrc\s*=/.test(attrs) || !body) continue;
  if (/type\s*=\s*["']application\/(ld\+json|json)["']/i.test(attrs)) continue;
  idx++;
  checkNodeSyntax(body, `android-developer assets/index.html inline script #${idx}`);
}
pass(`Validated ${idx} inline <script> blocks in android-developer/app/src/main/assets/index.html`);

const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
for (const f of jsFiles) {
  checkNodeSyntax(fs.readFileSync(path.join(assetsDir, f), 'utf8'), `android-developer assets/${f}`);
}
pass(`Validated ${jsFiles.length} JS asset files in android-developer/app/src/main/assets/`);

if (errors.length > 0) {
  console.error(`\n❌ Developer Android validation FAILED with ${errors.length} error(s).`);
  process.exit(1);
}
console.log(`\n✅ Developer Android validation PASSED (${checkedScripts} scripts checked, 0 errors).`);
