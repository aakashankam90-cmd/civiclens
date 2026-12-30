import { CATEGORIES, CONFIG } from './config.js';

const WORDS = {
  Pothole: ['pothole', 'road hole', 'crater', 'broken road', 'road crack', 'asphalt'],
  Garbage: ['garbage', 'trash', 'rubbish', 'litter', 'waste', 'dump', 'bin'],
  Streetlight: ['streetlight', 'street light', 'lamp post', 'lamp post', 'lamp out', 'dark street', 'light pole'],
  Drainage: ['drain', 'sewer', 'flood', 'waterlogging', 'water logging', 'blocked gutter', 'overflow']
};
export function ruleCategory(description) {
  const text = description.toLowerCase();
  const scores = Object.entries(WORDS).map(([category, words]) => ({
    category, score: words.filter(word => text.includes(word)).length
  })).sort((a, b) => b.score - a.score);
  const best = scores[0];
  if (!best.score) return { category: 'Other', confidence: 0.35, classifierSource: 'rules' };
  const tied = scores[1].score === best.score;
  return { category: best.category, confidence: tied ? 0.5 : Math.min(0.9, 0.6 + best.score * 0.1), classifierSource: 'rules' };
}
export function riskSeverity(description) {
  const text = description.toLowerCase();
  if (/\b(injury|injured|electrocution|live wire|collapse|life threatening|rescue)\b/.test(text)) return 'Critical';
  if (/\b(dangerous|flooding|sewage|accident|deep|major|blocked road)\b/.test(text)) return 'High';
  if (/\b(minor|small|slight|tiny)\b/.test(text)) return 'Low';
  return 'Medium';
}
const PROMPTS = ['a photo of a pothole in a road', 'a photo of garbage or litter', 'a photo of a broken streetlight', 'a photo of blocked drainage or flooding', 'a photo of another civic issue'];
export const PHOTO_LABELS = [
  ['Pothole', 'a photo of a pothole or damaged public road'],
  ['Garbage', 'a photo of dumped garbage or litter on a public street'],
  ['Streetlight', 'a photo of a broken streetlight or damaged public lamp post'],
  ['Drainage', 'a photo of a blocked drain, sewage or flooded street'],
  ['Other', 'a photo of damaged public infrastructure or a broken public bench'],
  [null, 'a selfie or portrait of a person'],
  [null, 'a photo of a pet or animal'],
  [null, 'a photo of food or a meal'],
  [null, 'a photo of an indoor object or furniture'],
  [null, 'a screenshot, document or text'],
  [null, 'a scenic landscape or ordinary nature photo'],
  [null, 'a photo of an ordinary car or vehicle'],
  [null, 'a photo of a normal street or building with no damage']
];

// CLIP scores are relative to these prompts, not calibrated probabilities.
// Reject only when an unrelated prompt clearly wins; ambiguous results go to review.
export function evaluatePhotoScores(scores) {
  const ranked = PHOTO_LABELS.map(([category, label]) => ({
    category, label, score: scores.find(s => s.label === label)?.score
  }));
  if (ranked.some(s => !Number.isFinite(s.score) || s.score < 0)) return { status: 'unverified' };
  const civic = ranked.filter(s => s.category).sort((a, b) => b.score - a.score);
  const other = ranked.filter(s => !s.category).sort((a, b) => b.score - a.score)[0];
  const best = civic[0];
  if (other.score >= 0.18 && other.score >= best.score * 1.5) return { status: 'invalid' };
  if (best.score < other.score * 1.25) return { status: 'review' };
  return { status: 'related', category: best.category, score: best.score,
    alternatives: Object.fromEntries(civic.map(s => [s.category, s.score])) };
}

export function photoMatchesDescription(assessment, description) {
  if (!assessment || assessment.status !== 'related' || assessment.score < 0.3) return true;
  const expected = ruleCategory(description);
  if (expected.category === 'Other' || expected.confidence < 0.7 || expected.category === assessment.category) return true;
  const expectedScore = assessment.alternatives?.[expected.category];
  return !Number.isFinite(expectedScore) || assessment.score < expectedScore * 2;
}

export async function assessPhoto(photoDataUrl) {
  if (!photoDataUrl || (typeof navigator !== 'undefined' && !navigator.onLine)) return { status: 'unverified' };
  let timer;
  try {
    const scores = await Promise.race([
      (async () => {
        const classifier = await getPipeline();
        return classifier(photoDataUrl, PHOTO_LABELS.map(([, label]) => label));
      })(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Model timed out')), Math.max(CONFIG.modelTimeoutMs, 60000)); })
    ]);
    return evaluatePhotoScores(scores);
  } catch { return { status: 'unverified' }; }
  finally { clearTimeout(timer); }
}

export const photoValidationMessage = 'Invalid image. Please choose a photo of the civic issue you are reporting.';
let pipelinePromise;
async function getPipeline() {
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2');
      env.allowLocalModels = false;
      return pipeline('zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', { dtype: 'q8', device: 'wasm' });
    })().catch(error => { pipelinePromise = undefined; throw error; });
  }
  return pipelinePromise;
}
export async function classifyIssue(description, photoDataUrl = '') {
  const fallback = { ...ruleCategory(description), severity: riskSeverity(description) };
  if (!photoDataUrl || (typeof navigator !== 'undefined' && !navigator.onLine)) return fallback;
  let timer;
  try {
    const result = await Promise.race([
      (async () => {
        const classifier = await getPipeline();
        const scores = await classifier(photoDataUrl, PROMPTS);
        const top = scores[0], index = PROMPTS.indexOf(top.label);
        if (index < 0 || !Number.isFinite(top.score)) throw new Error('Invalid model result');
        return { category: CATEGORIES[index], confidence: top.score, classifierSource: 'model', severity: fallback.severity };
      })(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Model timed out')), CONFIG.modelTimeoutMs); })
    ]);
    return result;
  } catch { return fallback; }
  finally { clearTimeout(timer); }
}
