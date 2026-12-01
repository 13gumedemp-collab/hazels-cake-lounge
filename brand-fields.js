/* ============================================================
   Hazel's Cake Lounge / branded form fields
   The browser draws its own calendar and its own "please fill in this field"
   bubble, in its own colours. These replace both with the site's own.
   ============================================================ */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LONG_DOW = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const pad = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k) => new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d); };
// The same day next month, or the last day of it when that day does not exist.
const addMonths = (k, n) => {
  const d = fromKey(k);
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0);
  return toKey(new Date(last.getFullYear(), last.getMonth(), Math.min(d.getDate(), last.getDate())));
};
const weekday = (k) => (fromKey(k).getDay() + 6) % 7; // weeks start on Monday
const pretty = (k) => `${Number(k.slice(8, 10))} ${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
const isKey = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k || '');

const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
let ids = 0;
let openPicker = null; // the one picker on screen, if any

/* ---- The calendar panel -------------------------------------------------- */
let panel = null;
let backdrop = null;

function buildPanel() {
  backdrop = document.createElement('div');
  backdrop.className = 'dp__backdrop';
  backdrop.hidden = true;
  panel = document.createElement('div');
  panel.className = 'dp';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Choose a date');
  document.body.append(backdrop, panel);
  panel.addEventListener('click', onPanelClick);
  panel.addEventListener('keydown', onPanelKey);
  backdrop.addEventListener('click', () => hide(false));
}

function render(p, focusDay = false) {
  const { input } = p;
  const min = isKey(input.min) ? input.min : '';
  const max = isKey(input.max) ? input.max : '';
  const off = (k) => (min && k < min) || (max && k > max);
  const year = Number(p.month.slice(0, 4));
  const month = Number(p.month.slice(5, 7)) - 1;
  const today = toKey(new Date());
  const value = nativeValue.get.call(input);
  const monthOff = (y, m) => {
    const first = `${y}-${pad(m + 1)}-01`;
    return (min && toKey(new Date(y, m + 1, 0)) < min) || (max && first > max);
  };
  const prev = new Date(year, month - 1, 1);
  const next = new Date(year, month + 1, 1);

  let body;
  if (p.choosing) {
    body = `<div class="dp__years">
        <button type="button" class="dp__nav" data-dp-year="${year - 1}" data-dp-dir="-1" aria-label="Previous year"${min && `${year - 1}-12-31` < min ? ' disabled' : ''}>${CHEVRON_LEFT}</button>
        <b>${year}</b>
        <button type="button" class="dp__nav" data-dp-year="${year + 1}" data-dp-dir="1" aria-label="Next year"${max && `${year + 1}-01-01` > max ? ' disabled' : ''}>${CHEVRON_RIGHT}</button>
      </div>
      <div class="dp__months">${MONTHS.map((m, i) => `<button type="button" data-dp-month="${i}" class="${i === month ? 'is-active' : ''}" aria-label="${m} ${year}"${monthOff(year, i) ? ' disabled' : ''}>${m.slice(0, 3)}</button>`).join('')}</div>`;
  } else {
    const lead = weekday(`${p.month}-01`);
    const total = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < lead; i += 1) cells.push('<span></span>');
    for (let d = 1; d <= total; d += 1) {
      const key = `${p.month}-${pad(d)}`;
      const classes = ['dp__day', key === today ? 'is-today' : '', key === value ? 'is-chosen' : ''].filter(Boolean).join(' ');
      cells.push(`<button type="button" class="${classes}" data-dp-day="${key}" tabindex="${key === p.focus ? 0 : -1}" aria-label="${LONG_DOW[weekday(key)]}, ${pretty(key)}"${key === value ? ' aria-current="date"' : ''}${off(key) ? ' disabled' : ''}>${d}</button>`);
    }
    body = `<div class="dp__grid">${DOW.map((d) => `<span class="dp__dow" aria-hidden="true">${d}</span>`).join('')}${cells.join('')}</div>`;
  }

  panel.innerHTML = `
    <div class="dp__head">
      ${p.choosing ? '' : `<button type="button" class="dp__nav" data-dp-step="-1" aria-label="Previous month"${monthOff(prev.getFullYear(), prev.getMonth()) ? ' disabled' : ''}>${CHEVRON_LEFT}</button>`}
      <button type="button" class="dp__title" data-dp-choose aria-expanded="${p.choosing}" aria-live="polite">${p.choosing ? 'Choose a month' : `${MONTHS[month]} ${year}`}${CARET}</button>
      ${p.choosing ? '' : `<button type="button" class="dp__nav" data-dp-step="1" aria-label="Next month"${monthOff(next.getFullYear(), next.getMonth()) ? ' disabled' : ''}>${CHEVRON_RIGHT}</button>`}
    </div>
    ${body}
    <div class="dp__foot">
      ${off(today) || p.choosing ? '' : `<button type="button" data-dp-day="${today}">Today</button>`}
      ${value && !input.required && !p.choosing ? '<button type="button" data-dp-clear>Clear</button>' : ''}
      <button type="button" data-dp-close>${p.choosing ? 'Back' : 'Close'}</button>
    </div>`;
  if (focusDay) panel.querySelector(`[data-dp-day="${p.focus}"].dp__day`)?.focus({ preventScroll: true });
}

const CHEVRON_LEFT = '<svg viewBox="0 0 8 14" width="8" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M7 1L1 7l6 6"/></svg>';
const CHEVRON_RIGHT = '<svg viewBox="0 0 8 14" width="8" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M1 1l6 6-6 6"/></svg>';
const CARET = '<svg class="dp__caret" viewBox="0 0 14 8" width="10" height="6" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 1l6 6 6-6"/></svg>';
const ICON = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="2.5" y="4" width="15" height="13.5" rx="2"/><path d="M2.5 8.2h15M6.5 2v3.6M13.5 2v3.6"/></svg>';

// A sheet from the bottom on a phone, where a thumb can reach it. Beside the
// field everywhere else, flipped above it when there is no room underneath.
function place() {
  if (!openPicker) return;
  const { trigger } = openPicker;
  const width = document.documentElement.clientWidth;
  const height = window.visualViewport?.height ?? innerHeight;
  const sheet = width < 640 || height < 420;
  panel.classList.toggle('dp--sheet', sheet);
  backdrop.hidden = !sheet;
  panel.style.left = ''; panel.style.top = '';
  if (sheet) return;
  const box = trigger.getBoundingClientRect();
  const w = panel.offsetWidth;
  const h = panel.offsetHeight;
  const below = height - box.bottom - 12;
  const top = below >= h || below >= box.top - 12 ? box.bottom + 8 : box.top - h - 8;
  panel.style.left = `${Math.max(12, Math.min(box.left, width - w - 12))}px`;
  panel.style.top = `${Math.max(12, Math.min(top, height - h - 12))}px`;
}

function show(p) {
  if (p.input.disabled) return;
  if (!panel) buildPanel();
  if (openPicker) hide(false);
  const value = nativeValue.get.call(p.input);
  const today = toKey(new Date());
  let start = isKey(value) ? value : today;
  if (isKey(p.input.min) && start < p.input.min) start = p.input.min;
  if (isKey(p.input.max) && start > p.input.max) start = p.input.max;
  p.month = start.slice(0, 7);
  p.focus = start;
  p.choosing = false;
  openPicker = p;
  p.trigger.setAttribute('aria-expanded', 'true');
  p.wrap.classList.add('is-open');
  panel.hidden = false;
  render(p);
  place();
  panel.classList.remove('is-in');
  requestAnimationFrame(() => {
    panel.classList.add('is-in');
    panel.querySelector(`.dp__day[data-dp-day="${p.focus}"]`)?.focus({ preventScroll: true });
  });
}

function hide(refocus = true) {
  const p = openPicker;
  if (!p) return;
  openPicker = null;
  p.trigger.setAttribute('aria-expanded', 'false');
  p.wrap.classList.remove('is-open');
  panel.hidden = true;
  backdrop.hidden = true;
  if (refocus) p.trigger.focus({ preventScroll: true });
}

function choose(p, key) {
  p.input.value = key;
  p.input.dispatchEvent(new Event('input', { bubbles: true }));
  p.input.dispatchEvent(new Event('change', { bubbles: true }));
  hide();
}

function onPanelClick(e) {
  const p = openPicker;
  const b = e.target.closest('button');
  if (!p || !b) return;
  // Redrawing removes the button that was clicked, so anything listening for a
  // click outside itself must not see it.
  e.stopPropagation();
  const d = b.dataset;
  if (d.dpDay) { choose(p, d.dpDay); return; }
  if (d.dpStep) {
    const n = new Date(Number(p.month.slice(0, 4)), Number(p.month.slice(5, 7)) - 1 + Number(d.dpStep), 1);
    p.month = toKey(n).slice(0, 7);
    p.focus = inRange(p, `${p.month}-01`);
    render(p);
    panel.querySelector(`[data-dp-step="${d.dpStep}"]`)?.focus({ preventScroll: true });
  } else if ('dpChoose' in d) {
    p.choosing = !p.choosing;
    render(p);
    panel.querySelector('[data-dp-choose]')?.focus({ preventScroll: true });
  } else if (d.dpYear) {
    p.month = `${d.dpYear}-${p.month.slice(5, 7)}`;
    render(p);
    panel.querySelector(`[data-dp-dir="${d.dpDir}"]`)?.focus({ preventScroll: true });
  } else if (d.dpMonth) {
    p.month = `${p.month.slice(0, 4)}-${pad(Number(d.dpMonth) + 1)}`;
    p.choosing = false;
    p.focus = inRange(p, `${p.month}-01`);
    render(p, true);
  } else if ('dpClear' in d) {
    choose(p, '');
    return;
  } else if ('dpClose' in d) {
    if (p.choosing) { p.choosing = false; render(p, true); } else { hide(); return; }
  }
  place();
}

// The nearest day to this one that may be chosen.
function inRange(p, key) {
  const { min, max } = p.input;
  if (isKey(min) && key < min) return min;
  if (isKey(max) && key > max) return max;
  return key;
}

function onPanelKey(e) {
  const p = openPicker;
  if (!p) return;
  if (e.key === 'Escape') {
    e.preventDefault(); e.stopPropagation();
    if (p.choosing) { p.choosing = false; render(p, true); place(); } else hide();
    return;
  }
  if (e.key === 'Tab') {
    // Kept inside while it is open, so the page behind never takes the focus.
    const stops = [...panel.querySelectorAll('button:not(:disabled)')].filter((b) => b.tabIndex >= 0);
    const at = stops.indexOf(document.activeElement);
    e.preventDefault(); e.stopPropagation();
    stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus({ preventScroll: true });
    return;
  }
  if (p.choosing || !document.activeElement?.classList.contains('dp__day')) return;
  const k = p.focus;
  const move = {
    ArrowLeft: () => addDays(k, -1), ArrowRight: () => addDays(k, 1), ArrowUp: () => addDays(k, -7), ArrowDown: () => addDays(k, 7),
    Home: () => addDays(k, -weekday(k)), End: () => addDays(k, 6 - weekday(k)),
    PageUp: () => addMonths(k, e.shiftKey ? -12 : -1), PageDown: () => addMonths(k, e.shiftKey ? 12 : 1),
  }[e.key];
  if (!move) return;
  e.preventDefault(); e.stopPropagation();
  p.focus = inRange(p, move());
  p.month = p.focus.slice(0, 7);
  render(p, true);
  place();
}

addEventListener('resize', place);
addEventListener('scroll', place, { capture: true, passive: true });
window.visualViewport?.addEventListener('resize', place);
document.addEventListener('pointerdown', (e) => {
  if (openPicker && !panel.contains(e.target) && !openPicker.wrap.contains(e.target)) hide(false);
});
document.addEventListener('keydown', (e) => {
  if (openPicker && e.key === 'Escape' && !panel.contains(e.target)) { e.preventDefault(); e.stopPropagation(); hide(); }
}, true);

/* ---- Putting it on a field ----------------------------------------------- */
function enhance(input) {
  if (input.dataset.enhanced) return;
  input.dataset.enhanced = '1';
  const n = (ids += 1);
  const wrap = document.createElement('div');
  wrap.className = 'cdate';
  input.before(wrap);
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cdate__trigger';
  trigger.setAttribute('data-cursor', 'link');
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.innerHTML = `<span class="cdate__label" id="cdate-${n}"></span><span class="cdate__icon">${ICON}</span>`;
  wrap.append(input, trigger);
  input.classList.add('cdate__native');
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');

  const name = wrap.closest('.field')?.querySelector(':scope > span');
  if (name) {
    if (!name.id) name.id = `cdate-name-${n}`;
    trigger.setAttribute('aria-labelledby', `${name.id} cdate-${n}`);
  }
  const label = trigger.querySelector('.cdate__label');
  const sync = () => {
    const v = nativeValue.get.call(input);
    label.textContent = isKey(v) ? pretty(v) : 'Choose a date';
    label.classList.toggle('is-placeholder', !isKey(v));
  };
  // Other code sets the date by assigning to .value, which fires no event.
  Object.defineProperty(input, 'value', {
    configurable: true,
    get() { return nativeValue.get.call(this); },
    set(v) { nativeValue.set.call(this, v); sync(); },
  });
  const p = { input, trigger, wrap };
  trigger.addEventListener('click', () => { if (openPicker === p) hide(); else show(p); });
  trigger.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); show(p); } });
  // Tapping the label reaches the hidden field, so hand it on.
  input.addEventListener('focus', () => trigger.focus({ preventScroll: true }));
  input.addEventListener('click', (e) => { e.preventDefault(); show(p); });
  input.addEventListener('change', sync);
  input.form?.addEventListener('reset', () => setTimeout(sync));
  addEventListener('pageshow', sync);
  sync();
}

export function enhanceDates(root = document) {
  root.querySelectorAll('input[type="date"]').forEach(enhance);
}
window.hclEnhanceDates = enhanceDates;

/* ---- Missing answers -----------------------------------------------------
   Said under the field in the site's own words instead of in a browser bubble.
   A form that checks itself (novalidate) never reaches this. */
function wording(el) {
  const v = el.validity;
  if (v.valueMissing) return el.type === 'date' ? 'Please choose a date.' : el.tagName === 'SELECT' ? 'Please choose one.' : 'Please fill this in.';
  if (v.typeMismatch && el.type === 'email') return 'Please enter a full email address.';
  if (v.tooShort) return `Please use at least ${el.minLength} characters.`;
  if (v.rangeUnderflow && isKey(el.min)) return `Please choose ${pretty(el.min)} or later.`;
  return 'Please check this.';
}
let firstInvalid = null;
document.addEventListener('invalid', (e) => {
  const el = e.target;
  const box = el.closest?.('.field');
  if (!box) return; // a lone tick box keeps the browser's own message
  e.preventDefault();
  box.classList.add('has-error');
  let note = box.querySelector(':scope > .field__error');
  if (!note) { note = document.createElement('p'); note.className = 'field__error'; box.append(note); }
  note.textContent = wording(el);
  const clear = () => { box.classList.remove('has-error'); note.remove(); el.removeEventListener('input', clear); el.removeEventListener('change', clear); };
  el.addEventListener('input', clear);
  el.addEventListener('change', clear);
  if (firstInvalid) return;
  firstInvalid = el;
  setTimeout(() => {
    const to = box.querySelector('.cselect__trigger, .cdate__trigger') || firstInvalid;
    firstInvalid = null;
    to.scrollIntoView({ block: 'center' });
    to.focus({ preventScroll: true });
  });
}, true);
