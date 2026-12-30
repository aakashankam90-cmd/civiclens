import { CONFIG, CATEGORIES, SEVERITIES, STATUSES, DEPARTMENTS } from './config.js';
import { slaState, transition, citizenResponse, mergeReports, unmergeReport, slaDue, historyEntry } from './domain.js';
import { storage } from './storage.js';
import { $, el, button, notice } from './dom.js';
import { createIssueMap, mapLegend, mapReports } from './map.js';
import { getProfile } from './profiles.js';

function selectField(label, values, selected) {
  const wrap = el('label', label), input = el('select');
  values.forEach(v => { const option = el('option', v); option.value = v; input.append(option); });
  input.value = selected; wrap.append(input); return { wrap, input };
}
function title(kicker, heading, description) {
  const box = el('div');
  box.append(el('div', kicker, 'eyebrow'), el('h1', heading), el('p', description, 'intro'));
  return box;
}
function badges(r) {
  const box = el('div');
  box.append(el('span', r.status, 'badge status-' + r.status.replaceAll(' ', '-')), el('span', r.severity, 'badge ' + r.severity),
    el('span', r.category, 'badge'));
  return box;
}
function timeLabel(r) {
  const state = slaState(r);
  const node = el('p', state.label, state.overdue ? 'overdue' : 'hint');
  node.dataset.slaId = r.id;
  return node;
}
function date(value) { return new Date(value).toLocaleString(); }
const DEFAULT_DEPT = { Pothole: 'Roads/PW', Garbage: 'Sanitation', Streetlight: 'Electrical', Drainage: 'Drainage/Water', Other: 'Roads/PW' };

export function createViews(navigate) {
  let map = null;
  const filters = { status: 'All', category: 'All', severity: 'All', ward: 'All', overdue: false };
  function open(id) { navigate('detail', id); }
  function mutate(id, action) {
    try {
      const reports = storage.all(), report = reports.find(r => r.id === id);
      if (!report) throw new Error('Ticket no longer exists.');
      action(report, reports); storage.save(reports);
      notice('Ticket updated.'); detail(id);
    } catch (error) { notice(error.message, true); }
  }
  function card(r) {
    const node = el('article', '', 'card');
    node.append(badges(r), el('h3', r.category + ' issue'), el('p', r.description),
      el('p', (r.ward || 'Ward not supplied') + ' · ' + date(r.createdAt), 'hint'),
      timeLabel(r), button('View ticket', () => open(r.id)));
    return node;
  }
  function list() {
    const root = $('list-view'), reports = storage.all().filter(r => !r.duplicateOf);
    root.replaceChildren(title('PUBLIC REGISTER', 'Issue register', 'Browse neighbourhood reports and track their progress.'));
    const controls = el('div', '', 'filters'), cards = el('div', '', 'cards');
    const render = () => {
      const matches = reports.filter(r => (filters.status === 'All' || r.status === filters.status) &&
        (filters.category === 'All' || r.category === filters.category) &&
        (filters.severity === 'All' || r.severity === filters.severity) &&
        (filters.ward === 'All' || r.ward === filters.ward) && (!filters.overdue || slaState(r).overdue));
      cards.replaceChildren(...(matches.length ? matches.map(card) : [el('p', 'No reports match these filters.', 'hint')]));
    };
    for (const [key, label, values] of [
      ['status', 'Status', STATUSES], ['category', 'Category', CATEGORIES], ['severity', 'Severity', SEVERITIES],
      ['ward', 'Ward', [...new Set(reports.map(r => r.ward).filter(Boolean))].sort()]
    ]) {
      const field = selectField(label, ['All', ...values], filters[key]);
      if (!field.input.value) { filters[key] = 'All'; field.input.value = 'All'; }
      field.input.onchange = () => { filters[key] = field.input.value; render(); };
      controls.append(field.wrap);
    }
    const overdue = el('label', 'Overdue only '), check = el('input');
    check.type = 'checkbox'; check.className = 'radio'; check.checked = filters.overdue;
    check.onchange = () => { filters.overdue = check.checked; render(); }; overdue.append(check); controls.append(overdue);
    root.append(controls, cards); render();
  }
  function mapView() {
    if (map) { map.remove(); map = null; }
    const root = $('map-view'), container = el('div', '', 'map large');
    container.setAttribute('aria-label', 'Map of civic issues');
    const reports = storage.all(), located = mapReports(reports);
    const unlocated = reports.filter(r => !r.duplicateOf).length - located.length;
    const tools = el('div', '', 'actions');
    tools.append(el('p', located.length + ' mapped ' + (located.length === 1 ? 'issue' : 'issues'), 'hint'));
    const fit = button('Show all issues', () => map?.showAllIssues());
    fit.disabled = !located.length;
    tools.append(fit);
    root.replaceChildren(title('GEOGRAPHIC VIEW', 'Live issue map',
      'Select a marker to open its ticket. Nearby issues may share a marker.'), mapLegend(), tools);
    if (!located.length) root.append(el('p', 'No registered issues with valid coordinates yet.', 'hint'));
    if (unlocated) root.append(el('p', unlocated + ' tickets have no valid coordinates and cannot be mapped.', 'hint'));
    root.append(container);
    const key = $('map-feature-key').cloneNode(true);
    key.removeAttribute('id');
    root.append(key);
    map = createIssueMap(container, reports, open);
    const currentMap = map;
    if (currentMap) requestAnimationFrame(() => currentMap.showAllIssues());
  }
  window.addEventListener('storage', event => {
    if ((event.key === CONFIG.storageKey || event.key === null) && !$('map-view').hidden) {
      try { mapView(); } catch (error) { notice(error.message, true); }
    }
  });
  function detail(id) {
    const root = $('detail-view'), reports = storage.all(), r = reports.find(x => x.id === id);
    root.replaceChildren();
    if (!r) { root.append(el('p', 'Ticket not found.')); return; }
    const role = getProfile()?.name;
    root.append(button('Back to register', () => navigate('list')),
      title('TICKET DETAILS', r.category + ' issue', 'Reference ' + r.id), badges(r), timeLabel(r));
    const panel = el('article', '', 'panel');
    panel.append(el('h2', 'Issue information'), el('p', r.description),
      el('p', 'Ward · ' + (r.ward || 'Not supplied')), el('p', 'Location · ' + r.lat.toFixed(6) + ', ' + r.lng.toFixed(6)),
      el('p', 'Department · ' + (r.department || 'Awaiting assignment')),
      el('p', 'Reports linked · ' + r.reportCount),
      el('p', 'Classification · ' + r.classifierSource + ' · ' + Math.round(r.confidence*100) + '%'));
    if (r.confidence < 0.55 && !r.reviewed) panel.append(el('p', 'Needs human review', 'overdue'));
    if (['review', 'unverified'].includes(r.photoVerification)) {
      panel.append(el('p', 'Photo relevance needs human review.', 'hint'));
    }
    if (role === 'Ward Coordinator' && r.contact) panel.append(el('p', 'Private contact · ' + r.contact));
    if (['browser-camera-gps', 'device-camera-gps'].includes(r.photoCapture?.source)) {
      const c = r.photoCapture;
      panel.append(el('p', 'GPS camera capture · ' + date(c.capturedAt) +
        ' · ' + c.lat.toFixed(6) + ', ' + c.lng.toFixed(6) +
        ' · accuracy ±' + Math.round(c.accuracyMeters) + ' m', 'hint'));
    }
    if (r.photoDataUrl) {
      const img = el('img', '', 'detail-photo'); img.src = r.photoDataUrl; img.alt = 'Submitted issue evidence'; panel.append(img);
    }
    if (r.resolutionNote) panel.append(el('p', 'Resolution note · ' + r.resolutionNote));
    if (r.duplicateOf) panel.append(button('Open parent ticket', () => open(r.duplicateOf)));
    const children = reports.filter(x => x.duplicateOf === r.id);
    if (children.length) {
      panel.append(el('h3', 'Linked reports'));
      children.forEach(c => panel.append(button(c.category + ' · ' + c.id.slice(0,8), () => open(c.id))));
    }
    root.append(panel);
    const tools = el('section', '', 'panel'); tools.append(el('h2', 'Actions'));
    const actions = el('div', '', 'actions');
    if (role === 'Ward Coordinator' && r.duplicateOf) {
      actions.append(button('Unmerge report', () => mutate(id, (item, all) => unmergeReport(all, item))));
    } else if (!r.duplicateOf) {
      if (role === 'Ward Coordinator' && r.status !== 'Resolved') {
        const category = selectField('Category', CATEGORIES, r.category);
        const severity = selectField('Severity', SEVERITIES, r.severity);
        const department = selectField('Department', DEPARTMENTS, r.department || DEFAULT_DEPT[r.category]);
        tools.append(category.wrap, severity.wrap, department.wrap);
        const options = () => ({ category: category.input.value, severity: severity.input.value, department: department.input.value });
        actions.append(button('Save assessment', () => mutate(id, item => {
          const o = options(); item.category = o.category; item.reviewed = true;
          item.severity = o.severity; item.department = o.department;
          item.slaDueAt = slaDue(item.createdAt, item.severity); historyEntry(item, 'Assessment updated', o.category + ' · ' + o.severity + ' · ' + o.department);
        })));
        const next = { Reported: 'Triaged', Triaged: 'Assigned' }[r.status];
        if (next) actions.append(button('Mark ' + next, () => mutate(id, item => transition(item, next, role, options())), 'primary'));
        const parents = reports.filter(x => !x.duplicateOf && x.id !== id && x.status !== 'Resolved');
        if (parents.length) {
          const target = selectField('Merge this ticket into', ['Select ticket', ...parents.map(x => x.id)], 'Select ticket');
          [...target.input.options].slice(1).forEach(o => {
            const p = parents.find(x => x.id === o.value); o.textContent = p.category + ' · ' + p.description.slice(0,60);
          });
          tools.append(target.wrap);
          actions.append(button('Merge into selected', () => mutate(id, (item, all) => {
            const parent = all.find(x => x.id === target.input.value);
            if (!parent) throw new Error('Select a target ticket.');
            mergeReports(all, item, parent);
          })));
        }
      }
      if (role === 'Field Department') {
        if (r.status === 'Assigned') actions.append(button('Start work', () => mutate(id, item => transition(item, 'In Progress', role)), 'primary'));
        if (r.status === 'In Progress') {
          const label = el('label', 'Resolution note'), input = el('textarea'); input.maxLength = 1000; label.append(input); tools.append(label);
          actions.append(button('Resolve ticket', () => mutate(id, item => transition(item, 'Resolved', role, { note: input.value })), 'primary'));
        }
      }
      if (role === 'Citizen' && r.status === 'Resolved') {
        const label = el('label', 'Reason for dispute'), input = el('textarea'); input.maxLength = 1000; label.append(input); tools.append(label);
        actions.append(button('Confirm fix', () => mutate(id, item => citizenResponse(item, true)), 'primary'),
          button('Dispute and reopen', () => mutate(id, item => citizenResponse(item, false, input.value))));
      }
    }
    if (!actions.children.length) tools.append(el('p', 'No actions available for this role and status.', 'hint'));
    tools.append(actions); root.append(tools);
    const timeline = el('section', '', 'panel'), entries = el('ol', '', 'timeline');
    timeline.append(el('h2', 'Ticket history'));
    r.history.forEach(h => entries.append(el('li', date(h.at) + ' · ' + h.action + (h.note ? ' · ' + h.note : ''))));
    timeline.append(entries); root.append(timeline);
  }
  function dashboard() {
    const root = $('dashboard-view'), all = storage.all(), roots = all.filter(r => !r.duplicateOf);
    const resolved = roots.filter(r => r.status === 'Resolved');
    const hours = resolved.map(r => {
      const last = [...r.history].reverse().find(h => h.action === 'Resolved');
      return last ? (Date.parse(last.at)-Date.parse(r.createdAt))/3600000 : 0;
    });
    const metrics = [
      ['Open', roots.length-resolved.length], ['Overdue', roots.filter(r => slaState(r).overdue).length],
      ['Resolved', resolved.length], ['Average resolution', hours.length ? (hours.reduce((a,b) => a+b,0)/hours.length).toFixed(1) + ' h' : '—'],
      ['Duplicates avoided', all.length-roots.length]
    ];
    const grid = el('div', '', 'metrics');
    metrics.forEach(([label, value]) => { const card = el('div', '', 'card'); card.append(el('div', label, 'hint'), el('div', String(value), 'metric')); grid.append(card); });
    root.replaceChildren(title('OPERATIONS OVERVIEW', 'Service dashboard', 'Current figures from this browser’s local register.'), grid);
    const breakdown = el('section', '', 'panel'); breakdown.append(el('h2', 'Status breakdown'));
    STATUSES.forEach(s => breakdown.append(el('p', s + ' · ' + roots.filter(r => r.status === s).length)));
    root.append(breakdown);
  }
  function home() {
    const root = $('home-view'), role = getProfile()?.name;
    const descriptions = {
      Citizen: 'Report an issue and track the progress of neighbourhood tickets.',
      'Ward Coordinator': 'Review incoming reports, assess severity and assign work.',
      'Field Department': 'Start assigned work and record completed repairs.'
    };
    root.replaceChildren(title('DEMO WORKSPACE', role + ' workspace', descriptions[role]));
    const actions = el('div', '', 'actions');
    if (role === 'Citizen') actions.append(button('Report an issue', () => navigate('report'), 'primary'));
    actions.append(button('Browse register', () => navigate('list')), button('View dashboard', () => navigate('dashboard')));
    root.append(actions);
    if (role === 'Citizen') return;
    const statuses = role === 'Ward Coordinator' ? ['Reported', 'Triaged'] : ['Assigned', 'In Progress'];
    const queue = storage.all().filter(r => !r.duplicateOf && statuses.includes(r.status));
    root.append(el('h2', 'Your work queue'));
    const cards = el('div', '', 'cards');
    cards.append(...(queue.length ? queue.map(card) : [el('p', 'No tickets are waiting in this queue.', 'hint')]));
    root.append(cards);
  }
  function refreshTimes() {
    const nodes = document.querySelectorAll('[data-sla-id]');
    if (!nodes.length) return;
    try {
      const reports = storage.all();
      nodes.forEach(node => {
        const report = reports.find(r => r.id === node.dataset.slaId);
        if (!report) return;
        const state = slaState(report);
        node.textContent = state.label;
        node.className = state.overdue ? 'overdue' : 'hint';
      });
    } catch { /* Navigation reports storage errors. */ }
  }
  setInterval(refreshTimes, 30000);
  return { list, mapView, detail, dashboard, home };
}
