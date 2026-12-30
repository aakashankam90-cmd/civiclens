import test from 'node:test';
import assert from 'node:assert/strict';
import { ruleCategory, riskSeverity, classifyIssue, PHOTO_LABELS, evaluatePhotoScores, photoMatchesDescription, assessPhoto } from '../js/classifier.js';
test('keyword categories and confidence are deterministic', () => {
  for (const [text, category] of [['road crater','Pothole'], ['trash and litter','Garbage'],
    ['broken street light','Streetlight'], ['blocked gutter','Drainage'], ['bench','Other']]) {
    assert.equal(ruleCategory(text).category, category);
  }
  assert.ok(ruleCategory('bench').confidence < 0.55);
  assert.ok(ruleCategory('pothole trash').confidence < 0.55);
});
test('severity uses risk keywords with highest risk first', () => {
  assert.equal(riskSeverity('small pothole near live wire'), 'Critical');
  assert.equal(riskSeverity('deep pothole'), 'High');
  assert.equal(riskSeverity('small crack'), 'Low');
  assert.equal(riskSeverity('garbage'), 'Medium');
});
test('no photo uses rules without loading a model', async () => {
  const result = await classifyIssue('trash beside the bin');
  assert.equal(result.classifierSource, 'rules');
  assert.equal(result.category, 'Garbage');
});

function scoresFor(values) {
  return PHOTO_LABELS.map(([category, label], index) => ({ label, score: values[index] ?? 0.01 }));
}
test('clearly unrelated images are rejected and civic photos remain usable', () => {
  assert.equal(evaluatePhotoScores(scoresFor({ 0: 0.05, 5: 0.7 })).status, 'invalid');
  const related = evaluatePhotoScores(scoresFor({ 0: 0.72, 1: 0.1, 5: 0.03 }));
  assert.equal(related.status, 'related');
  assert.equal(related.category, 'Pothole');
  assert.equal(photoMatchesDescription(related, 'Deep pothole in the road'), true);
  assert.equal(photoMatchesDescription(related, 'Garbage beside the bin'), false);
});
test('uncertain or unavailable image checks require review', async () => {
  assert.equal(evaluatePhotoScores(scoresFor({ 0: 0.17, 5: 0.16 })).status, 'review');
  assert.equal(evaluatePhotoScores([]).status, 'unverified');
  assert.equal((await assessPhoto('')).status, 'unverified');
  assert.equal(photoMatchesDescription({ status: 'unverified' }, 'pothole'), true);
});
