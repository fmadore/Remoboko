// Accessible search box for a list of places: matching is pure, the combobox is DOM only.
import { el, iconSvg } from './remoboko.js';

const normalise = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Search {item, name, keywords}. Every word typed must occur in the name or
 * start a keyword; matches on the whole name come first. Accents are ignored.
 */
export function createMatcher(entries) {
  const index = entries.map(({ item, name, keywords = '' }) => ({
    item, name: normalise(name), words: normalise(keywords).split(/\s+/).filter(Boolean),
  }));
  return (text) => {
    const query = normalise(text.trim());
    if (query.length < 2) return [];
    const terms = query.split(/\s+/);
    const found = index.filter(({ name, words }) => terms.every((term) => name.includes(term) || words.some((word) => word.startsWith(term))));
    const byName = found.filter(({ name }) => name.includes(query));
    return byName.concat(found.filter((entry) => !byName.includes(entry))).map(({ item }) => item);
  };
}

/** Combobox with a listbox of results. entries: [{item, id, name, keywords, detail}]. */
export function createSearch({ entries, label, emptyMessage, onSelect }) {
  const match = createMatcher(entries);
  const byItem = new Map(entries.map((entry) => [entry.item, entry]));
  const input = el('input', {
    type: 'search', placeholder: `${label}…`, 'aria-label': label, autocomplete: 'off',
    role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'search-results', 'aria-autocomplete': 'list', disabled: true,
  });
  const results = el('ul', { id: 'search-results', role: 'listbox', 'aria-label': label, hidden: true });
  let matches = [];
  let active = -1;

  function updateActive() {
    [...results.children].forEach((option, index) => option.setAttribute('aria-selected', String(index === active)));
    const option = matches[active] && results.children[active];
    if (option) {
      input.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  function close() {
    results.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  }
  function select(item) {
    close();
    onSelect(item);
  }
  function open() {
    if (input.value.trim().length < 2) { close(); return; }
    matches = match(input.value);
    active = matches.length ? 0 : -1;
    results.replaceChildren(...(matches.length ? matches.map((item) => {
      const { id, name, detail } = byItem.get(item);
      const option = el('li', { role: 'option', id: `opt-${id}`, 'aria-selected': 'false' },
        el('span', {}, name), el('span', { class: 'muted' }, detail));
      // Keep focus in the combobox until selection; also support synthetic click.
      option.addEventListener('pointerdown', (event) => event.preventDefault());
      option.addEventListener('click', () => select(item));
      return option;
    }) : [el('li', { class: 'rb-search-empty', role: 'option', 'aria-disabled': 'true' }, emptyMessage)]));
    results.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    updateActive();
  }

  input.addEventListener('input', open);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (event) => {
    const arrow = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (results.hidden) {
      if (event.key === 'ArrowDown') { event.preventDefault(); open(); }
      return;
    }
    if (arrow) {
      event.preventDefault();
      if (matches.length) active = Math.max(0, Math.min(matches.length - 1, active + arrow));
      updateActive();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (matches[active]) select(matches[active]);
    } else if (event.key === 'Escape') { event.preventDefault(); close(); }
  });

  return {
    element: el('div', { class: 'rb-search' }, iconSvg('search'), input, results),
    enable() { input.disabled = false; },
    setValue(value) { input.value = value; close(); },
  };
}
