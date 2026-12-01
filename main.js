/* ============================================================
   Hazel's Cake Lounge / interaction & motion
   ============================================================ */
import {
  OCCASIONS, RELATIONSHIPS, OCCASION_OTHER, optionsHtml, repeatsByDefault,
  escapeHtml, occasionBlockHtml,
} from './occasions.js';
import { enhanceDates } from './brand-fields.js';
import './visits.js';
import { createClient } from '@supabase/supabase-js';
import { supabaseUrl as SB_URL, supabasePublishableKey as SB_ANON } from './storefront-config.js';

(() => {
  'use strict';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ---- Image fallback: if a local photo is missing, load a stock photo,
     and only show the gold monogram tile if that fails too ---- */
  $$('img[data-fallback]').forEach((img) => {
    const alt = img.getAttribute('data-fallback-src');
    let usedAlt = false;
    const fail = () => {
      if (alt && !usedAlt) { usedAlt = true; img.src = alt; return; }
      (img.closest('.card__media, .gallery__item, .hero__media, .teaser__media, .story__media, .article__media') || img.parentElement)?.classList.add('fallback');
    };
    if (img.complete && img.naturalWidth === 0) fail();
    img.addEventListener('error', fail);
  });

  /* ---- Shared brand wordmark ---- */
  $$('.nav__brand').forEach((brand) => {
    brand.innerHTML = '<span class="nav__brand-copy"><span>Hazel\'s</span><em>Cake Lounge</em></span>';
  });
  let favicon = document.querySelector('link[rel="icon"]');
  if (!favicon) {
    favicon = document.createElement('link');
    favicon.setAttribute('rel', 'icon');
    favicon.setAttribute('type', 'image/png');
    document.head.append(favicon);
  }
  favicon.setAttribute('href', '/brand/hazels-h-mark.png');

  /* ---- Loader curtain ---- */
  const loader = $('#loader');
  if (loader) {
    const reveal = () => {
      if (loader.classList.contains('done')) return;
      loader.classList.add('done');
      $('#hero')?.classList.add('in');
      setTimeout(() => loader.remove(), 1300);
    };
    // The brand entrance belongs to the home page only. Everywhere else it
    // would hold a 4 MB video behind a black curtain before the page appears.
    const isHome = location.pathname === '/' || location.pathname.endsWith('/index.html');
    let firstVisit = isHome;
    if (isHome) {
      try { firstVisit = !sessionStorage.getItem('hcl-brand-intro-v6'); } catch (_) { firstVisit = true; }
    }

    if (firstVisit) {
      loader.classList.add('loader--brand-intro');
      const intro = document.createElement('video');
      intro.className = 'loader__brand-video';
      intro.muted = true;
      intro.defaultMuted = true;
      intro.playsInline = true;
      intro.preload = 'auto';
      intro.setAttribute('muted', '');
      intro.setAttribute('playsinline', '');
      intro.setAttribute('webkit-playsinline', '');
      intro.setAttribute('autoplay', '');
      intro.setAttribute('aria-label', "Hazel's Cake Lounge");
      const source = document.createElement('source');
      source.src = '/brand/hazels-logo-spotlight.mp4';
      source.type = 'video/mp4';
      intro.append(source);
      loader.append(intro);
      intro.load();

      let started = false;
      let failSafe;
      let introLimit;
      const finishIntro = () => {
        clearTimeout(failSafe);
        clearTimeout(introLimit);
        reveal();
      };
      const rememberIntro = () => {
        try { sessionStorage.setItem('hcl-brand-intro-v6', 'true'); } catch (_) {}
      };
      const fallback = () => {
        clearTimeout(failSafe);
        intro.remove();
        loader.classList.remove('loader--brand-intro');
        reveal();
      };
      const startIntro = () => {
        if (started) return;
        started = true;
        const playback = intro.play();
        if (playback) playback.catch(fallback);
      };
      intro.addEventListener('playing', () => {
        clearTimeout(failSafe);
        intro.classList.add('is-playing');
        rememberIntro();
        introLimit = setTimeout(finishIntro, 5000);
      }, { once: true });
      intro.addEventListener('ended', finishIntro, { once: true });
      intro.addEventListener('error', fallback, { once: true });
      intro.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(intro.duration) && intro.duration > 5) {
          intro.playbackRate = intro.duration / 5;
        }
        startIntro();
      }, { once: true });
      intro.addEventListener('loadeddata', startIntro, { once: true });
      intro.addEventListener('canplay', startIntro, { once: true });
      // Armed only now: `fallback` is a const, so scheduling it any earlier
      // reads it inside its temporal dead zone and throws, which killed the
      // rest of this script and left the black curtain up for good.
      failSafe = setTimeout(fallback, 3500);
      setTimeout(startIntro, 700);
    } else {
      window.addEventListener('load', () => setTimeout(reveal, reduce ? 0 : 900));
      setTimeout(reveal, 3200);
    }
  }

  /* ---- Custom cursor (gold spatula) ----
     Two rules hold this together.

     It tracks the pointer exactly, with no easing. The lerp that used to live
     here moved the spatula 18% of the remaining distance per frame, so it sat
     roughly 200ms behind the real pointer at 60Hz, further behind on a busy
     frame, and a different distance again on a 120Hz or 144Hz screen. That lag
     is what read as a slow cursor, and it was slow by a different amount on
     every machine.

     And it owns `.cursor-live` on <html>, which is now the only thing that
     hides the native cursor. Any visitor it cannot serve — touch, a pen, a
     coarse pointer, reduced motion, a script error before this line — keeps the
     ordinary system cursor rather than being left with none at all. */
  const cursor = $('#cursor');
  if (cursor) {
    const root = document.documentElement;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    // Hybrid machines — touch laptops, tablets with a mouse or trackpad — report
    // a fine pointer while a finger is on the glass, so the pointer last used
    // decides, not the one the device claims.
    let touching = false, live = false, frame = 0, px = 0, py = 0, placed = false;
    cursor.innerHTML = '<svg viewBox="0 0 36 40" fill="currentColor"><defs><mask id="spatHoles"><rect width="36" height="40" fill="#fff"/><rect x="11" y="5" width="2.6" height="8" rx="1.3" fill="#000"/><rect x="16.7" y="5" width="2.6" height="8" rx="1.3" fill="#000"/><rect x="22.4" y="5" width="2.6" height="8" rx="1.3" fill="#000"/></mask></defs><rect x="15.8" y="14" width="4.4" height="24" rx="2.2"/><rect x="6" y="2" width="24" height="14" rx="3" mask="url(#spatHoles)"/></svg>';
    const paint = () => {
      frame = 0;
      cursor.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -50%)`;
      if (!placed) { placed = true; cursor.classList.add('is-on'); }
    };

    /* Decide, and keep deciding, whether this device can have the spatula. */
    const sync = () => {
      const next = finePointer.matches && !reduceMotion.matches && !touching;
      if (next === live) return;
      live = next;
      root.classList.toggle('cursor-live', live);
      if (!live) {
        if (frame) { cancelAnimationFrame(frame); frame = 0; }
        placed = false;
        cursor.classList.remove('is-on', 'is-link', 'is-view');
      }
    };

    const onMove = (e) => {
      if (e.pointerType === 'touch') { if (!touching) { touching = true; sync(); } return; }
      if (touching) { touching = false; sync(); }
      if (!live) return;
      px = e.clientX; py = e.clientY;
      // One write per frame. A 1000Hz mouse fires far more moves than there are
      // frames to show them, and every extra style write is work the frame the
      // visitor is actually waiting for has to queue behind.
      if (!frame) frame = requestAnimationFrame(paint);
    };
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerdown', onMove, { passive: true });

    document.addEventListener('pointerover', (e) => {
      if (!live) return;
      const t = e.target instanceof Element ? e.target.closest('[data-cursor]') : null;
      cursor.classList.toggle('is-link', !!t && t.dataset.cursor === 'link');
      cursor.classList.toggle('is-view', !!t && t.dataset.cursor === 'view');
    });

    // Leaving the window or tabbing away must not strand the spatula against an
    // edge, where a still cursor reads as a frozen one.
    const park = () => { placed = false; cursor.classList.remove('is-on'); };
    document.addEventListener('mouseleave', park);
    addEventListener('blur', park);

    // Plugging in a mouse, folding a laptop into tablet mode, or turning
    // reduced motion on all change the answer with no reload in between.
    const watch = (mql) => {
      if (mql.addEventListener) mql.addEventListener('change', sync);
      else if (mql.addListener) mql.addListener(sync); // Safari < 14
    };
    watch(finePointer); watch(reduceMotion);
    sync();
  }

  /* ============================================================
     Kinetic text reveal (vanilla port of the Componentry effect)
     Splits text into words/characters, reveals each segment with
     directional motion, soft blur and configurable stagger.
     ============================================================ */
  const delayFor = (i, total, stagger, from) => {
    if (from === 'end')    return (total - 1 - i) * stagger;
    if (from === 'center') return Math.abs((total - 1) / 2 - i) * stagger;
    if (from === 'edges')  return Math.min(i, total - 1 - i) * stagger;
    if (from === 'random') return Math.floor((Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * total) * stagger;
    const n = Number(from);
    if (!Number.isNaN(n)) return Math.abs(n - i) * stagger;
    return i * stagger; // 'start'
  };

  const buildKinetic = (el) => {
    const text = (el.dataset.kinetic ?? el.textContent).trim();
    const splitBy = el.dataset.split || 'words';
    const distance = parseFloat(el.dataset.distance || '26');
    const direction = el.dataset.direction || 'up';
    const blur = el.dataset.blur !== 'false';
    const parts = splitBy === 'characters' ? [...text] : text.split(/(\s+)/);
    const off = direction === 'down' ? [0, -distance]
              : direction === 'left' ? [distance, 0]
              : direction === 'right' ? [-distance, 0]
              : [0, distance];
    el.setAttribute('aria-label', text);
    el.textContent = '';
    const spans = []; let ai = 0;
    parts.forEach((p) => {
      if (/^\s+$/.test(p)) { el.appendChild(document.createTextNode(p)); return; }
      if (!p.length) return;
      const mask = document.createElement('span'); mask.className = 'kin-mask';
      const seg = document.createElement('span'); seg.className = 'kin-seg'; seg.textContent = p;
      seg.style.setProperty('--kx', off[0] + 'px');
      seg.style.setProperty('--ky', off[1] + 'px');
      if (!blur) seg.style.setProperty('--kb', '0px');
      seg.dataset.ki = ai++;
      mask.appendChild(seg); el.appendChild(mask);
      spans.push(seg);
    });
    return { spans, total: ai };
  };

  const playKinetic = (model, el) => {
    const stagger = parseFloat(el.dataset.stagger || '0.06');
    const from = el.dataset.from || 'start';
    const base = parseFloat(el.dataset.delay || '0');
    model.spans.forEach((s) => {
      const i = +s.dataset.ki;
      s.style.transitionDelay = (base + delayFor(i, model.total, stagger, from)) + 's';
      s.classList.add('in');
    });
  };

  $$('.kinetic').forEach((el) => {
    const model = buildKinetic(el);
    if (reduce) { model.spans.forEach((s) => s.classList.add('in')); return; }
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { playKinetic(model, el); obs.disconnect(); } });
    }, { threshold: 0.2 });
    obs.observe(el);
    // safety: play shortly after load if already on screen
    window.addEventListener('load', () => requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      if (r.top < innerHeight * 0.95) { playKinetic(model, el); obs.disconnect(); }
    }));
  });

  /* ---- Scroll reveals (robust) ---- */
  const revealEls = $$('.reveal-up, .reveal-card, .card, .gallery__item, #contact');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -4% 0px' });
  revealEls.forEach((el) => io.observe(el));

  // Safety sweep: anything already within view on load must never stay hidden
  const sweep = () => revealEls.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight * 0.96 && r.bottom > 0) el.classList.add('in');
  });
  window.addEventListener('load', () => requestAnimationFrame(sweep));
  setTimeout(sweep, 1500);

  /* ---- Statement: word-by-word illumination tied to scroll ---- */
  const words = $$('.statement__text .word');
  if (words.length && !reduce) {
    const stmt = $('.statement');
    const onScroll = () => {
      const r = stmt.getBoundingClientRect();
      const start = innerHeight * 0.85, end = innerHeight * 0.3;
      const prog = Math.min(1, Math.max(0, (start - r.top) / (start - end)));
      const lit = Math.floor(prog * words.length);
      words.forEach((w, i) => w.classList.toggle('lit', i < lit));
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  } else {
    words.forEach((w) => w.classList.add('lit'));
  }

  /* ---- Parallax ---- */
  const layers = $$('[data-parallax]');
  if (layers.length && !reduce) {
    let ticking = false;
    const apply = () => {
      layers.forEach((el) => {
        const speed = parseFloat(el.dataset.parallax);
        const r = el.getBoundingClientRect();
        const offset = (r.top + r.height / 2 - innerHeight / 2) * -speed;
        const img = el.querySelector('img') || el;
        if (img) img.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0) scale(1.16)`;
      });
      ticking = false;
    };
    addEventListener('scroll', () => { if (!ticking) { requestAnimationFrame(apply); ticking = true; } }, { passive: true });
    apply();
  }

  /* ---- Nav: hide on scroll down, solid on scroll ---- */
  const nav = $('#nav');
  const navLinks = $('.nav__links');
  /* ---- Account link: named after the signed-in customer, never "My", so it
     is never mistaken for Hazel's own pages (My Work, My Story) ---- */
  const NAME_KEY = 'hcl.firstName';
  let verifiedAccountFirstName = '';
  const readName = () => verifiedAccountFirstName;
  const possessive = (name) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
  const paintAccountLink = () => {
    const link = navLinks?.querySelector('a[href="/account"]');
    if (!link) return;
    const first = readName();
    link.textContent = first ? `${possessive(first)} Account` : 'Your Account';
  };
  if (navLinks && !navLinks.querySelector('a[href="/account"]')) {
    const accountLink = document.createElement('a');
    accountLink.href = '/account'; accountLink.dataset.cursor = 'link';
    navLinks.appendChild(accountLink);
  }
  paintAccountLink();
  window.hclSetAccountName = (fullName) => {
    const candidate = String(fullName || '').trim().split(/\s+/)[0] || '';
    // Fall back to "Your Account" when we only have an email-style handle, not a real name.
    const first = /^\p{L}[\p{L}'’-]*$/u.test(candidate) ? candidate : '';
    try { first ? localStorage.setItem(NAME_KEY, first) : localStorage.removeItem(NAME_KEY); } catch { /* private mode */ }
    verifiedAccountFirstName = first;
    paintAccountLink();
  };
  let lastY = 0;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (nav && !nav.classList.contains('open')) {
      nav.classList.toggle('hidden', y > lastY && y > 220);
      nav.classList.toggle('scrolled', y > 40);
    }
    lastY = y;
  }, { passive: true });

  /* ---- Mobile menu ---- */
  const toggle = $('#menuToggle');
  let menuFocusOrigin = null;
  const closeMenu = ({ restoreFocus = false } = {}) => {
    if (!nav || !toggle) return;
    nav.classList.remove('open');
    document.documentElement.classList.remove('nav-open');
    document.body.classList.remove('nav-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open menu');
    if (restoreFocus) menuFocusOrigin?.focus?.();
    menuFocusOrigin = null;
  };
  toggle?.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    nav.classList.remove('hidden');
    document.documentElement.classList.toggle('nav-open', open);
    document.body.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) {
      menuFocusOrigin = document.activeElement;
      requestAnimationFrame(() => navLinks?.querySelector('a')?.focus());
    } else {
      menuFocusOrigin = null;
    }
  });
  $$('.nav__links a').forEach((a) => a.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeMenu({ restoreFocus: true }); return; }
    if (e.key !== 'Tab' || !nav?.classList.contains('open')) return;
    const focusable = [toggle, ...$$('a', navLinks)].filter(Boolean);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---- Floating Enquire button (landing only) ---- */
  const floatBtn = $('#floatEnquire');
  if (floatBtn) {
    // Hide the button once the footer is in view so it never covers the
    // footer links (terms, privacy, messaging).
    let footerVisible = false;
    const onScroll = () => floatBtn.classList.toggle('show', scrollY > innerHeight * 0.65 && !footerVisible);
    const footerEl = document.querySelector('.footer');
    if (footerEl && 'IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        footerVisible = entries[0].isIntersecting;
        onScroll();
      }, { threshold: 0 }).observe(footerEl);
    }
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ============================================================
  Premium enquiry flow
     ============================================================ */
  const form = $('#enquiryForm');
  const status = $('#formStatus');

  /* Cinematic dropdown: replace native <select> with an animated custom menu
     that stays synced to the hidden select (so form value + pre-select still work) */
  const enhanceSelect = (sel) => {
    if (sel.dataset.enhanced || sel.dataset.nativeSelect === 'true') return;
    // A select with no options yet is filled by script later. Enhancing it now
    // builds an empty menu labelled "Select" and marks it done, so the later
    // hclEnhanceSelects call is a no-op and the dropdown stays permanently
    // empty. Leave it alone and let that later call do the work.
    if (!sel.options.length) return;
    sel.dataset.enhanced = '1';
    const phOpt = [...sel.options].find((o) => o.disabled) || sel.options[0];
    const placeholder = phOpt ? phOpt.text : 'Select';
    const wrap = document.createElement('div'); wrap.className = 'cselect';
    const trigger = document.createElement('button');
    trigger.type = 'button'; trigger.className = 'cselect__trigger';
    trigger.setAttribute('data-cursor', 'link'); trigger.setAttribute('aria-haspopup', 'listbox'); trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<span class="cselect__label"></span><span class="cselect__caret"><svg viewBox="0 0 14 8" width="14" height="8" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M1 1l6 6 6-6"/></svg></span>';
    const panel = document.createElement('div'); panel.className = 'cselect__panel';
    const list = document.createElement('div'); list.className = 'cselect__list'; list.setAttribute('role', 'listbox');
    [...sel.options].forEach((o, i) => {
      if (o.disabled) return;
      const opt = document.createElement('button');
      opt.type = 'button'; opt.className = 'cselect__opt'; opt.textContent = o.text;
      opt.dataset.value = o.value || o.text; opt.style.setProperty('--i', i);
      opt.setAttribute('data-cursor', 'link'); opt.setAttribute('role', 'option');
      opt.addEventListener('click', () => {
        sel.value = opt.dataset.value;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        close();
      });
      list.appendChild(opt);
    });
    panel.appendChild(list); wrap.append(trigger, panel);
    sel.style.display = 'none'; sel.setAttribute('tabindex', '-1'); sel.setAttribute('aria-hidden', 'true');
    sel.after(wrap);
    const label = trigger.querySelector('.cselect__label');
    const sync = () => {
      const v = sel.value;
      const cur = [...sel.options].find((o) => !o.disabled && (o.value || o.text) === v);
      if (v && cur) { label.textContent = cur.text; label.classList.remove('is-placeholder'); }
      else { label.textContent = placeholder; label.classList.add('is-placeholder'); }
      [...list.children].forEach((c) => c.classList.toggle('is-active', c.dataset.value === v));
    };
    const open = () => {
      $$('.cselect.open').forEach((w) => { if (w !== wrap) { w.classList.remove('open'); $('.cselect__trigger', w)?.setAttribute('aria-expanded', 'false'); } });
      // Never taller than the room there is, and upwards when that is where the
      // room is, so the last choices are not pushed off the bottom of the screen.
      const box = trigger.getBoundingClientRect();
      const height = window.visualViewport?.height ?? innerHeight;
      // The enquiry scrolls inside its own frame, which would cut the list off.
      let frame = wrap.parentElement;
      while (frame && frame !== document.body && getComputedStyle(frame).overflowY === 'visible') frame = frame.parentElement;
      const edge = frame && frame !== document.body ? frame.getBoundingClientRect() : { top: 0, bottom: height };
      const below = Math.min(height, edge.bottom) - box.bottom - 24;
      const above = box.top - Math.max(0, edge.top) - 24;
      const up = below < 220 && above > below;
      wrap.classList.toggle('cselect--up', up);
      panel.style.maxHeight = Math.max(160, Math.min(440, up ? above : below)) + 'px';
      panel.scrollTop = 0;
      wrap.classList.add('open'); trigger.setAttribute('aria-expanded', 'true');
    };
    function close() { wrap.classList.remove('open'); trigger.setAttribute('aria-expanded', 'false'); }
    trigger.addEventListener('click', (e) => { e.stopPropagation(); wrap.classList.contains('open') ? close() : open(); });
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    sel.addEventListener('change', sync);
    sync();
  };
  $$('select').forEach(enhanceSelect);
  enhanceDates();
  // Selects rendered later (the account dashboard builds its own) must get the
  // same branded menu, otherwise the operating system draws a blue popup.
  window.hclEnhanceSelects = (root = document) => $$('select', root).forEach(enhanceSelect);

  // Enquiry form: inspiration image preview
  const refInput = $('#refImage');
  if (refInput) {
    const refName = $('#refName');
    const refPreview = $('#refPreview');
    const refImg = refPreview ? $('img', refPreview) : null;
    const refClear = $('#refClear');
    const defaultName = refName ? refName.textContent : '';
    const resetRef = () => {
      refInput.value = '';
      if (refName) refName.textContent = defaultName;
      if (refImg && refImg.src) { try { URL.revokeObjectURL(refImg.src); } catch (e) {} refImg.removeAttribute('src'); }
      if (refPreview) refPreview.hidden = true;
    };
    refInput.addEventListener('change', () => {
      const file = refInput.files && refInput.files[0];
      if (!file || !file.type.startsWith('image/')) { resetRef(); return; }
      if (refName) refName.textContent = file.name;
      if (refImg && refPreview) {
        if (refImg.src) { try { URL.revokeObjectURL(refImg.src); } catch (e) {} }
        refImg.src = URL.createObjectURL(file);
        refPreview.hidden = false;
      }
    });
    refClear?.addEventListener('click', resetRef);
  }

  // Supabase project (anon key is public by design; data is protected by RLS).
  let sessionClient = null;
  const ME_KEY = 'hcl.me';
  const authOptions = { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } };
  const getSessionClient = () => (sessionClient ||= createClient(SB_URL, SB_ANON, authOptions));
  const forgetCachedIdentity = () => {
    try { localStorage.removeItem(ME_KEY); } catch { /* private mode */ }
    window.hclSetAccountName?.('');
  };
  const sessionName = (user) => {
    const meta = user?.user_metadata || {};
    return [meta.first_name, meta.last_name].filter(Boolean).join(' ').trim()
      || String(meta.full_name || meta.name || meta.given_name || '').trim();
  };
  const identityForSession = (session) => {
    const user = session?.user;
    if (!user) {
      forgetCachedIdentity();
      return null;
    }
    let cached;
    try { cached = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); } catch { cached = null; }
    if (cached?.user_id === user.id && cached?.full_name && cached?.email) {
      window.hclSetAccountName?.(cached.full_name);
      return cached;
    }
    try { localStorage.removeItem(ME_KEY); } catch { /* private mode */ }
    window.hclSetAccountName?.(sessionName(user));
    return null;
  };
  const verifiedCachedIdentity = async () => {
    const { data } = await getSessionClient().auth.getSession();
    return identityForSession(data.session);
  };
  const browserAuthToken = async () => {
    const { data } = await getSessionClient().auth.getSession();
    return data.session?.access_token || SB_ANON;
  };
  // The enquiry service explains refusals in plain language (for example the
  // signed-in email rule or the hourly limit). Show that reason to the customer
  // instead of a generic failure; keep the generic text for network problems.
  const serverError = (out, fallback) => {
    const error = new Error((out && out.error) || fallback);
    error.fromServer = Boolean(out && typeof out.error === 'string' && out.error.trim());
    return error;
  };
  const enquiryErrorText = (error, fallback) => (error && error.fromServer
    ? error.message + ' If you need help, email hazelscakelounge@gmail.com.'
    : fallback);
  // A signed-in customer's enquiry must use the account email, so fill it in
  // and lock it, and offer the account name. Signed-out visitors type freely.
  const ACCOUNT_EMAIL_NOTE = 'This is your account email. Sign out first if you want to use a different one.';
  const fillEnquiryFromAccount = async (root) => {
    if (!root) return;
    let user = null;
    try { user = (await getSessionClient().auth.getSession()).data.session?.user || null; } catch { user = null; }
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); } catch { cached = null; }
    const name = (cached?.user_id === user?.id && cached?.full_name) || sessionName(user);
    root.querySelectorAll('[name="email"], [name="quick_email"]').forEach((el) => {
      const field = el.closest('.field');
      let note = field?.querySelector('.field__account-note');
      if (user?.email) {
        el.value = user.email;
        el.readOnly = true;
        el.setAttribute('aria-readonly', 'true');
        if (field && !note) {
          note = document.createElement('small');
          note.className = 'field__account-note';
          note.textContent = ACCOUNT_EMAIL_NOTE;
          field.appendChild(note);
        }
      } else {
        if (el.readOnly) { el.readOnly = false; el.removeAttribute('aria-readonly'); el.value = ''; }
        note?.remove();
      }
    });
    if (user && name) {
      root.querySelectorAll('[name="full_name"], [name="quick_full_name"], [name="name"]').forEach((el) => { if (!el.value.trim()) el.value = name; });
    }
  };
  getSessionClient().auth.onAuthStateChange((_event, session) => {
    identityForSession(session);
  });
  void verifiedCachedIdentity();

  if (form) {
    void fillEnquiryFromAccount(form);
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
    const fieldOf = (name) => form.querySelector(`[name="${name}"]`);
    const clearErrors = () => {
      $$('.field__error', form).forEach((e) => e.remove());
      $$('.has-error', form).forEach((e) => e.classList.remove('has-error'));
      if (status) status.textContent = '';
    };
    const showError = (name, msg) => {
      const el = fieldOf(name);
      const box = el ? (el.closest('.field') || el.closest('.consent__row')) : null;
      if (!box) return;
      let err = box.querySelector('.field__error');
      if (!err) { err = document.createElement('p'); err.className = 'field__error'; box.appendChild(err); }
      err.textContent = msg;
      box.classList.add('has-error');
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors();
      const data = Object.fromEntries(new FormData(form));
      const required = [
        ['name', 'Please tell me your name.'],
        ['email', 'I will need your email so I can reply.'],
        ['person_name', 'Let me know who we are celebrating.'],
        ['occasion_type', 'Please choose the occasion.'],
        ['date', 'Please pick the date you need it for.'],
      ];
      let firstBad = null;
      required.forEach(([f, msg]) => {
        if (!String(data[f] || '').trim()) { showError(f, msg); firstBad = firstBad || f; }
      });
      if (data.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) {
        showError('email', 'That email looks a little off, could you check it?');
        firstBad = firstBad || 'email';
      }
      if (firstBad) { fieldOf(firstBad)?.focus({ preventScroll: false }); return; }

      const ideaParts = [];
      if (data.product) ideaParts.push('Bake: ' + data.product);
      if (data.message) ideaParts.push(String(data.message).trim());
      const notes = ideaParts.join('\n');

      const payload = {
        full_name: data.name.trim(),
        email: data.email.trim().toLowerCase(),
        whatsapp_number: String(data.phone || '').trim(),
        occasion_for: data.person_name.trim(),
        relationship_to_customer: String(data.relationship || '').trim(),
        occasion_type: data.occasion_type,
        occasion_date: data.date,
        cake_description: notes,
        number_of_people: String(data.number_of_people || '').trim(),
        colours_and_themes: String(data.colours_and_themes || '').trim(),
        email_consent: true,
        whatsapp_consent: !!data.whatsapp_consent,
        occasion_book_opted_in: !!data.occasion_book,
        website: String(data.website || ''),
      };

      const btn = form.querySelector('button[type="submit"]');
      const label = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }

      try {
        const res = await fetch(SB_URL + '/functions/v1/process-enquiry', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': SB_ANON,
            'Authorization': 'Bearer ' + await browserAuthToken(),
          },
          body: JSON.stringify(payload),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || out.status !== 'success') throw serverError(out, 'Request failed');

        form.innerHTML =
          '<div class="form-success">' +
          '<h3>You are all set, ' + esc(out.first_name || data.name.trim().split(' ')[0]) + '.</h3>' +
          '<p>I have received your enquiry and will be in touch personally within two days. ' +
          'I have also added ' + esc(out.person_name || data.person_name.trim()) +
          "'s " + esc(out.occasion_type || data.occasion_type) + ' to my Occasion Book.</p>' +
          '</div>';
        form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      } catch (err) {
        if (btn) { btn.disabled = false; btn.textContent = label; }
        if (status) status.textContent = enquiryErrorText(err,
          'Something went wrong on my side. Please try again, or email me directly at hazelscakelounge@gmail.com.');
      }
    });
  }

  /* ============================================================
     Cinematic multi-step enquiry overlay
     Built in JS so it lives on every page (and any new ones),
     preserving the loader and custom cursor automatically.
     ============================================================ */
  (function enquiryOverlay() {
    const MAX_INSPIRATION_PHOTOS = 6;
    const MAX_QUICK_REFERENCE_PHOTOS = 3;
    const MAX_INSPIRATION_IMAGE_BYTES = 20 * 1024 * 1024;
    const imageMime = (file) => {
      const declared = String(file?.type || '').toLowerCase();
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'image/avif'];
      if (allowed.includes(declared)) return declared;
      const extension = String(file?.name || '').split('.').pop().toLowerCase();
      return ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', gif: 'image/gif', avif: 'image/avif' })[extension] || '';
    };
    const ONE_OFF = ['Wedding', 'Graduation', 'Baby Shower'];
    // Hazel needs at least 4 full days' notice to bake.
    const LEAD_DAYS = 4;
    const minDate = () => { const d = new Date(); d.setDate(d.getDate() + LEAD_DAYS); const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const REL_OPTS = RELATIONSHIPS;
    const OCC_OPTS = OCCASIONS;
    const opt = (list) => optionsHtml(list);

    const markup = `
      <div class="enq__scrim" data-enq-close></div>
      <div class="enq__panel" role="dialog" aria-modal="true" aria-label="Enquiry form">
        <input class="bot-trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
        <div class="enq__progress"><span class="enq__progress-fill" id="enqFill"></span></div>
        <div class="enq__bar">
          <span class="enq__logo">Hazel's <em>Cake Lounge</em></span>
          <button class="enq__close" id="enqClose" aria-label="Close" data-cursor="link">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 5l14 14M19 5L5 19"/></svg>
          </button>
        </div>
        <div class="enq__stage" id="enqStage">
          <section class="enq__step enq__quick-step" data-quick-step="0">
            <span class="enq__label">Quick menu enquiry</span>
            <h2 class="enq__title">Enquire about <em data-quick-product></em>.</h2>
            <p class="enq__sub">A few essentials are all I need. I will come back to you personally within two days.</p>
            <input type="hidden" name="quick_product" />
            <label class="field"><span>When do you need it?</span><input type="date" name="quick_date" /></label>
            <label class="field"><span>How many would you like?</span><input type="text" name="quick_quantity" placeholder="12 cupcakes, a cake for 30, two dozen biscuits" /></label>
            <label class="field"><span>Flavours or anything else I should know? <em class="field__opt">(optional)</em></span><textarea name="quick_notes" rows="2" placeholder="Flavours, colours, dietary needs or a short note"></textarea></label>
            <div class="field">
              <span class="field__lbl">Do you have images of what you have in mind? <em class="field__opt">(optional)</em></span>
              <div class="enq__drop" id="enqQuickDrop" data-cursor="link">
                <input type="file" id="enqQuickFile" name="quick_reference" accept="image/*" multiple hidden />
                <div class="enq__drop-empty"><p><span class="upload-copy--desktop">Click to add reference images</span><span class="upload-copy--mobile">Tap to add reference images</span></p><small>Up to three pictures, 20 MB each.</small></div>
              </div>
              <div id="enqGalleryReferenceNote" class="enq__note" hidden></div>
              <div class="enq__thumbs" id="enqQuickThumbs"></div>
              <div class="enq__drop-status" id="enqQuickUploadStatus" hidden></div>
            </div>
            <label class="field"><span>Your name</span><input type="text" name="quick_full_name" placeholder="Your full name" autocomplete="name" /></label>
            <label class="field"><span>Your email</span><input type="email" name="quick_email" placeholder="Where I can reach you" autocomplete="email" /></label>
            <label class="field"><span>Your phone or WhatsApp <em class="field__opt">(optional)</em></span><input type="tel" name="quick_phone" placeholder="073 373 4234" autocomplete="tel" /></label>
            <div class="enq__nav"><span></span><button type="button" class="btn btn--solid enq__submit" id="enqQuickSubmit" data-cursor="link"><span class="enq__submit-txt">Send my enquiry to Hazel</span><span class="enq__spinner" hidden></span></button></div>
          </section>
          <section class="enq__step" data-step="0">
            <span class="enq__label">Step 1 of 4 &mdash; The Celebration</span>
            <h2 class="enq__title">Tell me about the occasion.</h2>
            <p class="enq__sub">I want to make sure every detail is exactly right.</p>
            <label class="field"><span>What is your relationship to them?</span><select name="relationship">${opt(REL_OPTS)}</select></label>
            <label class="field" data-name-field><span>What is the name of the person? <em class="field__opt">(optional)</em></span><input type="text" name="occasion_for" placeholder="Natalia" /></label>
            <label class="field"><span>What is the occasion?</span><select name="occasion_type">${opt(OCC_OPTS)}</select></label>
            <label class="field" data-occ-other hidden><span>Tell me the occasion</span><input type="text" name="occasion_other" placeholder="A retirement, a christening, a special dinner" /></label>
            <p class="enq__hint" data-hint="occasion" hidden></p>
            <label class="field"><span data-datelabel>When is the date?</span><input type="date" name="occasion_date" /></label>
            <div class="enq__nav"><span></span><button type="button" class="btn btn--solid enq__next" data-cursor="link">Next</button></div>
          </section>
          <section class="enq__step" data-step="1">
            <span class="enq__label">Step 2 of 4 &mdash; The Cake</span>
            <h2 class="enq__title">Now tell me about the cake.</h2>
            <p class="enq__sub">The more you share, the more personal I can make it.</p>
            <label class="field"><span>Flavours you love</span><textarea name="flavours" rows="2" placeholder="Lemon and raspberry, vanilla bean, dark chocolate. Anything you love, tell me."></textarea></label>
            <label class="field"><span>How many people</span><input type="text" name="number_of_people" placeholder="Around 20, just the two of us, a table of 50" /></label>
            <label class="field"><span>Colours, themes, or ideas</span><textarea name="colours_and_themes" rows="2" placeholder="Soft florals, something minimal, dusty pink and gold"></textarea></label>
            <div class="field"><span class="field__lbl">Show me cakes you love (optional)</span>
              <div class="enq__drop" id="enqDrop" data-cursor="link">
                <input type="file" id="enqFile" accept="image/*" multiple hidden />
                <div class="enq__drop-empty"><p><span class="upload-copy--desktop">Drag images here, or click to browse</span><span class="upload-copy--mobile">Tap to choose pictures</span></p><small>Up to six pictures, 20 MB each.</small></div>
              </div>
              <div class="enq__thumbs" id="enqThumbs"></div>
              <div class="enq__drop-status" hidden></div>
            </div>
            <div class="enq__nav"><button type="button" class="enq__back" data-cursor="link">Back</button><button type="button" class="btn btn--solid enq__next" data-cursor="link">Next</button></div>
          </section>
          <section class="enq__step" data-step="2">
            <span class="enq__label">Step 3 of 4 &mdash; About You</span>
            <h2 class="enq__title">Last thing. How do I reach you?</h2>
            <p class="enq__sub">I reply to every enquiry personally, within two days.</p>
            <label class="field"><span>Your name</span><input type="text" name="full_name" placeholder="Your full name" autocomplete="name" /></label>
            <label class="field"><span>Your email</span><input type="email" name="email" placeholder="Where I can reach you" autocomplete="email" /></label>
            <label class="field"><span>Your phone or WhatsApp (optional)</span><input type="tel" name="whatsapp_number" placeholder="073 373 4234" autocomplete="tel" /><small class="enq__note">Only used to discuss your order. Never shared.</small></label>
            <div class="enq__nav"><button type="button" class="enq__back" data-cursor="link">Back</button><button type="button" class="btn btn--solid enq__next" data-cursor="link">Next</button></div>
          </section>
          <section class="enq__step" data-step="3">
            <span class="enq__label">Step 4 of 4 &mdash; The Occasion Book</span>
            <h2 class="enq__title">One more thing worth knowing.</h2>
            <p class="enq__sub enq__body">Every occasion you share with me goes into my Occasion Book. A personal record I keep of every celebration. Next year, before the date arrives, I will reach out personally so you never have to remember to order. It is already taken care of.</p>
            <div class="consent">
              <label class="consent__row"><input type="checkbox" name="occasion_book" checked /><span data-book-label>Remember this occasion for me every year.</span></label>
              <label class="consent__row"><input type="checkbox" name="whatsapp_consent" /><span>Send me WhatsApp reminders too. <a href="/messaging-terms" target="_blank" rel="noopener" data-cursor="link">View messaging terms</a>. Personal messages from Hazel, not automated texts.</span></label>
            </div>
            <div class="enq__nav"><button type="button" class="enq__back" data-cursor="link">Back</button>
              <button type="button" class="btn btn--solid enq__submit" id="enqSubmit" data-cursor="link"><span class="enq__submit-txt">Send my enquiry to Hazel</span><span class="enq__spinner" hidden></span></button>
            </div>
          </section>
        </div>
        <div class="enq__exit" id="enqExit" hidden>
          <div class="enq__exit-inner">
            <h2 class="enq__title">Before you go.</h2>
            <p class="enq__sub">Leave your number and I will reach out personally to help finish your order. No pressure at all.</p>
            <div class="field">
              <span class="field__lbl">How would you like me to reach you?</span>
              <div class="enq__choice" role="radiogroup" aria-label="How would you like to be contacted?">
                <label class="enq__choice-opt"><input type="radio" name="contact_method" value="call" checked /><span>A phone call</span></label>
                <label class="enq__choice-opt"><input type="radio" name="contact_method" value="whatsapp" /><span>A WhatsApp message</span></label>
              </div>
            </div>
            <label class="field"><span>Your phone or WhatsApp number</span><input type="tel" id="enqCallNum" placeholder="073 373 4234" /></label>
            <label class="consent__row enq__exit-consent"><input type="checkbox" id="enqCallConsent" /><span>I am happy to be contacted by phone or WhatsApp about my order. <a href="/messaging-terms" target="_blank" rel="noopener" data-cursor="link">View terms</a>.</span></label>
            <div class="enq__nav">
              <button type="button" class="enq__back" id="enqExitClose" data-cursor="link">No thanks, close</button>
              <button type="button" class="btn btn--solid" id="enqCallMe" data-cursor="link">Send to Hazel</button>
            </div>
            <p class="enq__exit-status" id="enqExitStatus" role="status" aria-live="polite"></p>
          </div>
        </div>
      </div>`;

    const overlay = document.createElement('div');
    overlay.className = 'enq';
    overlay.id = 'enqOverlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = markup;
    document.body.appendChild(overlay);

    const stage = $('#enqStage', overlay);
    const steps = $$('.enq__step[data-step]', overlay);
    const quickStep = $('[data-quick-step]', overlay);
    const quickProductEl = $('[data-quick-product]', overlay);
    const quickProductInput = $('[name="quick_product"]', overlay);
    const quickDateEl = $('[name="quick_date"]', overlay);
    const fill = $('#enqFill', overlay);
    let current = 0;
    let open = false;
    let submitted = false;
    let quickMode = false;
    let quickProduct = '';
    let inspirationUrl = '';

    // Enhance the two dropdowns with the site's cinematic select.
    $$('select', overlay).forEach((s) => { try { enhanceSelect(s); } catch (e) {} });
    enhanceDates(overlay);
    const odEl = $('[name="occasion_date"]', overlay); if (odEl) odEl.min = minDate();

    const setProgress = () => { fill.style.width = quickMode ? '100%' : ((current + 1) * 25) + '%'; };

    const showStep = (n, dir) => {
      steps.forEach((s, i) => {
        if (i === n) {
          if (!reduce) { s.style.transition = 'none'; s.style.transform = 'translateX(' + (dir >= 0 ? 40 : -40) + 'px)'; s.style.opacity = '0'; }
          s.classList.add('is-active');
          requestAnimationFrame(() => requestAnimationFrame(() => { s.style.transition = ''; s.style.transform = ''; s.style.opacity = ''; }));
        } else if (s.classList.contains('is-active')) {
          if (!reduce) { s.style.transform = 'translateX(' + (dir >= 0 ? -40 : 40) + 'px)'; s.style.opacity = '0'; }
          setTimeout(() => { s.classList.remove('is-active'); s.style.transform = ''; s.style.opacity = ''; }, reduce ? 0 : 480);
        }
      });
      current = n;
      setProgress();
      stage.scrollTop = 0;
    };

    const showQuickStep = () => {
      steps.forEach((s) => s.classList.remove('is-active'));
      quickStep.classList.add('is-active');
      setProgress();
      stage.scrollTop = 0;
    };

    const val = (name) => { const el = $('[name="' + name + '"]', overlay); return el ? el.value.trim() : ''; };
    const fieldBox = (name) => { const el = $('[name="' + name + '"]', overlay); return el ? (el.closest('.field') || el.parentElement) : null; };
    const clearErr = (step) => $$('.field__error', steps[step]).forEach((e) => e.remove());
    const showErr = (name, msg) => {
      const box = fieldBox(name); if (!box) return;
      let e = box.querySelector('.field__error'); if (!e) { e = document.createElement('p'); e.className = 'field__error'; box.appendChild(e); }
      e.textContent = msg; box.classList.add('has-error');
    };

    const validate = (step) => {
      clearErr(step);
      let ok = true;
      if (step === 0) {
        if (!val('relationship')) { showErr('relationship', 'Please choose your relationship.'); ok = false; }
        if (!val('occasion_type')) { showErr('occasion_type', 'Please choose the occasion.'); ok = false; }
        if (val('occasion_type') === 'Other' && !val('occasion_other')) { showErr('occasion_other', 'Tell me the occasion so I get it right.'); ok = false; }
        const dv = val('occasion_date');
        if (!dv) { showErr('occasion_date', 'Please pick the date.'); ok = false; }
        else if (dv < minDate()) { showErr('occasion_date', "I need at least 4 days' notice to bake. Please choose a later date."); ok = false; }
      }
      if (step === 2) {
        if (!val('full_name')) { showErr('full_name', 'Please tell me your name.'); ok = false; }
        const em = val('email');
        if (!em || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { showErr('email', 'I will need a valid email to reply.'); ok = false; }
      }
      return ok;
    };

    // Conditional hints on occasion type / Just Because.
    const applyConditionals = () => {
      const occ = val('occasion_type');
      const rel = val('relationship');
      const hint = $('[data-hint="occasion"]', overlay);
      const dateLabel = $('[data-datelabel]', overlay);
      const bookLabel = $('[data-book-label]', overlay);
      const otherField = $('[data-occ-other]', overlay);
      const nameField = $('[data-name-field]', overlay);
      // Free-text occasion when "Other" is chosen.
      if (otherField) otherField.hidden = occ !== 'Other';
      // No name needed when the cake is for the customer themselves.
      if (nameField) nameField.hidden = rel === 'Myself';
      if (ONE_OFF.includes(occ)) {
        hint.textContent = 'This is a once off occasion, so I will not remember it every year. I will still follow up after the day, and you are always welcome to plan future dates here too.';
        hint.hidden = false;
        if (bookLabel) bookLabel.textContent = 'Keep me in your Occasion Book for future celebrations.';
      } else if (occ === 'Just Because') {
        hint.textContent = 'No occasion needed. Sometimes cake is reason enough.';
        hint.hidden = false;
        if (dateLabel) dateLabel.textContent = 'When would you like it ready?';
        if (bookLabel) bookLabel.textContent = 'Remember this occasion for me every year.';
      } else {
        hint.hidden = true;
        if (dateLabel) dateLabel.textContent = 'When is the date?';
        if (bookLabel) bookLabel.textContent = 'Remember this occasion for me every year.';
      }
    };
    overlay.addEventListener('change', (e) => { if (e.target.name === 'occasion_type' || e.target.name === 'relationship') applyConditionals(); });

    const started = () => {
      if (submitted) return false;
      return quickMode
        ? !!(val('quick_date') || val('quick_quantity') || val('quick_notes') || val('quick_full_name') || val('quick_email') || val('quick_phone'))
        : !!(val('occasion_for') || val('occasion_type') || val('occasion_date') || val('full_name') || val('email'));
    };

    /* ---- open / close ---- */
    const exitPanel = $('#enqExit', overlay);
    // prefill lets another screen open the enquiry already knowing the occasion.
    // The account calendar uses it for "Order a cake for this", so a date the
    // customer saved months ago does not have to be typed out again.
    function openOverlay(product, prefill, mode = 'custom', galleryPhoto = null) {
      if (open) return;
      open = true;
      quickMode = mode === 'quick';
      quickProduct = product;
      if (!submitted) {
        setGalleryReference(quickMode ? galleryPhoto : null, quickMode ? product : null);
        // Every new enquiry needs a fresh date unless the customer deliberately
        // started it from an account calendar day or a saved occasion.
        const dateInput = quickMode ? quickDateEl : odEl;
        dateInput.min = minDate();
        dateInput.value = (quickMode ? prefill?.quick_date : prefill?.occasion_date) || '';
        const dateField = dateInput.closest('.field');
        dateField?.classList.remove('has-error');
        dateField?.querySelector('.field__error')?.remove();

        Object.entries(prefill || {}).forEach(([name, value]) => {
          if (!value || name === 'occasion_date' || name === 'quick_date') return;
          const el = $('[name="' + name + '"]', overlay);
          if (!el) return;
          // A select only accepts a value it actually offers.
          if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === value || o.text === value)) return;
          el.value = value;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }
      if (!submitted) void fillEnquiryFromAccount(overlay);
      window.hclVisit?.('Enquiry form opened');
      document.documentElement.classList.add('enq-open');
      overlay.classList.add('is-open');
      overlay.setAttribute('aria-hidden', 'false');
      exitPanel.hidden = true;
      if (!submitted) {
        if (quickMode) {
          quickProductEl.textContent = product;
          quickProductInput.value = product;
          showQuickStep();
        } else {
          quickStep.classList.remove('is-active');
          showStep(0, 1);
        }
      }
    }
    function hardClose() {
      open = false;
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
      setTimeout(() => { document.documentElement.classList.remove('enq-open'); exitPanel.hidden = true; }, reduce ? 0 : 700);
    }
    // Closing mid-form offers a personal call back instead of just leaving.
    function attemptClose() {
      if (!open || customSubmitting || quickSubmitting || callbackSubmitting) return;
      if (started()) { exitPanel.hidden = false; const n = $('#enqCallNum', overlay); if (n) setTimeout(() => n.focus(), 60); }
      else hardClose();
    }

    let callbackSubmitting = false;
    $('#enqClose', overlay).addEventListener('click', attemptClose);
    $$('[data-enq-close]', overlay).forEach((b) => b.addEventListener('click', attemptClose));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) attemptClose(); });
    const callbackClose = $('#enqExitClose', overlay);
    callbackClose.addEventListener('click', hardClose);
    $('#enqCallMe', overlay).addEventListener('click', async () => {
      if (callbackSubmitting) return;
      const numEl = $('#enqCallNum', overlay);
      const statusEl = $('#enqExitStatus', overlay);
      const consentEl = $('#enqCallConsent', overlay);
      const methodEl = $('input[name="contact_method"]:checked', overlay);
      const method = methodEl ? methodEl.value : 'call';
      const phone = numEl.value.trim();
      if (!phone) { statusEl.textContent = 'Pop your number in and I will be in touch.'; numEl.focus(); return; }
      if (consentEl && !consentEl.checked) { statusEl.textContent = 'Please tick the box so I know I may contact you.'; return; }
      const btn = $('#enqCallMe', overlay);
      const label = btn.textContent;
      const fallback = 'I could not confirm your request. Please try again, or email hazelscakelounge@gmail.com.';
      statusEl.textContent = '';
      callbackSubmitting = true;
      btn.disabled = true;
      callbackClose.disabled = true;
      btn.textContent = 'Sending...';
      try {
        const response = await fetch(SB_URL + '/functions/v1/request-callback', {
          method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_ANON, Authorization: 'Bearer ' + SB_ANON },
          body: JSON.stringify({ phone: phone, name: quickMode ? val('quick_full_name') : val('full_name'), contact_method: method, contact_consent: true, occasion_for: val('occasion_for'), occasion_type: val('occasion_type'), occasion_date: quickMode ? val('quick_date') : val('occasion_date'), website: val('website') }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || result?.status !== 'ok') {
          statusEl.textContent = response.status === 400
            ? 'Please check your phone number and tick the box so I may contact you.'
            : response.status === 429
              ? 'Please wait a little before trying again, or email hazelscakelounge@gmail.com.'
              : fallback;
          return;
        }
      } catch {
        statusEl.textContent = fallback;
        return;
      } finally {
        callbackSubmitting = false;
        btn.disabled = false;
        callbackClose.disabled = false;
        btn.textContent = label;
      }
      const how = method === 'whatsapp' ? 'send you a WhatsApp message' : 'give you a call';
      $('.enq__exit-inner', overlay).innerHTML = '<h2 class="enq__title">Thank you.</h2><p class="enq__sub">I have your number and I will ' + how + ' personally to help finish your order.</p>';
      submitted = true;
      window.hclVisit?.('Call or WhatsApp requested');
      setTimeout(hardClose, 3500);
    });

    /* ---- step navigation ---- */
    $$('.enq__next', overlay).forEach((b) => b.addEventListener('click', () => {
      if (!validate(current)) return;
      showStep(Math.min(current + 1, 3), 1);
    }));
    $$('.enq__back', overlay).forEach((b) => b.addEventListener('click', () => showStep(Math.max(current - 1, 0), -1)));

    /* ---- inspiration upload (multiple images, drag and drop) ---- */
    const drop = $('#enqDrop', overlay);
    const fileInput = $('#enqFile', overlay);
    const dropStatus = $('.enq__drop-status', steps[1]);
    const thumbs = $('#enqThumbs', overlay);
    let customSubmitting = false;
    const setStatus = (msg) => { if (!dropStatus) return; if (msg) { dropStatus.hidden = false; dropStatus.textContent = msg; } else { dropStatus.hidden = true; dropStatus.textContent = ''; } };
    const looksImage = (file) => Boolean(imageMime(file));
    const storeInspiration = async (file, filename, mime) => {
      const safeName = filename.replace(/[^\w.]+/g, '_');
      const path = 'enq-' + Math.random().toString(36).slice(2) + '-' + safeName;
      // Existing signed-down bucket and API; no x-upsert needed for random paths.
      const res = await fetch(SB_URL + '/storage/v1/object/inspiration-photos/' + encodeURIComponent(path), {
        method: 'POST',
        headers: { apikey: SB_ANON, Authorization: 'Bearer ' + SB_ANON, 'Content-Type': mime },
        body: file,
      });
      if (!res.ok) throw new Error('inspiration upload failed');
      return path;
    };
    const releaseThumbPreview = (thumb) => {
      if (thumb.dataset.preview) URL.revokeObjectURL(thumb.dataset.preview);
    };

    async function uploadOne(file) {
      if (!file || customSubmitting) return;
      if (!looksImage(file)) { setStatus('One of those was not an image, so I skipped it.'); return; }
      if (file.size > MAX_INSPIRATION_IMAGE_BYTES) { setStatus(file.name + ' is over 20 MB, try a smaller one.'); return; }
      if (thumbs.children.length >= MAX_INSPIRATION_PHOTOS) {
        setStatus('You can add up to six pictures.');
        return;
      }
      const thumb = document.createElement('div');
      thumb.className = 'enq__thumb is-loading';
      const img = document.createElement('img'); img.alt = 'Your inspiration';
      try { thumb.dataset.preview = URL.createObjectURL(file); img.src = thumb.dataset.preview; } catch (e) {}
      const x = document.createElement('button'); x.type = 'button'; x.className = 'enq__thumb-x'; x.setAttribute('aria-label', 'Remove reference image'); x.textContent = '×';
      const spin = document.createElement('span'); spin.className = 'enq__thumb-spin';
      thumb.append(img, spin, x);
      thumbs.appendChild(thumb);
      setStatus('');
      try {
        const path = await storeInspiration(file, file.name || 'photo.jpg', imageMime(file));
        if (!thumb.isConnected) return;
        thumb.dataset.url = path;
        thumb.classList.remove('is-loading');
      } catch (e) {
        if (!thumb.isConnected) return;
        releaseThumbPreview(thumb);
        thumb.remove();
        setStatus('Could not upload one of those, but you can still send your enquiry.');
      }
    }
    function handleFiles(list) {
      const files = Array.from(list || []);
      files.forEach((f) => uploadOne(f));
    }
    if (thumbs) {
      thumbs.addEventListener('click', (e) => {
        const x = e.target.closest('.enq__thumb-x'); if (!x || customSubmitting) return;
        const thumb = x.closest('.enq__thumb');
        releaseThumbPreview(thumb);
        thumb.remove();
        setStatus('');
      });
    }
    if (drop) {
      drop.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', () => { handleFiles(fileInput.files); fileInput.value = ''; });
      ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-drag'); }));
      ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-drag'); }));
      drop.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files); });
    }

    /* ---- submit ---- */
    $('#enqSubmit', overlay).addEventListener('click', async () => {
      if (customSubmitting) return;
      if (!validate(0)) { showStep(0, -1); return; }
      const btn = $('#enqSubmit', overlay);
      let err = $('.enq__err', steps[3]);
      if (!err) { err = document.createElement('p'); err.className = 'field__error enq__err'; btn.parentElement.appendChild(err); }
      err.textContent = '';
      if (thumbs.querySelector('.is-loading')) {
        err.textContent = 'Please wait for your pictures to finish uploading.';
        return;
      }
      const txt = $('.enq__submit-txt', overlay);
      const spin = $('.enq__spinner', overlay);
      customSubmitting = true;
      btn.disabled = true; txt.style.opacity = '0'; spin.hidden = false;
      const inspirationUrls = Array.from(thumbs.children, (thumb) => thumb.dataset.url).filter(Boolean);
      const notes = [val('flavours'), val('colours_and_themes')].filter(Boolean).join('\n');
      const payload = {
        full_name: val('full_name'), email: val('email').toLowerCase(), whatsapp_number: val('whatsapp_number'),
        occasion_for: val('occasion_for'), relationship_to_customer: val('relationship'),
        occasion_type: val('occasion_type'), occasion_other: val('occasion_other'), occasion_date: val('occasion_date'),
        cake_description: notes, number_of_people: val('number_of_people'),
        colours_and_themes: val('colours_and_themes'),
        inspiration_photo_url: inspirationUrls[0] || '', inspiration_photo_urls: inspirationUrls.slice(),
        email_consent: true, whatsapp_consent: $('[name="whatsapp_consent"]', overlay).checked,
        occasion_book_opted_in: $('[name="occasion_book"]', overlay).checked,
        website: val('website'),
      };
      try {
        const res = await fetch(SB_URL + '/functions/v1/process-enquiry', {
          method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_ANON, Authorization: 'Bearer ' + await browserAuthToken() }, body: JSON.stringify(payload),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || out.status !== 'success') throw serverError(out, 'failed');
        spin.hidden = true;
        btn.innerHTML = '<svg class="enq__check" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12l5 5L20 6"/></svg>';
        submitted = true;
        window.hclVisit?.('Enquiry sent');
        Array.from(thumbs.children).forEach(releaseThumbPreview);
        const raw = out.celebration_label || ((out.person_name || 'your') + "'s " + (out.occasion_type || 'celebration'));
        const cap = raw.charAt(0).toUpperCase() + raw.slice(1);
        const bookLine = out.occasion_book_opted_in ? ' ' + esc(cap) + ' is now in my Occasion Book. Next year I will come to you first.' : '';
        setTimeout(() => {
          stage.innerHTML = '<div class="enq__success"><h2 class="enq__title">You are in good hands, ' + esc(out.first_name) + '.</h2><p class="enq__sub">I have received everything I need. Expect a personal reply from me within two days.' + bookLine + '</p><span class="enq__success-line"></span><small class="enq__close-note">I look forward to talking soon.</small></div>';
          fill.style.width = '100%';
        }, reduce ? 0 : 520);
        setTimeout(hardClose, 8000);
      } catch (e) {
        spin.hidden = true; txt.style.opacity = '1'; btn.disabled = false;
        err.textContent = enquiryErrorText(e, 'Something went wrong on my side. Please try again, or email hazelscakelounge@gmail.com.');
      } finally { customSubmitting = false; }
    });

    /* ---- quick menu enquiry ---- */
    const quickDrop = $('#enqQuickDrop', overlay);
    const quickFileInput = $('#enqQuickFile', overlay);
    const quickThumbs = $('#enqQuickThumbs', overlay);
    const quickUploadStatus = $('#enqQuickUploadStatus', overlay);
    const galleryReferenceNote = $('#enqGalleryReferenceNote', overlay);
    let galleryReference = null;
    let quickReferenceMode = null;
    let quickReferenceEpoch = 0;
    let quickUploading = false;
    let quickSubmitting = false;

    const setQuickUploadStatus = (message) => {
      if (!quickUploadStatus) return;
      quickUploadStatus.hidden = !message;
      quickUploadStatus.textContent = message || '';
    };

    function setGalleryReference(photo, product) {
      // Only the gallery lightbox passes this internal slug, never a URL or
      // a field supplied by the visitor. Only fixed, same-origin JPGs are read.
      const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(photo?.slug || '') ? photo.slug : '';
      const nextMode = slug ? 'gallery:' + slug : product === null ? 'custom' : 'quick:' + product;
      if (quickReferenceMode !== nextMode) {
        Array.from(quickThumbs.children).forEach(releaseThumbPreview);
        quickThumbs.replaceChildren();
        quickReferenceEpoch++;
        quickUploading = false;
        galleryReference = null;
        setQuickUploadStatus('');
      }
      quickReferenceMode = nextMode;
      galleryReferenceNote.hidden = !slug;
      galleryReferenceNote.textContent = !slug ? '' : 'First reference: ' + (photo.title || 'selected gallery photo') + '. You can add up to two more pictures.';
      if (!slug || galleryReference) return;
      const url = '/images/gallery/' + slug + '-1080.jpg';
      const thumb = document.createElement('div');
      thumb.className = 'enq__thumb';
      const img = document.createElement('img');
      img.alt = photo.title ? 'Selected gallery reference: ' + photo.title : 'Selected gallery reference';
      img.src = url;
      thumb.appendChild(img);
      quickThumbs.prepend(thumb);
      galleryReference = { slug, url, thumb };
    }

    async function saveGalleryReference() {
      const ref = galleryReference;
      if (!ref || ref.thumb.dataset.url) return;
      const res = await fetch(ref.url, { mode: 'same-origin', redirect: 'error' });
      if (!res.ok || !/^image\/jpeg(?:;|$)/i.test(res.headers.get('content-type') || '')) throw new Error('gallery photo did not load');
      const image = await res.blob();
      if (!image.size || image.size > MAX_INSPIRATION_IMAGE_BYTES) throw new Error('invalid gallery photo size');
      ref.thumb.dataset.url = await storeInspiration(image, ref.slug + '-1080.jpg', 'image/jpeg');
    }

    const removeQuickReference = (thumb) => {
      if (thumb) releaseThumbPreview(thumb);
      thumb?.remove();
      setQuickUploadStatus('');
    };

    const uploadQuickReference = async (file, epoch) => {
      if (!file || epoch !== quickReferenceEpoch) return;
      if (!looksImage(file)) { setQuickUploadStatus('Please choose an image file.'); return; }
      if (file.size > MAX_INSPIRATION_IMAGE_BYTES) { setQuickUploadStatus(file.name + ' is over 20 MB. Please choose a smaller image.'); return; }
      const thumb = document.createElement('div');
      thumb.className = 'enq__thumb is-loading';
      const img = document.createElement('img');
      img.alt = 'Your reference image';
      try { thumb.dataset.preview = URL.createObjectURL(file); img.src = thumb.dataset.preview; } catch (e) {}
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'enq__thumb-x';
      remove.setAttribute('aria-label', 'Remove reference image');
      remove.textContent = '×';
      const spin = document.createElement('span');
      spin.className = 'enq__thumb-spin';
      thumb.append(img, spin, remove);
      quickThumbs.appendChild(thumb);
      setQuickUploadStatus('Uploading your image...');
      try {
        const path = await storeInspiration(file, file.name || 'reference.jpg', imageMime(file));
        if (epoch !== quickReferenceEpoch || !thumb.isConnected) return;
        thumb.dataset.url = path;
        thumb.classList.remove('is-loading');
        setQuickUploadStatus('');
      } catch (e) {
        if (epoch !== quickReferenceEpoch || !thumb.isConnected) return;
        releaseThumbPreview(thumb);
        thumb.remove();
        setQuickUploadStatus('Your image could not upload. You can try again or send the enquiry without it.');
      }
    };

    if (quickThumbs) {
      quickThumbs.addEventListener('click', (event) => {
        if (quickSubmitting || !event.target.closest('.enq__thumb-x')) return;
        const thumb = event.target.closest('.enq__thumb');
        if (thumb?.classList.contains('is-loading')) { setQuickUploadStatus('Please wait for your image to finish uploading.'); return; }
        removeQuickReference(thumb);
      });
    }
    const uploadQuickReferenceFiles = async (files) => {
      const chosen = Array.from(files || []);
      if (!chosen.length || quickSubmitting) return;
      if (quickUploading) { setQuickUploadStatus('Please wait for your image to finish uploading.'); return; }
      const remaining = MAX_QUICK_REFERENCE_PHOTOS - quickThumbs.children.length;
      const limitMessage = galleryReference
        ? 'You can add up to two more images with this gallery reference.'
        : 'You can add up to three images.';
      if (!remaining) { setQuickUploadStatus(limitMessage); return; }
      const epoch = quickReferenceEpoch;
      quickUploading = true;
      try {
        for (const file of chosen.slice(0, remaining)) {
          if (epoch !== quickReferenceEpoch) return;
          await uploadQuickReference(file, epoch);
        }
        if (epoch === quickReferenceEpoch && chosen.length > remaining) setQuickUploadStatus(limitMessage);
      } finally {
        if (epoch === quickReferenceEpoch) quickUploading = false;
      }
    };
    if (quickDrop && quickFileInput) {
      quickDrop.addEventListener('click', () => quickFileInput.click());
      quickFileInput.addEventListener('change', () => {
        uploadQuickReferenceFiles(quickFileInput.files);
        quickFileInput.value = '';
      });
    }

    const validateQuick = () => {
      $$('.field__error', quickStep).forEach((e) => e.remove());
      let ok = true;
      const date = val('quick_date');
      if (!date) { showErr('quick_date', 'Please choose when you need it.'); ok = false; }
      else if (date < minDate()) { showErr('quick_date', "I need at least 4 days' notice to bake. Please choose a later date."); ok = false; }
      if (!val('quick_quantity')) { showErr('quick_quantity', 'Please tell me how many you would like.'); ok = false; }
      if (!val('quick_full_name')) { showErr('quick_full_name', 'Please tell me your name.'); ok = false; }
      const email = val('quick_email');
      if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { showErr('quick_email', 'I will need a valid email to reply.'); ok = false; }
      return ok;
    };

    $('#enqQuickSubmit', overlay).addEventListener('click', async () => {
      if (quickSubmitting || !validateQuick()) return;
      if (quickUploading) { setQuickUploadStatus('Please wait for your image to finish uploading.'); return; }
      const btn = $('#enqQuickSubmit', overlay);
      const txt = $('.enq__submit-txt', btn);
      const spin = $('.enq__spinner', btn);
      quickSubmitting = true;
      btn.disabled = true; txt.style.opacity = '0'; spin.hidden = false;
      setQuickUploadStatus('');
      try {
        await saveGalleryReference();
      } catch {
        quickSubmitting = false;
        spin.hidden = true; txt.style.opacity = '1'; btn.disabled = false;
        setQuickUploadStatus('The selected gallery photo could not be attached. Please try again.');
        return;
      }
      const quickInspirationUrls = Array.from(quickThumbs.children, (thumb) => thumb.dataset.url).filter(Boolean);
      const product = quickProduct || val('quick_product') || 'Menu order';
      const notes = ['Product: ' + product, val('quick_notes')].filter(Boolean).join('\n');
      const payload = {
        full_name: val('quick_full_name'), email: val('quick_email').toLowerCase(), whatsapp_number: val('quick_phone'),
        occasion_for: '', relationship_to_customer: 'Myself', occasion_type: 'Other', occasion_other: product,
        occasion_date: val('quick_date'), cake_description: notes, number_of_people: val('quick_quantity'),
        colours_and_themes: '', inspiration_photo_url: quickInspirationUrls[0] || '', inspiration_photo_urls: quickInspirationUrls.slice(),
        email_consent: true, whatsapp_consent: false, occasion_book_opted_in: false, website: val('website'),
      };
      try {
        const res = await fetch(SB_URL + '/functions/v1/process-enquiry', {
          method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_ANON, Authorization: 'Bearer ' + await browserAuthToken() }, body: JSON.stringify(payload),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || out.status !== 'success') throw serverError(out, 'failed');
        spin.hidden = true;
        btn.innerHTML = '<svg class="enq__check" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12l5 5L20 6"/></svg>';
        submitted = true;
        window.hclVisit?.('Enquiry sent');
        Array.from(quickThumbs.children).forEach(releaseThumbPreview);
        setTimeout(() => {
          stage.innerHTML = '<div class="enq__success"><h2 class="enq__title">You are in good hands, ' + esc(out.first_name) + '.</h2><p class="enq__sub">I have received your ' + esc(product.toLowerCase()) + ' enquiry. Expect a personal reply from me within two days.</p><span class="enq__success-line"></span><small class="enq__close-note">I look forward to talking soon.</small></div>';
          fill.style.width = '100%';
        }, reduce ? 0 : 520);
        setTimeout(hardClose, 8000);
      } catch (e) {
        spin.hidden = true; txt.style.opacity = '1'; btn.disabled = false;
        let error = $('.enq__err', quickStep);
        if (!error) { error = document.createElement('p'); error.className = 'field__error enq__err'; btn.parentElement.appendChild(error); }
        error.textContent = enquiryErrorText(e, 'Something went wrong on my side. Please try again, or email hazelscakelounge@gmail.com.');
      } finally { quickSubmitting = false; }
    });

    /* ---- triggers: every enquire / order button opens the overlay ---- */
    const touch = window.matchMedia('(hover: none)').matches;
    document.addEventListener('click', (e) => {
      // Some controls open their own dated enquiry after resolving the selected day.
      if (e.target.closest('[data-enquiry-handoff], #lightboxEnquire')) return;
      let t = e.target.closest('a.btn[href*="/contact"], .card__enquire, #floatEnquire, [data-enquire]');
      if (!t) {
        // Fallback: any link or button clearly labelled as an enquiry opens the form.
        const c = e.target.closest('a, button');
        // A button that sends a form of its own is not a way into this one.
        const sendsForm = c?.tagName === 'BUTTON' && c.form && c.type === 'submit';
        if (c && !sendsForm && !overlay.contains(c) && /\benqu(?:ire|iry)\b/i.test(c.textContent || '')) {
          const href = c.getAttribute('href') || '';
          if (!/^(https?:|mailto:|tel:)/.test(href)) t = c;
        }
      }
      if (!t || overlay.contains(t)) return;
      e.preventDefault();
      // Let the liquid fill flood fully before the overlay covers the button (touch has no hover).
      if (t.classList.contains('btn')) t.classList.add('btn--fill');
      const delay = touch && t.classList.contains('btn') ? 460 : 0;
      const trigger = t;
      setTimeout(() => openOverlay(trigger.dataset.product || '', {
        occasion_type: trigger.dataset.occasionType || '',
        occasion_for: trigger.dataset.occasionFor || '',
        occasion_date: trigger.dataset.occasionDate || '',
        relationship: trigger.dataset.relationship || '',
      }, trigger.dataset.enquiryMode || 'custom'), delay);
    }, true);

    /* ---- My Work: filter the gallery by category ---- */
    const workFilter = $('#workFilter');
    if (workFilter) {
      const groups = $$('.workgroup');
      const finder = $('#cakeFinder');
      const searchBox = $('#workSearch');
      const groupButtons = $$('.workfilter__btn', workFilter);
      const cakeTypes = finder ? $$('[data-cake-type]', finder) : [];
      const search = searchBox && $('#gallerySearch', searchBox);
      const resetSearch = searchBox && $('#gallerySearchReset', searchBox);
      const status = searchBox && $('#gallerySearchStatus', searchBox);
      let activeGroup = 'all';
      let activeType = 'all';
      const words = (value) => value.normalize('NFKD').toLowerCase()
        .replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '')
        .split(/[^a-z0-9]+/).filter(Boolean).map((word) => ({
          cakes: 'cake', kids: 'kid', children: 'kid', childrens: 'kid',
          birthdays: 'birthday', milestones: 'milestone', celebrations: 'celebration',
          cupcakes: 'cupcake', scones: 'scone', biscuits: 'biscuit', bars: 'bar', rusks: 'rusk',
        })[word] || word);
      const galleryIndex = groups.map((group) => ({
        group,
        items: $$('.work-item', group).map((item) => ({
          item, types: (item.dataset.cakeTypes || '').split(' '),
          terms: words([item.dataset.caption, item.dataset.kicker, item.dataset.alt,
            item.dataset.cakeTypes, group.dataset.cat === 'biscuits' ? '' : group.dataset.cat].join(' ')),
        })),
      }));
      const setActive = (buttons, active) => buttons.forEach((button) => {
        const selected = button === active;
        button.classList.toggle('is-active', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
      const render = () => {
        const query = words(search?.value || '');
        const isSearch = query.length > 0;
        const cakesOnly = activeGroup === 'cakes' && !isSearch;
        if (finder) finder.hidden = !cakesOnly;
        if (resetSearch) resetSearch.hidden = !search.value;
        let count = 0;
        galleryIndex.forEach(({ group, items }) => {
          let visible = 0;
          items.forEach(({ item, types, terms }) => {
            item.hidden = isSearch
              ? !query.every((term) => terms.some((word) => word.startsWith(term)))
              : cakesOnly && group.dataset.cat === 'cakes' && activeType !== 'all' && !types.includes(activeType);
            if (!item.hidden) visible++;
          });
          group.hidden = isSearch ? visible === 0 : !(activeGroup === 'all' || group.dataset.cat === activeGroup);
          if (!group.hidden) count += visible;
        });
        if (status) status.textContent = !isSearch ? '' : count
          ? `${count} ${count === 1 ? 'result' : 'results'} across the gallery.`
          : 'No matches. Try searching for a cake, cupcake or scone.';
        requestAnimationFrame(() => {
          $$('.workgroup:not([hidden]) .reveal-card:not([hidden]), .workgroup:not([hidden]) .reveal-up')
            .forEach((el) => el.classList.add('in'));
        });
      };

      workFilter.addEventListener('click', (e) => {
        const b = e.target.closest('.workfilter__btn');
        if (!b) return;
        activeGroup = b.dataset.cat;
        if (search) search.value = '';
        setActive(groupButtons, b);
        render();
        window.scrollTo({ top: workFilter.getBoundingClientRect().top + window.scrollY - 90, behavior: reduce ? 'auto' : 'smooth' });
      });
      finder?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cake-type]');
        if (!b) return;
        activeType = b.dataset.cakeType;
        setActive(cakeTypes, b);
        render();
      });
      search?.addEventListener('input', () => {
        if (words(search.value).length) {
          activeGroup = 'all';
          activeType = 'all';
          setActive(groupButtons, groupButtons[0]);
          setActive(cakeTypes, cakeTypes[0]);
        }
        render();
      });
      resetSearch?.addEventListener('click', () => {
        search.value = '';
        render();
        search.focus();
      });
    }

    /* ---- My Work: open a photo full size ----
       Every figure carries its own slug, native size and caption, so the viewer
       builds one <picture> on demand rather than the page shipping a second copy
       of all 62 photographs. Navigation stays inside the category the visitor is
       actually looking at, which is what the filter buttons imply. ---- */
    const lightbox = $('#workLightbox');
    if (lightbox && $('.work-item__open')) {
      const lbFigure = $('#lightboxFigure');
      const lbTitle = $('#lightboxTitle');
      const lbKicker = $('#lightboxKicker');
      const lbCount = $('#lightboxCount');
      const lbEnquire = $('#lightboxEnquire');
      const lbClose = $('#lightboxClose');
      const lbPrev = $('#lightboxPrev');
      const lbNext = $('#lightboxNext');
      const allItems = $$('.work-item[data-slug]');

      let shown = [];          // the figures currently reachable, in page order
      let at = -1;             // index into `shown`
      let lastFocus = null;

      const srcsetFor = (fig, ext) => {
        const max = Number(fig.dataset.max) || 1080;
        return [480, 720, 1080, 1440]
          .filter((w) => w < max).concat(max)
          .map((w) => `/images/gallery/${fig.dataset.slug}-${w}.${ext} ${w}w`)
          .join(', ');
      };

      // The viewer is height constrained on a desktop and width constrained on a
      // phone. Erring towards the larger file is deliberate: this is the view
      // someone opened in order to look closely.
      const SIZES = '(max-width: 900px) 94vw, 72vw';

      const render = () => {
        const fig = shown[at];
        if (!fig) return;
        const slug = fig.dataset.slug;
        // Carry the real pixel size across so the viewer reserves the right shape
        // before the photo arrives, instead of snapping when it does.
        const thumb = fig.querySelector('img');
        const w = thumb?.getAttribute('width') || fig.dataset.max;
        const h = thumb?.getAttribute('height') || '';
        lbFigure.innerHTML =
          '<picture>'
          + `<source type="image/avif" srcset="${srcsetFor(fig, 'avif')}" sizes="${SIZES}">`
          + `<source type="image/webp" srcset="${srcsetFor(fig, 'webp')}" sizes="${SIZES}">`
          + `<img src="/images/gallery/${slug}-1080.jpg" width="${w}" height="${h}"`
          + ` alt="${esc(fig.dataset.alt || '')}" decoding="async">`
          + '</picture>';
        lbTitle.textContent = fig.dataset.caption || '';
        lbKicker.textContent = fig.dataset.kicker || '';
        lbCount.textContent = `${at + 1} / ${shown.length}`;
        lbEnquire.dataset.product = fig.dataset.caption || '';
        lightbox.setAttribute('aria-label', fig.dataset.caption || 'Gallery photo');
        const solo = shown.length < 2;
        lbPrev.hidden = solo;
        lbNext.hidden = solo;
        // Warm the next photo so paging through the gallery does not flash.
        const ahead = shown[(at + 1) % shown.length];
        if (ahead && ahead !== fig) {
          new Image().src = `/images/gallery/${ahead.dataset.slug}-1080.webp`;
        }
      };

      const go = (step) => {
        if (!shown.length) return;
        at = (at + step + shown.length) % shown.length;
        render();
      };

      const open = (fig) => {
        // Only photographs in a visible group, so paging matches the active filter.
        shown = allItems.filter((el) => !el.hidden && !el.closest('.workgroup')?.hidden);
        at = shown.indexOf(fig);
        if (at < 0) { shown = [fig]; at = 0; }
        lastFocus = document.activeElement;
        render();
        document.documentElement.classList.add('lb-open');
        lightbox.classList.add('is-ready');
        lightbox.setAttribute('aria-hidden', 'false');
        requestAnimationFrame(() => lightbox.classList.add('is-open'));
        lbClose.focus();
      };

      const close = () => {
        if (!lightbox.classList.contains('is-ready')) return;
        lightbox.classList.remove('is-open');
        lightbox.setAttribute('aria-hidden', 'true');
        document.documentElement.classList.remove('lb-open');
        const done = () => {
          lightbox.classList.remove('is-ready');
          lbFigure.innerHTML = '';
        };
        if (reduce) done(); else setTimeout(done, 340);
        lastFocus?.focus?.();
        lastFocus = null;
      };

      document.addEventListener('click', (e) => {
        const btn = e.target.closest('.work-item__open');
        if (!btn) return;
        e.preventDefault();
        const fig = btn.closest('.work-item');
        if (fig) open(fig);
      });

      lbClose.addEventListener('click', close);
      lbPrev.addEventListener('click', () => go(-1));
      lbNext.addEventListener('click', () => go(1));
      // A click on the backdrop closes; a click on the photo or controls does not.
      lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox || e.target === $('.lightbox__stage', lightbox)) close();
      });
      // The enquiry overlay is itself a modal, so hand over rather than stack.
      lbEnquire.addEventListener('click', () => {
        const fig = shown[at];
        if (!fig) return;
        const title = fig.dataset.caption || '';
        const photo = { slug: fig.dataset.slug, title };
        close();
        openOverlay(title, null, lbEnquire.dataset.enquiryMode || 'quick', photo);
      });

      document.addEventListener('keydown', (e) => {
        if (!lightbox.classList.contains('is-ready')) return;
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
        else if (e.key === 'Tab') {
          // Keep the keyboard inside the dialog while it is open.
          const focusable = $$('button:not([hidden])', lightbox);
          if (!focusable.length) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      });

      // Swipe between photos on a phone, without hijacking a vertical scroll.
      let sx = 0, sy = 0, swiping = false;
      lightbox.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) { swiping = false; return; }
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; swiping = true;
      }, { passive: true });
      lightbox.addEventListener('touchend', (e) => {
        if (!swiping) return;
        swiping = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - sx;
        const dy = t.clientY - sy;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
      }, { passive: true });
    }

    /* ---- Occasion Book: add one or many occasions (anyone, order or not) ---- */
    const addForm = $('#addOccasionForm');
    if (addForm) {
      const addStatus = $('#addOccasionStatus');
      const blocks = $('#occBlocks');
      const addBtn = $('#addAnother');

      // A cached identity is only a convenience after its Auth user ID matches
      // the live session. Never show or submit a previous browser user's name.
      const nameEl = addForm.elements.full_name;
      const mailEl = addForm.elements.email;
      const showSignedInIdentity = (me) => {
        if (!me?.full_name || !me?.email || !nameEl || !mailEl || addForm.querySelector('.occ-signedin')) return;
        nameEl.value = me.full_name;
        mailEl.value = me.email;
        const row = nameEl.closest('.form__row') || nameEl.closest('.field');
        if (row) row.hidden = true;
        const who = document.createElement('p');
        who.className = 'occ-signedin';
        who.innerHTML = `Saving as <b>${esc(me.full_name)}</b> (${esc(me.email)}). `
          + '<a href="/account">Not you?</a>';
        addForm.prepend(who);
      };
      void verifiedCachedIdentity().then(showSignedInIdentity);
      const blockComplete = (b) => {
        if (!b) return false;
        const type = $('.occ-type', b)?.value || '';
        const date = $('.occ-date', b)?.value || '';
        const other = $('.occ-other-input', b)?.value.trim() || '';
        return !!(type && date && (type !== 'Other' || other));
      };
      const updateAdd = () => {
        const all = $$('.occ-block', blocks);
        addBtn.disabled = !blockComplete(all[all.length - 1]);
        addBtn.setAttribute('aria-disabled', String(addBtn.disabled));
      };
      const updateRemoves = () => {
        const all = $$('.occ-block', blocks);
        all.forEach((b) => { const r = $('.occ-remove', b); if (r) r.hidden = all.length <= 1; });
        updateAdd();
      };
      // Built from the shared string in occasions.js, not from a <template> in
      // the page, so the Occasion Book and the focused save-date page can never
      // drift apart the way the three occasion lists did.
      const blockFrom = (html) => {
        const holder = document.createElement('div');
        holder.innerHTML = html.trim();
        return holder.firstElementChild;
      };
      const addBlock = () => {
        const node = blockFrom(occasionBlockHtml());
        node._inspirationUrls = [];
        node._uploading = 0;
        blocks.appendChild(node);
        // Options come from the shared list, and must exist before the select is
        // enhanced or the branded menu is built empty.
        const rel = $('.occ-rel', node); if (rel) rel.innerHTML = optionsHtml(RELATIONSHIPS);
        const typ = $('.occ-type', node); if (typ) typ.innerHTML = optionsHtml(OCCASIONS);
        $$('select', node).forEach((s) => { try { enhanceSelect(s); } catch (e) {} });
        enhanceDates(node);
        const d = $('.occ-date', node);
        if (d) {
          d.min = minDate();
          // Arriving from the account calendar's "use the full form" link, with
          // the day they tapped already carried across.
          const wanted = new URLSearchParams(location.search).get('date');
          if (wanted && !$$('.occ-block', blocks).slice(0, -1).length && wanted >= d.min) d.value = wanted;
        }
        $('.occ-remove', node).addEventListener('click', () => { node.remove(); updateRemoves(); });
        // Show the free-text field for "Other" and a note for one off occasions.
        const typeSel = $('.occ-type', node);
        const otherField = $('.occ-other', node);
        const hint = $('.occ-hint', node);
        const repeatBox = $('.occ-recurring', node);
        // The occasion sets a sensible default (a birthday repeats, a wedding
        // does not) but the customer decides. Once they touch the box, stop
        // moving it for them.
        let repeatTouched = false;
        const sayHint = () => {
          if (!hint) return;
          const t = typeSel.value;
          if (!t) { hint.hidden = true; return; }
          hint.textContent = repeatBox && repeatBox.checked
            ? 'I will remind you a month, two weeks and a week before, every year.'
            : 'I will save this for the date you enter only. It will not repeat, and it does not get the reminder sequence.';
          hint.hidden = false;
        };
        const onType = () => {
          const t = typeSel.value;
          if (otherField) otherField.hidden = t !== OCCASION_OTHER;
          if (repeatBox && t && !repeatTouched) repeatBox.checked = repeatsByDefault(t);
          sayHint();
        };
        if (repeatBox) repeatBox.addEventListener('change', () => { repeatTouched = true; sayHint(); });
        typeSel.addEventListener('change', () => { onType(); updateAdd(); });
        $('.occ-date', node).addEventListener('change', updateAdd);
        $('.occ-other-input', node).addEventListener('input', updateAdd);

        const drop = $('.occ-upload', node);
        const fileInput = $('.occ-file', node);
        const thumbs = $('.occ-thumbs', node);
        const uploadStatus = $('.occ-upload-status', node);
        const setUploadStatus = (message) => {
          uploadStatus.hidden = !message;
          uploadStatus.textContent = message || '';
        };
        const looksImage = (file) => Boolean(imageMime(file));
        const uploadOne = async (file) => {
          if (!looksImage(file)) { setUploadStatus('That file is not a picture.'); return; }
          if (file.size > MAX_INSPIRATION_IMAGE_BYTES) { setUploadStatus(file.name + ' is over 10 MB.'); return; }
          if (thumbs.children.length >= MAX_INSPIRATION_PHOTOS) { setUploadStatus('You can add up to six pictures per occasion.'); return; }
          const thumb = document.createElement('div');
          thumb.className = 'enq__thumb is-loading';
          const img = document.createElement('img'); img.alt = 'Your inspiration picture';
          try { img.src = URL.createObjectURL(file); } catch (e) {}
          const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'enq__thumb-x'; remove.setAttribute('aria-label', 'Remove picture'); remove.textContent = '\u00d7';
          const spin = document.createElement('span'); spin.className = 'enq__thumb-spin';
          thumb.appendChild(img); thumb.appendChild(spin); thumb.appendChild(remove); thumbs.appendChild(thumb);
          node._uploading += 1; setUploadStatus('Uploading picture...');
          const safeName = (file.name || 'photo.jpg').replace(/[^\w.]+/g, '_');
          const path = 'book-' + Math.random().toString(36).slice(2) + '-' + safeName;
          try {
            const res = await fetch(SB_URL + '/storage/v1/object/inspiration-photos/' + encodeURIComponent(path), {
              method: 'POST',
              headers: { apikey: SB_ANON, Authorization: 'Bearer ' + SB_ANON, 'Content-Type': imageMime(file) },
              body: file,
            });
            if (!res.ok) throw new Error(await res.text());
            node._inspirationUrls.push(path);
            thumb.dataset.url = path;
            thumb.classList.remove('is-loading');
            setUploadStatus('');
          } catch (e) {
            thumb.remove();
            setUploadStatus('The picture could not upload. Please try again.');
          } finally {
            node._uploading -= 1;
          }
        };
        const handleFiles = (list) => Array.from(list || []).forEach(uploadOne);
        drop.addEventListener('click', () => fileInput.click());
        drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
        fileInput.addEventListener('change', () => { handleFiles(fileInput.files); fileInput.value = ''; });
        ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-drag'); }));
        ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-drag'); }));
        drop.addEventListener('drop', (e) => { if (e.dataTransfer?.files) handleFiles(e.dataTransfer.files); });
        thumbs.addEventListener('click', (e) => {
          const button = e.target.closest('.enq__thumb-x'); if (!button) return;
          const thumb = button.closest('.enq__thumb');
          if (thumb.classList.contains('is-loading')) return;
          const url = thumb.dataset.url;
          const index = node._inspirationUrls.indexOf(url);
          if (index > -1) node._inspirationUrls.splice(index, 1);
          thumb.remove();
        });
        updateRemoves();
        return node;
      };
      addBlock();
      addBtn.addEventListener('click', () => {
        if (addBtn.disabled) return;
        const n = addBlock();
        n.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      });

      addForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        addStatus.textContent = '';
        const f = Object.fromEntries(new FormData(addForm));
        if (!String(f.full_name || '').trim() || !String(f.email || '').trim()) {
          addStatus.textContent = 'Please add your name and email so I can save the date and send your reminders.';
          return;
        }
        if ($$('.occ-block', blocks).some((b) => b._uploading > 0)) {
          addStatus.textContent = 'Please wait for your pictures to finish uploading.';
          return;
        }
        const items = $$('.occ-block', blocks).map((b) => ({
          // One person_name column, but always asked for as two fields so a
          // reminder can say "Natalia Mokoena" rather than just "Natalia".
          person_name: [$('.occ-person', b).value.trim(), $('.occ-surname', b)?.value.trim()].filter(Boolean).join(' '),
          relationship: $('.occ-rel', b).value,
          occasion_type: $('.occ-type', b).value,
          recurring_yearly: !!$('.occ-recurring', b)?.checked,
          occasion_other: ($('.occ-other-input', b) ? $('.occ-other-input', b).value.trim() : ''),
          occasion_date: $('.occ-date', b).value,
          notes: $('.occ-notes', b).value.trim(),
          inspiration_photo_urls: b._inspirationUrls.slice(),
        })).filter((it) => it.occasion_type && it.occasion_date);

        // A date saved with less than four full days' notice cannot get this
        // year's reminder run, so a *repeating* occasion is rolled forward to
        // its next occurrence. A one-time occasion is never moved: a wedding
        // happens on the day it happens, and shifting it a year would put a
        // real event in the wrong year. Those are saved as entered, with no
        // reminders, and the customer is told so below.
        const rolled = [];
        items.forEach((it) => {
          if (!it.recurring_yearly || it.occasion_date >= minDate()) return;
          const d = new Date(it.occasion_date + 'T00:00:00');
          // Keep stepping a year until it clears the lead time, so a date left
          // over from a previous year lands on the next real occurrence.
          while (`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` < minDate()) {
            d.setFullYear(d.getFullYear() + 1);
          }
          const moved = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          rolled.push({ from: it.occasion_date, to: moved, who: it.person_name, what: it.occasion_type });
          it.occasion_date = moved;
        });
        if (!items.length) {
          addStatus.textContent = 'Please add at least one occasion: the type and the date.';
          return;
        }
        if (items.some((it) => !it.person_name)) {
          addStatus.textContent = 'Please add a first name and a surname for each occasion.';
          return;
        }
        // No lead-time check here. The Occasion Book is a free reminder, not an
        // order, so any date may be saved. The four day rule is a baking lead
        // time and lives on the enquiry and reorder paths instead.
        const btn = addForm.querySelector('button[type="submit"]');
        const label = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Adding...'; }
        let added = 0;
        try {
          const res = await fetch(SB_URL + '/functions/v1/add-circle-member', {
            method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_ANON, Authorization: 'Bearer ' + await browserAuthToken() },
            body: JSON.stringify({
              email: String(f.email).trim().toLowerCase(),
              full_name: String(f.full_name).trim(),
              website: String(f.website || ''),
              items: items.map((it) => ({
                person_name: it.person_name,
                relationship_to_customer: it.relationship,
                occasion_type: it.occasion_type,
                occasion_other: it.occasion_other,
                occasion_date: it.occasion_date,
                recurring_yearly: it.recurring_yearly,
                notes: it.notes || '',
                inspiration_photo_urls: it.inspiration_photo_urls,
              })),
            }),
          });
          const out = await res.json().catch(() => ({}));
          if (res.ok && out.status === 'success') {
            added = Number(out.count || items.length);
          } else if (res.status === 409) {
            if (btn) { btn.disabled = false; btn.textContent = label; }
            addStatus.innerHTML = 'This email already has an account. <a href="/account">Please sign in</a> before changing its Occasion Book.';
            return;
          }
        } catch (err) { /* the recovery message below gives the customer a safe next step */ }
        if (added) {
          window.hclVisit?.('Date saved');
          // Never move someone's date silently. Say which one moved and why.
          const prettyDay = (s) => new Date(s + 'T00:00:00').toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });
          const rolledNote = rolled.length
            ? '<p class="form-success__moved">' + rolled.map((r) => (
              'There was not enough time left to remind you about '
              + esc([r.who, r.what].filter(Boolean).join(' '))
              + ' on ' + esc(prettyDay(r.from))
              + ', so I have saved it for ' + esc(prettyDay(r.to)) + ' and your reminders start then.'
            )).join(' ') + '</p>'
            : '';
          addForm.innerHTML = '<div class="form-success"><h3>Your date is saved.</h3><p>I have saved '
            + added + ' occasion' + (added > 1 ? 's' : '')
            + ' for you. I will email you before each date. You can decide then whether you would like to order a cake.</p>'
            + rolledNote
            + '<p><a class="btn" href="/account?tab=dates">See your Occasion Book</a></p></div>';
        } else {
          if (btn) { btn.disabled = false; btn.textContent = label; }
          addStatus.textContent = 'Something went wrong. Please try again, or email hazelscakelounge@gmail.com.';
        }
      });
    }
  })();

  /* ---- Liquid buttons: guarantee the fill completes on tap ----
     Touch has no reliable hover/focus, and link buttons navigate before the
     animation finishes. On touch we hold the tap, let the fill flood fully,
     then follow the link. */
  const isTouch = window.matchMedia('(hover: none)').matches;
  $$('.btn').forEach((b) => {
    b.addEventListener('pointerdown', () => {
      b.classList.add('btn--fill');
      clearTimeout(b._fillT);
      b._fillT = setTimeout(() => b.classList.remove('btn--fill'), 1100);
    });
    const href = b.tagName === 'A' ? b.getAttribute('href') : null;
    const external = b.target === '_blank' || (href && /^(https?:|mailto:|tel:|#)/.test(href));
    // Enquire/order buttons open the overlay (handled elsewhere); they must NOT navigate.
    const isTrigger = b.matches('[data-enquire], #floatEnquire') || b.classList.contains('card__enquire') || (href && /\/contact(?:[?#]|$)/.test(href)) || /\benqu(?:ire|iry)\b/i.test(b.textContent || '');
    if (isTouch && href && !external && !isTrigger) {
      b.addEventListener('click', (e) => {
        e.preventDefault();
        b.classList.add('btn--fill');
        setTimeout(() => { window.location.href = href; }, 380);
      });
    }
  });

  /* ---- Menu carousel (mobile + tablet only) ---- */
  const cardsTrack = $('#cards');
  if (cardsTrack) {
    const mq = window.matchMedia('(max-width: 1024px)');
    const cards = $$('.card', cardsTrack);
    let dotsWrap = null, dots = [], onScroll = null;
    const setActive = () => {
      const tr = cardsTrack.getBoundingClientRect();
      const center = tr.left + tr.width / 2;
      let best = 0, bestD = Infinity;
      cards.forEach((c, i) => {
        const r = c.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - center);
        if (d < bestD) { bestD = d; best = i; }
      });
      cards.forEach((c, i) => c.classList.toggle('is-active', i === best));
      dots.forEach((d, i) => d.classList.toggle('is-active', i === best));
    };
    const build = () => {
      if (cardsTrack.classList.contains('is-carousel')) return;
      cardsTrack.classList.add('is-carousel');
      dotsWrap = document.createElement('div'); dotsWrap.className = 'carousel-dots';
      dots = cards.map((c, i) => {
        const d = document.createElement('button');
        d.type = 'button'; d.className = 'carousel-dot';
        d.setAttribute('aria-label', 'Go to item ' + (i + 1)); d.setAttribute('data-cursor', 'link');
        d.addEventListener('click', () => c.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }));
        dotsWrap.appendChild(d); return d;
      });
      cardsTrack.after(dotsWrap);
      onScroll = () => requestAnimationFrame(setActive);
      cardsTrack.addEventListener('scroll', onScroll, { passive: true });
      setActive();
    };
    const teardown = () => {
      if (!cardsTrack.classList.contains('is-carousel')) return;
      cardsTrack.classList.remove('is-carousel');
      if (onScroll) cardsTrack.removeEventListener('scroll', onScroll);
      dotsWrap?.remove(); dots = [];
      cards.forEach((c) => c.classList.remove('is-active'));
    };
    const apply = () => (mq.matches ? build() : teardown());
    apply();
    mq.addEventListener('change', apply);
    addEventListener('resize', () => { if (cardsTrack.classList.contains('is-carousel')) setActive(); }, { passive: true });
  }

  /* ---- Landing gallery carousel (Motion style, all devices) ---- */
  const galTrack = $('#galleryTrack');
  if (galTrack) {
    const slides = $$('.mslide', galTrack);
    if (slides.length) {
      const mcar = galTrack.parentElement;
      const maxIndex = slides.length - 1;
      let current = 0;
      const clamp = (i) => Math.max(0, Math.min(maxIndex, i));

      // Prev / next arrows
      const mkArrow = (dir) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mcarousel__nav mcarousel__nav--' + (dir < 0 ? 'prev' : 'next');
        b.setAttribute('aria-label', dir < 0 ? 'Previous image' : 'Next image');
        b.setAttribute('data-cursor', 'link');
        b.innerHTML = dir < 0
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
        b.addEventListener('click', () => goTo(current + dir));
        mcar.appendChild(b);
        return b;
      };
      const prevBtn = mkArrow(-1);
      const nextBtn = mkArrow(1);

      // Pagination dots
      const dotsWrap = document.createElement('div');
      dotsWrap.className = 'carousel-dots';
      const dots = slides.map((s, i) => {
        const d = document.createElement('button');
        d.type = 'button'; d.className = 'carousel-dot';
        d.setAttribute('aria-label', 'Go to image ' + (i + 1));
        d.setAttribute('data-cursor', 'link');
        d.addEventListener('click', () => goTo(i));
        dotsWrap.appendChild(d); return d;
      });
      mcar.after(dotsWrap);

      const mqMobile = window.matchMedia('(max-width: 700px)');
      const step = () => (slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft : galTrack.clientWidth) || 1;
      // Continuous, scroll-linked scaling: each slide's size tracks its distance
      // from the focused position 1:1, so there is no transition lag or popping.
      // On mobile the scale/fade is gentler so swiping feels smooth, not staggered.
      const render = () => {
        const mobile = mqMobile.matches;
        const sAmt = mobile ? 0.05 : 0.14;
        const oAmt = mobile ? 0.22 : 0.5;
        const prog = galTrack.scrollLeft / step();
        for (let i = 0; i < slides.length; i++) {
          const d = Math.min(1, Math.abs(i - prog));
          slides[i].style.transform = 'scale(' + (1 - sAmt * d).toFixed(4) + ')';
          slides[i].style.opacity = (1 - oAmt * d).toFixed(4);
        }
      };
      const update = () => {
        slides.forEach((s, i) => s.classList.toggle('is-active', i === current));
        dots.forEach((d, i) => d.classList.toggle('is-active', i === current));
        prevBtn.disabled = current <= 0;
        nextBtn.disabled = current >= maxIndex;
      };
      const syncIndex = () => {
        const atEnd = galTrack.scrollLeft + galTrack.clientWidth >= galTrack.scrollWidth - 2;
        const i = atEnd ? maxIndex : clamp(Math.round(galTrack.scrollLeft / step()));
        if (i !== current) { current = i; update(); }
      };
      function goTo(i) {
        current = clamp(i);
        const s = slides[current];
        const padLeft = parseFloat(getComputedStyle(galTrack).paddingLeft) || 0;
        const delta = s.getBoundingClientRect().left - galTrack.getBoundingClientRect().left - padLeft;
        galTrack.scrollTo({ left: galTrack.scrollLeft + delta, behavior: 'smooth' });
        update();
      }
      let raf;
      galTrack.addEventListener('scroll', () => {
        if (raf) return;
        raf = requestAnimationFrame(() => { raf = 0; render(); syncIndex(); });
      }, { passive: true });
      addEventListener('resize', () => { render(); syncIndex(); }, { passive: true });
      render();
      update();
    }
  }

  /* ---- Year ---- */
  $$('#year').forEach((el) => { el.textContent = new Date().getFullYear(); });
})();
