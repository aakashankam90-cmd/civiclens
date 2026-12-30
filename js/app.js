import { initIntake } from './intake.js';
import { initClassification } from './classification-ui.js';
import { storage } from './storage.js';
import { findDuplicates, addDuplicate } from './domain.js';
import { chooseDuplicate } from './duplicates-ui.js';
import { notice } from './dom.js';

const classification = initClassification();
const intake = initIntake(async report => {
  const reports = storage.all();
  const match = await chooseDuplicate(findDuplicates(reports, report), report);
  if (match === false) { notice('Submission cancelled.'); return false; }
  if (match) addDuplicate(reports, report, match);
  else reports.push(report);
  storage.save(reports);
  notice(match ? 'Report linked to the existing ticket.' : 'Report saved locally.');
  return true;
}, classification.suggest);
window.addEventListener('load', intake.initMap);
