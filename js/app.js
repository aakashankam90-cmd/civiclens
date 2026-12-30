import { initIntake } from './intake.js';
import { initClassification } from './classification-ui.js';
import { storage } from './storage.js';
import { findDuplicates, addDuplicate } from './domain.js';
import { chooseDuplicate } from './duplicates-ui.js';
import { notice, $, el, button } from './dom.js';
import { createViews } from './views.js';
import { makeDemo } from './demo.js';
import { PROFILES, getProfile, signIn, signOut } from './profiles.js';

let active = 'report', currentId = null;
const views = createViews(navigate);
function navigate(view, id = null) {
  active = view; currentId = id;
  document.querySelectorAll('.view').forEach(node => { node.hidden = node.id !== view + '-view'; });
  document.querySelectorAll('[data-view]').forEach(node => {
    if (node.dataset.view === view) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  });
  notice();
  try {
    if (view === 'home') views.home();
    if (view === 'list') views.list();
    if (view === 'map') views.mapView();
    if (view === 'dashboard') views.dashboard();
    if (view === 'detail') views.detail(id);
    if (view === 'report') intake.initMap();
  } catch (error) { notice(error.message || 'Unable to load local data.', true); }
  window.scrollTo(0, 0);
}

const classification = initClassification();
const intake = initIntake(async report => {
  const reports = storage.all();
  const match = await chooseDuplicate(findDuplicates(reports, report), report);
  if (match === false) { notice('Submission cancelled.'); return false; }
  if (match) addDuplicate(reports, report, match);
  else reports.push(report);
  storage.save(reports);
  navigate('detail', match ? match.id : report.id);
  notice(match ? 'Report linked to the existing ticket.' : 'Report saved locally.');
  return true;
}, classification.suggest, classification.isReady);
window.addEventListener('load', () => { if (active === 'report' && getProfile()) intake.initMap(); });
document.querySelectorAll('[data-view]').forEach(node => node.addEventListener('click', () => navigate(node.dataset.view)));
function showSession() {
  const profile = getProfile();
  document.querySelector('.nav').hidden = !profile;
  $('session-info').hidden = !profile;
  $('data-actions').hidden = !profile;
  $('session-name').textContent = profile ? 'Demo · ' + profile.name : '';
  navigate(profile ? 'home' : 'login');
}
PROFILES.forEach(profile => {
  const card = el('article', '', 'card');
  card.append(el('h2', profile.name), el('p', profile.description),
    button('Sign in as ' + profile.name, () => { signIn(profile.id); showSession(); }, 'primary'));
  $('profiles').append(card);
});
$('sign-out').addEventListener('click', () => {
  signOut(); showSession(); notice('Signed out of the demo workspace.');
});
$('demo').addEventListener('click', () => {
  try {
    const all = storage.all();
    if (all.some(r => r.sample)) { notice('Sample reports are already loaded.'); return; }
    storage.save([...all, ...makeDemo()]);
    navigate('dashboard'); notice('Loaded 12 clearly labelled sample reports.');
  } catch (error) { notice(error.message, true); }
});
$('reset').addEventListener('click', () => {
  if (!confirm('Delete all CivicLens reports in this browser? This cannot be undone.')) return;
  try { storage.reset(); navigate('report'); notice('Local CivicLens data cleared.'); }
  catch (error) { notice(error.message, true); }
});
showSession();
