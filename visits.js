/* ============================================================
   Hazel's Cake Lounge / anonymous visit counting
   Pages opened, time spent and what is pressed. No name, email, account or
   address is ever sent. The visit number is made in this tab and forgotten when
   it closes. Off for: the test sites, robots, anyone whose browser asks not to
   be tracked, and any device opened once with ?count=off (the owner's own).
   ============================================================ */
import { supabaseUrl as URL_BASE, supabasePublishableKey as KEY } from './storefront-config.js';

const LIVE = ['hazelscakelounge.co.za', 'www.hazelscakelounge.co.za'];
const PAGES = {
  '/': 'Home', '/menu': 'Menu', '/work': 'My Work', '/story': 'My Story', '/occasion-book': 'Occasion Book', '/save-date': 'Save a date',
  '/reviews': 'Community', '/contact': 'Contact', '/account': 'Account', '/privacy': 'Privacy', '/terms': 'Terms', '/messaging-terms': 'Messaging terms',
};
const path = (p) => p.replace(/\.html$/, '').replace(/\/(index)?$/, '') || '/';
const store = (box, key, value) => { try { if (value === undefined) return box.getItem(key); box.setItem(key, value); } catch { /* storage is switched off */ } return null; };
// Both storages can be blocked outright, so even reaching for them is guarded.
const safe = (name) => { try { return window[name]; } catch { return null; } };
const local = safe('localStorage'), session = safe('sessionStorage');

const ask = new URLSearchParams(location.search);
if (ask.get('count') === 'off') store(local, 'hcl-count-off', '1');
if (ask.get('count') === 'on') { try { local.removeItem('hcl-count-off'); } catch { /* fine */ } }

const allowed = LIVE.includes(location.hostname) && URL_BASE && KEY && local && session && window.crypto?.randomUUID
  && store(local, 'hcl-count-off') !== '1'
  && !navigator.webdriver && navigator.globalPrivacyControl !== true && navigator.doNotTrack !== '1'
  && !/bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i.test(navigator.userAgent);

function send(body) {
  try {
    fetch(`${URL_BASE}/rest/v1/rpc/record_visit`, {
      method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify({ p: body }),
    }).catch(() => {});
  } catch { /* counting must never disturb the page */ }
}

// Where the visit came from, as one plain word. The full address is not kept.
function source() {
  const from = (ask.get('source') || ask.get('utm_source') || '').toLowerCase();
  if (from === 'pamphlet_qr') return 'Flyer review code';
  if (from === 'qr') return 'QR code';
  let host = '';
  try { host = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ''; } catch { /* odd address */ }
  // Apps often hide where a link was opened, so the app itself or the link's own mark says it.
  const agent = navigator.userAgent;
  const app = /Instagram/i.test(agent) || ask.has('igsh') || ask.has('igshid') ? 'instagram' : /FBAN|FBAV|FB_IAB/.test(agent) || ask.has('fbclid') ? 'facebook' : /tiktok|musical_ly|BytedanceWebview/i.test(agent) || ask.has('ttclid') ? 'tiktok' : ask.has('gclid') ? 'google.' : '';
  const text = `${from} ${host} ${app}`;
  const known = [[/instagram/, 'Instagram'], [/facebook|fb\.|messenger/, 'Facebook'], [/whatsapp|wa\.me/, 'WhatsApp'], [/tiktok/, 'TikTok'], [/youtu/, 'YouTube'], [/google\.|googlequicksearch|^google/, 'Google'], [/bing\./, 'Bing'], [/mail|outlook|email/, 'Email']];
  const hit = known.find(([test]) => test.test(text.trim()));
  if (hit) return hit[1];
  if (!host || LIVE.includes(host)) return 'Direct';
  return 'Other website';
}
function device() {
  const touch = matchMedia('(pointer: coarse)').matches;
  if (!touch) return 'computer';
  return Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
}

// What was pressed, named from a fixed list and from page addresses. The words
// on the screen are never read, so nothing a customer typed or saved can be sent.
const PRESSED = [
  ['#floatEnquire', 'Enquire button, floating'], ['#lightboxEnquire', 'Enquire from a photo'], ['#enqQuickSubmit', 'Enquiry send button'], ['.enq__next', 'Enquiry next step'], ['.enq__close', 'Enquiry closed'],
  ['[data-enquire]', 'Enquire button'], ['a.btn[href*="/contact"]', 'Enquire button'], ['.work-item__open', 'Gallery photo'], ['.workfilter__btn', 'Gallery filter'], ['.rating__star', 'Review stars'],
  ['#reviewForm [type="submit"]', 'Review send button'], ['#addOccasionForm [type="submit"]', 'Save a date button'], ['#addOccasion, .occ-add', 'Add another date'], ['#menuToggle', 'Menu button'],
  ['[data-cal-step], [data-cal-picker]', 'Account calendar'], ['[data-reorder]', 'Order this again'], ['.carousel-dot, .mcarousel__btn', 'Picture carousel'],
];
function label(el) {
  const card = el.closest('.card__enquire');
  if (card) return `Enquire: ${card.dataset.product || 'menu'}`;
  const tab = el.closest('[data-account-tab]');
  if (tab) return `Account tab: ${tab.dataset.accountTab}`;
  for (const [match, name] of PRESSED) if (el.closest(match)) return name;
  const link = el.closest('a[href]');
  if (!link) return '';
  const href = link.getAttribute('href');
  if (/^tel:/i.test(href)) return 'Phone number';
  if (/^mailto:/i.test(href)) return 'Email address';
  let to;
  try { to = new URL(link.href); } catch { return ''; }
  if (/whatsapp|wa\.me/.test(to.hostname)) return 'WhatsApp';
  if (/instagram/.test(to.hostname)) return 'Instagram';
  if (/facebook/.test(to.hostname)) return 'Facebook';
  if (to.origin !== location.origin) return 'Another website';
  const page = PAGES[path(to.pathname)];
  return page && path(to.pathname) !== path(location.pathname) ? `Page link: ${page}` : '';
}

if (allowed) {
  const id = crypto.randomUUID();
  let visit = store(session, 'hcl-visit');
  if (!visit) { visit = crypto.randomUUID(); store(session, 'hcl-visit', visit); store(session, 'hcl-from', source()); }
  const today = new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 10);
  const last = store(local, 'hcl-last-day') || '';
  store(local, 'hcl-last-day', today);
  let inside = false;
  try { inside = Object.keys(local).some((key) => /^sb-.*-auth-token$/.test(key) && local.getItem(key)); } catch { /* fine */ }
  const first = store(local, 'hcl-first-day');
  if (!first) store(local, 'hcl-first-day', today);

  let seconds = 0, sent = 0, lastMove = Date.now(), opened = false;
  const open = () => {
    if (opened) return;
    opened = true;
    send({ kind: 'view', id, visit, page: path(location.pathname), source: store(session, 'hcl-from') || 'Direct', device: device(), first_today: last !== today, returning: Boolean(first) && first < today, signed_in: inside });
  };
  // A page opened behind another tab counts only once it is looked at.
  if (document.visibilityState === 'visible') open(); else document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') open(); });

  for (const name of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart']) addEventListener(name, () => { lastMove = Date.now(); }, { passive: true, capture: true });
  const report = () => { if (opened && seconds > sent) { sent = seconds; send({ kind: 'time', id, seconds }); } };
  // Only time with the page in view and someone there. A minute without a move stops it.
  setInterval(() => {
    if (document.visibilityState !== 'visible' || Date.now() - lastMove > 60_000 || seconds >= 3600) return;
    seconds += 1;
    if (seconds === 10 || seconds === 30 || seconds % 60 === 0) report();
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') report(); });
  addEventListener('pagehide', report);

  const click = (target) => { if (!opened) open(); const clean = String(target).replace(/[^A-Za-z0-9 ,:&()+-]/g, '').slice(0, 60).trim(); if (clean) send({ kind: 'click', id, target: clean }); };
  let lastClick = '', lastAt = 0;
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || !e.target?.closest) return;
    const name = label(e.target);
    if (!name || (name === lastClick && Date.now() - lastAt < 800)) return;
    lastClick = name; lastAt = Date.now();
    click(name);
  }, true);
  // Said by the forms themselves once they have really gone through.
  window.hclVisit = click;
}
