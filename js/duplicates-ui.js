import { el, button } from './dom.js';
import { distanceMeters } from './domain.js';
export function chooseDuplicate(matches, candidate) {
  if (!matches.length) return Promise.resolve(null);
  return new Promise(resolve => {
    const dialog = el('dialog'), title = el('h2', 'Is this the same issue?');
    title.id = 'duplicate-title'; dialog.setAttribute('aria-labelledby', title.id);
    dialog.append(title, el('p', 'Nearby unresolved reports share your category. Link to one if it describes the same issue.'));
    let selected = matches[0];
    const group = el('fieldset'); group.append(el('legend', 'Nearby reports'));
    matches.forEach((r, i) => {
      const label = el('label'), radio = el('input');
      radio.type = 'radio'; radio.name = 'duplicate-choice'; radio.checked = i === 0;
      radio.className = 'radio'; radio.onchange = () => { selected = r; };
      label.append(radio, document.createTextNode(' ' + r.category + ' · ' + Math.round(distanceMeters(r,candidate)) + ' m · ' + r.description));
      group.append(label);
    });
    dialog.append(group);
    let answer = undefined;
    const actions = el('div', '', 'actions');
    const finish = value => { answer = value; dialog.close(); };
    actions.append(button('Yes, link report', () => finish(selected), 'primary'),
      button('No, create new ticket', () => finish(null)), button('Cancel', () => finish(false)));
    dialog.append(actions); document.body.append(dialog);
    dialog.addEventListener('close', () => { dialog.remove(); resolve(answer === undefined ? false : answer); }, { once: true });
    dialog.showModal();
  });
}
