import { CATEGORIES, SEVERITIES } from './config.js';
import { classifyIssue, photoMatchesDescription, photoValidationMessage } from './classifier.js';
import { $, el, notice } from './dom.js';
export function initClassification() {
  let current = null, version = 0;
  const box = $('classification');
  function invalidate() { version++; current = null; box.replaceChildren(); }
  $('description').addEventListener('input', invalidate);
  $('photo').addEventListener('change', invalidate);
  document.addEventListener('photo-edited', invalidate);
  function select(label, values, value) {
    const wrap = el('label', label), input = el('select');
    values.forEach(v => { const o = el('option', v); o.value = v; input.append(o); });
    input.value = value; wrap.append(input); return { wrap, input };
  }
  async function suggest(photo) {
    const description = $('description').value.trim();
    if (!description) throw new Error('Enter a description first.');
    if (photo && !photoMatchesDescription(window.civicPhotoAssessment, description)) {
      throw new Error(photoValidationMessage + ' The photo appears to show a different issue category. Check the description or replace the photo.');
    }
    if (current) return current;
    const token = ++version;
    box.replaceChildren(el('p', 'Classifying… This may take up to 15 seconds.'));
    const result = await classifyIssue(description, photo);
    if (token !== version) throw new Error('Report changed. Please classify again.');
    current = { ...result };
    const category = select('Category (editable)', CATEGORIES, result.category);
    const severity = select('Severity (editable)', SEVERITIES, result.severity);
    category.input.onchange = () => { current.category = category.input.value; current.reviewed = true; };
    severity.input.onchange = () => { current.severity = severity.input.value; };
    box.replaceChildren(el('p', 'Suggestion · ' + result.classifierSource + ' · confidence ' + Math.round(result.confidence*100) + '%'));
    if (result.confidence < 0.55) box.append(el('p', 'Needs human review', 'overdue'));
    box.append(category.wrap, severity.wrap, el('p', 'Severity uses description risk rules. You can change both fields.', 'hint'));
    return current;
  }
  $('classify').onclick = async () => {
    try { await suggest(window.civicPhotoData?.() || ''); notice('Classification ready. Review the suggestion.'); }
    catch (e) { notice(e.message, true); }
  };
  return { suggest, invalidate, isReady: () => current !== null };
}
