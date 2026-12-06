#!/usr/bin/env node
/**
 * EGD Drafting Studio — Website CI Validation Script
 * Validates required files, inline JS syntax, external JS/ESM syntax, JSON data,
 * Firebase Hosting configuration, and Spark-plan safety rules.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const repoRoot = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const websiteDir = path.join(repoRoot, 'website');

const errors = [];
let checkedScripts = 0;

function fail(msg) {
  errors.push(msg);
  console.error(`❌ ${msg}`);
}

function pass(msg) {
  console.log(`✅ ${msg}`);
}

function checkNodeSyntax(code, label, forceEsm = false) {
  const isEsm = forceEsm || /^\s*(import\s+[\s\S]*?from\s+['"]|export\s+(default|async|function|const|let|var|class|\{))/m.test(code);
  const ext = isEsm ? '.mjs' : '.js';
  const tmpFile = path.join(os.tmpdir(), `egd_web_chk_${process.pid}_${checkedScripts}${ext}`);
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

if (!fs.existsSync(websiteDir)) {
  fail(`Missing website directory at ${websiteDir}`);
  process.exit(1);
}

// 1. Required website files
const requiredFiles = [
  'index.html',
  '404.html',
  'firebase.json',
  '.firebaserc',
  'version.json',
  'egd_study_hub_data.json',
];
for (const rel of requiredFiles) {
  const full = path.join(websiteDir, rel);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    fail(`Missing or empty required file: website/${rel}`);
  } else {
    pass(`Found website/${rel} (${fs.statSync(full).size} bytes)`);
  }
}

// 2. Validate .firebaserc & firebase.json preserve existing Firebase project
try {
  const firebaserc = JSON.parse(fs.readFileSync(path.join(websiteDir, '.firebaserc'), 'utf8'));
  const proj = firebaserc?.projects?.default;
  if (proj !== 'gen-lang-client-0312185195') {
    fail(`Unexpected Firebase project in website/.firebaserc: "${proj}" (expected "gen-lang-client-0312185195")`);
  } else {
    pass(`Verified Firebase project ID: ${proj}`);
  }
} catch (err) {
  fail(`Invalid JSON in website/.firebaserc: ${err.message}`);
}

try {
  const fb = JSON.parse(fs.readFileSync(path.join(websiteDir, 'firebase.json'), 'utf8'));
  if (fb?.hosting?.site !== 'egd360drawing') {
    fail(`Unexpected Firebase hosting site in website/firebase.json: "${fb?.hosting?.site}" (expected "egd360drawing")`);
  } else {
    pass(`Verified Firebase Hosting site: ${fb.hosting.site}`);
  }
} catch (err) {
  fail(`Invalid JSON in website/firebase.json: ${err.message}`);
}

// 3. Validate JSON data files
try {
  const hub = JSON.parse(fs.readFileSync(path.join(websiteDir, 'egd_study_hub_data.json'), 'utf8'));
  const count = Array.isArray(hub) ? hub.length : Object.keys(hub || {}).length;
  if (count === 0) fail('website/egd_study_hub_data.json is empty');
  else pass(`Valid website/egd_study_hub_data.json (${count} top-level entries)`);
} catch (err) {
  fail(`Invalid JSON in website/egd_study_hub_data.json: ${err.message}`);
}

try {
  const ver = JSON.parse(fs.readFileSync(path.join(websiteDir, 'version.json'), 'utf8'));
  const code = ver.latestVersionCode ?? ver.versionCode;
  const name = ver.latestVersion ?? ver.versionName;
  if (!code || !name) {
    fail('website/version.json missing versionCode/versionName fields');
  } else {
    pass(`Valid website/version.json: versionName=${name}, versionCode=${code}`);
  }
} catch (err) {
  fail(`Invalid JSON in website/version.json: ${err.message}`);
}

// 4. Validate inline <script> blocks in website/index.html
const indexPath = path.join(websiteDir, 'index.html');
if (fs.existsSync(indexPath)) {
  const html = fs.readFileSync(indexPath, 'utf8');
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  let idx = 0;
  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1] || '';
    const body = (match[2] || '').trim();
    if (/\bsrc\s*=/.test(attrs) || !body) continue;
    if (/type\s*=\s*["']application\/(ld\+json|json)["']/i.test(attrs)) continue;
    const isModule = /type\s*=\s*["']module["']/i.test(attrs);
    idx++;
    checkNodeSyntax(body, `website/index.html inline script #${idx}`, isModule);
  }
  pass(`Validated ${idx} inline <script> blocks in website/index.html`);
}

// 5. Validate external JS modules in website/
const jsFiles = fs.readdirSync(websiteDir).filter((f) => f.endsWith('.js') && f !== 'register-and-authorize-developer.js');
for (const f of jsFiles) {
  const content = fs.readFileSync(path.join(websiteDir, f), 'utf8');
  checkNodeSyntax(content, `website/${f}`);
}
pass(`Validated ${jsFiles.length} JS files in website/`);

// 6. Spark-plan & secret hygiene checks
function walk(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, list);
    else list.push(full);
  }
  return list;
}

for (const file of walk(websiteDir)) {
  const rel = path.relative(websiteDir, file);
  if (/\.(apk|aab|jks|keystore|p12|pem|key)$/i.test(rel)) {
    fail(`Forbidden binary/secret file inside website/: ${rel}`);
  }
  if (/^\.env(\.|$)/i.test(path.basename(rel)) || path.basename(rel) === 'keystore.properties') {
    fail(`Forbidden secret config file inside website/: ${rel}`);
  }
}

if (errors.length) {
  console.error(`\n❌ Website validation FAILED with ${errors.length} error(s).`);
  process.exit(1);
}

console.log(`\n✅ Website validation PASSED (${checkedScripts} scripts checked, 0 errors).`);
