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
