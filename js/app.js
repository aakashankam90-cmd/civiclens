import { initIntake } from './intake.js';
import { storage } from './storage.js';
import { notice } from './dom.js';

const intake = initIntake(report => {
  storage.save([...storage.all(), report]);
  notice('Report saved locally.');
  return true;
}, () => ({ category: 'Other', severity: 'Medium', confidence: 0, classifierSource: 'rules' }));
window.addEventListener('load', intake.initMap);
