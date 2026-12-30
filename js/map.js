import { CONFIG } from './config.js';
import { el, button } from './dom.js';
import { slaState } from './domain.js';
const COLORS = { Low: '#91c997', Medium: '#f1ce62', High: '#f5a05b', Critical: '#e77773' };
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
    const pin = el('div', '', 'pin ' + shape), glyph = el('span', GLYPHS[r.status]);
    pin.style.backgroundColor = COLORS[r.severity]; pin.append(glyph);
    const icon = L.divIcon({ html: pin.outerHTML, className: '', iconSize: [24,24], iconAnchor: [12,12] });
    const popup = el('div');
    popup.append(el('strong', r.category + ' · ' + r.severity), el('p', r.status + ' · ' + slaState(r).label),
      button('View ticket', () => open(r.id)));
    L.marker([r.lat, r.lng], { icon, title: r.category + ', ' + r.status }).addTo(map).bindPopup(popup);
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
  Object.entries(COLORS).forEach(([name, color]) => {
    const badge = el('span', name, 'badge'); badge.style.backgroundColor = color; legend.append(badge);
  });
  Object.entries(GLYPHS).forEach(([status, glyph]) => legend.append(el('span', glyph + ' ' + status, 'badge')));
  return legend;
}
