import { createClient } from '@supabase/supabase-js';
import { supabaseUrl as SB_URL, supabasePublishableKey as SB_ANON } from './storefront-config.js';
import {
  OCCASIONS, RELATIONSHIPS, OCCASION_OTHER, optionsHtml, repeatsByDefault, canonicalOccasion,
  isSelf, possessive, occasionTitle, personLabel, accentFor,
} from './occasions.js';

const GOOGLE_CLIENT_ID = '732761854674-iu5290u4h316avdc4tcr298ooifmelim.apps.googleusercontent.com';
const supabase = createClient(SB_URL, SB_ANON, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
const $ = (s, root = document) => root.querySelector(s);

// On phones Google sign-in is a page change, not a pop-up: on an iPhone the
// pop-up can lose its way back after a password is typed and sit on a blank
// page. Google sends the customer to /api/google-sign-in, which hands the token
// back here after the #. The one-time code that goes with it stays in this tab.
const GOOGLE_SITE = 'https://www.hazelscakelounge.co.za';
const GOOGLE_LOGIN_URI = `${GOOGLE_SITE}/api/google-sign-in`;
const GOOGLE_NONCE_KEY = 'hcl-google-nonce';
function googleUsesPageChange() {
  // Only the live address is registered with Google for this; anywhere else keeps the pop-up.
  if (location.origin !== GOOGLE_SITE) return false;
  const asked = new URLSearchParams(location.search).get('google');
  if (asked === 'page') return true;
  if (asked === 'popup') return false;
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    || matchMedia('(hover: none) and (pointer: coarse)').matches;
}
// Read before anything else on the page makes a new one-time code.
const googleReturn = (() => {
  const params = new URLSearchParams(location.hash.slice(1));
  const credential = params.get('google_credential');
  const failed = params.has('google_error');
  if (!credential && !failed) return null;
  history.replaceState(null, '', location.pathname + location.search);
  let nonce = '';
  try { nonce = sessionStorage.getItem(GOOGLE_NONCE_KEY) || ''; sessionStorage.removeItem(GOOGLE_NONCE_KEY); } catch { /* private mode */ }
  return { credential: failed ? '' : credential, nonce };
})();
// While that sign-in finishes, the empty first session is not shown as signed out.
let googleFinishing = Boolean(googleReturn?.credential && googleReturn?.nonce);

// Short messages appear on the page and clear themselves, instead of the
// browser's own pop-up boxes.
let noteTimer;
function say(message, isProblem = true) {
  let note = document.querySelector('.account-note');
  if (!note) {
    note = document.createElement('div');
    note.className = 'account-note';
    note.innerHTML = '<span></span><button type="button" aria-label="Close message">×</button>';
    note.querySelector('button').addEventListener('click', () => { note.hidden = true; });
    document.body.append(note);
  }
  note.hidden = false;
  note.setAttribute('role', isProblem ? 'alert' : 'status');
  note.querySelector('span').textContent = message;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { note.hidden = true; }, isProblem ? 9000 : 5000);
}
// Asks once on the page. Resolves true only when the person says yes.
function askFirst(question, yes) {
  return new Promise((resolve) => {
    const before = document.activeElement;
    const box = document.createElement('div');
    box.className = 'account-ask';
    box.innerHTML = '<div role="alertdialog" aria-modal="true" aria-labelledby="accountAskText"><p id="accountAskText"></p><div><button type="button" class="btn btn--fill" data-yes></button><button type="button" class="btn btn--ghost" data-no>Keep it</button></div></div>';
    box.querySelector('p').textContent = question;
    box.querySelector('[data-yes]').textContent = yes;
    const finish = (answer) => { document.removeEventListener('keydown', keys, true); box.remove(); before?.focus?.(); resolve(answer); };
    const keys = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(false); }
      if (event.key === 'Tab') {
        const buttons = [...box.querySelectorAll('button')];
        event.preventDefault();
        buttons[(buttons.indexOf(document.activeElement) + 1) % buttons.length].focus();
      }
    };
    box.addEventListener('click', (event) => {
      if (event.target === box || event.target.closest('[data-no]')) finish(false);
      else if (event.target.closest('[data-yes]')) finish(true);
    });
    document.addEventListener('keydown', keys, true);
    document.body.append(box);
    box.querySelector('[data-no]').focus();
  });
}
// Until someone gives a name, their record holds the start of their email. That
// is not a name, so it is never used to greet them.
function greetingName(person, email) {
  if (person.first_name) return person.first_name;
  const full = String(person.full_name || '').trim();
  const fromEmail = String(email || '').split('@')[0].toLowerCase();
  return !full || full.toLowerCase() === fromEmail || full.includes('@') ? '' : full.split(/s+/)[0];
}
const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
const authBox = $('#accountAuth');
const dashboard = $('#accountDashboard');
const authStatus = $('#authStatus');
let customer = null;
let occasions = [];
let orders = [];
let sentLog = [];
let sentLogAll = false; // the log shows a first page until they ask for the rest

const safe = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pretty = (d) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Date to be confirmed';
const statusLabel = (s) => ({ enquiry: 'Enquiry', quoted: 'Quoted', deposit_paid: 'Confirmed', baking: 'Baking', ready: 'Ready', completed: 'Completed' }[s] || s || 'Enquiry');
const paymentLabel = (s) => ({ unpaid: 'Unpaid', deposit_paid: 'Deposit paid', paid_in_full: 'Paid in full' }[s] || 'Unpaid');

// Everything the customer told me on the enquiry form, so the order card can
// show it all back to them.
const ORDER_FIELDS = 'id,circle_member_id,status,payment_status,total_amount_zar,amount_paid_zar,occasion_date,order_date,cake_flavour,cake_description,colours_and_themes,number_of_people,delivery_or_collection,delivery_address,cake_photo_url,inspiration_photo_url,invoice_path,receipt_path,created_at,circle_member:circle_members(person_name,occasion_type,relationship_to_customer,notes)';

// Supabase recognises localhost as the local Auth return address. Vite can also
// be opened through 127.0.0.1, but that hostname is a different redirect URL
// and would otherwise fall back to the public home page after confirmation.
const REDIRECT = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  ? 'http://localhost:5173/account.html'
  : location.origin + '/account.html';
let pendingEmail = ''; // sign-up only
let pendingEmailChange = null;
let emailChangeBusy = false;
let emailChangeEditing = false;
let googleNonce = '';
let googleSignInBusy = false;
// An email confirmation can arrive while this browser still has a previous
// customer's session in storage. Keep only the newest auth result so an older
// asynchronous customer lookup cannot paint over the confirmed account.
let authLoadVersion = 0;
// A recovery link signs the customer in, so the dashboard would otherwise open
// behind the "choose a new password" step and win the race. Set this only from
// Supabase's PASSWORD_RECOVERY event: an old recovery hash must never hijack a
// normal sign-up or sign-in journey.
let recoveryMode = false;

function clearRecoveryState() {
  recoveryMode = false;
  if (new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery') {
    history.replaceState(null, '', location.pathname + location.search);
  }
}

// Supabase speaks developer. Customers do not.
function friendly(error, fallback = 'Something went wrong. Please try again.') {
  const m = String(error?.message || '');
  if (/invalid login credentials/i.test(m)) return 'That email and password do not match. Please try again.';
  if (/already registered/i.test(m)) return 'This email already has an account. Please sign in instead.';
  if (/not confirmed/i.test(m)) return 'Please confirm your email address first.';
  if (/provider is not enabled|unsupported provider/i.test(m)) return 'That sign-in option is not switched on yet. Please use your email address instead.';
  if (/signups not allowed|disabled/i.test(m)) return 'New accounts are not open right now. Please contact Hazel.';
  if (/rate limit|too many|after \d+ seconds/i.test(m)) return 'Please wait a moment before trying again.';
  if (/password/i.test(m) && /short|least/i.test(m)) return 'Please use at least 8 characters for your password.';
  // A Google token that was refused says nothing useful to a customer.
  if (/id token|id_token|nonce|issuer|audience|jwt/i.test(m)) return fallback;
  return m || fallback;
}

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Cinematic swap: the outgoing panel lifts and blurs away, the incoming one
// rises through it and its fields stagger in behind it.
function enter(el) {
  el.classList.remove('is-entering');
  void el.offsetWidth; // restart the animation
  el.classList.add('is-entering');
  clearTimeout(el._enterT);
  el._enterT = setTimeout(() => el.classList.remove('is-entering'), 900);
}

function swap(outEl, inEl) {
  if (!inEl || outEl === inEl) return;
  if (!outEl || REDUCED) { if (outEl) outEl.hidden = true; inEl.hidden = false; return; }
  outEl.classList.add('is-leaving');
  clearTimeout(outEl._leaveT);
  outEl._leaveT = setTimeout(() => {
    outEl.classList.remove('is-leaving');
    outEl.hidden = true;
    inEl.hidden = false;
    enter(inEl);
  }, 300);
}

// Hidden required fields cannot be focused, so the browser refuses to submit.
// Only the step on screen carries the constraint.
function syncRequired(form) {
  $$('[data-signup-step]', form).forEach((step) => {
    $$('input[data-required]', step).forEach((input) => { input.required = !step.hidden; });
  });
}

function nextSignUpStep() {
  const form = $('#signUpForm');
  for (const input of [form.elements.first_name, form.elements.last_name, form.elements.email]) {
    if (!input.reportValidity()) return;
  }
  authStatus.textContent = '';
  signUpStep(2);
}

function nextSignUpStep2() {
  const form = $('#signUpForm');
  const password = String(form.elements.password.value || '');
  if (password.length < 8) { authStatus.textContent = 'Please use at least 8 characters for your password.'; return; }
  if (password !== String(form.elements.confirm_password.value || '')) { authStatus.textContent = 'Those two passwords do not match.'; return; }
  authStatus.textContent = '';
  signUpStep(3);
}

function signUpStep(n) {
  const form = $('#signUpForm');
  const current = $$('[data-signup-step]', form).find((s) => !s.hidden);
  const next = $(`[data-signup-step="${n}"]`, form);
  if (!next || current === next) return;
  $('#signUpStepNum').textContent = String(n);
  swap(current, next);
  if (n === 3) setTimeout(syncSignUpPrefs, REDUCED ? 0 : 340);
  setTimeout(() => syncRequired(form), REDUCED ? 0 : 320);
}

function showPanel(name) {
  const next = $(`[data-auth-panel="${name}"]`);
  const current = $$('[data-auth-panel]').find((p) => !p.hidden);
  if (!next) return;
  // The tabs and social buttons only make sense while choosing how to get in.
  const chromeHidden = name === 'otp' || name === 'recovery';
  [$('.account-oauth'), $('.account-divider'), $('#authSwitch')].forEach((el) => { if (el) el.hidden = chromeHidden; });
  $$('[data-auth-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.authTab === name));
  $('#authSwitch').style.setProperty('--auth-tab', name === 'signup' ? '1' : '0');
  if (name === 'signup') {
    const form = $('#signUpForm');
    $$('[data-signup-step]', form).forEach((s) => { s.hidden = s.dataset.signupStep !== '1'; });
    $('#signUpStepNum').textContent = '1';
    syncRequired(form);
  }
  swap(current, next);
}

function waitForGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve();
  const script = document.querySelector('script[data-google-identity]');
  if (!script) return Promise.reject(new Error('Google sign-in could not be loaded.'));
  return new Promise((resolve, reject) => {
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => reject(new Error('Google sign-in could not be loaded.')), { once: true });
  });
}

async function createGoogleNonce() {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
  const hashedNonce = Array.from(new Uint8Array(hash)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return { nonce, hashedNonce };
}

async function completeGoogleSignIn(response) {
  if (googleSignInBusy || !response?.credential || !googleNonce) return;
  googleSignInBusy = true;
  authStatus.textContent = 'Signing you in securely...';
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: response.credential,
    nonce: googleNonce,
  });
  if (error) authStatus.textContent = friendly(error, 'Google could not sign you in. Please try again.');
  googleSignInBusy = false;
}

async function initialiseGoogleSignIn() {
  const target = $('#googleSignIn');
  if (!target) return;
  try {
    await waitForGoogleIdentity();
    const { nonce, hashedNonce } = await createGoogleNonce();
    googleNonce = nonce;
    let pageChange = googleUsesPageChange();
    if (pageChange) {
      try { sessionStorage.setItem(GOOGLE_NONCE_KEY, nonce); } catch { pageChange = false; }
    }
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: completeGoogleSignIn,
      nonce: hashedNonce,
      use_fedcm_for_prompt: true,
      cancel_on_tap_outside: true,
      ...(pageChange ? { ux_mode: 'redirect', login_uri: GOOGLE_LOGIN_URI } : {}),
    });
    const width = Math.min(400, Math.max(120, Math.floor(target.getBoundingClientRect().width || 320)));
    window.google.accounts.id.renderButton(target, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width,
      logo_alignment: 'left',
    });
  } catch {
    target.hidden = true;
    authStatus.textContent = 'Google sign-in is unavailable just now. Please use your email address instead.';
  }
}

async function signIn(e) {
  e.preventDefault();
  clearRecoveryState();
  const f = new FormData(e.currentTarget);
  const email = String(f.get('email') || '').trim();
  const password = String(f.get('password') || '');
  authStatus.textContent = 'Signing you in...';
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (!error) return;
  if (/not confirmed/i.test(error.message)) {
    pendingEmail = email;
    $('#otpTarget').textContent = email;
    await supabase.auth.resend({ type: 'signup', email });
    showPanel('otp');
    authStatus.textContent = 'Please confirm your email first. We have sent you a new code.';
    return;
  }
  authStatus.textContent = friendly(error);
}

const syncSignUpPrefs = () => {};

async function createAccount(e) {
  e.preventDefault();
  // Enter part way through means "continue", not "create my account".
  const visibleStep = $('[data-signup-step]:not([hidden])', e.currentTarget)?.dataset.signupStep;
  if (visibleStep === '1') { nextSignUpStep(); return; }
  if (visibleStep === '2') { nextSignUpStep2(); return; }
  const f = new FormData(e.currentTarget);
  const first_name = String(f.get('first_name') || '').trim();
  const last_name = String(f.get('last_name') || '').trim();
  const full_name = [first_name, last_name].filter(Boolean).join(' ');
  const email = String(f.get('email') || '').trim();
  const password = String(f.get('password') || '');
  if (password.length < 8) { authStatus.textContent = 'Please use at least 8 characters for your password.'; return; }
  if (password !== String(f.get('confirm_password') || '')) { authStatus.textContent = 'Those two passwords do not match.'; return; }
  const el = e.currentTarget.elements;
  clearRecoveryState();
  authStatus.textContent = 'Creating your account...';
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: REDIRECT,
      data: {
        first_name, last_name, full_name,
        email_consent: el.email_consent.checked,
        whatsapp_consent: el.whatsapp_consent.checked,
      },
    },
  });
  if (error) { authStatus.textContent = friendly(error); return; }
  // Supabase returns a user with no identities when the email is already taken.
  if (data.user && !data.user.identities?.length) {
    showPanel('signin');
    authStatus.textContent = 'This email already has an account. Please sign in instead.';
    return;
  }
  if (data.session) return; // Confirmation is switched off, so they are already in.
  pendingEmail = email;
  $('#otpTarget').textContent = email;
  showPanel('otp');
  authStatus.textContent = 'Check your email for your confirmation code.';
}

async function confirmEmail(e) {
  e.preventDefault();
  const token = String(new FormData(e.currentTarget).get('token') || '').replace(/\s/g, '');
  if (!pendingEmail) {
    authStatus.textContent = 'Please create your account again so I know which email to confirm.';
    showPanel('signup');
    return;
  }
  authStatus.textContent = 'Checking your code...';
  const { error } = await supabase.auth.verifyOtp({ email: pendingEmail, token, type: 'email' });
  if (error) authStatus.textContent = 'That code is not right, or it has expired. Try again or send a new one.';
}

async function resendCode() {
  if (!pendingEmail) return;
  authStatus.textContent = 'Sending a new code...';
  const { error } = await supabase.auth.resend({ type: 'signup', email: pendingEmail });
  authStatus.textContent = error ? friendly(error) : 'A new code is on its way.';
}

async function forgotPassword() {
  const email = String($('#signInForm').elements.email.value || '').trim();
  if (!email) { authStatus.textContent = 'Please type your email address first, then tap this again.'; return; }
  authStatus.textContent = 'Sending your reset link...';
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: REDIRECT });
  authStatus.textContent = error ? friendly(error) : 'Check your email for a link to set a new password.';
}

async function setNewPassword(e) {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const password = String(f.get('password') || '');
  if (password.length < 8) { authStatus.textContent = 'Please use at least 8 characters for your password.'; return; }
  if (password !== String(f.get('confirm_password') || '')) { authStatus.textContent = 'Those two passwords do not match.'; return; }
  authStatus.textContent = 'Saving your new password...';
  const { error } = await supabase.auth.updateUser({ password });
  if (error) { authStatus.textContent = friendly(error); return; }
  clearRecoveryState();
  showPanel('signin');
  authStatus.textContent = '';
  const { data } = await supabase.auth.getSession();
  beginAccountLoad(data.session);
  showSecurityNotice('#passwordResetStatus', 'Your new password is saved. Use it the next time you sign in.');
}

// Shows a short confirmation on the Sign in tab once the account has loaded, so
// the customer can see that a password reset or email confirmation worked.
function showSecurityNotice(selector, message) {
  const show = () => {
    showAccountTab('security');
    const el = $(selector);
    if (el) el.textContent = message;
  };
  if (!dashboard.hidden) { setTimeout(show, 600); return; }
  const watch = new MutationObserver(() => {
    if (dashboard.hidden) return;
    watch.disconnect();
    setTimeout(show, 600);
  });
  watch.observe(dashboard, { attributes: true, attributeFilter: ['hidden'] });
}

// Names the account after the customer, with the right possessive apostrophe.
const setNavName = (fullName) => window.hclSetAccountName?.(fullName || '');

// Cached so the save-a-date form does not ask a signed-in customer for a name
// and email it already has. Their own name and address on their own device, the
// same as the first name already cached for the nav link. Cleared on sign out.
// Drops the "One moment..." placeholder once we know which panel to show.
const doneChecking = () => { const c = $('#accountChecking'); if (c) c.hidden = true; };
const showChecking = () => { const c = $('#accountChecking'); if (c) c.hidden = false; };

const ME_KEY = 'hcl.me';
function sessionName(user) {
  const meta = user?.user_metadata || {};
  return [meta.first_name, meta.last_name].filter(Boolean).join(' ').trim()
    || String(meta.full_name || meta.name || meta.given_name || '').trim();
}

function cacheMe(c) {
  try {
    const full = [c?.first_name, c?.last_name].filter(Boolean).join(' ').trim() || String(c?.full_name || '').trim();
    if (full && c?.email && c?.auth_user_id) {
      localStorage.setItem(ME_KEY, JSON.stringify({ user_id: c.auth_user_id, full_name: full, email: c.email }));
    }
    else localStorage.removeItem(ME_KEY);
  } catch { /* private mode */ }
}
const forgetMe = () => { try { localStorage.removeItem(ME_KEY); } catch { /* private mode */ } };

function discardMismatchedCachedIdentity(userId) {
  try {
    const cached = JSON.parse(localStorage.getItem(ME_KEY) || 'null');
    if (!userId || cached?.user_id !== userId) {
      localStorage.removeItem(ME_KEY);
      setNavName('');
    }
  } catch {
    forgetMe();
    setNavName('');
  }
}

function clearRenderedAccount() {
  customer = null;
  occasions = [];
  orders = [];
  sentLog = [];
  authEmail = '';
  pendingEmailChange = null;
  emailChangeEditing = false;
  resetEmailChangeUI();
  dashboard.hidden = true;
  authBox.hidden = true;
  showChecking();
}

function beginAccountLoad(session) {
  const version = ++authLoadVersion;
  const userId = session?.user?.id || null;
  // The current Auth session is local and immediate. Name the navigation now,
  // then let the server-owned customer row populate the dashboard separately.
  setNavName(sessionName(session?.user));
  if (customer?.auth_user_id !== userId) clearRenderedAccount();
  discardMismatchedCachedIdentity(userId);
  void loadAccount(session, version);
}

async function loadAccount(session, version) {
  if (version !== authLoadVersion) return;
  if (recoveryMode) { doneChecking(); authBox.hidden = false; dashboard.hidden = true; showPanel('recovery'); return; }
  if (!session) { doneChecking(); authBox.hidden = false; dashboard.hidden = true; setNavName(''); return; }
  const { data: loadedCustomer, error } = await supabase.from('customers').select('*').eq('auth_user_id', session.user.id).maybeSingle();
  if (version !== authLoadVersion) return;
  if (error || !loadedCustomer || loadedCustomer.auth_user_id !== session.user.id) {
    doneChecking(); authBox.hidden = false; dashboard.hidden = true;
    authStatus.textContent = error?.message || 'Your account is still being prepared. Please sign in again.';
    return;
  }
  customer = loadedCustomer;
  // This secured function deduplicates server-side, so it is safe to call on
  // every signed-in load. It only alerts Hazel for a genuinely new account.
  void supabase.functions.invoke('account-created-alert').catch(() => {});
  // One customer-login event per day keeps the admin feed useful without turning
  // ordinary page refreshes into noise. New accounts are already announced separately.
  void supabase.functions.invoke('account-login-activity').catch(() => {});
  const [datesRes, ordersRes, sentRes] = await Promise.all([
    supabase.from('circle_members').select('*').eq('customer_id', customer.id).order('occasion_date'),
    supabase.from('orders').select(ORDER_FIELDS).eq('customer_id', customer.id).order('occasion_date'),
    // reminder_log has held every send since the start, and customers already
    // have RLS read access to their own rows, so the sent log needs no new table.
    supabase.from('reminder_log').select('id,reminder_type,channel,status,sent_at,error_message')
      .eq('customer_id', customer.id).order('sent_at', { ascending: false }).limit(100),
  ]);
  if (version !== authLoadVersion) return;
  sentLog = forCustomer(sentRes.data);
  occasions = datesRes.data || [];
  orders = ordersRes.data || [];
  doneChecking(); authBox.hidden = true; dashboard.hidden = false;
  const greeting = greetingName(customer, session.user.email);
  $('#accountName').textContent = greeting || 'there';
  setNavName(greeting);
  cacheMe(customer);

  // Chosen before the panels render. It used to sit after them, so any error in
  // a render step skipped it silently and "Back to your calendar" landed on the
  // Overview. §4: one throw taking out everything after it is a repeat offender
  // in this file, so each step below stands on its own.
  const wantTab = new URLSearchParams(location.search).get('tab');
  if (wantTab) showAccountTab(wantTab);

  const step = (name, fn) => { try { fn(); } catch (e) { console.error(`account: ${name} failed`, e); } };
  step('fillProfile', fillProfile);
  step('renderAll', renderAll);
  step('setUpProvince', setUpProvince);
  setUpSecurity(session.user, version).catch((e) => console.error('account: setUpSecurity failed', e));

  // The tabs have no width until the dashboard is on screen.
  requestAnimationFrame(moveTabInk);
}

function calendarItems() {
  // Once a cake is ordered for an occasion, the order speaks for it. Showing the
  // saved date as well made the same celebration appear twice.
  const booked = new Set(orders.filter((o) => o.circle_member)
    .map((o) => `${o.occasion_date}|${o.circle_member.person_name}|${o.circle_member.occasion_type}`));
  return [
    ...occasions
      .filter((o) => !booked.has(`${o.occasion_date}|${o.person_name}|${o.occasion_type}`))
      .map((o) => ({ id: o.id, kind: 'date', date: o.occasion_date, type: 'Saved date', occasion_type: o.occasion_type, title: occasionTitle(o), detail: 'No cake is booked yet.' })),
    ...orders.map((o) => ({ id: o.id, kind: 'order', date: o.occasion_date, type: 'Cake order', occasion_type: o.circle_member?.occasion_type, title: orderTitle(o), detail: `${statusLabel(o.status)}. ${paymentLabel(o.payment_status)}.` })),
  ].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DOW = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let calCursor = null;   // first day of the month on screen
let calSelected = null; // 'YYYY-MM-DD'

let editingDate = null;
let orderTab = 'current'; // 'current' | 'history'
let openOrder = null;
let reorderFor = null;

// Everything the customer filled in, shown back to them exactly as given.
function orderDetail(o) {
  const cm = o.circle_member || {};
  const rows = [
    ['Occasion', cm.person_name ? `${cm.person_name}'s ${cm.occasion_type || 'celebration'}` : null],
    // "Their relationship to you: Myself" is not a sentence. When the cake is
    // for the customer, say so plainly instead.
    [isSelf(cm) ? 'Who it is for' : 'Their relationship to you', isSelf(cm) ? 'You' : cm.relationship_to_customer],
    ['Needed for', o.occasion_date ? pretty(o.occasion_date) : null],
    ['Flavour', o.cake_flavour],
    ['What you asked for', o.cake_description],
    ['Colours and theme', o.colours_and_themes],
    ['Number of people', o.number_of_people],
    ['Delivery or collection', o.delivery_or_collection],
    ['Delivery address', o.delivery_address],
    ['Your notes', cm.notes],
    ['Enquiry sent', o.created_at ? pretty(String(o.created_at).slice(0, 10)) : null],
  ].filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '');

  const photo = o.inspiration_photo_url || o.cake_photo_url;
  return `<div class="odetail">
    <h4>What you asked for</h4>
    <dl class="odetail__list">${rows.map(([k, v]) => `<div><dt>${safe(k)}</dt><dd>${safe(v)}</dd></div>`).join('')}</dl>
    ${photo ? `<a class="odetail__photo" href="${safe(photo)}" target="_blank" rel="noopener"><img src="${safe(photo)}" alt="The inspiration picture you sent" loading="lazy" /></a>` : ''}
    <p class="odetail__foot">If any of this needs changing, reply to any email from me and I will sort it out.</p>
  </div>`;
}

function reorderForm(o) {
  const title = o.circle_member ? `${o.circle_member.person_name}'s ${o.circle_member.occasion_type}` : (o.cake_description || 'this cake');
  return `<form class="oreorder" data-reorder-form="${o.id}" method="post">
    <h4>Order this again</h4>
    <p>I will start a fresh enquiry for ${safe(title)} using the same details. Tell me when you need it and I will confirm and quote.</p>
    <div class="form__row">
      <label class="field"><span>When do you need it</span><input type="date" name="requested_date" min="${earliestDate()}" required /></label>
      <label class="field"><span>Anything different this time <em class="field__opt">(optional)</em></span><input type="text" name="note" placeholder="A different flavour, size, or colour" /></label>
    </div>
    <p class="account-fineprint account-fineprint--left">Every cake needs at least four full days' notice, so the earliest I can take is ${safe(pretty(earliestDate()))}.</p>
    <div class="ecard__actions ecard__actions--edit">
      <button type="submit">Send this enquiry</button>
      <button type="button" data-cancel-reorder>Cancel</button>
    </div>
  </form>`;
}

// The site holds every cake date to four full days' notice.
const earliestDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 4);
  return ymd(d);
};

// The reminder run is a month, two weeks and a week before. A date closer than
// that is allowed, the customer just needs to know what will actually reach them.
// Until migration 0013 is applied, the row level security policy still refuses
// any saved date inside four days, even though the page offers to save one and
// says honestly that it is too close for reminders. A raw policy violation
// message would be meaningless to a customer, so name the real cause.
function friendlyDateError(error, dateStr) {
  const m = String(error?.message || '');
  if (/row-level security|violates row-level/i.test(m)) {
    const days = Math.round((new Date(`${dateStr}T00:00:00`) - new Date(`${ymd(new Date())}T00:00:00`)) / 86400000);
    if (days < 4) return 'I cannot save a date this close yet. Please pick one at least four days away, or email me and I will add it by hand.';
  }
  return friendly(error);
}

function reminderNotice(dateStr, recurring) {
  if (!dateStr) return '';
  const days = Math.round((new Date(`${dateStr}T00:00:00`) - new Date(`${ymd(new Date())}T00:00:00`)) / 86400000);
  if (days < 0) {
    return recurring
      ? 'This date has already passed this year, so your reminders will begin next year.'
      : 'This date has already passed, so there is nothing left to remind you about.';
  }
  if (days < 7) {
    return recurring
      ? 'This is less than a week away, so there is no room for reminders this year. The full run starts next year.'
      : 'This is less than a week away, so I cannot get the usual reminders to you in time.';
  }
  if (days < 14) return 'Under two weeks away, so only the one week reminder will reach you this time.';
  if (days < 31) return 'Under a month away, so you will get the two week and one week reminders this time, and the full run from next year.';
  return '';
}

// Editing offers back everything the customer filled in on the save-a-date
// form, in the same order and the same words. It used to show only the name,
// occasion, date and repeat, so a relationship or a note they had written was
// invisible here and there was no way to change it.
function dateEditor(o) {
  // optionsHtml keeps an occasion saved before this list existed, so an older
  // "Baby Shower" row still shows as chosen rather than as an unknown extra.
  const options = optionsHtml(OCCASIONS, { placeholder: 'Choose an occasion', selected: o.occasion_type });
  const rels = optionsHtml(RELATIONSHIPS, { placeholder: 'Choose one', selected: o.relationship_to_customer });
  // One person_name column, two fields, same as the form that created it.
  const parts = String(o.person_name || '').trim().split(/\s+/);
  const first = parts.shift() || '';
  const last = parts.join(' ');
  return `<form class="ecard ecard--editing occ-editor" data-save-date="${o.id}" method="post">
    <div class="ecard__body ecard__edit">
      <p class="occ-block__head">Who is this date for?</p>
      <div class="form__row">
        <label class="field"><span>First name</span><input name="first_name" value="${safe(first)}" required /></label>
        <label class="field"><span>Surname</span><input name="last_name" value="${safe(last)}" /></label>
      </div>
      <label class="field"><span>Who are they to you?</span><select name="relationship_to_customer">${rels}</select></label>

      <p class="occ-block__head">What are we remembering?</p>
      <label class="field"><span>Occasion</span><select name="occasion_type" required>${options}</select></label>
      <label class="field"><span>Date</span><input type="date" name="occasion_date" value="${safe(o.occasion_date || '')}" required /></label>
      <label class="pref ecard__repeat"><input type="checkbox" name="recurring_yearly"${o.recurring_yearly ? ' checked' : ''} /><span class="pref__box" aria-hidden="true"></span><span>Remind me every year</span></label>

      <p class="occ-block__head">Anything else? <em class="field__opt">(optional)</em></p>
      <label class="field"><span>Cake ideas or notes</span><textarea name="notes" rows="2" placeholder="Add any ideas you already have">${safe(splitNotes(o.notes).text)}</textarea></label>

      <div class="occ-pics">
        <span class="field__label">Inspiration pictures <em class="field__opt">(up to ${MAX_PICTURES})</em></span>
        <div class="enq__thumbs occ-pics__thumbs" data-edit-thumbs></div>
        <div class="enq__drop occ-pics__drop" role="button" tabindex="0" data-edit-drop aria-label="Add inspiration pictures">
          <input type="file" accept="image/*" multiple hidden data-edit-file />
          <div class="enq__drop-empty"><p><span class="upload-copy--desktop">Drag pictures here, or click to browse</span><span class="upload-copy--mobile">Tap to choose pictures</span></p><small>Up to six pictures, 10 MB each</small></div>
        </div>
        <p class="enq__drop-status occ-pics__status" data-edit-status hidden></p>
      </div>

      <p class="ecard__notice" data-reminder-notice>${safe(reminderNotice(o.occasion_date, o.recurring_yearly))}</p>
      <div class="ecard__actions ecard__actions--edit">
        <button type="submit">Save changes</button>
        <button type="button" data-cancel-date>Cancel</button>
      </div>
    </div>
  </form>`;
}

// Compact date plate used on every card.
const dateBlock = (d) => d
  ? `<div class="ecard__date"><b>${Number(d.slice(8, 10))}</b><span>${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}</span><i>${d.slice(0, 4)}</i></div>`
  : '<div class="ecard__date ecard__date--tbc"><b>&middot;</b><span>TBC</span></div>';

function itemsByDate() {
  const map = new Map();
  calendarItems().forEach((item) => {
    if (!item.date) return;
    if (!map.has(item.date)) map.set(item.date, []);
    map.get(item.date).push(item);
  });
  return map;
}

let calPicker = false;

const CHEVRON_LEFT = '<svg viewBox="0 0 8 14" width="8" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M7 1L1 7l6 6"/></svg>';
const CHEVRON_RIGHT = '<svg viewBox="0 0 8 14" width="8" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M1 1l6 6-6 6"/></svg>';
const CARET = '<svg viewBox="0 0 14 8" width="10" height="6" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 1l6 6 6-6"/></svg>';

// Tapping a day asks what the day is for before sending them anywhere, because
// a calendar date means two different things here: a free reminder, or a cake.
let choiceDate = null;

function openDateSheet(key) {
  const box = $('#dayChoice');
  if (!box) return;
  choiceDate = key;
  $('#choiceDate').textContent = pretty(key);

  // The four day rule is a baking lead time, so it gates ordering a cake and
  // nothing else. A date may always be saved, including today and the past.
  const canOrder = key >= earliestDate();
  const order = $('#choiceOrder');
  order.disabled = !canOrder;
  order.classList.toggle('choice--off', !canOrder);
  $('#choiceOrderNote').textContent = canOrder
    ? 'Start an enquiry for this date. I will phone you to talk it through, then send a quote.'
    : `Too soon for a cake. I need four full days to bake, so the earliest I can take is ${pretty(earliestDate())}.`;

  // Saving is always allowed, but say plainly what the reminders will do.
  $('#choiceLede').textContent = reminderOutlook(key);

  box.hidden = false;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => box.classList.add('is-open'));
}

// What saving this particular date actually gets them, in one sentence.
function reminderOutlook(key) {
  const days = Math.round((new Date(`${key}T00:00:00`) - new Date(`${ymd(new Date())}T00:00:00`)) / 86400000);
  if (days < 0) return 'This date has already passed. You can still save it, and for a date that repeats your reminders will start next year.';
  if (days < 4) return 'This is very close. You can still save it, and if it repeats every year your reminders will start next year.';
  if (days < 31) return 'This is under a month away, so you will get the two week and one week reminders this time, and the full run from next year.';
  return 'What would you like to do with it?';
}

function closeDayChoice() {
  const box = $('#dayChoice');
  if (!box) return;
  box.classList.remove('is-open');
  document.body.style.overflow = '';
  setTimeout(() => { box.hidden = true; }, REDUCED ? 0 : 320);
  choiceDate = null;
}

function monthPicker(year, month) {
  return `<div class="calpick">
    <div class="calpick__years">
      <button type="button" data-cal-year="${year - 1}" aria-label="Previous year">${CHEVRON_LEFT}</button>
      <b>${year}</b>
      <button type="button" data-cal-year="${year + 1}" aria-label="Next year">${CHEVRON_RIGHT}</button>
    </div>
    <div class="calpick__months">${MONTHS.map((m, i) => `<button type="button" class="${i === month ? 'is-active' : ''}" data-cal-month="${i}">${m.slice(0, 3)}</button>`).join('')}</div>
    <button type="button" class="calpick__today" data-cal-today>Back to this month</button>
  </div>`;
}

// What the marks on the grid mean, in one line under it.
function renderCalSide() {
  const side = $('#calSide');
  if (!side) return;
  const undated = undatedOrders();
  side.innerHTML = `
    <ul class="callegend">
      <li><i class="cal__pip cal__pip--order"></i>Cake order</li>
      <li><i class="cal__pip cal__pip--date"></i>Saved date</li>
      <li><i class="callegend__today"></i>Today</li>
    </ul>
    ${undated ? `<p class="calside__hint">${undated} ${undated === 1 ? 'cake has' : 'cakes have'} no date agreed yet. See Orders.</p>` : ''}`;
}

function renderCalendar() {
  const map = itemsByDate();
  const todayKey = ymd(new Date());
  if (!calCursor) {
    const next = [...map.keys()].filter((k) => k >= todayKey).sort()[0] || todayKey;
    calCursor = new Date(Number(next.slice(0, 4)), Number(next.slice(5, 7)) - 1, 1);
  }
  const year = calCursor.getFullYear();
  const month = calCursor.getMonth();
  const lead = (new Date(year, month, 1).getDay() + 6) % 7; // weeks start on Monday
  const total = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push('<span class="cal__pad"></span>');
  for (let day = 1; day <= total; day += 1) {
    const key = ymd(new Date(year, month, day));
    const on = map.get(key) || [];
    const kinds = [...new Set(on.map((i) => (i.type === 'Cake order' ? 'order' : 'date')))];
    const classes = ['cal__day', on.length ? 'is-marked' : '', key === todayKey ? 'is-today' : '', key === calSelected ? 'is-selected' : ''].filter(Boolean).join(' ');
    const label = on.length ? ` aria-label="${on.length} on ${day} ${MONTHS[month]}: ${on.map((i) => i.type).join(', ')}"` : '';
    const pips = kinds.length ? `<span class="cal__pips">${kinds.map((k) => `<i class="cal__pip cal__pip--${k}"></i>`).join('')}</span>` : '';
    // Only a saved date can be dragged, and only when it is the single thing on
    // that day, so there is never a question of which one moved. Orders are not
    // draggable: their date is a commitment Hazel is baking to, not a reminder.
    const dates = on.filter((i) => i.kind === 'date');
    const drag = (dates.length === 1 && on.length === 1)
      ? ` draggable="true" data-drag-date="${dates[0].id}"` : '';
    cells.push(`<button type="button" class="${classes}" data-date="${key}"${label}${drag}><span>${day}</span>${pips}</button>`);
  }

  $('#accountCalendar').innerHTML = `
    <div class="cal">
      <div class="cal__head">
        <button type="button" class="cal__nav" data-cal-step="-1" aria-label="Previous month">${CHEVRON_LEFT}</button>
        <button type="button" class="cal__month" data-cal-picker aria-expanded="${calPicker}" aria-label="${MONTHS[month]} ${year}, choose another month">${MONTHS[month]} ${year}${CARET}</button>
        <button type="button" class="cal__nav" data-cal-step="1" aria-label="Next month">${CHEVRON_RIGHT}</button>
        ${calPicker ? monthPicker(year, month) : ''}
      </div>
      <div class="cal__grid">${DOW.map((d) => `<span class="cal__dow">${d}</span>`).join('')}${cells.join('')}</div>
    </div>
`;
  renderCalSide();
}

// ---- Drag a saved date onto another day -----------------------------------
// Pointer only. HTML5 drag events never fire on touch, and rather than build a
// second touch-drag engine the Occasion Book tab keeps its Edit form, which is
// the better interaction on a phone anyway.
let draggingDateId = null;

function wireCalendarDrag() {
  const grid = $('#accountCalendar');
  if (!grid || grid.dataset.dragWired) return;
  grid.dataset.dragWired = '1';

  grid.addEventListener('dragstart', (e) => {
    const cell = e.target.closest('[data-drag-date]');
    if (!cell) return;
    draggingDateId = cell.dataset.dragDate;
    cell.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    // Firefox will not start a drag unless something is written to the transfer.
    e.dataTransfer.setData('text/plain', draggingDateId);
  });

  grid.addEventListener('dragend', () => {
    draggingDateId = null;
    $$('.cal__day').forEach((c) => c.classList.remove('is-dragging', 'is-dragover'));
  });

  grid.addEventListener('dragover', (e) => {
    const cell = e.target.closest('.cal__day[data-date]');
    if (!cell || !draggingDateId) return;
    e.preventDefault(); // without this the drop never fires
    e.dataTransfer.dropEffect = 'move';
    if (!cell.classList.contains('is-dragover')) {
      $$('.cal__day.is-dragover').forEach((c) => c.classList.remove('is-dragover'));
      cell.classList.add('is-dragover');
    }
  });

  grid.addEventListener('drop', async (e) => {
    const cell = e.target.closest('.cal__day[data-date]');
    if (!cell || !draggingDateId) return;
    e.preventDefault();
    const id = draggingDateId;
    const to = cell.dataset.date;
    draggingDateId = null;
    $$('.cal__day').forEach((c) => c.classList.remove('is-dragging', 'is-dragover'));
    await moveOccasion(id, to);
  });
}

async function moveOccasion(id, to) {
  const occ = occasions.find((o) => o.id === id);
  if (!occ || occ.occasion_date === to) return;
  const from = occ.occasion_date;
  // Optimistic: the grid redraws instantly, then reverts if the write fails.
  occ.occasion_date = to;
  renderAll();
  const { error } = await supabase.from('circle_members').update({ occasion_date: to }).eq('id', id);
  if (error) {
    occ.occasion_date = from;
    renderAll();
    say(friendlyDateError(error, to).replace(/^I cannot save/, 'I cannot move that to'));
    return;
  }
  await refreshData();
}

// An order is finished when Hazel marks it completed. Everything else is still
// live work, including an enquiry she has not quoted yet.
const isDone = (o) => o.status === 'completed' || o.status === 'cancelled';
// A cake with no agreed date cannot sit on a grid of days, so it would silently
// vanish from the calendar while still being counted as on the go.
const undatedOrders = () => orders.filter((o) => !o.occasion_date && !isDone(o)).length;

// circle_members has no column for pictures. The Occasion Book appends their
// storage paths to the end of `notes` under an "Inspiration pictures:" heading
// (see PROJECT-MEMORY: done that way so the edge function kept working without
// a redeploy). So `notes` holds two different things, and an edit box bound
// straight to it would show the customer raw storage paths and then delete them
// on save. Split on the way in, put the block back on the way out.
const PICTURE_HEADING = 'Inspiration pictures:';

// Older rows still carry their picture paths inside the notes text. Migration
// 0015 moved them to photo_paths, but the notes copy is deliberately left in
// place, so strip it before showing notes to anyone.
function splitNotes(notes) {
  const all = String(notes || '');
  const at = all.indexOf(PICTURE_HEADING);
  if (at === -1) return { text: all.trim(), pictures: '' };
  return { text: all.slice(0, at).trim(), pictures: all.slice(at).trim() };
}

const joinNotes = (text, pictures) => [String(text || '').trim(), pictures].filter(Boolean).join('\n\n') || null;

// A saved date is locked once a cake for it is Confirmed or further on. The
// database refuses the write either way (migration 0015); this is so the page
// explains it instead of showing a control that fails.
// Confirmed, Baking, Ready. Completed deliberately unlocks it again: once the
// cake is collected the record is history and tidying it harms nothing.
const LOCKED_STATUSES = ['deposit_paid', 'baking', 'ready'];
const isLocked = (o) => LOCKED_STATUSES.includes(o?.status);
const lockingOrder = (memberId) => orders.find((o) => o.circle_member_id === memberId && isLocked(o));

// Said the same way wherever a lock is explained.
const lockReason = (o) => `${statusLabel(o.status) === 'Deposit paid' ? 'This cake is confirmed' : `This cake is ${statusLabel(o.status).toLowerCase()}`}, so this date is locked until you collect it. Reply to any email from me to change it.`;

const MAX_PICTURES = 6;

// An order is a journey through the kitchen, which is what makes it different
// from a saved date. The Orders tab used the same card as the Occasion Book, so
// the two read as the same kind of thing. This rail is the difference.
// These are the admin order board's columns, in its order, so Hazel and the
// customer are looking at the same six steps. deposit_paid is its own stage
// called Confirmed, not part of Quoted.
const STAGES = ['Enquiry', 'Quoted', 'Confirmed', 'Baking', 'Ready', 'Completed'];
const STAGE_AT = { enquiry: 0, quoted: 1, deposit_paid: 2, baking: 3, ready: 4, completed: 5 };

function stageRail(o) {
  if (o.status === 'cancelled') return '<p class="ocard__cancelled">This order was cancelled.</p>';
  const at = STAGE_AT[o.status] ?? 0;
  // Dots only. The stage name is carried once, underneath, rather than
  // repeated as six labels across the row.
  return `<div class="ostage">
    <ol class="ostage__dots" aria-label="Step ${at + 1} of ${STAGES.length}, ${safe(STAGES[at])}">
      ${STAGES.map((s, i) => `<li class="${i < at ? 'is-done' : i === at ? 'is-now' : ''}" title="${safe(s)}"></li>`).join('')}
    </ol>
    <p class="ostage__now">${safe(STAGES[at])} <em>step ${at + 1} of ${STAGES.length}</em></p>
  </div>`;
}
const owedOn = (o) => Math.max(Number(o.total_amount_zar || 0) - Number(o.amount_paid_zar || 0), 0);
const rand = (n) => `R${Number(n || 0).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ---- Overview -------------------------------------------------------------
// The one screen that answers "is anything happening?" without reading a list.
function renderOverview() {
  const today = ymd(new Date());
  const finished = new Set(orders.filter(isDone).map((o) => o.id));
  const next = calendarItems().find((i) => i.date >= today && !(i.kind === 'order' && finished.has(i.id)));

  // Each occasion carries a quiet accent of its own, so a wedding does not look
  // like a birthday. Used as a hairline and a dot only, never as a fill.
  const accent = accentFor(next && next.occasion_type);
  $('#overviewNext').innerHTML = next
    ? `<article class="ovnext" style="--accent:${accent}">
         ${dateBlock(next.date)}
         <div class="ovnext__body">
           <span class="ovnext__eyebrow"><i class="ovnext__dot" aria-hidden="true"></i>Next up${daysAway(next.date)}</span>
           <h3>${safe(next.title)}</h3>
           <p>${safe(next.detail)}</p>
         </div>
       </article>`
    : `<article class="ovnext ovnext--empty">
         <div class="ovnext__body">
           <h3>Nothing coming up</h3>
           <p>Save a birthday or an anniversary and I will remind you, free.</p>
         </div>
       </article>`;

  const live = orders.filter((o) => !isDone(o));
  const owing = orders.reduce((sum, o) => sum + owedOn(o), 0);
  const rows = [
    { label: 'Cakes in the kitchen', n: live.length, tab: 'orders' },
    { label: 'Balance', n: owing > 0 ? rand(owing) : 'Nothing due', tab: 'orders' },
    { label: 'Saved dates', n: occasions.length, tab: 'dates' },
  ];
  $('#overviewStats').innerHTML = rows.map((r) => `
    <button class="ovrow" type="button" data-goto-tab="${r.tab}">
      <span>${safe(r.label)}</span><b>${safe(r.n)}</b>${CHEVRON_RIGHT}
    </button>`).join('');
}

// "in 3 days" reads better than a date the reader has to subtract from today.
function daysAway(date) {
  const days = Math.round((new Date(date + 'T00:00:00') - new Date(ymd(new Date()) + 'T00:00:00')) / 86400000);
  if (days <= 0) return ', today';
  if (days === 1) return ', tomorrow';
  if (days < 31) return `, in ${days} days`;
  return '';
}

// ---- Payments -------------------------------------------------------------
function renderPayments() {
  const owing = orders.reduce((sum, o) => sum + owedOn(o), 0);
  const awaiting = orders.filter((o) => o.total_amount_zar == null && !isDone(o)).length;
  // Nothing is charged through this site and no one is chased for money here.
  // Each order below carries its own amounts, invoice and receipt.
  $('#paymentsSummary').innerHTML = orders.length ? `
    <p class="balance"><span>Balance</span><b>${owing > 0 ? rand(owing) : 'Nothing due'}</b></p>
    <p class="account-intro">${awaiting
      ? 'I will phone you with your quote before anything is owed.'
      : 'We agree payment on the phone. Nothing is charged on this site.'}</p>` : '';
}

// ---- Sent log -------------------------------------------------------------
// reminder_type is a template name. Customers should never see a template name.
const SENT_LABELS = {
  one_month: 'Reminder, one month before',
  two_weeks: 'Reminder, two weeks before',
  one_week: 'Reminder, one week before',
  birthday_surprise: 'A birthday wish',
  post_celebration: 'After your celebration',
  circle_followup: 'Occasion Book follow up',
  circle_member_added: 'Date saved',
  yearly_summary: 'Your year ahead',
  enquiry_acknowledgement: 'Enquiry received',
  conversation_reply: 'A reply from Hazel',
  invoice: 'Your invoice',
  memory_card: 'A memory of your cake',
  // Older names, kept so past messages still read properly.
  reminder_1_month: 'Reminder, one month before',
  reminder_2_weeks: 'Reminder, two weeks before',
  reminder_1_week: 'Reminder, one week before',
  enquiry_received: 'Enquiry received',
  enquiry_followup: 'Follow up on your enquiry',
  quote_ready: 'Your quote',
  invoice_delivery: 'Your invoice',
  order_confirmed: 'Order confirmed',
  order_ready: 'Your cake is ready',
  welcome_occasion_book: 'Welcome to the Occasion Book',
  account_created: 'Account created',
};
const sentLabel = (t) => SENT_LABELS[t] || String(t || 'Message').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const SENT_PAGE = 8;
// Notes the system keeps for Hazel, and repeats it stopped, were never sent to
// the customer, so they do not belong in their list.
const forCustomer = (rows) => (rows || []).filter((r) => r.channel !== 'internal' && r.reminder_type !== 'followup_nudge' && r.status !== 'duplicate_skipped');
const SENT_PROBLEMS = ['failed', 'bounced', 'complained', 'suppressed'];

function renderSentLog() {
  const box = $('#sentLog');
  const more = $('#sentLogMore');
  if (!box) return;
  if (!sentLog.length) {
    box.innerHTML = empty('Nothing sent yet. Once I email you a reminder or an invoice it will be listed here.');
    if (more) more.hidden = true;
    return;
  }
  const shown = sentLogAll ? sentLog : sentLog.slice(0, SENT_PAGE);
  const repairedProviderFailures = sentLog.some((s) => s.status === 'failed' && /api key is invalid|resend 401/i.test(s.error_message || ''));
  const historicalNote = repairedProviderFailures
    ? '<p class="sentlog__notice">A few earlier emails could not be delivered while the email service was being repaired. It is working now. Please contact Hazel if you think you missed something important.</p>'
    : '';
  box.innerHTML = historicalNote + shown.map((s) => {
    // A failed or skipped send is the whole point of showing this list, so it
    // is stated plainly rather than quietly left out.
    const state = s.status === 'skipped'
      ? '<em class="chip chip--muted">Not sent, you had opted out</em>'
      : SENT_PROBLEMS.includes(s.status) ? '<em class="chip chip--fail">Not delivered</em>' : '';
    return `<div class="sentrow">
      <div class="sentrow__main">
        <strong>${safe(sentLabel(s.reminder_type))}</strong>
        <span>${safe(sentWhen(s.sent_at))} &middot; ${safe(s.channel === 'whatsapp' ? 'WhatsApp' : 'Email')}</span>
      </div>
      ${state}
    </div>`;
  }).join('');
  if (more) {
    more.hidden = sentLog.length <= SENT_PAGE;
    more.textContent = sentLogAll ? 'Show fewer' : `Show all ${sentLog.length}`;
  }
}

const sentWhen = (iso) => (iso
  ? new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })
  : 'Date unknown');

const orderTitle = (o) => (o.circle_member
  ? occasionTitle(o.circle_member)
  : (o.cake_description || 'Cake order'));

function renderAll() {
  // Each panel renders on its own. They used to run as one straight sequence,
  // so a throw in any of them left every list after it blank with no message,
  // which is how the Occasion Book tab came up empty while the calendar showed
  // the very same occasion. §4: one error taking out everything after it.
  const part = (name, fn) => { try { fn(); } catch (e) { console.error(`render ${name} failed`, e); } };
  part('calendar', renderCalendar);
  part('calendarDrag', wireCalendarDrag);
  part('overview', renderOverview);
  part('payments', renderPayments);
  part('sentLog', renderSentLog);

  const orderCard = (o) => {
    const total = Number(o.total_amount_zar || 0);
    const paid = Number(o.amount_paid_zar || 0);
    const owing = owedOn(o);
    const pct = total ? Math.min(100, (paid / total) * 100).toFixed(0) : 0;
    const money = o.total_amount_zar == null
      ? (o.status === 'quoted'
        ? '<p class="ocard__money-note">Your quote is ready. I will be in touch with the price and how to confirm your order.</p>'
        : '<p class="ocard__money-note">I am still working out your quote. I will phone you to talk it through.</p>')
      : `<div class="ocard__money">
           <p class="ocard__money-note">${rand(paid)} paid of ${rand(total)}${owing > 0 ? `, ${rand(owing)} left on your balance` : '. Settled, thank you'}</p>
           <span class="bar"><i style="width:${pct}%"></i></span>
         </div>`;
    return `<article class="ocard">
      <header class="ocard__top">
        <div class="ocard__head">
          <p class="ocard__for">${o.occasion_date ? safe(pretty(o.occasion_date)) : 'Date still to agree'}</p>
          <h3>${safe(orderTitle(o))}</h3>
        </div>
      </header>
      ${stageRail(o)}
      ${money}
      <div class="ocard__acts">
        <button type="button" data-open-order="${o.id}" aria-expanded="${openOrder === o.id}">${openOrder === o.id ? 'Hide details' : 'View details'}</button>
        <button type="button" data-reorder="${o.id}">Order this again</button>
        ${o.invoice_path ? `<button type="button" data-file="invoice" data-order="${o.id}">Invoice</button>` : ''}
        ${o.receipt_path ? `<button type="button" data-file="receipt" data-order="${o.id}">Receipt</button>` : ''}
      </div>
      ${openOrder === o.id ? orderDetail(o) : ''}
      ${reorderFor === o.id ? reorderForm(o) : ''}
    </article>`;
  };

  // Current and history as two tabs rather than two stacked lists, so a long
  // history never buries the cake that is actually being made.
  part('orders', () => {
    const current = orders.filter((o) => !isDone(o));
    const history = orders.filter(isDone);
    const showing = orderTab === 'history' ? history : current;
    $('#currentCount').textContent = current.length || '';
    $('#historyCount').textContent = history.length || '';
    $('#accountOrders').innerHTML = showing.length ? showing.map(orderCard).join('')
      : empty(orderTab === 'history'
        ? 'No finished cakes yet.'
        : 'Nothing in the kitchen right now.');
    window.hclEnhanceDates?.($('#accountOrders'));
  });

  part('dates', renderDates);
}

// A recurring date that has already passed this year comes round again next
// year, and that is the date worth showing. The stored row is not rolled
// forward until 1 January by daily-occasion-checker, so this is display only
// and never written back.
function nextOccurrence(o) {
  const d = o.occasion_date;
  if (!d) return null;
  const today = ymd(new Date());
  if (!o.recurring_yearly || d >= today) return d;
  const at = new Date(`${d}T00:00:00`);
  while (ymd(at) < today) at.setFullYear(at.getFullYear() + 1);
  return ymd(at);
}

// "in 6 days" is the thing a customer actually wants to know.
function countdown(date) {
  if (!date) return '';
  const days = Math.round((new Date(`${date}T00:00:00`) - new Date(`${ymd(new Date())}T00:00:00`)) / 86400000);
  if (days < 0) return 'Passed';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 31) return `In ${days} days`;
  if (days < 60) return 'Next month';
  const months = Math.round(days / 30);
  return months < 12 ? `In ${months} months` : 'Next year';
}

function occasionCard({ o, when, past }) {
  if (editingDate === o.id) return dateEditor(o);
  const locked = lockingOrder(o.id);
  const soon = !past && when && Math.round((new Date(`${when}T00:00:00`) - new Date(`${ymd(new Date())}T00:00:00`)) / 86400000) <= 30;
  const year = when && when.slice(0, 4) !== ymd(new Date()).slice(0, 4) ? ` ${when.slice(0, 4)}` : '';
  return `
  <article class="occ-card${past ? ' occ-card--past' : ''}${soon ? ' occ-card--soon' : ''}">
    <div class="occ-card__when">
      <b>${when ? Number(when.slice(8, 10)) : '&middot;'}</b>
      <span>${when ? MONTHS[Number(when.slice(5, 7)) - 1].slice(0, 3) : 'TBC'}${year}</span>
    </div>
    <div class="occ-card__body">
      <h3>${safe(personLabel(o))}</h3>
      <p class="occ-card__what">${safe(o.occasion_type)}, ${o.recurring_yearly ? 'every year' : 'one time'}</p>
      <p class="occ-card__count">${safe(countdown(when))}</p>
    </div>
    <div class="occ-card__acts">
      ${locked
        ? `<span class="occ-card__locked">${safe(lockReason(locked))}</span>`
        : `<button type="button" data-edit-date="${o.id}">Edit</button>
           <button type="button" data-delete-date="${o.id}">Remove</button>`}
    </div>
  </article>`;
}

// ---- Editing pictures on a saved date --------------------------------------
// Held in memory while the form is open and written to photo_paths on save, so
// Cancel really cancels. A removed picture is unlinked, not deleted from
// storage, because a misclick should not destroy the only copy they have.
let editPhotos = [];
let editUploading = 0;

async function signedThumb(path) {
  const { data } = await supabase.functions.invoke('customer-file', { body: { kind: 'inspiration', path } });
  return data?.url || '';
}

async function paintEditThumbs() {
  const box = $('[data-edit-thumbs]');
  if (!box) return;
  // Starts in the loading state with no src at all. An <img> with an empty src
  // renders the browser's broken-image icon and its alt text, which is what
  // made a perfectly good upload look like a failure.
  box.innerHTML = editPhotos.map((p, i) => `
    <div class="enq__thumb is-loading" data-thumb-index="${i}">
      <img alt="" />
      <span class="enq__thumb-spin" aria-hidden="true"></span>
      <button type="button" class="enq__thumb-x" data-remove-photo="${i}" aria-label="Remove picture ${i + 1}">&#215;</button>
    </div>`).join('');
  const drop = $('[data-edit-drop]');
  if (drop) drop.hidden = editPhotos.length >= MAX_PICTURES;
  // Signed URLs are short lived, so they are fetched each time rather than kept.
  await Promise.all(editPhotos.map(async (p, i) => {
    const url = await signedThumb(p);
    const thumb = $(`[data-thumb-index="${i}"]`, box);
    const img = thumb && $('img', thumb);
    if (!img) return;
    if (!url) { thumb.classList.remove('is-loading'); thumb.classList.add('is-missing'); return; }
    img.alt = `Inspiration picture ${i + 1}`;
    img.addEventListener('load', () => thumb.classList.remove('is-loading'), { once: true });
    img.addEventListener('error', () => { thumb.classList.remove('is-loading'); thumb.classList.add('is-missing'); }, { once: true });
    img.src = url;
  }));
}

async function uploadEditPhoto(file) {
  const status = $('[data-edit-status]');
  if (!file || !['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'image/avif'].includes(String(file.type || '').toLowerCase())) {
    if (status) { status.hidden = false; status.textContent = 'Choose a JPEG, PNG, WebP, HEIC, HEIF, GIF or AVIF picture.'; }
    return;
  }
  if (editPhotos.length + editUploading >= MAX_PICTURES) {
    if (status) { status.hidden = false; status.textContent = `That is the most I can take, ${MAX_PICTURES} pictures.`; }
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    if (status) { status.hidden = false; status.textContent = `${file.name} is larger than 10 MB.`; }
    return;
  }
  editUploading += 1;
  if (status) { status.hidden = false; status.textContent = 'Uploading...'; }
  const safeName = file.name.replace(/[^\w.-]/g, '_');
  const path = `${customer.id}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from('inspiration-photos').upload(path, file, { upsert: false });
  editUploading -= 1;
  if (error) {
    if (status) status.textContent = 'That picture would not upload. Please try again.';
    return;
  }
  if (status) { status.hidden = true; status.textContent = ''; }
  editPhotos.push(path);
  await paintEditThumbs();
}

function renderDates() {
  const box = $('#accountDates');
  if (!box) return;
  if (!occasions.length) {
    box.innerHTML = empty('No dates saved yet.');
    return;
  }
  const today = ymd(new Date());
  const rows = occasions.map((o) => ({
    o,
    when: nextOccurrence(o),
    // Only a one-time date can truly be in the past. A birthday never is.
    past: !o.recurring_yearly && !!o.occasion_date && o.occasion_date < today,
  }));
  const upcoming = rows.filter((r) => !r.past).sort((a, b) => String(a.when).localeCompare(String(b.when)));
  const past = rows.filter((r) => r.past).sort((a, b) => String(b.when).localeCompare(String(a.when)));

  // Upcoming first. The list used to run in raw date order, so dates that had
  // already gone sat at the top and the next one worth knowing about was
  // buried underneath them.
  box.innerHTML = [
    upcoming.length ? `<div class="occgrid">${upcoming.map(occasionCard).join('')}</div>` : '',
    past.length ? `<div class="subhead subhead--spaced"><h3>Past</h3><span>${past.length}</span></div>
      <div class="occgrid">${past.map(occasionCard).join('')}</div>` : '',
  ].filter(Boolean).join('');
  window.hclEnhanceSelects?.(box);
  window.hclEnhanceDates?.(box);
}

const empty = (message) => `<p class="account-empty">${safe(message)}</p>`;

// The customers table has a CHECK constraint on province, so only these nine
// values may ever reach the database.
const PROVINCES = ['Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','Northern Cape','North West','Western Cape'];
const matchProvince = (value) => PROVINCES.find((p) => p.toLowerCase() === String(value || '').trim().toLowerCase()) || null;

function setUpProvince() {
  const input = $('#provinceInput');
  const list = $('#provinceList');
  if (!input || !list) return;
  let active = -1;

  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
  const options = () => $$('li[data-value]', list);

  const open = () => {
    const typed = input.value.trim().toLowerCase();
    const exact = matchProvince(input.value);
    // A chosen value should still show the whole list, not just itself.
    const shown = (!typed || exact) ? PROVINCES : PROVINCES.filter((p) => p.toLowerCase().includes(typed));
    list.innerHTML = shown.length
      ? shown.map((p) => `<li role="option" data-value="${safe(p)}" aria-selected="${p === exact}">${safe(p)}</li>`).join('')
      : '<li class="combo__empty">No province matches that</li>';
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    active = -1;
  };

  const choose = (value) => { input.value = value; close(); };

  input.addEventListener('focus', open);
  input.addEventListener('input', open);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { close(); return; }
    const items = options();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) { open(); return; }
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((li, i) => li.classList.toggle('is-active', i === active));
      items[active]?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (e.key === 'Enter') {
      if (!list.hidden && items.length) { e.preventDefault(); choose(items[Math.max(active, 0)].dataset.value); }
    }
  });
  list.addEventListener('mousedown', (e) => {
    const li = e.target.closest('li[data-value]');
    if (li) { e.preventDefault(); choose(li.dataset.value); }
  });
  // Anything that is not one of the nine is not a province.
  input.addEventListener('blur', () => {
    setTimeout(() => { input.value = matchProvince(input.value) || ''; close(); }, 120);
  });
}

// Phone calls are part of the service, not a choice, so they are not on this
// list. Migration 0016 defaults the column true and revokes the customer's
// grant to change it.
const CONSENTS = ['email_consent', 'whatsapp_consent'];

function fillProfile() {
  const form = $('#accountProfile');
  ['first_name','last_name','whatsapp_number','address_line_1','address_line_2','suburb','city','province','postal_code'].forEach((name) => { form.elements[name].value = customer[name] || ''; });
  const prefs = $('#accountPrefs');
  if (prefs) CONSENTS.forEach((name) => { prefs.elements[name].checked = !!customer[name]; });
  const prefsEmail = $('#prefsEmail');
  if (prefsEmail) prefsEmail.textContent = customer.email || 'your email address';
  void renderProfileImage();
  syncPrefsSummary();
}

function profileInitials() {
  return [customer?.first_name, customer?.last_name].filter(Boolean).map((part) => String(part).trim()[0]).join('').slice(0, 2).toUpperCase()
    || String(customer?.full_name || '?').trim()[0]?.toUpperCase() || '?';
}

async function renderProfileImage(url = '') {
  const image = $('#profileImage');
  const initials = $('#profileImageInitials');
  const remove = $('#removeProfileImage');
  if (!image || !initials || !remove) return;
  initials.textContent = profileInitials();
  remove.hidden = !customer?.profile_image_path;
  if (!customer?.profile_image_path) { image.hidden = true; image.removeAttribute('src'); initials.hidden = false; return; }
  if (!url) {
    const { data } = await supabase.functions.invoke('customer-file', { body: { kind: 'profile' } });
    url = data?.url || '';
  }
  if (!url) { image.hidden = true; initials.hidden = false; return; }
  image.src = url;
  image.hidden = false;
  initials.hidden = true;
}

function imageDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that photo.'));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

async function changeProfileImage(file) {
  const status = $('#profileImageStatus');
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    status.textContent = 'Choose a JPEG, PNG or WebP photo no larger than 2 MB.';
    return;
  }
  status.textContent = 'Uploading your profile photo...';
  try {
    const dataUrl = await imageDataUrl(file);
    const { data, error } = await supabase.functions.invoke('update-profile-image', { body: { data_url: dataUrl } });
    if (error || !data?.profile_image_path) throw new Error(data?.error || error?.message || 'I could not upload that photo.');
    customer.profile_image_path = data.profile_image_path;
    await renderProfileImage(data.url || '');
    status.textContent = 'Your profile photo is saved.';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'I could not upload that photo.';
  }
}

async function removeProfileImage() {
  const status = $('#profileImageStatus');
  status.textContent = 'Removing your profile photo...';
  const { data, error } = await supabase.functions.invoke('update-profile-image', { body: { remove: true } });
  if (error || data?.profile_image_path) { status.textContent = data?.error || error?.message || 'I could not remove that photo.'; return; }
  customer.profile_image_path = null;
  await renderProfileImage();
  status.textContent = 'Your profile photo is removed.';
}

// Says in one line what they are signed up to, so the tab answers its own
// question before they read a single checkbox.
function syncPrefsSummary() {
  const form = $('#accountPrefs');
  if (!form) return;
  const on = [
    form.elements.email_consent?.checked && 'email',
    form.elements.whatsapp_consent?.checked && 'WhatsApp',
  ].filter(Boolean);
  const agreed = $('#prefsAgreed');
  if (agreed) {
    agreed.textContent = on.length
      ? `Right now your reminders come by ${listSentence(on)}. Untick a box and I will stop that one.`
      : 'You have not chosen any reminders, so I will only email you about a cake you have actually ordered.';
  }
  // WhatsApp and a phone call both need a number, and there is no point saving a
  // consent I cannot act on.
  const needs = form.elements.whatsapp_consent?.checked
    && !String(customer.whatsapp_number || '').trim();
  const note = $('#prefsNeedsNumber');
  if (note) note.hidden = !needs;
}

const listSentence = (items) => (items.length < 2
  ? items.join('')
  : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

async function savePrefs(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const status = $('#prefsStatus');
  const payload = {};
  CONSENTS.forEach((n) => { payload[n] = form.elements[n].checked; });
  // POPIA: record when WhatsApp consent was actually given, not just that it is on.
  if (payload.whatsapp_consent && !customer.whatsapp_consent) payload.whatsapp_consent_date = new Date().toISOString();
  if (!payload.whatsapp_consent) payload.whatsapp_consent_date = null;
  status.textContent = 'Saving...';
  const { data, error } = await supabase.from('customers').update(payload).eq('id', customer.id).select().single();
  if (error) { status.textContent = error.message; return; }
  customer = data;
  status.textContent = 'Saved. This is how I will contact you from now on.';
  syncPrefsSummary();
}

async function saveProfile(e) {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const phone = String(f.get('whatsapp_number') || '').trim();
  if (phone && !/^(?:\+27|0)[6-8]\d{8}$/.test(phone.replace(/\s/g, ''))) { $('#profileStatus').textContent = 'Please enter a valid South African phone number.'; return; }
  const payload = Object.fromEntries(['first_name','last_name','whatsapp_number','address_line_1','address_line_2','suburb','city','province','postal_code'].map((n) => [n, String(f.get(n) || '').trim() || null]));
  payload.province = matchProvince(payload.province); // the column only accepts the nine
  // Consents live on the Notifications tab now and are saved from there.
  const { data, error } = await supabase.from('customers').update(payload).eq('id', customer.id).select().single();
  $('#profileStatus').textContent = error ? error.message : 'Your details are saved.';
  if (data) {
    customer = data;
    setNavName(customer.first_name || customer.full_name);
    cacheMe(customer);
    $('#accountName').textContent = customer.first_name || String(customer.full_name || '').split(' ')[0] || 'there';
    syncPrefsSummary(); // a number saved here clears the warning on Notifications
  }
}

const securityStatus = () => $('#securityStatus');

// Re-reads the customer's dates and orders without throwing away the page.
async function refreshData() {
  const [datesRes, ordersRes, sentRes] = await Promise.all([
    supabase.from('circle_members').select('*').eq('customer_id', customer.id).order('occasion_date'),
    supabase.from('orders').select(ORDER_FIELDS).eq('customer_id', customer.id).order('occasion_date'),
    // reminder_log has held every send since the start, and customers already
    // have RLS read access to their own rows, so the sent log needs no new table.
    supabase.from('reminder_log').select('id,reminder_type,channel,status,sent_at,error_message')
      .eq('customer_id', customer.id).order('sent_at', { ascending: false }).limit(100),
  ]);
  if (sentRes.data) sentLog = forCustomer(sentRes.data);
  occasions = datesRes.data || occasions;
  orders = ordersRes.data || orders;
  renderAll();
}

async function sendReorder(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const id = form.dataset.reorderForm;
  const date = String(new FormData(form).get('requested_date') || '');
  const note = String(new FormData(form).get('note') || '').trim();
  if (!date) return;
  if (date < earliestDate()) { say(`The earliest I can take is ${pretty(earliestDate())}, so there is time to bake.`); return; }
  const btn = form.querySelector('button[type="submit"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
  const { error } = await supabase.rpc('request_reorder', { source_order_id: id, requested_date: date });
  if (error) {
    if (btn) { btn.disabled = false; btn.textContent = 'Send this enquiry'; }
    say(error.message);
    return;
  }
  if (note) {
    // Keep the customer's change request with the occasion so Hazel sees it.
    const src = orders.find((o) => o.id === id);
    if (src?.circle_member) {
      // Added to what is already written there, on this one date only.
      const kept = occasions.find((x) => x.id === src.circle_member_id)?.notes;
      await supabase.from('circle_members').update({ notes: [kept, `Reorder request: ${note}`].filter(Boolean).join('\n\n') })
        .eq('id', src.circle_member_id).eq('customer_id', customer.id);
    }
  }
  reorderFor = null;
  await refreshData();
  say('Your enquiry is with Hazel. She will confirm and quote by email.', false);
}

async function saveDate(e) {
  e.preventDefault();
  const id = e.currentTarget.dataset.saveDate;
  const f = new FormData(e.currentTarget);
  if (editUploading > 0) { say('Please wait for your pictures to finish uploading.'); return; }
  const repeats = e.currentTarget.elements.recurring_yearly.checked;
  const patch = {
    person_name: [String(f.get('first_name') || '').trim(), String(f.get('last_name') || '').trim()].filter(Boolean).join(' '),
    relationship_to_customer: String(f.get('relationship_to_customer') || '').trim() || null,
    occasion_type: String(f.get('occasion_type') || '').trim(),
    occasion_date: String(f.get('occasion_date') || ''),
    // Keep the legacy picture block in notes for older rows. Pictures
    // themselves now live in photo_paths.
    notes: joinNotes(f.get('notes'), splitNotes(occasions.find((x) => x.id === id)?.notes).pictures),
    photo_paths: editPhotos.slice(),
    recurring_yearly: repeats,
    // Kept in step, or daily-occasion-checker treats the row as neither.
    is_one_time: !repeats,
  };
  // An Occasion Book date is only a reminder, so any date is allowed. The four
  // day rule belongs to cake orders, not to remembering a birthday.
  if (!patch.person_name || !patch.occasion_date) return;
  const { error } = await supabase.from('circle_members').update(patch).eq('id', id);
  if (error) { say(error.message); return; }
  editingDate = null;
  editPhotos = [];
  await refreshData();
}

const normaliseEmail = (address) => String(address || '').trim().toLowerCase();
const emailChangeStatus = (message) => { $('#emailChangeStatus').textContent = message; };
const EMAIL_STATUS_UNAVAILABLE = 'I could not check your sign-in address. Please try again.';

function resetEmailChangeUI() {
  $('#emailChangeForm').hidden = false;
  $('#emailChangeForm').reset();
  $('#emailChangePending').hidden = true;
  $('#emailOtpForm').reset();
  emailChangeStatus('');
}

function renderEmailChangePending(change) {
  $('#emailChangeForm').hidden = true;
  $('#emailChangePending').hidden = false;
  $('#emailChangeNew').textContent = 'New address: ' + change.next;
  $('#emailChangeCurrent').textContent = 'Current address: ' + change.current;
  $('#emailChangeInstructions').textContent = 'Look for a confirmation at ' + change.next
    + '. If you also get a confirmation at ' + change.current + ', use it as well. '
    + 'Your current address keeps working until all required confirmations are complete.';
}

function finishEmailChange(user) {
  if (pendingEmailChange?.userId !== user?.id || normaliseEmail(user?.email) !== pendingEmailChange.next) return false;
  pendingEmailChange = null;
  emailChangeEditing = false;
  authEmail = user.email;
  $('#currentEmailAddress').textContent = 'Currently signed in with ' + authEmail + '.';
  resetEmailChangeUI();
  emailChangeStatus('Your sign-in email is updated. Use ' + authEmail + ' next time you sign in.');
  return true;
}

async function readEmailChangeUser(expectedId = customer?.auth_user_id) {
  if (!expectedId) throw new Error(EMAIL_STATUS_UNAVAILABLE);
  const { data, error } = await supabase.auth.getUser();
  const user = data?.user;
  if (error || user?.id !== expectedId || customer?.auth_user_id !== expectedId || !normaliseEmail(user.email)) {
    throw new Error(EMAIL_STATUS_UNAVAILABLE);
  }
  return user;
}

async function changeEmail(e) {
  e.preventDefault();
  if (emailChangeBusy) return;
  const form = e.currentTarget;
  const submit = $('button[type="submit"]', form);
  const next = normaliseEmail(new FormData(form).get('new_email'));
  if (!next) { emailChangeStatus('Enter the new email address.'); return; }
  emailChangeBusy = true;
  submit.disabled = true;
  try {
    const user = await readEmailChangeUser();
    const current = normaliseEmail(user.email);
    if (next === current) { emailChangeStatus('That is already your sign-in email.'); return; }
    emailChangeStatus('Sending the confirmation...');
    const result = await supabase.auth.updateUser({ email: next }, { emailRedirectTo: REDIRECT });
    if (customer?.auth_user_id !== user.id) return;
    if (result.error) {
      const message = /rate limit|too many|after \d+ seconds/i.test(result.error.message)
        ? 'Please wait a moment before requesting another confirmation.'
        : /already|exists/i.test(result.error.message)
          ? 'That address may already be in use. Check the spelling or try another one.'
          : 'I could not send the confirmation. Check the address and try again.';
      emailChangeStatus(message);
      return;
    }
    pendingEmailChange = { current, next, userId: user.id };
    emailChangeEditing = false;
    renderEmailChangePending(pendingEmailChange);
    emailChangeStatus('Change pending. Check your inbox and spam folder.');
    try {
      const canonical = await readEmailChangeUser(user.id);
      finishEmailChange(canonical);
    } catch {
      // A successful request is pending until the server can confirm the address.
    }
  } catch {
    emailChangeStatus(EMAIL_STATUS_UNAVAILABLE);
  } finally {
    submit.disabled = false;
    emailChangeBusy = false;
  }
}

async function confirmEmailChange(e) {
  e.preventDefault();
  if (emailChangeBusy || !pendingEmailChange) return;
  const change = pendingEmailChange;
  const form = e.currentTarget;
  const data = new FormData(form);
  const token = String(data.get('token') || '').replace(/\s/g, '');
  if (!/^\d{6,10}$/.test(token)) { emailChangeStatus('Enter the numeric code shown in your email.'); return; }
  const submit = $('button[type="submit"]', form);
  const side = data.get('address') === 'current' ? 'current' : 'next';
  emailChangeBusy = true;
  submit.disabled = true;
  try {
    const before = await readEmailChangeUser(change.userId);
    if (finishEmailChange(before)) return;
    if (normaliseEmail(before.email) !== change.current || (before.new_email && normaliseEmail(before.new_email) !== change.next)) {
      emailChangeStatus('This request is no longer current. Start again with the address you want to use.');
      return;
    }
    emailChangeStatus('Checking your code...');
    const result = await supabase.auth.verifyOtp({ email: change[side], token, type: 'email_change' });
    if (customer?.auth_user_id !== change.userId) return;
    if (result.error) { emailChangeStatus('That code is incorrect or has expired. Check which inbox it came from, or start a new request.'); return; }
    form.elements.token.value = '';
    const canonical = await readEmailChangeUser(change.userId);
    if (finishEmailChange(canonical)) return;
    form.elements.address.value = side === 'next' ? 'current' : 'new';
    emailChangeStatus('That code was accepted. The change is still pending. Confirm the other address; your current sign-in email still works.');
  } catch {
    emailChangeStatus('I could not confirm whether the change is complete. Use “Check confirmation status” before requesting another code.');
  } finally {
    submit.disabled = false;
    emailChangeBusy = false;
  }
}

async function refreshEmailChange() {
  if (emailChangeBusy) return;
  const change = pendingEmailChange;
  if (!change) return;
  emailChangeBusy = true;
  const button = $('#emailChangeRefresh');
  button.disabled = true;
  try {
    const user = await readEmailChangeUser(change.userId);
    if (!finishEmailChange(user)) emailChangeStatus('Your sign-in email has not changed. Check both inboxes for any remaining confirmation.');
  } catch { emailChangeStatus(EMAIL_STATUS_UNAVAILABLE); }
  finally { button.disabled = false; emailChangeBusy = false; }
}

function restartEmailChange() {
  if (emailChangeBusy || !pendingEmailChange) return;
  emailChangeEditing = true;
  $('#emailChangePending').hidden = true;
  const form = $('#emailChangeForm');
  form.hidden = false;
  form.elements.new_email.value = pendingEmailChange.next;
  $('#emailOtpForm').reset();
  emailChangeStatus('This does not cancel the earlier request. Enter the right address and send a new confirmation.');
  form.elements.new_email.focus();
}

// The address Supabase actually authenticates against. Not read from the
// customers row, which a completed email change does not currently write back.
let authEmail = '';

async function setUpSecurity(user, version) {
  // getSession reads local storage and does not always carry identities. Without
  // them a Google-only customer would be asked for a password they have never
  // set, so it is worth the round trip to ask the server.
  if (!user?.identities) {
    const { data } = await supabase.auth.getUser();
    user = data?.user || user;
  }
  if (version !== authLoadVersion || !user || customer?.auth_user_id !== user.id) return;
  authEmail = user.email || authEmail;
  const next = normaliseEmail(user.new_email);
  const current = normaliseEmail(user.email);
  if (!emailChangeBusy && !emailChangeEditing && next && next !== current) {
    pendingEmailChange = { current, next, userId: user.id };
    renderEmailChangePending(pendingEmailChange);
  }
  renderSessionInfo(user);
  const providers = (user?.identities || []).map((i) => i.provider);
  const social = providers.filter((p) => p !== 'email');

  const method = $('#signInMethod');
  if (method) {
    method.textContent = social.length
      ? `You signed in with ${social.map(titleCase).join(' and ')}. Changing your email address here changes the address I use to reach you.`
      : '';
  }
  const currentEmail = $('#currentEmailAddress');
  if (currentEmail) currentEmail.textContent = authEmail ? `Currently signed in with ${authEmail}.` : '';
}

const titleCase = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Supabase gives no API for listing a user's sessions, so this states only what
// is actually knowable rather than inventing a device list. Being honest about
// the limit is better than a plausible-looking table that is not real.
function renderSessionInfo(user) {
  const box = $('#sessionInfo');
  if (!box) return;
  const stamp = (iso) => (iso
    ? new Date(iso).toLocaleString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'Not recorded');
  const providers = (user?.identities || []).map((i) => titleCase(i.provider === 'email' ? 'email and password' : i.provider));
  const rows = [
    ['This device', 'Signed in now'],
    ['Last sign in', stamp(user?.last_sign_in_at)],
    ['Account created', stamp(user?.created_at)],
    ['Sign in methods', providers.length ? providers.join(', ') : 'Email and password'],
  ];
  box.innerHTML = rows.map(([k, v]) => `<div><dt>${safe(k)}</dt><dd>${safe(v)}</dd></div>`).join('');
}

let pendingSignOutScope = null;
let signOutConfirmCloseTimer = null;

function openSignOutConfirm(scope) {
  const box = $('#signOutConfirm');
  if (!box) return;
  if (signOutConfirmCloseTimer) clearTimeout(signOutConfirmCloseTimer);
  signOutConfirmCloseTimer = null;
  const isGlobal = scope === 'global';
  pendingSignOutScope = isGlobal ? 'global' : 'local';
  $('#signOutConfirmEyebrow').textContent = isGlobal ? 'Every device' : 'This device';
  $('#signOutConfirmTitle').textContent = isGlobal ? 'Sign out everywhere?' : 'Sign out on this device?';
  $('#signOutConfirmBody').textContent = isGlobal
    ? 'This will sign you out on every device where you use Hazel’s Cake Lounge. You can sign back in with email, Google, or an emailed password reset link.'
    : 'This will only sign you out on this device. Your other signed-in devices will stay active. You can use an emailed password reset link if you cannot remember your password.';
  $('#signOutConfirmAccept').textContent = isGlobal ? 'Yes, sign out everywhere' : 'Yes, sign me out';
  box.hidden = false;
  requestAnimationFrame(() => box.classList.add('is-open'));
  $('#signOutConfirmAccept').focus();
}

function closeSignOutConfirm() {
  const box = $('#signOutConfirm');
  if (!box) return;
  box.classList.remove('is-open');
  pendingSignOutScope = null;
  if (signOutConfirmCloseTimer) clearTimeout(signOutConfirmCloseTimer);
  signOutConfirmCloseTimer = setTimeout(() => {
    box.hidden = true;
    signOutConfirmCloseTimer = null;
  }, 320);
}

async function completeSignOut() {
  const scope = pendingSignOutScope;
  if (!scope) return;
  closeSignOutConfirm();
  const status = securityStatus();
  status.textContent = scope === 'global' ? 'Ending every session...' : 'Signing out on this device...';
  const { error } = await supabase.auth.signOut({ scope });
  if (error) { status.textContent = friendly(error); return; }
  setNavName('');
  forgetMe();
  location.reload();
}

async function requestPasswordReset() {
  // Keep the feedback beside the button. The shared security status is below
  // the sessions panel, so a successful click used to look as if nothing had
  // happened when the customer was partway down the page.
  const status = $('#passwordResetStatus') || securityStatus();
  const email = authEmail || customer?.email || '';
  if (!email) {
    status.textContent = 'I could not find your sign-in email. Please sign out and sign in again.';
    return;
  }
  status.textContent = 'Sending your secure reset link...';
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: REDIRECT });
  status.textContent = error
    ? friendly(error)
    : `I have emailed a secure password reset link to ${email}.`;
}

// Deleting is destructive and irreversible, so it is deliberately two steps and
// needs the word typed out. The feedback is optional and never blocks deletion.
function startDelete() {
  $('#deleteAccountForm').hidden = false;
  $('#deleteAccountStart').hidden = true;
  $('#deleteAccountForm').elements.confirm.focus();
}

function cancelDelete() {
  const form = $('#deleteAccountForm');
  form.hidden = true;
  form.reset();
  $('#deleteStatus').textContent = '';
  $('#deleteAccountStart').hidden = false;
}

async function deleteAccount(e) {
  e.preventDefault();
  const status = $('#deleteStatus');
  const form = new FormData(e.currentTarget);
  const typed = String(form.get('confirm') || '').trim();
  if (typed.toUpperCase() !== 'DELETE') { status.textContent = 'Please type DELETE to confirm.'; return; }
  status.textContent = 'Deleting your account...';
  const { data, error } = await supabase.functions.invoke('delete-account', {
    body: {
      reason: String(form.get('delete_reason') || '').trim(),
      feedback: String(form.get('delete_feedback') || '').trim(),
    },
  });
  if (error || !data?.deleted) {
    status.textContent = 'I could not delete your account just now. Please email hazelscakelounge@gmail.com and I will do it by hand.';
    return;
  }
  await supabase.auth.signOut({ scope: 'global' }).catch(() => {});
  setNavName('');
  try { localStorage.removeItem('hcl.firstName'); } catch { /* private mode */ }
  forgetMe();
  // Replace the page content only, never document.body. The body holds the
  // custom spatula cursor element, and the site sets cursor:none on desktop, so
  // wiping it would leave the visitor with no pointer at all.
  const main = $('main');
  if (main) {
    main.innerHTML = '<section class="account-gone"><h1>Your account is deleted</h1>'
      + '<p>Your details and your saved dates are gone. Thank you for letting me bake for you.</p>'
      + '<p><a href="/">Back to the home page</a></p></section>';
  } else {
    location.href = '/';
  }
}

async function accountAction(e) {
  const open = e.target.closest('[data-open-order]');
  if (open) { openOrder = openOrder === open.dataset.openOrder ? null : open.dataset.openOrder; renderAll(); return; }
  const reorder = e.target.closest('[data-reorder]');
  if (reorder) { reorderFor = reorderFor === reorder.dataset.reorder ? null : reorder.dataset.reorder; renderAll(); return; }
  if (e.target.closest('[data-cancel-reorder]')) { reorderFor = null; renderAll(); return; }
  const edit = e.target.closest('[data-edit-date]');
  if (edit) {
    editingDate = edit.dataset.editDate;
    // Work on a copy, so Cancel really cancels.
    editPhotos = (occasions.find((o) => o.id === editingDate)?.photo_paths || []).slice();
    renderAll();
    paintEditThumbs();
    return;
  }
  const cancel = e.target.closest('[data-cancel-date]');
  if (cancel) { editingDate = null; editPhotos = []; renderAll(); return; }
  const rmPhoto = e.target.closest('[data-remove-photo]');
  if (rmPhoto) {
    // Unlinked, not deleted from storage. A misclick should never destroy the
    // only copy of a picture they have.
    editPhotos.splice(Number(rmPhoto.dataset.removePhoto), 1);
    paintEditThumbs();
    return;
  }
  if (e.target.closest('[data-edit-drop]')) { $('[data-edit-file]')?.click(); return; }
  const remove = e.target.closest('[data-delete-date]');
  if (remove && await askFirst('Remove this saved date? Your reminders for it will stop.', 'Yes, remove it')) {
    const { error } = await supabase.from('circle_members').delete().eq('id', remove.dataset.deleteDate);
    if (error) { say(error.message); return; }
    await refreshData();
  }
  const file = e.target.closest('[data-file]');
  if (file) {
    const { data, error } = await supabase.functions.invoke('customer-file', { body: { order_id: file.dataset.order, kind: file.dataset.file } });
    if (error || !data?.url) say('This file is not available yet.'); else window.open(data.url, '_blank', 'noopener');
  }
}

// Slides the gold bar under whichever tab is active. Measured, not guessed,
// because the tabs are different widths and the strip scrolls on mobile.
function moveTabInk() {
  const tabs = $('.account-tabs');
  const active = $('[data-account-tab].is-active');
  if (!tabs || !active || !active.offsetWidth) return;
  let ink = $('.account-tabs__ink', tabs);
  if (!ink) { ink = document.createElement('span'); ink.className = 'account-tabs__ink'; tabs.append(ink); }
  tabs.style.setProperty('--tab-x', `${active.offsetLeft}px`);
  tabs.style.setProperty('--tab-w', `${active.offsetWidth}px`);
}

const TAB_FOR = {
  overview: 'overview', dates: 'dates', calendar: 'dates', orders: 'orders', payments: 'orders',
  account: 'account', profile: 'account', notifications: 'account', sent: 'account', security: 'account', devices: 'account',
};

function showAccountTab(name) {
  const tab = TAB_FOR[name];
  const button = tab && $(`[data-account-tab="${tab}"]`);
  if (!button) return;
  $$('[data-account-tab]').forEach((b) => {
    b.classList.toggle('is-active', b === button);
    if (b === button) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  $$('[data-account-panel]').forEach((p) => p.classList.toggle('is-active', p.dataset.accountPanel === tab));
  moveTabInk();
  // Asked for by name, so open that part and bring it into view.
  const section = $(`[data-account-section="${name}"]`);
  if (section) {
    section.open = true;
    requestAnimationFrame(() => section.scrollIntoView({ block: 'start', behavior: REDUCED ? 'auto' : 'smooth' }));
  }
}

$$('[data-account-tab]').forEach((button) => button.addEventListener('click', () => showAccountTab(button.dataset.accountTab)));
$$('[data-order-tab]').forEach((button) => button.addEventListener('click', () => {
  orderTab = button.dataset.orderTab;
  $$('[data-order-tab]').forEach((b) => b.classList.toggle('is-active', b === button));
  openOrder = null; reorderFor = null; // a card open in one tab should not follow you
  renderAll();
}));
// "Add one under Your details" and anything else that sends them to another tab.
document.addEventListener('click', (e) => {
  const jump = e.target.closest('[data-goto-tab]');
  if (jump) showAccountTab(jump.dataset.gotoTab);
});
addEventListener('resize', moveTabInk);
// The web fonts can change the tab widths after first paint.
addEventListener('load', moveTabInk);
setTimeout(moveTabInk, 600);
void initialiseGoogleSignIn();
$$('[data-auth-tab]').forEach((b) => b.addEventListener('click', () => {
  clearRecoveryState();
  showPanel(b.dataset.authTab);
  authStatus.textContent = '';
}));
$('#signUpNext').addEventListener('click', nextSignUpStep);
$('#signUpNext2').addEventListener('click', nextSignUpStep2);
$('#signUpBack').addEventListener('click', () => { authStatus.textContent = ''; signUpStep(1); });
$('#signUpBack2').addEventListener('click', () => { authStatus.textContent = ''; signUpStep(2); });
$('#signInForm').addEventListener('submit', signIn);
$('#signUpForm').addEventListener('submit', createAccount);
$('#otpForm').addEventListener('submit', confirmEmail);
$('#newPasswordForm').addEventListener('submit', setNewPassword);
$('#forgotPassword').addEventListener('click', forgotPassword);
$('#resendCode').addEventListener('click', resendCode);
$('#accountProfile').addEventListener('submit', saveProfile);
$('#profileImageInput').addEventListener('change', (e) => { void changeProfileImage(e.currentTarget.files?.[0]); });
$('#removeProfileImage').addEventListener('click', () => { void removeProfileImage(); });
$('#accountPrefs').addEventListener('submit', savePrefs);
$('#accountPrefs').addEventListener('change', syncPrefsSummary);
// Show/hide, one handler for all three password fields.
$$('.pwfield__eye').forEach((eye) => eye.addEventListener('click', () => {
  const input = document.getElementById(eye.dataset.reveal);
  if (!input) return;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  eye.textContent = show ? 'Hide' : 'Show';
  eye.setAttribute('aria-pressed', String(show));
}));
// Save the date: the focused save-date page, with the day already filled in.
$('#choiceSave').addEventListener('click', () => {
  if (!choiceDate) return;
  location.href = `/save-date?date=${encodeURIComponent(choiceDate)}`;
});
// Order a cake: the enquiry overlay, opened in place with the date prefilled.
// main.js listens for [data-enquire] and reads the prefill off the dataset.
$('#choiceOrder').addEventListener('click', (e) => {
  if (!choiceDate || e.currentTarget.disabled) return;
  const when = choiceDate;
  closeDayChoice();
  const t = document.createElement('button');
  t.setAttribute('data-enquire', '');
  t.dataset.occasionDate = when;
  t.style.display = 'none';
  document.body.appendChild(t);
  t.click();
  setTimeout(() => t.remove(), 0);
});
$('#dayChoice').addEventListener('click', (e) => {
  if (e.target.closest('[data-choice-close]') || e.target === e.currentTarget) closeDayChoice();
});
$('#sentLogMore').addEventListener('click', () => { sentLogAll = !sentLogAll; renderSentLog(); });
$('#signOutEverywhere').addEventListener('click', () => openSignOutConfirm('global'));
$('#signOut').addEventListener('click', () => openSignOutConfirm('local'));
$('#signOutConfirmClose').addEventListener('click', closeSignOutConfirm);
$('#signOutConfirmCancel').addEventListener('click', closeSignOutConfirm);
$('#signOutConfirmAccept').addEventListener('click', completeSignOut);
$('#signOutConfirm').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeSignOutConfirm();
});
$('#deleteAccountStart').addEventListener('click', startDelete);
$('#deleteAccountCancel').addEventListener('click', cancelDelete);
$('#deleteAccountForm').addEventListener('submit', deleteAccount);
$('#emailChangeForm').addEventListener('submit', changeEmail);
$('#emailOtpForm').addEventListener('submit', confirmEmailChange);
$('#emailChangeRefresh').addEventListener('click', refreshEmailChange);
$('#emailChangeStartAgain').addEventListener('click', restartEmailChange);
$('#passwordResetLink').addEventListener('click', requestPasswordReset);
// Bound to the container, so it survives every re-render of the grid.
$('#accountCalendar').addEventListener('click', (e) => {
  const step = e.target.closest('[data-cal-step]');
  if (step) {
    calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() + Number(step.dataset.calStep), 1);
    calPicker = false;
    renderCalendar();
    return;
  }
  if (e.target.closest('[data-cal-picker]')) { calPicker = !calPicker; renderCalendar(); return; }
  const yr = e.target.closest('[data-cal-year]');
  if (yr) { calCursor = new Date(Number(yr.dataset.calYear), calCursor.getMonth(), 1); renderCalendar(); return; }
  const mo = e.target.closest('[data-cal-month]');
  if (mo) { calCursor = new Date(calCursor.getFullYear(), Number(mo.dataset.calMonth), 1); calPicker = false; renderCalendar(); return; }
  if (e.target.closest('[data-cal-today]')) {
    const now = new Date();
    calCursor = new Date(now.getFullYear(), now.getMonth(), 1);
    calPicker = false; calSelected = null;
    renderCalendar();
    return;
  }
  const day = e.target.closest('[data-date]');
  if (day) {
    calSelected = day.dataset.date;
    calPicker = false;
    renderCalendar();
    openDateSheet(day.dataset.date);
  }
});
// Clicking away closes the month picker.
document.addEventListener('click', (e) => {
  if (calPicker && !e.target.closest('.cal__head')) { calPicker = false; renderCalendar(); }
});

// The "Every year from now on" modal is gone. Ticking a box that already says
// "Remind me every year" and then being asked to confirm it in a pop-up reads
// as a second, different question. The reminder notice under the field says
// what will happen, which is enough.
dashboard.addEventListener('change', (e) => { if (e.target.closest('.prefs')) syncPrefsSummary(); });
// Keep the reminder notice honest as the date or the yearly tick changes.
const refreshNotice = (e) => {
  const form = e.target.closest('form');
  const out = form && $('[data-reminder-notice]', form);
  if (!out) return;
  out.textContent = reminderNotice(form.elements.occasion_date?.value, form.elements.recurring_yearly?.checked);
};
dashboard.addEventListener('change', refreshNotice);
dashboard.addEventListener('input', refreshNotice);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#dayChoice').hidden) closeDayChoice();
  if (e.key === 'Escape' && !$('#signOutConfirm').hidden) closeSignOutConfirm();
});

// The editor is re-rendered constantly, so its picture controls are delegated.
dashboard.addEventListener('change', (e) => {
  const input = e.target.closest('[data-edit-file]');
  if (!input) return;
  Array.from(input.files || []).forEach(uploadEditPhoto);
  input.value = '';
});
['dragover', 'dragenter'].forEach((ev) => dashboard.addEventListener(ev, (e) => {
  const drop = e.target.closest('[data-edit-drop]');
  if (drop) { e.preventDefault(); drop.classList.add('is-drag'); }
}));
dashboard.addEventListener('dragleave', (e) => e.target.closest('[data-edit-drop]')?.classList.remove('is-drag'));
dashboard.addEventListener('drop', (e) => {
  const drop = e.target.closest('[data-edit-drop]');
  if (!drop) return;
  e.preventDefault();
  drop.classList.remove('is-drag');
  Array.from(e.dataTransfer?.files || []).forEach(uploadEditPhoto);
});

dashboard.addEventListener('click', accountAction);
dashboard.addEventListener('submit', (e) => {
  if (e.target.matches('[data-save-date]')) saveDate(e);
  if (e.target.matches('[data-reorder-form]')) sendReorder(e);
});
// A cancelled or expired social sign-in comes back as an error in the URL, not a session.
const urlError = new URLSearchParams(location.hash.slice(1)).get('error_description')
  || new URLSearchParams(location.search).get('error_description');
if (urlError) {
  authStatus.textContent = decodeURIComponent(urlError).replace(/\+/g, ' ');
  history.replaceState(null, '', location.pathname);
}
// With secure email change, the first confirmation link returns a message
// instead of a session change. Tell the customer what is left to do.
const urlMessage = new URLSearchParams(location.hash.slice(1)).get('message');
if (urlMessage && !urlError) {
  const text = /other email/i.test(urlMessage)
    ? 'That confirmation worked. To finish, confirm the email sent to your other address. Your current sign-in email keeps working until then.'
    : urlMessage.replace(/\+/g, ' ');
  history.replaceState(null, '', location.pathname);
  showSecurityNotice('#emailChangeStatus', text);
}

supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') {
    ++authLoadVersion;
    recoveryMode = true;
    doneChecking(); authBox.hidden = false; dashboard.hidden = true;
    showPanel('recovery');
    authStatus.textContent = 'Choose your new password.';
    return;
  }
  if (googleFinishing && !session) return;
  beginAccountLoad(session);
});
const initialAuthLoadVersion = authLoadVersion;
function readFirstSession() {
  supabase.auth.getSession().then(({ data }) => {
    // If a confirmation or sign-in event completed while this first session read
    // was pending, that read describes the old browser session and must be ignored.
    if (authLoadVersion !== initialAuthLoadVersion) return;
    beginAccountLoad(data.session);
  });
}
// Back from Google on a phone: keep "Getting everything ready" on screen while
// the sign-in finishes, then the signed-in event opens the account as usual.
async function finishGoogleReturn({ credential, nonce }) {
  const problem = 'Google sign-in did not finish. Please try again.';
  if (!credential || !nonce) {
    readFirstSession();
    authStatus.textContent = problem;
    return;
  }
  googleSignInBusy = true;
  authStatus.textContent = 'Signing you in securely...';
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: credential, nonce });
  googleSignInBusy = false;
  googleFinishing = false;
  if (error) {
    readFirstSession();
    authStatus.textContent = friendly(error, problem);
  }
}
if (googleReturn) void finishGoogleReturn(googleReturn);
else readFirstSession();
