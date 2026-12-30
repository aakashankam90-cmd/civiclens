import { CONFIG } from './config.js';
import { el, button } from './dom.js';
import { slaState } from './domain.js';
const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
const GLYPHS = { Reported: '●', Triaged: 'T', Assigned: 'A', 'In Progress': '▶', Resolved: '✓' };
export function createIssueMap(container, reports, open) {
  if (!window.L) {
    container.replaceChildren(el('p', 'Map library unavailable. Check your connection. Coordinates remain available in ticket details.'));
    return null;
  }
  const map = L.map(container).setView(window.civicLocation || CONFIG.center, window.civicLocation ? 16 : 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 19
  }).addTo(map);
  const bounds = [];
  reports.filter(r => !r.duplicateOf).forEach(r => {
    const shape = r.status === 'Resolved' ? 'square' : r.status === 'Reported' ? '' : 'diamond';
    const severity = SEVERITIES.includes(r.severity) ? r.severity : 'Low';
    const pin = el('div', '', 'pin ' + shape + ' severity-' + severity);
    pin.append(el('span', GLYPHS[r.status] || '●'));
    const icon = L.divIcon({ html: pin.outerHTML, className: '', iconSize: [24,24], iconAnchor: [12,12] });
    const popup = el('div');
    popup.append(el('strong', r.category + ' · ' + severity), el('p', r.status + ' · ' + slaState(r).label),
      button('View ticket', () => open(r.id)));
    L.marker([r.lat, r.lng], { icon, title: r.category + ', ' + severity + ' severity, ' + r.status }).addTo(map).bindPopup(popup);
    bounds.push([r.lat, r.lng]);
  });
  if (bounds.length && !window.civicLocation) map.fitBounds(bounds, { padding: [30,30], maxZoom: 15 });
  let moved = false;
  map.on('dragstart zoomstart', () => { moved = true; });
  const onLocation = e => { if (!moved) map.setView(e.detail, 16); };
  window.addEventListener('civic-location-ready', onLocation);
  map.on('unload', () => window.removeEventListener('civic-location-ready', onLocation));
  return map;
}
export function mapLegend() {
  const legend = el('div', '', 'legend');
  SEVERITIES.forEach(name => legend.append(el('span', name, 'badge ' + name)));
  Object.entries(GLYPHS).forEach(([status, glyph]) => {
    const label = status === 'Resolved' ? status : glyph + ' ' + status;
    legend.append(el('span', label, 'badge status-' + status.replaceAll(' ', '-')));
  });
  return legend;
}
