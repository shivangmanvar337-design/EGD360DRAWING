import assert from 'node:assert/strict';
import { handleAiSolve, sanitizeAppContext, validateAiRequest, buildGeminiContents } from './src/ai-service.js';

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`PASS: ${name}`);
}

await test('Returns 503 AI_NOT_CONFIGURED when GEMINI_API_KEY is missing (never fakes AI response)', async () => {
  const res = await handleAiSolve({ question: 'Draw projection of a point 20mm above HP and 30mm in front of VP' }, {});
  assert.equal(res.status, 503);
  assert.equal(res.data.ok, false);
  assert.equal(res.data.code, 'AI_NOT_CONFIGURED');
});

await test('Rejects empty question without image (400)', async () => {
  const err = validateAiRequest({ question: '   ' });
  assert.equal(err.status, 400);
});

await test('Rejects unsupported image MIME type (400)', async () => {
  const err = validateAiRequest({ image: { mimeType: 'application/x-msdownload', data: 'A'.repeat(64) } });
  assert.equal(err.status, 400);
});

await test('Strips secrets/passwords/tokens from appContext before AI prompt construction', async () => {
  const safe = sanitizeAppContext({
    platform: 'android',
    appVersion: '3.7.0',
    currentScreen: 'WORKSPACE',
    activeCadTool: 'LINE',
    password: 'super-secret-password',
    idToken: 'eyJhbGciOiJSUzI1NiJ9.secret',
    privateKey: '-----BEGIN PRIVATE KEY-----',
    recentErrors: ['TypeError: cannot read x']
  });
  const s = JSON.stringify(safe);
  assert.ok(!s.includes('super-secret-password'));
  assert.ok(!s.includes('eyJhbGci'));
  assert.ok(!s.includes('PRIVATE KEY'));
  assert.equal(safe.activeCadTool, 'LINE');
  assert.equal(safe.recentErrors.length, 1);
});

await test('Builds multimodal Gemini payload with conversation history & image inline_data', async () => {
  const contents = buildGeminiContents({
    question: 'Explain Step 2 in Gujarati',
    language: 'gu',
    history: [
      { role: 'user', text: 'Solve projection of line AB 70mm long.' },
      { role: 'model', text: 'Step 1: Draw XY line...' }
    ],
    image: { mimeType: 'image/jpg', data: 'data:image/jpeg;base64,AAAA1111BBBB2222CCCC3333DDDD4444' }
  });
  assert.equal(contents.length, 3);
  assert.equal(contents[0].role, 'user');
  assert.equal(contents[1].role, 'model');
  assert.equal(contents[2].parts[1].inline_data.mime_type, 'image/jpeg');
  assert.equal(contents[2].parts[1].inline_data.data, 'AAAA1111BBBB2222CCCC3333DDDD4444');
});

await test('Parses structured 6-card EGD solution from mocked Gemini API response', async () => {
  const mockSolution = {
    mode: 'EGD_PROBLEM',
    language: 'en',
    needsClarification: false,
    card1_question: {
      extractedQuestion: 'Point P is 25 mm above HP and 40 mm in front of VP.',
      givenData: ['25 mm above HP', '40 mm in front of VP', 'First-angle projection'],
      toDetermine: 'Front View (p\') and Top View (p)'
    },
    card2_concept: {
      egdConcept: 'Projection of Points (First Quadrant)',
      projectionMethod: 'First-Angle Projection',
      rulesAndFormulas: ['Front View above XY', 'Top View below XY']
    },
    card3_steps: [
      { stepNumber: 1, title: 'Draw XY Line', explanation: 'Draw horizontal reference line XY.', constructionOrCalculation: 'Horizontal line', dimensionsOrLabels: 'X, Y', reason: 'Separates VP and HP' },
      { stepNumber: 2, title: 'Plot Front & Top Views', explanation: 'Mark p\' 25 mm above XY and p 40 mm below XY on same projector.', constructionOrCalculation: 'Vertical projector', dimensionsOrLabels: '25 mm, 40 mm, p\', p', reason: 'First quadrant convention' }
    ],
    card4_drawingProcedure: [
      { stepNumber: 1, instruction: 'Draw reference line XY.' },
      { stepNumber: 2, instruction: 'Mark p\' 25 mm above XY and p 40 mm below XY.' }
    ],
    card5_finalAnswer: 'Front view p\' is 25 mm above XY; top view p is 40 mm below XY on the same vertical projector.',
    card6_verification: {
      mathematicalCheck: 'Exact distances 25 mm and 40 mm verified.',
      geometricalCheck: 'Both views lie on a single perpendicular projector to XY.',
      dimensionsCheck: 'Units in mm.',
      projectionMethodCheck: 'First-angle projection strictly followed.',
      constructionSequenceCheck: 'XY -> projector -> views.',
      satisfiesOriginalQuestion: true,
      summary: 'Verified accurate.'
    },
    summaryText: 'p\' is 25 mm above XY and p is 40 mm below XY.'
  };

  const fakeFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: JSON.stringify(mockSolution) }] } }]
    })
  });

  const res = await handleAiSolve(
    { question: 'Point P is 25 mm above HP and 40 mm in front of VP.' },
    { GEMINI_API_KEY: 'test-key-not-real' },
    fakeFetch
  );
  assert.equal(res.status, 200);
  assert.equal(res.data.ok, true);
  assert.equal(res.data.solution.card3_steps.length, 2);
  assert.equal(res.data.solution.card4_drawingProcedure.length, 2);
  assert.equal(res.data.solution.card6_verification.satisfiesOriginalQuestion, true);
});

await test('Handles upstream Gemini 429 rate limit cleanly', async () => {
  const fakeFetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
  const res = await handleAiSolve({ question: 'What is RF?' }, { GEMINI_API_KEY: 'test-key' }, fakeFetch);
  assert.equal(res.status, 429);
  assert.equal(res.data.code, 'AI_RATE_LIMITED');
});

console.log(`\nALL ${passed} V3.7.0 AI SERVICE TESTS PASSED!`);
