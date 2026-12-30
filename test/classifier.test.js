import test from 'node:test';
import assert from 'node:assert/strict';
import { ruleCategory, riskSeverity, classifyIssue } from '../js/classifier.js';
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
