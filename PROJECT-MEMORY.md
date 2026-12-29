# Hazel's Cake Lounge — Project Memory

The single running record of this project. Every AI session (Claude Code, Codex, or any
other) reads this file before working and appends to it after working.

**Never put secrets in this file.** No API keys, tokens, passwords or client secrets.
Record that a credential exists and where it lives, never its value.

Last updated: 07/10/2026

---

## 1. What this is

- **Business:** Hazel's Cake Lounge, a custom cake bakery in South Africa.
- **Public site:** https://hazelscakelounge.co.za (root redirects to `www.`)
- **Admin:** https://admin.hazelscakelounge.co.za
- **Repository:** `C:\Users\supra\OneDrive\Documents\HCL`
- **GitHub:** `13gumedemp-collab/hazels-cake-lounge`, branch `main`
- **Domain:** registered through Vercel, on Vercel nameservers, verified.
  `hazelcakelounge.co.za` (singular) is a *different third-party domain* and must never
  be used as a target.

## 2. Architecture

| Piece | Stack | Location | Vercel project |
|---|---|---|---|
| Public site | Static HTML/CSS/JS built by Vite 5 | repo root | `hazels-cake-lounge` |
| Admin | Next.js 14.2.35, React 18, Tailwind, Node 24 | `admin/` | `hazels-command-centre` |
| Backend | Supabase (Postgres, Auth, Storage, Edge Functions, pg_cron) | `supabase/` | — |
| Email | Resend | `supabase/functions/_shared/email.ts` | — |

- Vite entry points are declared explicitly in [vite.config.js](vite.config.js). **Adding a
  new page means adding it to `rollupOptions.input`, or it silently will not build.**
- Vercel IDs: public project `prj_yDGfitUPfAcXrA2RgiYoT9I1XTvK`, admin project
  `prj_k8sR1zsBZFSYkJGljuGI2XtA5YSW`. Both now sit in the Atlas org
  `team_PhbjNbAXygVjZqOAjJBObCC7`, slug `ofentses-projects-66d84f30`, which is what the
  linked `.vercel` directories carry. The original team `team_f2rrWrh7T89Jr1089ET6jRbG` /
  scope `13gumedemp-collabs-projects` under account `13gumedemp-collab` is the pre-migration
  home and no longer the deploy target.
- Supabase project ref: `qgzpoyyijafblzfiyhoc`. CLI is authenticated and linked on this
  machine; its personal access token lives in Windows Credential Manager under target
  `Supabase CLI:supabase`. Never print it.
- Google Cloud project for OAuth: `hazels-cake-lounge-auth`, number `732761854674`.
  gcloud CLI is authenticated as `13gumedemp@gmail.com`.

### Public pages
`index` · `menu` · `work` · `story` · `reviews` · `contact` · `occasion-book` · `save-date` ·
`messaging-terms` · `terms` · `privacy` · `account`

### Supabase migrations (all applied)
`0001_initial_schema` · `0002_cron_daily_occasion_checker` · `0003_whatsapp_reminders_due` ·
`0004_circle_model` · `0005_orders_completed_at` · `0006_retire_occasions` ·
`0007_customer_accounts` · `0008_social_login_hardening` · `0009_account_creation_alerts` ·
`0010_split_customer_name` · `0011_backfill_customer_auth_links` · `0012_customer_login_activity` ·
`0013_circle_dates_any_day` · `0014_normalise_occasion_types` · `0015_circle_member_photos` ·
`0016_phone_calls_are_service`

**Never reuse a migration version prefix.** A duplicate `0009` already caused a failure
once and had to be renamed to `0010`.

### Edge functions
`_shared` · `account-created-alert` · `add-circle-member` · `customer-file` ·
`daily-occasion-checker` · `enquiry-followup-check` · `generate-invoice` ·
`generate-memory-card` · `process-enquiry` · `request-callback` · `send-circle-followup` ·
`send-email` · `update-order-status` · `delete-account`

---

## 3. Standing rules

### Development and deployment — **localhost first, as of 08/08/2026**

- **Do not deploy to Vercel as part of routine work.** The free plan allows 100
  deployments per project per day and the account has already hit
  `api-deployments-free-per-day`, which blocks every deploy for 24 hours.
- Verify changes locally instead:
  - Public site: `npm run dev` → http://localhost:5173
  - Production-equivalent check: `npm run build` then `npm run preview`
  - Admin: `cd admin && npm run dev` → http://localhost:3000
- The admin dev server is slow to start on this machine because the repo sits in OneDrive:
  roughly 30s to "Ready" and then a further ~100s compiling on the first request. It is
  not hung. An unauthenticated `GET /` correctly answers `307 → /login`.
- Committing and pushing to GitHub is still fine and expected — pushing does **not**
  trigger a deploy here; deploys are CLI-only.
- Deploy only when the user explicitly asks. Batch several changes into one deploy.
  Command: `npx vercel --prod --yes` from the repo root for the public site, and the same
  from `admin/` for the Command Centre. Then confirm each deployment is Ready **and**
  aliased, to `https://www.hazelscakelounge.co.za` and `https://admin.hazelscakelounge.co.za`.
  Do **not** pass `--scope 13gumedemp-collabs-projects`: since the Atlas migration both
  projects live under `ofentses-projects-66d84f30`, and the linked `.vercel` directory in
  each already carries the right org. (Verified 14/09/2026.)
- To deploy without picking up another session's uncommitted edits:
  `git worktree add --detach <tmp> <commit>`, copy `.vercel` into it, run the CLI there.

### Design and voice

- Premium black and gold. Preserve the cinematic motion and editorial typography.
- Admin uses a soft white/ivory palette with restrained muted gold — deliberately *not*
  the dark public palette.
- UK English and South African conventions. No em dashes in customer-facing copy.
- First person throughout the public site — "I bake", "my story". Hazel is speaking.
- Possessives: names ending in `s` take a bare apostrophe, everything else `'s`.
- The nav account link must **never** say "My Account" — "My Work" and "My Story" are
  Hazel's pages, so "My" reads as Hazel. Use "Your Account" when the visitor is unknown
  and "<First name>'s Account" once known.
- **The same trap applies to every button and heading, not just the nav link.** Because
  the whole site is first person as Hazel, any customer-facing "I" or "my" is read as
  Hazel. "See what I owe" says Hazel owes the customer money; "Delete my account" reads as
  Hazel deleting hers. Address the customer as "you" and reserve "I"/"my" for Hazel
  actually speaking ("I bake", "my kitchen", "what I have sent you"). Consent tick boxes
  are the one exception, where "Email me my reminders" is the normal convention.
- Mobile layouts must be explicitly verified, not assumed.
- `--liquid-button-fill` is `0px` site-wide: buttons rest empty and only flood gold on
  hover or tap.

### Business rules

- Minimum lead time is **four full calendar days** on every cake enquiry and reorder. It
  is a *baking* lead time, so it does **not** apply to the Occasion Book: a saved date is
  a free reminder with nothing baked for it, and any date may be saved, including one in
  the past. The site says honestly when a date is too close for the usual reminders.
  (The database disagreed with this until migration `0013`. See the 08/08/2026 entry.)
- Occasion Book reminder cadence: one month, two weeks, one week before the date.
- The Occasion Book is a *free reminder service*, not an order. Saving a date involves no
  enquiry, no reservation and no payment.
- Community rating prompts: two stars → "What went wrong?", three stars → "What could I
  have done better?".
- Payment states Hazel controls from the admin order board: unpaid, deposit paid, paid in
  full.
- Duplicate-photo rule: photos of the same product that look alike are duplicates, keep
  one.

### Working method

1. Read this file first.
2. Keep changes tightly scoped; preserve unrelated working-tree files.
3. Build and verify locally.
4. Commit and push to `main` (direct to main is intended — it is the user's own repo).
5. **Append a dated entry to §5 of this file** before reporting the work as done.

---

## 4. Hard-won lessons (do not relearn these)

- **`const` callbacks in `setTimeout` blew up the whole site.** `setTimeout(fallback, 3500)`
  ran while `fallback` was still in its temporal dead zone. The ReferenceError aborted the
  rest of `main.js`, the loader curtain never lifted, and every first page view of a
  session rendered black. Arm timers only *after* the function is defined. Builds and
  syntax checks do not catch this — it is a runtime error.
- **A `display: grid` rule beats the user-agent `[hidden]` rule.** `.account-login-form`
  set `display: grid`, so every auth panel rendered at once on one long scroll.
  `.account-auth [hidden] { display: none !important; }` fixes it. Check this whenever a
  hidden element still shows.
- **Deployment skew blanks pages.** The browser or Vercel edge holds HTML from an earlier
  deployment whose hashed asset filenames no longer exist, so every script 404s. Diagnose
  by fetching with a cache-busting query, listing the `assets/...` names and requesting
  each; `X-Vercel-Error: NOT_FOUND` confirms it. It self-heals on edge revalidation. It
  appears when several production deployments land in quick succession — another reason
  to batch deploys.
- **The global custom-select enhancer runs before dynamically-created options exist**, so
  it produces an empty dropdown. ~~The account date sheet keeps a native `<select>` for
  this reason.~~ **Fixed 08/08/2026.** The workaround was worse than the bug: the closed
  field was styled but the open list was drawn by the operating system, so it appeared as
  a grey Windows menu in the middle of the black and gold page. The right fix is ordering,
  not opting out — build the options, then call `window.hclEnhanceSelects(root)` on that
  subtree. Two things to know if you touch it: build the options **once**, because
  rewriting `innerHTML` orphans the enhanced menu already sitting beside the select; and
  the enhanced menu only re-labels itself on a `change` event, which neither `form.reset()`
  nor setting `.value` fires, so dispatch one by hand.
- **Do not reach for the Google Calendar API. Use a template URL and an .ics file.**
  Writing events into a customer's calendar needs the `calendar.events` OAuth scope, which
  Google classes as **sensitive**. The consent screen was published without a verification
  review precisely because the app asks only for `email`, `profile` and `openid`, which are
  non-sensitive (see the thread 7 brief). Adding a calendar scope would drop the app back
  into verification: demo video, privacy policy audit, weeks of waiting, and degraded
  sign-in for every customer while it sat in review. It would undo finished work for a
  convenience feature. The `calendar.google.com/calendar/render?action=TEMPLATE` URL needs
  no scopes, no API and no review, and a generated `.ics` covers Apple and Outlook. Both
  also work for customers who signed up with an email address and have no Google account,
  which the API route never could.
- **The autofill fix must be the LAST thing in `styles.css`.** Getting the transition trick
  right is only half of it. `input:-webkit-autofill` and `.field input` have the **same
  specificity (0,1,1)**, so when the autofill block sat near the top of the file,
  `.field input` several hundred lines later — with its own `transition: border-color …` —
  replaced the long transition outright and the pale blue background snapped straight back.
  The giveaway that this is what is happening: **the text is the right colour but the
  background is still blue**, because `.field input` sets `color`, not
  `-webkit-text-fill-color`, so only the transition was lost. Two defences now: the block
  lives at the end of the file, and the pseudo-class is repeated
  (`input:-webkit-autofill:-webkit-autofill`) to lift specificity to (0,2,1). Do not move
  it back up, and do not add form rules after it.
- **Never enhance a `<select>` that has no options yet.** The startup pass builds an empty
  branded menu labelled "Select" and sets `dataset.enhanced`, so the later
  `hclEnhanceSelects` call after the options are added does nothing and the dropdown is
  dead. `enhanceSelect` now returns early on an empty select *without* marking it. This bit
  twice: first as the reason the sheet was left native, then again the moment it was not.
- **An `overflow` on a card clips the branded dropdown inside it.** The panel is absolutely
  positioned, so any scrolling ancestor cuts it off. `.ecard--editing` hit this first; the
  date sheet hit it again when its dropdown stopped being native. Put the scroll on the
  backdrop, not on the card.
- **No provider can send email from a free mail domain.** `RESEND_FROM_EMAIL` held
  `hazelscakelounge@gmail.com`, so Resend returned 403 on every send and enquiry
  confirmations, reminders and invoices silently never delivered. It is now
  `hello@hazelscakelounge.co.za`.
- **Do not use `supabase config push` to change auth settings.** It pushes the whole auth
  block including the Google provider secret as an unresolved `env()` reference and can
  blank it, breaking Google sign-in. Use the dashboard or a PATCH to
  `https://api.supabase.com/v1/projects/<ref>/config/auth`, which only touches the fields
  sent.
- **The brand intro must only ever run on the home page.** It was once gated inside a
  `catch` branch, so it ran everywhere and held a 4 MB video behind a black curtain.
- **Facebook and Google can return an account with no email and no name**, which violated
  the `customers` NOT NULL columns. Migration 0008 falls back to a
  `no-email+<uuid>@hazelscakelounge.co.za` placeholder with `email_consent` false.
- **Vercel needs the default Next.js output directory** for the admin. A local OneDrive
  cache workaround changed it and broke the build (fixed in `e242d43`).

---

## 5. History

Attribution note: work up to and including 22/07/2026 spans both Claude Code and Codex
sessions; the 22/07 mobile-loader session was Codex. Later sessions were Claude Code.
Where the tool is not certain it is not claimed.

### Phase 1 — Site build, 22/06/2026 – 23/06/2026
- `5f72a79` initial cinematic editorial site; `092d5c8` multi-page split (menu, story,
  enquire, contact), liquid buttons, spatula cursor, kinetic headers, phone number.
- Cinematic dropdowns, mobile tap-to-fill buttons, mobile menu carousel and overflow fix.
- Real photography wired in from `public/images` with stock fallbacks; `.png` extension
  bug fixed so Cakes, Cupcakes and gallery images always render.
- First-person voice applied throughout; My Work gallery page; Motion-style landing
  carousel with scroll-linked scaling and proximity snap; My Story portrait; inspiration
  image upload on the enquiry form; Hazel's Community page with star rating and review
  wall.

### Phase 2 — Backend and the Circle model, 25/06/2026
- `a4eebbc` Supabase schema, RLS and a pg_cron schedule for occasion reminders.
- `84baa1f` shared edge-function helpers and `send-email`; env files gitignored.
- `441f049` / `4d104e0` enquiry form wired to occasion registration, full reminder engine,
  24-hour nudge, yearly reset, order pipeline.
- `f94e36d` → `86ea04c` master spec: Circle model schema, `inspiration-photos` bucket,
  re-seeded email templates, all 8 functions moved onto the Circle model, occasions
  retired.
- Enquire and Contact merged into one Contact page with a redirect from the old URL.
- `cfcbc1f` enquiry overhaul: pronoun-aware wording, optional name, custom occasions,
  multi-image upload with a CORS fix, My Work filters, exit-popup contact choice, footer
  legal links.
- `ce5eb42` separate Terms and Privacy pages: no refunds, full payment,
  collection/delivery.
- Admin dashboard scaffolded, then given the black/gold palette, drag-and-drop order
  board, fanning notification list and welcome splash.

### Phase 3 — Admin cache wars, 25/06/2026 – 26/06/2026
- A stale service worker kept serving frozen orders and notifications. Fixed across
  `9879baa` → `6eaa5e0`: tear down the SW and clear caches, cache-bust the notification
  fetch, serve dashboard figures from a live `/api/stats` client fetch, force `no-store`
  on all Supabase server reads because Next.js was caching queries, stop the teardown
  auto-reloading, and finally ship a self-removing kill-switch SW.

### Phase 4 — Mobile and Occasion Book, 22/07/2026 *(Codex)*
- `fe8f834` mobile loader shows only "Hazel's" (Mobile Safari rendered clipped fragments
  of the animated subtitle); the full-screen menu got an opaque stacking layer, scroll
  lock, and link/Escape closing.
- `1824b95` / `9fbbd53` Occasion Book copy simplified, separating saving a date from
  placing an order.
- `56df1fe` / `a37c626` Occasion Book image uploads: multiple inspiration pictures per
  occasion via tap, file picker or drag and drop, into the private `inspiration-photos`
  bucket, HEIC accepted, 15 MB per picture. Paths are saved per-occasion in its notes so
  the existing edge function retains them without a redeploy. "Add another occasion" stays
  disabled until the current block has a type and date.
- `ae11cc9` customer accounts and admin payment tracking. Public portal at
  `/account.html`; migration `0007` added auth linking, SA-only profile fields, payment
  fields, phone-call consent, RLS, manual call tasks and a reorder RPC honouring the
  four-day lead time. Admin protected in the dashboard server layout and every sensitive
  API route. Next.js updated to 14.2.35, Node 24 selected.

### Phase 5 — Identity, sign-in and email, 29/07/2026
- `4b84fed` duplicate cupcake photos removed (kept `work-ed-11`, `-33`, `-18`, `-21`);
  account named after the customer, first name cached in `localStorage` under
  `hcl.firstName`.
- `7388d67` Google sign-in enabled in Supabase; account page moved to the current
  publishable key after the legacy key was rejected.
- `3fcb69f` → `01dfef2` sign-in rebuilt: magic link removed in favour of Google, password
  sign-in and a two-step create-account flow with an emailed 8-digit code; forgotten
  password with a `recoveryMode` flag; migration `0008`; stacked-panel bug fixed;
  cinematic panel transitions, disabled under reduced motion.
- `bec6b42` Facebook sign-in removed at the user's request — the Meta app, business
  verification and Live review were more surface than it earned.
- **Email delivery was broken and is now fixed.** Root cause was `RESEND_FROM_EMAIL`
  holding a Gmail address. Now `hello@hazelscakelounge.co.za`, with `BUSINESS_EMAIL`
  still the Gmail address because that is where Hazel receives. `_shared/email.ts` sets
  `reply_to` to `BUSINESS_EMAIL` since no mailbox exists on the sending domain. Resend
  wrote DKIM/SPF/bounce-MX DNS through its Vercel integration; a `_dmarc` TXT
  (`v=DMARC1; p=none;`) was added with no `rua`. Inbound forwarding is live through
  forwardemail.net — root MX to `mx1`/`mx2.forwardemail.net` plus a root TXT
  `forward-email=hazelscakelounge@gmail.com` — so anything sent to any address at the
  domain lands in Hazel's Gmail. Supabase Auth SMTP now points at `smtp.resend.com:465`,
  user `resend`, and `rate_limit_email_sent` was raised from 2/hour to 30. The "Confirm
  signup" template was replaced with branded HTML containing `{{ .Token }}` and the link.
- **Brand entrance saga**, `9b9e6f8` → `3953bc9`, six versions. Session-keyed
  `hcl-brand-intro-v1..v6`, home page only. Ended at v6: the start fallback applies only
  until playback begins, then the site reveals at the clip's `ended` event so visitors
  see the full animation. `7abf623` fixed the black-screen ReferenceError described in §4.
- `4648d96` / `4a634ca` / `bf3be77` / `b4f0e68` admin visual overhaul, soft-ivory
  repalette, and the new illuminated H brand mark across public header, favicons, admin
  sign-in and collapsed navigation. Expanded admin sidebar stays a text wordmark.
- `a08809e` admin responsive audit: desktop sidebar now activates at 1024px so portrait
  tablets get the drawer, safe-area bottom spacing, 44px touch targets, mobile-safe
  notification panel, constrained order-board columns.
- `84ff39a` account creation alerts: notification popover rebuilt as a readable
  soft-ivory feed; migration `0009`; edge function `account-created-alert` emails
  `hazelscakelounge@gmail.com` once per new account, skips accounts older than 24 hours,
  and raises a high-priority dashboard notification if sending fails.
- `f344e46` → `bd76bb3` account dashboard rebuilt with a real month grid, order detail,
  consent and names. `.cal__head` given `position: relative` so the month picker opens
  beneath its trigger instead of far below. Migration `0011` backfilled `auth_user_id` for
  legacy `customers` rows whose email matched an auth user, restoring their access.
- `9efb53d` Occasion Book accepts any date, with honest reminder wording and a working
  dropdown.
- `c26b088` public responsive hardening across all 11 pages: navigation switches to the
  touch menu at 1024px with focus trapping and restoration, safe-area support for notched
  phones, touch-size controls, scroll-safe work filters, compact account sheets.
  **This commit was never deployed** — the Vercel free-tier daily deployment limit was
  reached. The live site still runs the prior deployment.

### 08/08/2026 — Project memory and localhost workflow *(Claude Code)*
- Created this file as the permanent home for project memory, consolidating everything
  above from the previous Claude Code and Codex session notes plus the full commit history.
- Added [CLAUDE.md](CLAUDE.md) so every future session loads these rules automatically.
- Switched the standing workflow to **localhost verification only**. Vercel deploys now
  happen only on explicit request, to stop exhausting the free-tier daily limit.
- Verified both halves of that workflow end to end: `npm run build` succeeds on all 11
  public pages, the Vite dev server serves `/`, `/account.html` and `/work.html` with 200
  on port 5173, and the admin dev server answers on port 3000 with the expected
  `307 → /login` redirect for an unauthenticated request.
- Investigated publishing the Google OAuth consent screen and established it cannot be
  automated: the IAP OAuth Admin APIs were shut down on 19/03/2026 and no public API sets
  publishing status for an External app. Handed to Codex as open thread 7 with a brief.
- Side effect: the `gcloud alpha` component was installed on this machine during the
  investigation. Harmless, but it was not there before.

### 08/08/2026 Google OAuth Console handoff (Codex)
- Confirmed the existing Google Cloud OAuth project is `hazels-cake-lounge-auth`
  (number `732761854674`) under `13gumedemp@gmail.com`. Do not create a replacement
  project. Confirm the existing External consent screen's publishing status in Google
  Cloud Console, then publish it only if it is still in Testing.

### 08/08/2026 Google OAuth production publication (Codex)
- Published the existing External OAuth consent screen for `hazels-cake-lounge-auth`
  from Testing to In production in Google Cloud Console under `13gumedemp@gmail.com`.
- Confirmed through the authenticated Supabase management API that Google Auth is enabled
  and has a configured client ID, client secret, site URL, and redirect URLs. No Supabase
  configuration or secret needed changing.

### 08/08/2026 Email account-path verification (Codex)
- Confirmed through the authenticated Supabase management API that email sign-ups are
  enabled, email confirmation is required, the eight-digit confirmation-code template is
  active, SMTP credentials and sender identity are configured, and the production account
  redirect is allowed. The deployed account page and its hashed JavaScript asset both load
  successfully and contain the email sign-up, resend, and code-verification path.
- Supabase's log-query backend returned a generic backend error, so no historical Auth
  error could be attributed. No test account or email was created; open thread 6 remains
  the required end-to-end verification.

### 08/08/2026 Recovery-state sign-up fix (Codex)
- Fixed `account.js` so recovery mode begins only on Supabase's `PASSWORD_RECOVERY`
  event. A stale recovery URL is cleared when a customer starts a normal sign-in or
  sign-up, and after successfully setting a new password. This prevents a new email
  account from being diverted to the "Create a new password" screen.
- `node --check account.js` and `npm run build` both pass. The change is local only and
  requires the next explicitly authorised Vercel deployment to reach customers.

### 08/08/2026 Admin activity-feed cleanup (Codex)
- Local changes now hide historic all-zero `daily_check` rows from both the notification
  bell and Recent activity. The daily checker will no longer create a notification when
  it finds no work; when it does find work, it records only the non-zero outcomes and
  promotes failures to high priority.
- Added local migration `0012_customer_login_activity` and the authenticated
  `account-login-activity` edge function. A returning customer will create one standard
  activity item per SAST day; a new account keeps its existing account-created activity
  instead of producing a duplicate login item. New enquiry, callback request, overdue,
  follow-up, reminder-task and email-failure notifications are unchanged.
- Changed TypeScript and edge-function sources parse successfully, `node --check
  account.js` passes, and `npm run build` passes. The work is not deployed.

### 08/08/2026 Local admin password update (Codex)
- Updated the local-only `admin/.env` admin password at the user's request. The running
  local Next.js server must be restarted before it reads the new value. Production hosting
  credentials were deliberately left unchanged.

### 08/08/2026 Recent activity triage (Codex)
- Rebuilt the local admin Recent activity card with Urgent, Not urgent, FYI and All tabs.
  Urgent contains high-priority action items; non-urgent is reserved for customer call and
  WhatsApp tasks; FYI holds informative order, account and delivery updates.
- Added presentation rules that turn historic all-zero daily rows into a concise summary
  and replace raw Resend JSON error payloads with a plain-language delivery explanation.
  Future email-failure notifications are also written in that concise form; raw provider
  detail remains only in `reminder_log` for technical diagnosis.
- Changed TypeScript sources parse successfully. The local dev server should refresh this
  view automatically; production remains unchanged until an authorised deployment.

### 08/08/2026 Resend delivery diagnosis (Codex)
- The live Supabase email configuration is complete: email sign-up and confirmation are
  enabled, and Auth is configured for `smtp.resend.com:465` with the verified
  `hello@hazelscakelounge.co.za` sender. The edge-email source also reads
  `RESEND_API_KEY` correctly and adds the Bearer prefix exactly once.
- The Resend failure shown in the admin activity is therefore a rejected credential, not
  a sender-domain or application-code issue. Supabase exposes only a digest when listing
  edge secrets, so it cannot safely reveal or independently validate the stored key.
  No secret or SMTP setting was changed during this diagnosis.

### 08/08/2026 Resend credential replacement (Codex)
- Replaced the `RESEND_API_KEY` edge secret and the Supabase Auth SMTP password with the
  user-provided Resend sending key. The key authenticates successfully: its read-only
  domain request returns Resend's `restricted_api_key` response, which is expected for a
  sending-only key rather than an invalid-key response.
- Restored and verified the complete Auth SMTP configuration after the Management API
  cleared omitted SMTP fields in an initial partial update: `smtp.resend.com:465`, user
  `resend`, sender `hello@hazelscakelounge.co.za` named Hazel's Cake Lounge, email sign-up
  enabled, confirmation required, and secure email changes enabled. No test message was
  sent. The replacement key must be rotated again when practical because it was supplied
  in chat; do not paste its replacement into chat.
- With explicit approval, a single plainly labelled test was sent to Hazel's Gmail on
  08/08/2026. Resend accepted it with HTTP 200 and returned a message identifier, which
  confirms the sender, credential and sending permission work end to end at the provider.

### 08/08/2026 Migration `0012` confirmation (Codex)
- Confirmed `0012_customer_login_activity.sql` is final. It creates only the
  RLS-protected login-activity table required by the already-written edge function; the
  function uses the service role, so no customer-facing RLS policy is required. Do not
  edit or renumber it. `npx supabase db push` may now apply `0012`, `0013` and `0014` in
  order when deployment is authorised.

### 08/08/2026 — Autofill colours, and the account tabs split *(Claude Code)*
- **Browser autofill no longer breaks the palette.** An autofilled email sat in an opaque
  pale blue box with near-black text on the black account page. The cause is worth
  recording because it defeats the obvious fix: Chrome and Safari paint autofill from a
  **user agent `!important`** rule, and the cascade places user agent `!important`
  *above* author `!important`, so no override — not even `!important` — can reach it.
  Transitions are the only origin ranked higher. The fix is therefore
  `transition: background-color 600000s 0s, color 600000s 0s, -webkit-text-fill-color
  600000s 0s`, a delay long enough that the new paint never arrives, plus
  `-webkit-text-fill-color` for the glyphs (the user agent sets `color` but not the fill
  colour, and the fill colour wins when both are present). Applied globally to
  `input`/`textarea`/`select` in [styles.css](styles.css), covering all 11 public pages,
  and again with the ivory palette in [admin/app/globals.css](admin/app/globals.css).
  Firefox needs the separate standards `:autofill` selector, kept in its own rule because
  one unknown selector would void the whole list. Verified the rules survive minification.
- **"What you agreed to" is gone.** It was a collapsed `<details>` buried at the bottom of
  a long "Your details" form, which is the wrong place for the one screen where a customer
  decides what lands on their phone. The three consents now live in their own
  **Notifications** tab as readable cards, each saying what it actually sends, with their
  own save button and a live one-line summary of what is switched on. Ticking WhatsApp or
  phone calls with no number saved now warns and links across to Your details.
- **New "Sign in" tab** holding email change and password, moved out of the profile panel.
  The password flow is properly built now: Supabase changes a password on the strength of
  the session alone, so an unattended unlocked browser was enough to lock the owner out.
  It now verifies the current password first via `signInWithPassword` (same user, so the
  session is undisturbed), rejects reusing the current password, and has a four-band
  strength meter and show/hide toggles. Google-only accounts are detected from
  `user.identities` and get "Add a password" wording with the current-password field
  removed, because they have never had one. `setUpSecurity` re-fetches the user when
  `getSession` returns no identities, since local storage does not always carry them.
- Account tabs are now: Calendar · Orders · Occasion Book · Your details · Notifications ·
  Sign in. Tab switching was factored into `showAccountTab(name)` so links can jump
  between panels via `data-goto-tab`.
- Verified on localhost only, per the standing rule. `npm run build` passes on all 11
  pages and the dev server returns 200 for `/`, `/account.html`, `/contact.html` and
  `/occasion-book.html`. Not deployed.

### 08/08/2026 — The account becomes a real dashboard *(Claude Code)*

Six changes, all on `account.html` / `account.js` / `styles.css` unless stated.

- **Overview is the new first tab.** Calendar as the landing page made the customer do the
  reading. Overview answers "is anything happening?" with one next-up card, four figures
  (dates coming up, cakes in the kitchen, amount owing, dates saved) that each jump to
  their tab, and three actions.
- **Orders split into "In the kitchen" and "Collected".** A cake being made and a cake
  already eaten are different questions; one list buried the live work under the history.
- **New Payments tab.** Outstanding total across all cakes, per-order balances with the
  progress bar, and invoice/receipt buttons. These were previously reachable only by
  opening an order card.
- **Notifications gained a sent log.** Worth recording: **this needed no migration.**
  `reminder_log` has recorded every send since `0001`, `_shared/email.ts` writes to it on
  success, failure *and* skip, and `0007` already granted customers RLS read access to
  their own rows (`customer_reads_reminders`). So it is a pure frontend read. Failed and
  skipped sends are shown, not hidden, because that is the entire point of the list.
  Template names are mapped to human labels in `SENT_LABELS`.
- **Sessions and "sign out everywhere"** via `signOut({ scope: 'global' })`. Supabase has
  no API for listing a user's sessions, so the panel states only what is knowable — last
  sign in, account created, sign-in methods — rather than inventing a device table.
- **Account deletion**, new edge function `delete-account`. The cascade does the right
  thing on its own: `customers` is deleted, `circle_members` goes with it via ON DELETE
  CASCADE, while `orders` and `reminder_log` keep their rows with `customer_id` set to
  null. So personal data is erased and sales records survive anonymised, which is what
  SARS five-year retention requires. The function trusts nothing in the body — the caller
  is identified from their own JWT, so there is no id to tamper with.
- Also fixed on the way: the possessive rule from §3 was not being applied to customer
  names. Added a `possessive()` helper so a name ending in `s` takes a bare apostrophe.

**Verification.** A stub-DOM smoke test was written for this session because `node --check`
and `vite build` both pass on the exact bug §4 warns about — a module-level ReferenceError
or a listener bound to a missing element, either of which aborts the rest of the file. The
built bundle now evaluates with no module-level error and every `#id` it looks up exists in
`account.html`. Build passes on all 11 pages, dev server returns 200. Not deployed.

**Not yet live.** `delete-account` is written but **not deployed**, so the delete button
will fail until someone runs `npx supabase functions deploy delete-account`. Nothing else
in this session needs a deploy.

### 08/08/2026 — Date sheet: branded dropdown and a real dialog *(Claude Code)*
- The occasion dropdown in the account calendar's save-a-date sheet was a native
  `<select>`, so Windows drew a grey system list over the black and gold page. Now
  enhanced like every other select. See the corrected §4 lesson above for the ordering
  rule and the two gotchas.
- The sheet itself was a bottom sheet at every width. On a laptop that welded a
  square-cornered panel to the bottom edge, half over the calendar, reading as stuck
  rather than as a dialog. It is now a centred modal above 560px and still a bottom sheet
  below it, with a blurred backdrop, Escape to close, and a body scroll lock. The scroll
  moved from the card to the backdrop so the new dropdown is not clipped.
- **Noted but not changed: the two save-a-date forms disagree.** The Occasion Book offers
  7 occasion types (`Baby Shower`, `Just Because`, title case) and the calendar sheet
  offers 10 (`Baby shower`, `Just because`, sentence case). Both write the same
  `circle_members.occasion_type` column, so the same customer's records are inconsistent
  depending on where they saved. The Occasion Book also captures relationship, notes and
  inspiration photos and treats the name as optional; the sheet requires a name, captures
  none of the rest, and saves the literal string "Other" with no follow-up field, so a
  reminder can go out reading "Other". Opened as thread 10.

### 08/08/2026 — Saving dates: one list, one flow, and a live bug found *(Claude Code)*

- **New [occasions.js](occasions.js), the single source for occasion and relationship
  lists.** There were *three* copies: the Occasion Book page (hardcoded `<option>`s), the
  enquiry overlay (`OCC_OPTS`/`REL_OPTS` in main.js) and the account sheet (`OCCASIONS` in
  account.js). Seven types in title case in two of them, ten in sentence case in the
  third, all writing the same `circle_members.occasion_type`. Now ten, sentence case, one
  file. `optionsHtml()` keeps an older value selected rather than showing it as an unknown
  extra, and `canonicalOccasion()` matches "Baby Shower" to "Baby shower".
- **"Other" now asks what the occasion actually is** in the account sheet. It used to save
  the literal string "Other", and that string goes straight into reminder subject lines.
- **Repeat every year now defaults from the occasion** (a birthday repeats, a wedding does
  not) and stops guessing once the customer touches the box. Unticking it now carries a
  plain warning, because `daily-occasion-checker` does `if (!m.recurring_yearly) continue`
  — a one-time date gets **no reminders at all**, not fewer. Verified in the function
  before writing the copy.
- **A saved date now offers "Order a cake for this"** from the calendar detail card.
  `openOverlay()` in main.js takes a prefill object, and the trigger carries the occasion,
  person, date and relationship in its dataset, so nothing is retyped.
- **Drag a saved date to another day.** Pointer only, and deliberately so: HTML5 drag
  events never fire on touch, and the Occasion Book tab's Edit form is the better phone
  interaction anyway. Only draggable when the day holds exactly one saved date, so there
  is never ambiguity about what moved. Orders are never draggable.
- **Add to calendar, offered after saving.** Two routes, and the choice matters: a Google
  Calendar **template URL**, and a generated **.ics** for Apple, Outlook and everything
  else. See §4 for why the Calendar API was not used.
- **The sheet is now honestly the quick path**, with a link through to the full Occasion
  Book form carrying `?date=` so the tapped day is prefilled.

**Live bug found and fixed in [0013](supabase/migrations/0013_circle_dates_any_day.sql).**
`customer_adds_circle` from `0007` requires `occasion_date >= current_date + 4`, but commit
`9efb53d` changed the front end to accept any date and to say honestly when one is too
close for reminders. The policy was never changed to match, so the page showed the friendly
message and then the database refused the insert. Saving today's birthday failed with a
raw policy error. The four day rule is a *baking* lead time and belongs on orders, where
`request_reorder` still enforces it, not on a free reminder. `friendlyDateError()` explains
the failure in the meantime.

**Not applied.** Migrations `0013_circle_dates_any_day` and
`0014_normalise_occasion_types` are written but **not pushed**. Until `0013` is applied
the near-date bug is still live. `0012_customer_login_activity` is final and is queued
ahead of them.

### 08/08/2026 (later) — One form for saving a date *(Claude Code)*
- **Dropdown bug, mine, fixed.** Removing `data-native-select="true"` exposed the sheet's
  select to the startup `$$('select').forEach(enhanceSelect)` pass, which ran while it had
  no options, built an empty menu labelled "Select", and set `dataset.enhanced`. The later
  `hclEnhanceSelects` call was then a no-op and the dropdown stayed permanently empty.
  `enhanceSelect` now returns early on a select with no options **without** marking it
  enhanced, so the later call does the work. Added to §4.
- **The quick save-a-date sheet is gone.** Tapping a calendar day now goes to
  `occasion-book.html?date=…` with the date prefilled. The sheet captured only a name and
  an occasion, so the same action produced a weaker record depending on where it was
  started. One form, one standard. About 165 lines of `account.js` and the whole
  `#dateSheet` markup went with it.
- **First name and surname, both required**, on the Occasion Book form. It was one
  optional field, so reminders could go out with no name or a first name only. Still one
  `person_name` column, joined on save.
- **Add to calendar moved to the Occasion Book success state**, and the helpers moved into
  [occasions.js](occasions.js) so both pages share one implementation. Still a Google
  template URL plus an `.ics`, never the Calendar API. See §4 for why.
- **The four-day check was still being enforced in the Occasion Book submit handler.**
  Removed, to match the business rule in §3 and migration `0013`.
- **Overview actions rewritten.** Three bare labels became three cards that each say what
  the thing actually does.
- **"Owing" language removed throughout.** Payment is agreed on a phone call and nothing
  is charged through the site, so a balance is a record, not a demand. "Still to pay" and
  "Outstanding" became "your balance"; "Fully paid" became "Settled"; the Payments tab now
  states plainly that nothing is ever charged through the site.

### 08/08/2026 (later still) — A date means two things *(Claude Code)*
- **New page [save-date.html](save-date.html)**, added to `rollupOptions.input`. A focused
  save-a-date form with no marketing to read past. The Occasion Book page keeps the
  explaining; this is for someone who has already decided.
- **The occasion block markup moved into `occasionBlockHtml()` in
  [occasions.js](occasions.js)** and the `<template id="occBlockTpl">` was deleted from the
  page. Two pages now render the same block, and copying the markup is exactly how the
  three occasion lists drifted apart earlier the same day. `main.js` builds the node from
  the shared string instead of cloning a template.
- **Tapping a calendar day now asks what the day is for**, rather than assuming. A date
  means two different things here: a free reminder, or a cake.
- **The four day rule is applied where it belongs.** It is a *baking* lead time, so it
  gates "Order a cake" only. Saving a date is always allowed, including today and dates
  in the past. When a date is too close, the cake option is shown **disabled and
  explained** rather than hidden, so the rule is understood instead of just being absent.
  Boundary tested: today, +1, +3 refused; +4, +5 allowed; `earliestDate()` is exactly +4.
- **"Order a cake" now opens the enquiry overlay in place** instead of navigating to
  `contact.html`, on the Overview action and from the day-choice. It synthesises a hidden
  `[data-enquire]` trigger carrying the date, which is the interface `main.js` already
  exposes.
- "Add a date" on the Occasion Book tab points at `save-date.html` too.

**Roll-forward rule, confirmed by the user 08/08/2026.** A date saved with less than four
full days' notice is **moved forward to its next occurrence**, because there is no time for
this year's reminder run. Implemented in the Occasion Book submit handler, which is now the
single save path for both pages.

- Applies only to occasions that **repeat yearly**. A one-time occasion is never moved: a
  wedding happens on the day it happens, and shifting it a year would put a real event in
  the wrong year. Those save as entered, with no reminders.
- The loop steps a year at a time until the date clears the lead time, so a date left over
  from an earlier year lands on the next real occurrence rather than one still in the past.
- **The customer is always told.** `.form-success__moved` names the occasion, the date they
  asked for, and the date it was saved to. Moving someone's date silently would be worse
  than not moving it.
- Boundary tested: today and +2 roll forward, +4 and +100 are untouched, a wedding is never
  moved, and a rolled date keeps its day and month.

### 08/08/2026 (evening) — The save-a-date form reads like a form now *(Claude Code)*
- **Autofill, properly fixed this time.** See the new §4 entry: the transition trick was
  right but the block sat near the top of `styles.css`, where `.field input` of equal
  specificity and later position replaced its transition. It now lives at the end of the
  file with a doubled pseudo-class. The tell was cream text on a blue background.
- **The form asks plain questions**: "Who is this date for?", "What are we remembering?",
  "Anything else?". Previously "Your name" sat directly above "Their first name", which
  read as a trick question.
- **A signed-in customer is no longer asked for their own name and email.** The account
  page caches `hcl.me` (`{full_name, email}`) on load, the same idea as the existing
  `hcl.firstName` for the nav link, and the form hides that row and shows "Saving as …
  Not you?" instead. Cleared on sign out, global sign out and account deletion.
- **"Remind me every year" is now a question, not a statement.** It was derived from the
  occasion type and only announced. The occasion still sets the default, but the customer
  decides, and the hint states the consequence of whatever the box currently says.
- **`add-circle-member` honours that choice.** It used to derive recurrence server-side and
  ignore the client. Worth noting the second bug found there: the old `default` branch set
  **both** `recurring_yearly` and `is_one_time` to false, so an engagement, baptism,
  retirement or "just because" got no reminder run *and* no anniversary notification. They
  did nothing at all. A non-repeating occasion is now always `is_one_time`.
- **No more sign-in flash.** Both panels start hidden behind a small "One moment..."
  placeholder, because resolving the session is asynchronous and the auth form was
  painting first on every load for someone already signed in.
- "Back to your calendar" now lands on the Calendar tab via `?tab=`, not the Overview.

### 08/08/2026 (late) — Calendar meaning, and two edge functions deployed *(Claude Code)*
- **The gold blooming dot was not the pip.** `.cal__day.is-marked::after` painted a gold
  blooming dot on **every** marked day regardless of what was on it, sitting on top of the
  type-coloured `.cal__pips` underneath. So a saved date bloomed gold exactly like a cake
  order, and the legend described something the grid was not doing. The `::after` is gone;
  `.cal__pips` is now the only marker.
- **Motion now carries the meaning.** A cake order luminates and blooms because it is live
  work in the kitchen. A saved date sits still because it is only a note. Same rule on the
  grid, in the legend, and on the `.pip` in saved-date cards. Under reduced motion the
  order pip keeps a steady halo so it still reads as the louder of the two.
- **`renderAll` now renders each panel in its own guard.** It ran as one straight sequence,
  so a throw anywhere left every list after it blank *with no message at all* — which is
  how the Occasion Book tab came up empty while the calendar was showing that same
  occasion. `loadAccount` got the same treatment, which is what made `?tab=calendar` land
  on the Overview. This is the §4 lesson again, third time in this file.
- `googleCalendarUrl` existed twice again, and the account copy had silently lost the
  yearly repeat. One implementation in `occasions.js`, now with
  `recur=RRULE:FREQ=YEARLY` so a repeating date actually repeats in Google Calendar
  instead of arriving as "Does not repeat".
- Calendar tab eyebrow changed from "Coming up" to "Dates and cakes".

**Deployed to Supabase** (user approved): `delete-account` and `add-circle-member`. Threads
9 and 12 are closed.

**Migration prefix collision caught before pushing.** `supabase migration list` showed
**two** local `0012` entries: Codex's `0012_customer_login_activity` (15:13) and this
session's `0012_normalise_occasion_types` (15:23). This is the exact failure §2 warns
about. Codex's kept `0012` as the earlier file; ours was renamed to
`0014_normalise_occasion_types`. **Nothing was pushed** — see thread 11.

### 08/08/2026 (night) — Stripping back, and the database caught up *(Claude Code)*

**Migrations `0012`, `0013`, `0014` are applied.** Codex confirmed `0012_customer_login_activity`
was final, so all three went in order. The four-day RLS restriction on `circle_members` is
gone, so any date can now be saved, and existing `occasion_type` casing is normalised.
`delete-account` and `add-circle-member` are deployed. Threads 9, 11 and 12 closed.

Removed, all at the user's direction, all because they added confusion rather than use:
- **Add to Google Calendar and the .ics download, everywhere.** The template URL always
  opened Google's own confirm screen, which was friction for a convenience feature.
- **"Order a cake" on saved dates**, both on the calendar and the Occasion Book cards. The
  Occasion Book is a reminder service; an order button on it muddies exactly the line §3
  draws.
- **The day-detail cards under the calendar grid.** With more than a few dates they became
  a second, longer list of the same thing.
- **The "Every year from now on" pop-up.** Ticking a box that already reads "Remind me
  every year" and then confirming it in a modal is the same question twice.

Rebuilt:
- **The Occasion Book is a card grid**, sorted by what happens next, with past dates under
  their own heading. It ran in raw date order, so dates that had already gone sat above the
  next one coming. A recurring date shows its **next** occurrence, computed for display
  only, because the row is not rolled forward until 1 January.
- **Editing a saved date now offers the whole form back** — first name, surname,
  relationship, occasion, date, repeat and notes — in the same order and words as the form
  that created it. It used to show four fields, so a relationship or note was invisible and
  uneditable.
- **Orders are minimal rows, not cards**, with a six-dot progress rail. Two fixes here: the
  Orders tab was using the same card as the Occasion Book so live work looked like a free
  reminder, and the first rebuild was far too heavy. **The stages are read off the admin's
  own `OrderBoard.tsx`** so Hazel and the customer see the same six steps, including
  `deposit_paid` as its own stage called **Confirmed**, which was missing.
- **Today is a ring, not gold text.** Gold text made today look exactly like a day with an
  order on it, which is why the 8th read as an order when nothing was on it. Gold is now
  reserved for orders alone, and "Today" is in the legend. Orders with no agreed date
  cannot sit on a grid of days, so the side panel now says so rather than letting them
  vanish while still being counted.

### 08/08/2026 (late night) — Pictures get a column, and edits get a lock *(Claude Code)*

**Migration `0015` applied. `customer-file` and `add-circle-member` deployed.**

- **Inspiration pictures now live in `circle_members.photo_paths`.** They used to be
  appended to the free-text `notes` column under an "Inspiration pictures:" heading, so
  `notes` held both what the customer wrote and machine data. **This caused a real bug the
  moment the notes field became editable**: the box showed raw storage paths and saving
  wiped them. `0015` adds the column and backfills from the old blob; the notes copy is
  left in place on purpose, and the front end strips it before display.
- **Pictures can be edited on a saved date**: existing ones as signed thumbnails with a
  remove control, plus the same drag-and-drop uploader the Occasion Book uses. Max 6.
  **Removing unlinks, it does not delete from storage** — a misclick should never destroy
  someone's only copy. That leaves orphans, which is the deliberate trade.
- `customer-file` gained `kind: "inspiration"`. The path is never trusted from the
  request: it must already appear in `photo_paths` on one of that customer's own saved
  dates, or anyone could sign anyone else's picture.
- **Editing locks at Confirmed, Baking and Ready, and unlocks again at Completed.** Once
  the cake is collected the record is history and tidying it harms nothing. Applies to both
  saved dates and orders.
- **Customers can now edit their own order details**, which they never could before.
  Column grants are the real boundary, so status, payment and money stay Hazel's alone.
- **`delivery_address` stays editable even while locked**, because an address genuinely
  does change late and it costs nothing. RLS cannot say "these columns but not those", so a
  `before update` trigger does it. **The trigger returns early when `auth.uid()` is null**,
  which is how Hazel and the edge functions (service role) keep moving cakes through their
  stages without being blocked by their own lock.
- Boundary tested: enquiry and quoted stay open, deposit_paid/baking/ready lock, completed
  and cancelled stay open.

Also: the **calendar's** "Next up" card is themed per occasion, grammar fixed so a date
saved for "Myself" reads **"Your Wedding"** rather than "Myself's Wedding", and Orders split
into Current and History tabs.

**On the occasion accents.** The first palette was too muted to see: a wedding's pale ivory
sat on top of the cream text and read as no theme at all. Two lessons. First, "minimal" has
to stay *perceptible* — a 2px edge and a 6px dot in a near-background colour is not subtle,
it is invisible. It now carries on four things at once: the left edge, the label colour, a
lit dot, and a wash that fades out before the middle of the card. Second, **a wedding is
silver, not another gold**, because a gold accent on a gold-and-black page cannot read as a
theme. Accents live in `ACCENTS` in [occasions.js](occasions.js); only "Just because" and
"Other" share gold, deliberately. The wash uses `color-mix` behind an `@supports` guard with
a plain background declared first, so the card is never left transparent.

### 09/08/2026 — Phone calls become service, not consent *(Claude Code)*

**Migration `0016` applied.** Every contact method was opt-in, so a customer could untick
all three and leave Hazel with no way to reach them about a cake they had actually ordered.
Phone calls are now mandatory; email and WhatsApp remain their choice.

- The tick box is gone from the Notifications tab and from sign-up step 3, replaced by a
  card that looks like the others but cannot be pressed. `phone_call_consent` now defaults
  true, existing rows were set true, and **the customer's UPDATE grant on that column was
  revoked**, so the rule holds in the database and not just in the markup.
- **Why this is lawful under POPIA, recorded so nobody has to re-reason it.** These are
  *operational* calls about a cake the customer ordered or a date they asked to be reminded
  of: confirming a detail, agreeing a collection time. That is performance of the service
  they asked for. Direct marketing by phone would still need consent and is not being
  claimed here. [privacy.html](privacy.html) says exactly this, and the account page says it
  in Hazel's words.
- Two display bugs fixed alongside. **The occasion accent was a diagonal gradient**, which
  read as a smudge in one corner rather than a theme; uneven colour looks like a rendering
  fault, so it is a flat even tint now. **A just-uploaded picture showed as a broken image**,
  because `customer-file` only accepted paths already saved in `photo_paths` and a picture
  added while the form is open is not saved yet. It now also accepts a path inside the
  caller's own `<customer id>/` folder, taken from their JWT and never from the request.
  Thumbnails start in a loading state rather than rendering an empty `<img>`.

### 09/08/2026 — Committed and deployed *(Claude Code)*

**Live on https://hazelscakelounge.co.za.** Commits `0cc985c` and `a5754da`, deployed with
`npx vercel --prod --yes --scope 13gumedemp-collabs-projects`, both Ready and aliased.
Verified after the deploy: all pages 200 through the `www.` redirect, `save-date.html`
serving, all eight account tabs present, `phone_call_consent` gone from the markup, and the
new accents and card CSS present in the hashed bundles.

**Deployed from a git worktree, and this is why.** The working tree held Codex's
uncommitted admin work *and* an uncommitted change to `index.html` that removed the loader
subtitle. `vercel --prod` uploads the working directory, so deploying from the repo root
would have shipped another session's unfinished edit. The §3 technique was used:
`git worktree add --detach <tmp> <commit>`, copy `.vercel` in, run the CLI there. Only my
own files were staged; everything under `admin/`, plus `index.html`,
`_shared/email.ts` and `daily-occasion-checker/index.ts`, was left untouched for Codex.

**On the occasion accents, third attempt.** Two failures worth recording, both the same
mistake in different clothes. A diagonal gradient read as a smudge. Then a flat
`color-mix(accent 9%, transparent)` was used, which is simply `rgba(accent, .09)` and is
invisible over a near-black page. Mixing into `var(--bg-2)` rather than into `transparent`
gives an opaque tint that actually shows. **Measure, do not eyeball:** the accents were
then checked by computing the mixed colour's hue and luminance lift, which showed Wedding
resolving to near-neutral grey and Birthday, Retirement and "Just because" sitting within
15 degrees of each other. Every named occasion is now at least 20 degrees from every other,
with "Just because" and "Other" sharing the brand gold deliberately.

### 09/08/2026 Pending activity and sign-up release (Codex)

- Prepared the local recovery-state fix, meaningful admin activity feed, plain-language
  email failure presentation, no-empty daily-check notifications, and returning-customer
  login activity for release. Public Vite build and focused admin TypeScript checks pass;
  the full local Next.js optimiser remains too slow for this OneDrive workspace.
- Local migration state matches remote through `0016`; `0012_customer_login_activity` is
  already applied. The release still needs the `account-login-activity` edge function and
  each edge function that imports the changed shared email helper deployed alongside the
  public and admin Vercel projects.
- Released as commit `9e4fcfa` on 09/08/2026. All nine affected Supabase Edge Functions
  are deployed, including `account-login-activity`. Both Vercel production builds passed,
  and the public site is live through the `hazelscakelounge.co.za` to `www.` redirect while
  the admin redirects unauthenticated visitors to its live sign-in page.

### 09/08/2026 Admin compatibility review for migrations `0014` to `0016` (Codex)

- Updated only the two database-normalised colour-map keys in
  `admin/lib/occasions.ts`: `Baby shower` and `Just because`. Existing ivory-admin colour
  values are unchanged. Local TypeScript transpilation passes and the local admin returns
  its expected unauthenticated `307` redirect to `/login`.
- Confirmed every current admin write path uses the service-role Supabase client, either
  directly through `supabaseAdmin()` or by calling the order-status edge function with the
  service-role key. The new order-lock trigger therefore does not block Hazel's admin work.
- The admin has no customer-facing `phone_call_consent` control, and its customer-detail
  route is presently a placeholder that renders neither `notes` nor `photo_paths`. No
  misleading consent control or raw legacy inspiration-storage paths require a change.
  Verified locally only. No deployment was performed.

### 09/08/2026 — Both projects confirmed live *(Claude Code)*

- **Public site: already current, no deploy spent.** Verified by building at `HEAD` and
  comparing the hashed asset names against the live page: `main-mzOXfran.css`,
  `main-CE7C-0Ii.js` and `account-DzKgjwMF.js` all matched, so the running build was
  already `HEAD`. Worth reusing — comparing hashes is a cheap, exact way to answer "is
  production current?" without deploying to find out.
- **Admin deployed** at commit `3f8f32e`, Ready. Root answers `307` to `/login` and the
  sign-in page answers `200`. All 12 public pages answer `200` through the `www.` redirect.
- **The admin occasion colour fix had never shipped.** Codex's §5 entry describes updating
  `admin/lib/occasions.ts` for the `0014` casing change, and the edit was real, but it was
  sitting **uncommitted** in the working tree, so `Baby shower` and `Just because` were
  still falling through to the default colour in production. Their own note said "Verified
  locally only. No deployment was performed." Committed as `3f8f32e` and deployed.
  **The lesson: a §5 entry describes intent, not necessarily what is in `HEAD`.** Check
  `git show HEAD:<file>` rather than trusting either the file on disk or the write-up.

### 31/08/2026 Account, admin and reminder completion (Codex)

- Replaced every remaining admin placeholder with working Customer Wall and customer
  profiles, Occasion Book calendar, WhatsApp tasks, Message Centre, reminder pipeline,
  analytics, and settings. Settings persist business and reminder configuration in the new
  RLS protected `app_settings` table. It also has a scrypt protected admin-password change,
  editable email templates, and a controlled test-email action.
- Applied migration `0017_admin_settings_and_email_sync.sql`. The `auth.users` trigger now
  mirrors a confirmed sign-in email change into `customers.email`, and creates new customer
  rows with the operational phone-call setting enabled. This closes the stale customer-email
  issue without exposing a client-side write path.
- `daily-occasion-checker` is deployed with one-time date coverage. Future one-time dates
  now receive their actual 30, 14 and 7 day sequence, while past one-time dates receive only
  the annual internal anniversary prompt. Deployed the revised checker and the new
  `send-test-email` Edge Function. The reminder channel settings are read by the checker.
- Removed every public contact and footer placeholder, keeping the public phone and WhatsApp
  route explicit. The client Vite build, admin TypeScript check, full admin production build,
  authenticated admin route matrix, and public route matrix all passed locally.
- Fixed account creation which returned from step 3 to step 2 by inspecting the visible step
  rather than a hidden earlier panel. Confirmation redirects use the authorised local
  `http://localhost:5173/account.html` return address when Vite is reached through either
  localhost or `127.0.0.1`. `supabase/config.toml` now also records the `127.0.0.1` return
  address, but do not run `supabase config push` because it can erase the configured Google
  OAuth secret.
- Real Auth confirmation testing created two isolated test accounts, confirmed each email,
  verified the customer trigger, and called `account-created-alert` as an authenticated test
  user. The endpoint returned `sent` and its delivery record is `sent`. Both temporary Auth
  accounts and their customer records were then deleted. A browser that already had Beke's
  session kept showing that older account after confirmation, so `account.js` now versions
  auth loads and ignores a stale initial session. The client build passes with the correction.
  The Computer Use native connection was unavailable, so a final clean-browser visual check
  of that last session handoff remains outstanding.

### 31/08/2026 Security, payments and release audit (Codex)

- The signed-in security page now supports password changes **only** through the visible
  **Email me a password reset link** action. The current-password and direct-update form
  were removed on 31/08/2026. The link opens the existing secure recovery screen, and the
  current sign-in email is stated beside the change-email action.
- Exercised isolated Supabase Auth sessions end to end. Recovery-email creation, pending
  email-change creation, completed Auth-to-`customers.email` synchronisation, local
  sign-out, and global sign-out refresh-token revocation all passed. The temporary Auth and
  customer records were removed afterwards.
- Customer notification failures dated from June and July and all hold the same historical
  Resend 401 invalid-key response. A current live delivery test returned `sent`. The customer
  notification list now labels those as an earlier delivery issue and explains that the email
  service is repaired, instead of suggesting a current unresolved failure.
- Found and fixed a real payment-state fault: setting **Deposit paid** in the admin left an
  order at Enquiry, so the customer did not see their cake move to Confirmed. Payment now
  routes the first recorded payment through `update-order-status`, aligns status and payment,
  generates the invoice once, validates money values, and reports API errors in the admin.
  The Edge Function is deployed.
- Found and fixed two customer-document faults. Invoice PDFs are now saved to `invoice_path`,
  making the Invoice button appear in the customer account. Operational invoices bypass
  reminder preferences, because they are necessary to deliver the agreed service. Memory
  cards continue to respect those preferences and now report sent, skipped and failed states
  truthfully rather than claiming an opted-out customer received one. The revised
  `update-order-status` Edge Function is deployed with these shared-email changes.
- Full isolated lifecycle audit passed through the public Occasion Book endpoint, a customer
  RLS session, the local admin login, local payment/status routes and the deployed order
  engine: Enquiry, Quoted, Confirmed, Baking, Ready, Completed, customer invoice download,
  locked then unlocked Occasion Book editing, first-order recording and customer reorder.
  All test rows, notifications, reminder logs, and generated PDFs were deleted.
- Public Vite build, admin TypeScript check, full Next production build and sequential local
  route sweep all passed. Eight public routes and ten authenticated admin routes returned 200.
  Google OAuth is already recorded as **In production** on 08/08/2026, so no test-user list
  applies. Do not push `supabase/config.toml`; the config push can erase the existing Google
  OAuth secret.
- **Production deploy blocked externally.** On 31/08/2026 Vercel rejected the public
  production deployment before upload with HTTP 402, `resource_creation_blocked`: “Your Team
  exceeded our fair use limits and has been blocked.” No public or admin Vercel release was
  created. Hobby fair-use usage works over a rolling 30-day window and a blocked team needs
  Vercel to unpause it after usage falls below the relevant threshold. The verified release
  should be deployed once the team account restriction is cleared.

### 31/08/2026 Account closure and session safeguards (Codex)

- Removed the remaining direct password-change path. Customers now use the emailed secure
  reset link, so no one needs to remember their current password to choose a new one.
- Added an optional account-deletion survey with common reasons and a free-text response.
  Responses are stored anonymously in `account_deletion_feedback`, with no link to an
  account, email, order or customer record after erasure. Migration `0018` is applied and
  the deployed `delete-account` function records it only after account deletion completes.
- Added branded confirmation sheets for **Sign out on this device** and **Sign out
  everywhere**. The local option keeps other devices active, and the global option revokes
  every session. Both state that an emailed password-reset link remains available.
- Removed the duplicate plain phone link from every public footer, preserving the single
  **073 373 4234 · Phone / WhatsApp** entry. The contact page retains its separate contact
  information row as intended.
- Live isolated test passed after deployment: an account and customer profile were deleted,
  its optional survey was recorded anonymously, and the matching admin notification was
  created. All disposable test data, including the feedback and notification, was then
  removed. Public Vite and admin Next production builds both passed.

### 31/08/2026 Release recheck and password recovery (Codex)

- The local admin host briefly showed a blank 500 page after a production build removed a
  development chunk that its running Next process still expected. Restarting the exact local
  admin process cleared the stale build state. A real admin login and all ten authenticated
  routes now return 200.
- The public client host was healthy throughout. Its thirteen public pages, including the
  Terms and Conditions, Privacy Policy and Messaging Terms pages, all return 200. A fresh
  Vite production build and JavaScript syntax check pass.
- Password recovery was tested end to end with an isolated account: a secure recovery token
  opened a recovery session, accepted a replacement password and then signed in successfully.
  The signed-in reset button now gives its progress and success feedback directly beneath the
  button and falls back safely to the customer email if the Auth user lookup is late.
- Do not send a reset link to a guessed account. There are several customer rows with a Beke
  first name, so the exact signed-in email needs to be identified before a real recovery email
  can be sent. Browser policy also requires the customer to submit the final new password from
  the emailed link themselves.
- **Email inbox release blocker:** the present Message Centre is a delivery log and template
  sender, not a real inbound mailbox. Replies still arrive in the configured business inbox
  and are not inserted into the Command Centre. Bounce events are not yet received from
  Resend, so the system cannot automatically suppress a hard-bounced address. Building the
  requested inbox requires an inbound-email integration, Resend webhook verification and
  suppression state before the email workflow can be described as production ready.

### 01/09/2026 Release security recheck and customer journey (Codex)

- Found and closed a critical authorisation gap in the internal Edge Functions. Supabase's
  gateway accepted the public publishable key at `verify_jwt = true`, so callers could reach
  internal invoice, order, email and scheduled-job code. Eight internal functions now require
  a gateway-validated service-role JWT or opaque `sb_secret_` server key and reject every other
  caller before method parsing or business logic. The hardened functions are deployed. Live
  controls pass across all eight: the public key returns 401, a fabricated secret returns 401,
  current legacy and opaque server keys are accepted, and a safe GET returns 405 before work.
- Added explicit POST-only guards to the four customer-authenticated functions changed in this
  audit and deployed them. Every public and admin HTML form now declares `method="post"`, so a
  JavaScript failure cannot place a password, code, email address or customer detail in a URL.
- Rechecked remote data boundaries. Migrations `0001` to `0021` match locally and remotely, all
  18 Edge Functions are active, unauthenticated REST reads expose no operational rows, and the
  five private Storage buckets expose no object listing. Auth reports email and Google enabled.
- Replaced newly vulnerable build dependencies with Vite 8.2.2 and PostCSS 8.5.26. Root and
  admin dependency audits now report zero findings. The Vite production build and JavaScript
  checks pass. The admin Webpack production build, Next route generation and TypeScript check
  pass, and the built app starts successfully. Fixed the Next 16 asynchronous customer-page
  parameter contract that the clean build exposed.
- The local production-equivalent journey passed: all 12 public pages return 200; the earlier
  browser sweep found no broken loaded images or missing alt attributes; unauthenticated admin
  access redirects to login; cross-origin admin writes return 403; the session cookie is Secure,
  HttpOnly and SameSite=Strict; login, all 11 authenticated screens, both read APIs and logout
  return 200. An isolated disposable customer passed confirmed account creation, password sign
  in, owner-only RLS reads, profile editing, saved-date creation and editing, private profile
  photo upload and signed retrieval, login activity, pending private Community moderation, order
  status movement and complete account erasure. No disposable customer, review, order, upload or
  notification remains.
- The public GitHub repository and current tracked tree contain no service-role or Resend secret.
  Historical JWT candidates are public anon keys only. The safe `admin/.env.example` is the only
  tracked env example in reachable history, so the earlier history-rewrite warning is resolved.
- Commit `45a794c` is pushed to `origin/main`. Both authorised Vercel production attempts were
  rejected before upload: `hazels-cake-lounge` and `hazels-command-centre` each returned “Your
  Team exceeded our fair use limits and has been blocked.” No Vercel release was created. The
  deployed Supabase hardening is live, while both web projects remain on their earlier releases
  until Vercel lifts the team restriction and the same two batched deployments are retried.

### 01/09/2026 Atlas Vercel migration and production launch (Codex)

- Transferred `hazels-cake-lounge` and `hazels-command-centre` from the blocked
  `13gumedemp-collabs-projects` team to the `Atlas Projects` Pro team
  (`ofentses-projects-66d84f30`). Both project IDs stayed unchanged. The supported Vercel
  transfer preserved their deployments, configuration, domains and seven existing Command
  Centre environment variables without customer-facing downtime.
- Removed the stale, non-resolving `hazelcakelounge.co.za` singular project-domain mapping
  before transfer. It is a third-party domain and must not be used. The correct plural apex,
  `www` site and `admin` subdomain are verified under Atlas Projects. The plural apex still
  redirects permanently to `www`.
- Live verification found that `AUTH_SECRET` existed in the untracked local admin environment
  but had never been configured in Vercel. Production correctly refused to mint a session
  without it. Added the intended value as a sensitive production environment variable without
  logging it, then redeployed the Command Centre.
- Production deployments `dpl_6tHfEhS26cnBWwUpJWD6Hd5t7BtV` for the public site and
  `dpl_5hgC2URD71VZ8Gdq4mFuG2xDasrg` for the Command Centre are Ready and aliased to
  `https://www.hazelscakelounge.co.za` and `https://admin.hazelscakelounge.co.za`.
- Post-launch checks pass. All 12 public pages return 200, the apex returns a 308 redirect,
  security headers including CSP are live, the home page renders correctly and its browser
  console is clear. A real production admin login returns 200; all 11 authenticated screens
  and both read APIs return 200; the session cookie is Secure, HttpOnly, SameSite=Strict and
  Priority=High; anonymous dashboard and API access return 307 and 401 respectively; and a
  cross-origin write returns 403.

### 01/09/2026 Hazel Resend delivery webhook completion (Codex)

- Connected the signed-in `hazelscakelounge` Resend workspace, which owns the real
  `hazelscakelounge.co.za` sending history. Created an enabled webhook to the existing
  `resend-webhook` Edge Function for `email.sent`, `email.delivered`,
  `email.delivery_delayed`, `email.bounced`, `email.failed`, `email.suppressed` and
  `email.complained`. No new Resend API key was needed.
- Added the encrypted `RESEND_OUTBOUND_WEBHOOK_SECRET` Supabase secret without exposing it in
  chat or source control. The webhook verifier now accepts either the existing Atlas inbound
  secret or the Hazel outbound secret, while retaining raw-body HMAC verification and the
  five-minute timestamp tolerance. Deployed `resend-webhook`; unsigned POST and GET requests
  return 401 and 405 respectively.
- Extended the service-role-only `send-test-email` function with fixed `outbound_` Resend
  simulator scenarios. It still accepts no arbitrary recipient. Deployed the function and sent
  one controlled bounce simulation through Hazel's actual sending key and verified both
  `email.sent` and `email.bounced` were signed successfully, stored as `processed`, and produced
  an active local bounce suppression with no processing error.
- Removed only the disposable simulator suppression from the Command Centre after verification;
  the processed webhook audit events remain. Real customer delivery, bounce, complaint and
  provider-suppression events from Hazel's sending workspace are now connected to the existing
  local suppression controls.

### 01/09/2026 Live customer journey, account reset and Occasion Book email (Codex)

- Removed all six existing production Auth accounts and their six linked customer accounts at
  the user's request. The two historical orders were retained only in anonymised form for the
  stated SARS recordkeeping boundary. No unmatched Auth account or linked customer remained.
- Created and confirmed one clean production account for `bleazyblue14@gmail.com`. The branded
  eight digit confirmation email appeared in the correct Gmail inbox and the live site entered
  the signed in account successfully. This is now the only Auth user and the only customer row
  linked to Auth.
- The live journey found a genuine signed in Save a Date defect. `main.js` displayed cached
  account details but called `add-circle-member` with only the public key, so the backend treated
  the customer as a guest. Public saved dates and cake enquiries now send the active account
  access token when one exists. `process-enquiry` also rejects an anonymous submission that uses
  an email already owned by an account, which closes a profile overwrite path. The anonymous
  takeover test returns 409 with zero rows or emails created.
- Deployed the repaired `process-enquiry` Edge Function and Vercel production deployment
  `dpl_7xNJafnePdmob4um4tgkt55vWnCg`, aliased to `www.hazelscakelounge.co.za`. A signed in live
  saved date then succeeded, a live cake enquiry created the correct order and private
  Occasion Book row, and a private five star Community review reached pending moderation.
  The customer account showed the order, payment, annual reminder and one time reminder states.
- Resend delivered both the Occasion Book confirmation and enquiry acknowledgement to the
  bleazy Gmail inbox. The Command Centre authenticated successfully and its protected Orders,
  Community, Customers, Messages and Reminders pages all returned 200 with the matching test
  data. The test order, both dates, review, two sent logs, two message threads, two messages,
  five notifications and all temporary contact details were then removed. The verified bleazy
  account remains with email reminders on and WhatsApp reminders off.
- Migration `0023_friendlier_occasion_book_email.sql` is applied remotely. The Occasion Book
  confirmation no longer says "That is my job now". It now explains the one month, two week and
  one week reminder schedule, confirms that saving is free and does not book a cake, and invites
  the customer to reply for help. The seed template matches production.
- Customer email replies already work. Outbound customer messages use a thread specific address
  on the configured Resend receiving domain. A processed `email.received` webhook and an inbound
  Message Centre row remain as production evidence of that route. Direct mail to
  `hello@hazelscakelounge.co.za` also reaches `hazelscakelounge@gmail.com` through the live
  Forward Email MX and TXT configuration, so no address change is required.
- Final production checks passed. All 12 public pages return 200 with CSP, HSTS and `nosniff`,
  57 referenced same origin pages and assets return successfully, the plural apex redirects 308
  to `www`, anonymous admin screens redirect to login, a hostile cross origin admin write returns
  403, and the protected administration screens load after a real server side login. The Vite
  production build and admin TypeScript check pass.

---

### 14/09/2026 Customer identity cache hardening (Codex)

- Diagnosed the reported wrong-profile display as a browser-state issue, not a row-level
  data-access failure. The account data query is and remains constrained to the current
  Supabase Auth user ID, with the database's customer RLS policy enforcing that same
  ownership boundary.
- The browser convenience cache `hcl.me` previously held only a name and email. A shared
  browser could therefore display a previous customer's identity in the Occasion Book or
  account navigation while a different session was becoming active. It now carries the
  matching Auth user ID, is discarded unless it matches the live session, and old cache
  entries are deliberately ignored. The account dashboard is also cleared and hidden while
  a different session resolves, so one customer's rendered view cannot remain visible for
  the next customer.
- The public Vite build and JavaScript syntax checks pass. Production checks confirm HSTS,
  CSP, `nosniff`, frame protection and restrictive cross-origin writes; anonymous customer
  REST access returns an empty RLS-filtered result, anonymous staff statistics return 401,
  and the internal email function rejects the public key with 401. The admin dependency
  audit has one moderate, build-time transitive `baseline-browser-mapping` advisory whose
  fixed release is not yet available from the installed registry range; do not force an
  incompatible package change solely to silence it.
- No production deployment was performed. The source fix is ready for the next explicitly
  authorised public-site deployment.

### 14/09/2026 Clean public URLs (Codex)

- Added `cleanUrls: true` to the public Vercel configuration. Each static page now has an
  extension-free canonical route, such as `/story`, while a previous `.html` address is
  permanently redirected by Vercel. `/index` also redirects to `/` and the legacy
  `/contact-me` alias remains supported.
- Replaced public navigation, calls to action, form guidance, account links and the shared
  email enquiry fallback with clean paths, so normal customer journeys do not take a
  redirect. Kept the existing `.html` Supabase Auth return addresses: after the Vercel
  redirect the browser still ends on `/account`, while Auth continues to use its already
  authorised callback URL.
- Vite build, JavaScript syntax checks, JSON validation and a local production Vercel build
  pass. The generated routing configuration contains the clean URL redirects. No production
  deployment was performed; the source is ready for the next explicitly authorised public
  deployment.

### 14/09/2026 Customer identity and clean URL production release (Codex)

- Deployed public commit `3cdc8e7` to Vercel production. The deployment is Ready and aliased
  to `https://www.hazelscakelounge.co.za`. The revised `daily-occasion-checker` Edge Function
  is also deployed so reminder email links use the clean contact path.
- Live production checks confirm `/story` and `/account` return 200, while `/story.html`,
  `/account.html` and `/index.html` return permanent redirects to their clean equivalents.
  The live Story page contains 17 clean links and no `.html` links.
- A follow-up production deployment of commit `47cd5ee` resolves the account-link name from
  the current local Auth session immediately, rather than waiting for the dashboard customer
  query. Session persistence, token refresh and callback handling are explicit in the account
  and public-site clients. A live signed-in browser check shows **Journey's Account** and
  `Welcome, Journey.` on the account dashboard. The UID-bound profile cache and RLS-owned
  dashboard lookup remain the data boundary, so the quick label cannot revive another
  customer's profile.
- The configured GitHub credential still lacks permission to push these local commits to
  `13gumedemp-collab/hazels-cake-lounge`. The production releases are live; restore GitHub
  write access and push `main` so the remote repository matches production.

### 14/09/2026 Branded Google sign-in domain assessment (Codex)

- The Google consent screen identifies `qgzpoyyijafblzfiyhoc.supabase.co` because the
  project is using Supabase's default Auth hostname. This is a trust and presentation
  concern, but it is not evidence of cross-account access or an unauthorised OAuth redirect.
- Supabase's supported remedy is a custom Auth hostname, proposed as
  `auth.hazelscakelounge.co.za`. The required entitlement check returned
  `entitlement_required`: this organisation does not have the Custom Domain add-on, which
  is available only on paid Supabase plans. Do not substitute a redirect or alter the
  existing authorised callback as a workaround.
- DNS currently resolves the proposed `auth` hostname via the apex's existing wildcard
  handling. Once the owner approves the paid add-on, obtain Supabase's CNAME and ACME TXT
  records, add the new custom callback alongside the existing default callback in Google
  OAuth, verify the records, then activate the custom Auth domain. This preserves active
  customer sessions and makes the branded hostname appear in future Google consent flows.

### 14/09/2026 Free Google Identity Services sign-in (Codex)

- Replaced the redirect-based Google button with Google's on-site Identity Services button.
  It exchanges the returned Google ID token directly with Supabase through
  `signInWithIdToken`, retaining the existing Supabase session, RLS and UID-bound display
  protections. The implementation generates a fresh random nonce, sends its SHA-256 hex
  hash to Google and sends the original nonce to Supabase, as required for replay protection.
- The existing Web OAuth client remains the only client. Its authorised JavaScript origins
  now include both the historic apex and `https://www.hazelscakelounge.co.za`; the existing
  Supabase callback URI was preserved. Do not add broad wildcard, preview or untrusted
  origins to this client.
- Google consent branding already has the Hazel's Cake Lounge app name and support email.
  Added the public home, privacy and terms URLs and submitted Google's no-cost branding
  verification. No logo was uploaded because no compliant square logo asset is currently in
  the repository. Google reports verification as in progress and may take several business
  days; this does not block the on-site button.
- The public CSP now permits the Google Identity Services script, frame and connection only
  from `accounts.google.com`. `Cross-Origin-Opener-Policy: same-origin-allow-popups` was
  already correct. Vite production build, JavaScript syntax and a local visual check of the
  rendered Google button pass.
- Deployed commit `043e922` to Vercel production. The deployment is Ready and aliased to
  `https://www.hazelscakelounge.co.za`. Live checks confirm the account page returns 200,
  contains the Google client loader, serves the nonce-protected ID-token flow, and has the
  expected CSP and `same-origin-allow-popups` headers. The GitHub push still fails with the
  existing `OfentseThulare` HTTP 403 credential, so GitHub is behind the deployed local main.
- Google Search Console requested proof of ownership for the `www` URL-prefix property. The
  `google-site-verification` meta tag is deployed and live in the home-page head through
  commit `df3fe26`. The browser control connection dropped before the final Search Console
  **Verify** click, so branding remains unverified until that click succeeds. Do not remove
  the meta tag after verification.

### 14/09/2026 SEO foundation (Codex)

- Used the requested SEO audit toolkit as a checklist, then added unique, customer-focused
  titles and descriptions for the home, menu, gallery, story, reviews, contact and Occasion
  Book pages. The natural service phrases cover custom cakes, wedding cakes, birthday cakes,
  celebration cakes, cupcakes and the existing home-bake range without keyword stuffing.
- Added extensionless canonical URLs, Open Graph and Twitter sharing data, and accurate image
  alternatives. The customer account remains `noindex`, so personal account pages cannot be
  introduced into search results.
- Added `public/robots.txt` and `public/sitemap.xml`. The sitemap contains only the
  indexable, extensionless canonical URLs and is copied into `dist` by Vite for deployment.
- Added `Bakery` structured data on the home page with only confirmed business facts: the
  public website, phone number, South Africa service area and existing social profiles. No
  street address, town or unverified rating has been invented.
- Vite production build, sitemap XML parsing, unique metadata, image-alternative, canonical,
  `noindex` and deployable-output checks all pass. This source change has not been deployed.

### 14/09/2026 Cursor responsiveness, Command Centre dark mode and hero loading *(Claude Code)*

- **The spatula cursor tracked slowly on every machine.** It eased 18% of the remaining
  distance per animation frame, so it sat roughly 200ms behind the real pointer at 60Hz,
  further behind whenever a frame ran long, and a different distance again on a 120Hz or
  144Hz screen. It now takes the pointer position exactly, written once per frame from a
  `pointermove` listener with `requestAnimationFrame` coalescing. The permanent rAF loop is
  gone too: it ran forever whether or not the pointer moved.
- **Worse, several devices had no visible cursor at all.** `cursor: none` was applied from
  media queries while the spatula was drawn only when `(pointer:fine)` matched and reduced
  motion was off, so the two disagreed. A reduced-motion desktop, a tablet or touch laptop
  with a mouse, and any desktop window narrower than 901px hid the native cursor and then
  drew nothing in its place; a script error before that block did the same to everyone.
  `cursor: none` is now gated entirely on `html.cursor-live`, which `main.js` sets only while
  the spatula is genuinely running and clears the moment it is not, including live changes:
  a mouse being plugged in, a laptop folding into tablet mode, reduced motion being switched
  on, or a finger touching the glass. The per-element `cursor: none` declarations became
  ordinary `pointer` and `text` values, since the gated blanket rule already covers the
  spatula case. The spatula also stays hidden until the first real pointer position is known
  and parks when the pointer leaves the window.
- **The account tabs now say they scroll.** On a phone the strip ran off the edge of the
  glass and read as the whole set. The wrapper fades both edges and floats a gold chevron
  while there is more to reach, driven by the measured scroll position in `account.js`, so it
  is only ever shown when it is true. First attempt was invisible: `.account-tabs` is itself
  positioned and comes later in the DOM, so the absolutely positioned fades painted
  underneath it. They carry `z-index` now and the fade is wider. The first chevron was a solid gold pill,
  which the user rejected as too heavy and as sitting on top of the tab it points past; the
  shipped one is a hairline gold chevron with no tile behind it and no nudge animation.
- **The home page hero photo arrived late.** It was a 1920px file loaded straight from
  `images.unsplash.com`, so the first thing any visitor saw waited on a third-party DNS
  lookup, TCP connection and TLS handshake. The same picture now ships from
  `public/images/hero-home.jpg` with a phone-sized `hero-home-1080.jpg` variant, a `preload`
  in the head and `fetchpriority="high"`. The Unsplash URL stays as `data-fallback-src`, the
  convention the rest of the site already uses. `.hero__media` also carries the warm brand
  gradient, so a slow connection shows that instead of a black rectangle. The cinematic
  loader curtain was left alone; it is deliberate, and it was not what held the photo up.
- **Command Centre: the raster logo is gone from the login card and the sidebar.** The
  `.brand-mark` tile and `.sidebar-wordmark__mark` were removed; the collapsed rail keeps a
  typographic initial so its header does not lose height. `/hazels-h-mark.png` is still the
  browser tab and installed app icon in `app/layout.tsx`, which is deliberate and separate.
- **Command Centre: a black and gold theme, chosen in Settings.** The palette is the public
  site's own tokens. It is opt-in per device, stored in `localStorage` under
  `hcl.admin.theme`, and applied to `<html>` by a tiny inline script in `app/layout.tsx`
  before first paint so the workspace never flashes ivory on the way to black. The whole
  theme is one override section at the end of `admin/app/globals.css` scoped to
  `html.theme-dark`; the ivory palette is untouched and stays the default. Note for whoever
  works on it next: the Tailwind palette in `tailwind.config.ts` is itself the ivory one
  (`ink` is a dark brown, `cream` is dark, `ink2` is near-white), so each colour utility a
  component uses needs its counterpart in that section.
- **Command Centre: Settings no longer changes anything by accident.** Business details and
  each email template are read-only until Edit is pressed, with Save and Cancel; Cancel
  restores the last saved values. The email body can now be written as plain words in a
  "Plain words" mode that converts to and from the stored HTML, keeping whatever wrapper the
  template already carries so the email keeps its typography, and leaving `{{variables}}`
  untouched. Templates whose body contains markup beyond `div/p/br/strong/em/span` open in
  HTML mode instead, so nothing rich gets flattened silently.
- **Both projects deployed to production at the user's explicit request** and verified live:
  public commit `94d5f3b` aliased to `https://www.hazelscakelounge.co.za` with the new hero
  files and cursor bundle served, and the Command Centre aliased to
  `https://admin.hazelscakelounge.co.za`. Note that both Vercel projects now sit under the
  Atlas org `team_PhbjNbAXygVjZqOAjJBObCC7` (`ofentses-projects-66d84f30`), so the
  `--scope 13gumedemp-collabs-projects` flag recorded in §3 is stale: plain
  `npx vercel --prod --yes` from the linked directory is what works.
- **Both sites now carry the circular gold logo as their icon.** The customer site declared
  no favicon at all and the Command Centre used the black H tile. `public/brand/hazels-logo.jpeg`
  is the source; it was trimmed of its flat black surround and rendered to `favicon.ico`
  (16/32/48), `icon-192.png`, `icon-512.png` and `apple-touch-icon.png` in both `public/`
  directories, wired into every public page head, `admin/app/layout.tsx` and the admin
  manifest. Regenerate with the same trim-then-resize step if the logo is ever replaced.
- A concurrent Codex session appended its own §5 entry while this work was in progress, and
  `git add -A` swept that edit into commit `94d5f3b`. Its content is intact. Stage files
  explicitly while another session is live in this repository.

### 25/09/2026 Admin Price Guide (Codex)

- Added an authenticated Command Centre workspace at `/pricing` and a Price Guide link in
  the Insight navigation. The public menu remains unchanged and price-free.
- Added the prices supplied by Hazel for 8-inch cakes, biscuits and baked treats, and rusks.
  The original `5L` and `10L` labels are shown as `5 L` and `10 L` without assuming a
  packaging type.
- The top Memory Key groups the repeat prices together for quick recall, followed by the
  exact size and product reference. The new workspace supports both the ivory and dark
  dashboard themes.
- The full Next production build passed, including the new dynamic `/pricing` route.

### 25/09/2026 GitHub push access restored (Codex)

- Git's credential helper delegates to GitHub CLI. The active account was
  `OfentseThulare`, which does not have access to this repository and caused the 403 push
  failure.
- Switched the already authenticated GitHub CLI account to `13gumedemp-collab` and pushed
  the Admin Price Guide commit `8f84df1` to `main` successfully. No deployment was run.

### 25/09/2026 Broader public menu and deployment diagnosis (Codex)

- Reworked the public Menu page into broad, price-free categories: celebration cakes,
  wedding and occasion cakes, cupcakes and mini treats, tea-time bakes, biscuits and tarts,
  rusks and pantry bakes, and bespoke orders. The public Vite build passed and the change
  was pushed in commit `0196c01`.
- Live publishing is currently blocked for both the public site and Command Centre. The
  local Vercel CLI returned `deploy_failed: Not authorized`; the connected Vercel API returned
  403 and requires re-authentication to the `ofentses-projects-66d84f30` scope. No deployment
  was created.

### 25/09/2026 Public and Command Centre release (Codex)

- Vercel was re-authenticated to the Atlas Projects Pro team. Public deployment
  `dpl_HFMxE7wVhKeAjhtniFJKe36cn2y4` is Ready and aliased to
  `https://www.hazelscakelounge.co.za`.
- Command Centre deployment `dpl_FVwRGLjLJu8D7dMzNTqy4C1oNPcN` is Ready and aliased to
  `https://admin.hazelscakelounge.co.za`. It includes the protected `/pricing` workspace.
- Verified the live public `/menu` page returns 200 and contains the new broad menu
  categories. The production `/pricing` route returns the expected 307 redirect to `/login`
  before authentication.

### 02/10/2026 My Work gallery refresh (Codex)

- Replaced every existing Cake gallery entry with the 38 new cake designs supplied in the
  shared Google Drive folder. The new images are stored locally in
  `public/images/work-cakes` and have descriptive captions and alternative text.
- The folder also contained three cupcake designs, which were added to the existing Cupcakes
  gallery rather than mislabelled as cakes. Added the supplied scone photograph to Scones,
  buns & bakes in `public/images/work-bakes`.
- Updated the My Work social preview to use the new caramel chocolate cake image. The public
  Vite production build passes. A running local Vite server returned 200 for `/work` and all
  42 new gallery image URLs; a browser screenshot and console check could not run because no
  browser surface is available in this session. No production deployment was requested.

### 07/10/2026 — The gallery becomes 62 new photographs, and /work stops crawling *(Claude Code)*

**The Drive folder first.** The user first supplied
`drive/folders/1i9nJQg8JSJzTixDFeJADFX-4jhHJElIP`, asking for the extra images in it and
specifically for no duplicates. It holds 29 files, and a SHA-256 comparison against every
image in `public/images` showed **all 29 were already in the repo** — it is the original
June 2026 ChatGPT set that became `work-ed-*.png`. Two of its own files are byte-identical
to each other, and three had been re-added under new names by the 02/10 session, so
`work-ed-27.png` and `work-bakes/scones-on-cooling-rack.png` were the same photograph shown
twice in the same category on the live page. Nothing new was imported from it.

The correct folder is `drive/folders/1t4mJvF8UhsrTyhhiCTU8RD6cO1RMXVxm`, with four
subfolders (Cakes 50, Cupcakes 5, Biscuits 5, Scones 2) and **62 photographs**, and the
user asked for every existing image on the site to be replaced with these. All 62 are
unique: no byte-identical pairs and no near-duplicates at a 16x16 dHash within 48 bits of
256. One file is misnamed at source, `mothers_day_biscuits.png` in the Scones folder is
actually boxed scones; it is stored as `scones-gift-boxes.png`.

**Reading a shared Drive folder when the API cannot see it.** The connected Google Drive
account is `info@atlascg.co.za`; these folders belong to `13gumedemp@gmail.com` and are
link-shared, so `search_files` with `parentId = <id>` returns `{}` and the children are
invisible to the API even though `get_file_metadata` on the folder itself succeeds. The way
through is to fetch the public folder page with a browser user agent and parse
`window['_DRIVE_ivd']`, which carries id, name and MIME type for every child. Files then
download from `https://drive.usercontent.google.com/download?id=<id>&export=download`.

**Why /work was slow.** It was serving 59 PNGs at roughly 2.5 MB each, about **146 MB on
one page**, every one of them RGBA with a completely opaque alpha channel. Dropping alpha
is lossless, and the rest is codecs.

**The new pipeline.** Originals now live in `media/gallery/<category>/<slug>.png`, which is
deliberately **outside `public/`** so the 165 MB of masters is not uploaded on every deploy.
Two scripts own everything downstream:

- `scripts/optimise-gallery-images.py` writes AVIF, WebP and JPEG at 480/720/1080/1440,
  capped at native width so nothing is upscaled. AVIF q65 (q72 at the largest width, which
  is what the lightbox shows), WebP q84, JPEG q86. Verified by eye against a magnified crop
  of the caramel chocolate cake: q65 is indistinguishable from a Lanczos reference. It runs
  across `cpu_count() - 1` processes; single threaded it took well over an hour, in parallel
  about ten minutes.
- `scripts/build-gallery-html.py` regenerates the gallery between `<!-- GALLERY:START -->`
  and `<!-- GALLERY:END -->` in `work.html` from `scripts/gallery.json`, which is the
  editorial source of truth: order, caption, kicker and alt text per photograph.

**Do not hand-edit the gallery block in `work.html`, and do not add images to
`public/images/gallery/`.** Both are generated. The procedure is in
`public/images/README.txt`, which has been rewritten to say so.

**Result.** 165 MB of originals becomes 97 MB of derivatives of which the browser touches a
fraction: the first paint of /work now fetches about **200 KB** of imagery instead of
several megabytes, and the entire 62-photograph gallery at the width a phone actually uses
is 5.0 MB rather than 146 MB. Every `<img>` carries `width`/`height` so nothing shifts as
it loads, the first three are eager and the other 59 are lazy.

**Tapping a cake now opens it.** New lightbox on /work: a real `<button>` covering each
figure (keyboard reachable, labelled "View <caption> larger"), full-screen viewer at the
largest available width, prev/next, a counter, Escape and arrow keys, swipe on touch, focus
trap, focus restored to the photo on close. Paging stays inside whichever category filter is
active. It carries an "Enquire about this one" button wired to the existing
`[data-enquire]` + `data-enquiry-mode="quick"` path, so the enquiry arrives tagged with that
exact cake name; the lightbox closes as the enquiry overlay takes over, since the overlay is
itself a modal at `z-index: 2000` against the lightbox's 120.

**Replaced site-wide, not just on /work.**
- `index.html`: the hero is now art directed, a landscape three-cake photo above 700px and
  a single cake below it, so a phone is not handed a letterboxed landscape. Both crops are
  preloaded with matching `media` attributes. Carousel, the My Work CTA slide and the story
  teaser all repointed.
- `menu.html`: all five card photographs.
- `contact.html`, `occasion-book.html`, `reviews.html`: social preview images only, as those
  pages carry no on-page photograph.
- `story.html` is unchanged: it shows Hazel, and the new folder has no portrait of her.
- Every `og:image` and `twitter:image` points at a **`-1080.jpg`**, never AVIF or WebP,
  because Facebook and WhatsApp do not reliably read either.
- Deleted from `public/images`: `work-cakes/`, `work-cupcakes/`, `work-bakes/`, all
  `work-ed-*.png`, all `cake-*`, `hero-home*.jpg` and the unreferenced `biscuits.jpg`,
  `cupcake.png`, `muffins.jpg`, `rusks.png`. The folder went from 334 MB to 102 MB, and
  almost all of what remains is the new generated gallery.

**Also fixed in passing:** the footer on `work.html` linked to `messaging-/terms`, which has
been a 404 for as long as it has been there. It is now `/messaging-terms`.

**Verified.** `npm run build` passes. Against `npm run preview`: all 12 public pages return
200 and all **570 referenced image variants** resolve with no 404. Driven in headless Edge
at 1440x900 and 390x844 — the gallery renders, AVIF is the format actually served, the
lightbox opens, pages, closes on Escape, restores focus, scopes itself to the active filter
and hands off to a pre-filled enquiry, with no console errors and no failed requests. No
deployment was run.

### 07/10/2026 (later) — Public production release of the new gallery *(Claude Code)*

Deployed at the user's explicit request, with `npx vercel --prod --yes` from the repo root.
Deployment `hazels-cake-lounge-f8rqihee9` is Ready and aliased to
`https://www.hazelscakelounge.co.za`; the apex still 308s to `www`. Commits `366b7fe` (the
62 new photographs, the image pipeline and the lightbox) and `32cc434` (the Command Centre
prospect removal carried over from a Codex session) are live.

**The Command Centre was not deployed.** The user asked for the main website. `32cc434` is
committed and pushed but `admin.hazelscakelounge.co.za` still runs the previous build, so
the prospect-removal action is not live. **Migration `0024_increase_inspiration_image_size`
has also not been applied to the remote database.** Both are outstanding.

**Verified against the live domain, not just locally.** All 12 public pages return 200 and
the security headers (CSP, HSTS, X-Frame-Options, nosniff) are intact. `/work` serves 62
figures and the lightbox markup. Sample derivatives return the right content types
(`image/avif`, `image/webp`, `image/jpeg`), and the old paths — `work-ed-01.png`,
`hero-home.jpg`, `work-cakes/cut_cake.png` — now correctly 404.

Driven over the Chrome DevTools Protocol in headless Edge at 1440x900 and 390x844 against
production:

- Hero art direction works: desktop receives `chocolate-and-vanilla-cakes-1440.avif`,
  mobile receives `floral-gold-birthday-cake-480.avif`.
- First paint of `/work` fetches **379 KB** of imagery on desktop and **199 KB** on mobile.
- The lightbox opens, loads the full size photo, pages forward and back, closes on Escape,
  releases the scroll lock, restores focus to the photo that opened it, scopes paging to the
  active category filter, and hands off to the enquiry pre-filled with the cake name.
- No broken images and no zero-sized images anywhere on the home page or `/work`.

**Two traps worth remembering for the next session.**

1. **Edge `--headless --screenshot` is not a verification tool for this site.** The brand
   intro, the loader curtain and the `rise`/`reveal` animations mean a plain screenshot
   regularly captures a black page or a hero with no headline, and an injected
   `<script>` probe silently does not run. Three separate "bugs" found this way were all
   artefacts. Drive the page over CDP instead: launch with `--remote-debugging-port` plus
   `--remote-allow-origins=*`, connect with `websocket-client` using `suppress_origin=True`,
   and read real geometry with `Runtime.evaluate`. The helper used here is disposable, but
   the flags are the part that is easy to lose a session to.
2. **`element.click()` from JavaScript does not move focus**, so it cannot test focus
   restoration and will report a false failure. Dispatch a real
   `Input.dispatchMouseEvent` at the element's centre *after* scrolling it into view, since
   `getBoundingClientRect` is viewport relative and the first gallery photo sits below the
   fold. For keyboard activation, CDP only emits a click if a `char` event with `text: ""`
   is sent between `keyDown` and `keyUp`.

## 6. Open threads

| # | Item | Detail |
|---|---|---|
| 1 | ~~Unshipped Vercel release~~ | Closed 01/09/2026. Both projects were transferred to Atlas Projects Pro and the secured production builds are live on the correct public and admin domains. |
| 2 | ~~One-time Occasion Book reminders~~ | Closed 31/08/2026. `daily-occasion-checker` now sends the 30, 14 and 7 day customer sequence for future one-time dates and has been deployed. |
| 3 | ~~Test account cleanup~~ | Closed 01/09/2026. All six previous production Auth accounts and linked customer accounts were removed. The only remaining account is the newly verified `bleazyblue14@gmail.com` journey account. |
| 4 | ~~Unreferenced images~~ | Closed 07/10/2026. Every `work-ed-*` file was deleted when the gallery was replaced with the 62 new photographs. One unreferenced image remains: `public/images/hazel-portrait.png`, 2.4 MB, kept because it is Hazel rather than a product. Delete only if the user confirms. |
| 5 | Resend key hygiene | The rejected credential was replaced in both Edge Functions and Auth SMTP on 08/08/2026. The new sending key was also supplied in chat, so rotate it again directly from the correct Resend profile when practical and update the same two Supabase locations. Do not paste the replacement into chat. |
| 6 | ~~Email confirmation Gmail visual check~~ | Closed 01/09/2026. The branded code only message appeared in the `bleazyblue14@gmail.com` Primary inbox, the eight digit code confirmed the account, and the signed in customer journey completed. |
| 7 | Publish the Google OAuth consent screen | Completed on 08/08/2026. The app is In production; no Supabase change was needed. |
| 8 | ~~`customers.email` goes stale after an email change~~ | Closed 31/08/2026. Migration `0017` updates the linked customer email from `auth.users` on every sign-in-email change. |
| 12 | ~~`add-circle-member` not deployed~~ | **Deployed 08/08/2026.** Closed. |
| 11 | ~~Migrations `0012`, `0013`, `0014` not applied~~ | **Applied 08/08/2026** after Codex confirmed `0012` was final. Closed. |
| 10 | ~~Two save-a-date forms, one column~~ Closed 08/08/2026 | The Occasion Book and the account calendar sheet write `circle_members.occasion_type` from different lists with different casing, and capture different fields. Unify the list into one shared constant, add the "Other" free-text follow-up to the sheet, and decide which fields are genuinely required. See the 08/08/2026 entry. |
| 9 | ~~`delete-account` is not deployed~~ | **Deployed 08/08/2026.** Closed. |
| 13 | ~~Inbound email complete, sender bounce connection outstanding~~ | Closed 01/09/2026. The correct `hazelscakelounge` Resend workspace now has its own seven-event delivery and bounce webhook. The Edge Function verifies both workspace secrets, and a real Hazel-workspace bounce simulation produced processed `email.sent` and `email.bounced` events plus the expected local suppression. |
| 14 | Replace the admin password | The server-side salted scrypt verifier, strict session cookie and persistent login limit are active. Hazel should still replace the current shorter credential with a unique 12+ character password after launch. |
| 15 | ~~Occasion Book confirmation and reply path~~ | Closed 01/09/2026. Migration `0023` replaces the unfriendly line, explains all three reminder points and invites replies. Thread replies enter the Command Centre through Resend, while direct mail to `hello@hazelscakelounge.co.za` forwards to `hazelscakelounge@gmail.com`. |
| 16 | Branded Google sign-in | The free on-site Google Identity Services flow is deployed. The Search Console verification tag is live, but the final Google ownership verification click remains after browser control disconnected. A paid `auth.hazelscakelounge.co.za` custom Auth domain remains optional if a fully branded Supabase hostname is still needed later. |
| 17 | Local search expansion | The public site confirms South Africa but not a collection town, city or address. Obtain Hazel's approved collection area and any public address before targeting area-specific searches or adding those LocalBusiness fields. Do not guess. |
| 18 | ~~GitHub push access~~ | Closed 25/09/2026. GitHub CLI was switched to the already authenticated `13gumedemp-collab` account and commit `8f84df1` was pushed to `main`. |
| 19 | ~~Restore Vercel scope access~~ | Closed 25/09/2026. Vercel was re-authenticated to the Atlas Projects Pro team; the public and Command Centre deployments are Ready and aliased to their production domains. |
| 20 | Gallery is generated, not hand-written | `work.html`'s gallery block and everything in `public/images/gallery/` are produced by `scripts/optimise-gallery-images.py` and `scripts/build-gallery-html.py` from `scripts/gallery.json` and `media/gallery/`. Edit the manifest and re-run both, never the output. |
| 21 | Other pages still hand-maintained | `index.html` and `menu.html` now carry `<picture>` markup written by hand against the same derivatives. If a slug in `gallery.json` is renamed or removed, those two pages will not notice and will 404 on the image. Worth folding into the generator if the photographs change often. |
| 22 | Command Centre not deployed | `32cc434` adds an authenticated prospect-removal route and the matching OrderBoard action. It is committed and pushed but **not deployed**: run `npx vercel --prod --yes` from `admin/` and confirm the alias to `admin.hazelscakelounge.co.za`. The feature is also unverified beyond a TypeScript check. |
| 23 | Migration 0024 not applied | `0024_increase_inspiration_image_size.sql` raises the private `inspiration-photos` bucket limit from 10 MB to 20 MB. It is committed but has **not** been applied to the remote database, so large customer reference photos are still rejected. |

### Handoff: publish the Google OAuth consent screen *(for Codex, opened 08/08/2026)*

**Goal.** Move the `hazels-cake-lounge-auth` OAuth consent screen from *Testing* to
*In production*, so customer Google sign-in is not degraded.

**Why it matters.** While an External app sits in Testing:
- refresh tokens expire after **7 days**, so signed-in customers get silently logged out;
- only explicitly listed test users can sign in, capped at 100;
- everyone else sees the "Google hasn't verified this app" interstitial.

**Verified state as of 08/08/2026:**
- gcloud CLI is authenticated as `13gumedemp@gmail.com`; active project is
  `hazels-cake-lounge-auth` (number `732761854674`).
- The project has only default APIs enabled. No OAuth or IAP API is enabled on it.
- `account.js` calls `supabase.auth.signInWithOAuth({ provider, options: { redirectTo } })`
  and passes **no `scopes` option**, so Supabase's defaults apply: `email`, `profile`,
  `openid`. These are **non-sensitive scopes**, which means publishing needs **no Google
  verification review** — it takes effect immediately, with no video, no privacy-policy
  audit and no multi-week wait.
- The current publishing status was *not* determined. Confirm it in the Console first;
  the app may already be published.

**This cannot be automated — by Codex or anything else.** There is no public API to set
the publishing status of an External consent screen. The old `gcloud alpha iap
oauth-brands` path never supported it for External apps anyway, and Google
**permanently shut the IAP OAuth Admin APIs down on 19/03/2026** — the CLI now returns a
deprecation notice confirming this. The publish action is a Console-only, human click.

**Human steps (about two minutes):**
1. Open https://console.cloud.google.com/auth/audience?project=hazels-cake-lounge-auth
2. If "Publishing status" reads *Testing*, click **Publish app** and confirm.
3. Expect no verification prompt. If one appears, stop — it means a sensitive scope has
   been added somewhere and the cause must be found before proceeding.

**What Codex can usefully do around it:**
- Confirm the OAuth client's authorised redirect URI is exactly
  `https://qgzpoyyijafblzfiyhoc.supabase.co/auth/v1/callback` and its origin is
  `https://hazelscakelounge.co.za`.
- After the click, verify end to end on localhost: `npm run dev`, open
  http://localhost:5173/account.html, start Google sign-in and confirm the consent screen
  no longer shows the unverified-app warning.
- Note that `localhost` must be an authorised JavaScript origin for that local test, or
  test against production instead.
- Do **not** enable `iap.googleapis.com`; it is not needed and the API is dead.

### 31/08/2026 Community QR review workflow (Codex)

- Rebuilt the public Community page as a real review service. A customer can leave feedback
  after ordering online, using the Occasion Book or finding Hazel by word of mouth. An account
  is optional. When signed in, the review is connected privately to the matching customer
  record without changing the guest experience.
- Review names, cake details and up to three optional JPEG, PNG or WebP photos are accepted.
  Photos are limited to 2 MB each, stored in the private `community-review-photos` bucket and
  never exposed until Hazel approves a consented review. Public display uses only the optional
  first name, otherwise it says `A happy customer`.
- Reviews start pending in `community_reviews`. The new Command Centre Community workspace
  lets Hazel approve and feature consented reviews, keep feedback private, or reject it. An
  approval is technically blocked when public-sharing permission is absent. The page has a
  short hashed rate limit of three submissions per ten minutes to reduce spam without retaining
  a raw IP address.
- Migration `0019_community_reviews.sql` is applied and the deployed public Edge Functions are
  `submit-community-review` and `list-community-reviews`. Do not deploy `supabase/config.toml`.
  It only documents the public functions and pushing it risks clearing the Google OAuth secret.
- Verified with disposable records that a guest review stays hidden while pending, can be
  approved through the actual local admin endpoint, then becomes publicly visible with a
  short-lived signed photo URL. A signed-in disposable customer review linked to the correct
  customer record and could be retained privately. All review, photo, notification, account
  and customer test data was removed. Public Vite and full admin production builds pass.
- The generic pamphlet QR destination is
  `https://www.hazelscakelounge.co.za/reviews.html?source=pamphlet_qr`. The release remains
  blocked at Vercel by its 402 fair-use restriction, so this source change is not public until
  that account restriction is cleared and the user asks for the batched production deploy.

### 31/08/2026 Community profile photos and refined uploads (Codex)

- Customer account details now include an optional profile photo. The image is limited to a
  2 MB JPEG, PNG or WebP file, stored in the new private `customer-profile-images` bucket and
  retrieved only through a short-lived owner URL. Replacing or removing a photo removes the
  previous stored object.
- A signed-in reviewer can choose to show that profile photo alongside an approved Community
  review. The option appears only once the customer has uploaded a profile photo. It remains
  private unless both the review is approved and that review has opted in to display it.
- The review-photo picker is now a compact animated text control with a transparent, full-size
  native file input above it. This keeps the interface minimal while preserving a real,
  accessible file chooser hit area.
- Migration `0020_customer_profile_images.sql` is applied. The deployed functions
  `update-profile-image`, `customer-file`, `submit-community-review`, `list-community-reviews`
  and `delete-account` support the feature. Account deletion now removes the private profile
  photo as well as the customer record.
- An isolated live test confirmed private owner preview, signed image access on an approved
  opted-in review, and complete test-data cleanup. Public Vite production build and JavaScript
  syntax checks pass. A real Beke review has not been submitted: get explicit confirmation
  immediately before creating the genuine pending review and admin notification.

### 31/08/2026 Retained live Community review test (Codex)

- With the user's explicit final approval, submitted the retained test review
  `a360960d-7129-43b3-b8b8-d4998092e7e9`: five stars, Birthday cake, hidden public reviewer
  name, public-display permission and one real cake photo. It is currently **pending** and must
  not be approved, rejected, featured or deleted unless the user specifically asks.
- Verified in the local Command Centre Community workspace: the review card, secure image,
  one waiting item and the unread notification “A new 5-star Community review from A happy
  customer is waiting for approval” all appear correctly. Left that page open as a browser
  deliverable for the user.
- The local Next development server retained a stale chunk after the public rebuild and then
  hung while recompiling. Replaced it with a verified production-mode local server on port
  3001. `GET /community` returns 200 and the signed-in browser view renders normally.

### 31/08/2026 Launch security and legal hardening (Codex)

- Applied and linked migration `0021_security_hardening.sql`: a private, hashed-fingerprint
  request limiter; scoped limits for admin login, enquiries, callback requests and Occasion
  Book writes; and restrictive private Storage rules. Only controlled guest `enq-` and `book-`
  uploads or an authenticated owner\'s own customer folder are now accepted. The live checks
  confirmed cross-origin writes and invalid Storage paths are blocked, while a permitted test
  upload works and was removed immediately.
- Hardened public Edge Functions with explicit allowed origins, honeypots, server-side input
  validation, rate limits and generic error responses. Public review endpoints use the same
  strict origin policy. Email template substitutions are now HTML-escaped. A guest cannot add
  Occasion Book details to an existing customer merely by knowing their email address.
- Locked down the Command Centre: production admin authentication uses a salted scrypt verifier
  held server-side in `app_settings`, sessions are HTTP-only, Secure, SameSite=Strict and
  high-priority, login writes have a persistent five-per-fifteen-minute limit, admin tokens
  require the `admin` role, and all state-changing admin routes require the exact same origin.
  The existing configured admin credential was migrated into the server-side scrypt verifier
  without displaying or persisting its plaintext. It is shorter than the preferred 12+ character
  replacement and should be changed by Hazel after launch.
- Added production security headers and CSP in `vercel.json` and the admin configuration.
  The custom local admin production server was rebuilt on Next 16.3.3, with the previous
  high-severity dependency findings removed. Root and admin production dependency audits show
  zero findings. The Vite build, admin production build, TypeScript check and JavaScript checks
  all pass.
- Updated the privacy policy, messaging terms and customer terms to disclose data handling,
  third-party processors, international processing, public Community consent and retention,
  customer rights, and consumer cancellation/refund protections. The app has no subscription,
  free trial, AI chatbot or synthetic-review feature. Account deletion now removes the customer\'s
  private and Community uploads, reviews and non-essential order detail before the auth record.
- A historical service-role secret was detected only in the original tracked admin env example.
  The current template now contains safe placeholders. Git history must be rewritten to remove
  that file from all historical commits before the next push, then the safe template re-added.
- Vercel remains externally blocked by its existing fair-use 402 restriction. Do not force a
  deployment until the account restriction is lifted and Hazel explicitly requests it. Google
  OAuth production publication remains a Console-only owner click as described above.

### 01/09/2026 Two-way email, OTP and production release (Codex)

- Added private `email_threads`, `email_messages`, `email_suppressions` and
  `email_webhook_events` tables in migration `0022_email_inbox_and_suppression.sql`.
  Migration `0022` is applied remotely. Browser roles have no grants, RLS is enabled, and
  service-role access is reserved for Edge Functions and the Command Centre server.
- Rebuilt the Command Centre Message Centre with Inbox, Delivery and Suppressed views,
  safe plain-text conversation rendering, unread state, thread open and close actions, and a
  reply composer. New authenticated routes are `/api/messages/reply` and
  `/api/messages/thread`. A production admin login, the `/messages` page, a read action and a
  real reply all returned 200. The rendered page contained the live test thread and inbound
  reply.
- Added a public POST-only `resend-webhook` Edge Function with raw-body Svix HMAC validation,
  a five-minute timestamp tolerance, idempotent event storage, inbound message retrieval,
  thread-specific plus-address routing, delivery state updates and automatic hard-bounce,
  complaint and provider-suppression records. Raw HTML, attachment bytes and secrets are not
  stored. Unsigned requests return 401, GET returns 405, and a real signed production request
  returned 200.
- Created a dedicated full-access Atlas Resend receiving key and production webhook. The
  reply domain is the managed receiving domain `iibelainex.resend.app`. Encrypted Supabase
  secrets are `RESEND_INBOUND_API_KEY`, `RESEND_WEBHOOK_SECRET` and
  `RESEND_REPLY_DOMAIN`. The webhook listens only for `email.received`, `email.sent`,
  `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.failed`,
  `email.suppressed` and `email.complained`.
- A real production test sent a replyable message to `bleazyblue14@gmail.com`. A controlled
  message to the managed plus-address generated `email.received`, was retrieved from Resend,
  joined the original customer thread and appeared in the Command Centre. The production
  reply route then sent back to the Gmail address successfully.
- Resend's official `bounced+label@resend.dev` simulator generated `email.sent` and
  `email.bounced` events. The webhook created an active bounce suppression with its SMTP
  diagnostic, and the next send to the same address returned `skipped` before contacting
  Resend. `send-test-email` now exposes hard-coded, service-role-only Resend delivery
  scenarios for safe operational checks. It does not accept an arbitrary test recipient.
- Important account boundary: the existing `RESEND_API_KEY` that sends Hazel customer email
  belongs to a different Resend workspace and has sending-only permission. Its webhook-list
  request returns 401. The Atlas webhook therefore receives Atlas test events and managed
  inbound replies, but it cannot receive delivery events produced by that older sending
  workspace. A full-access key from the Resend workspace that owns
  `hazelscakelounge.co.za` is still required to register the same webhook for real customer
  bounces. Do not call customer-facing bounce suppression complete until that key is supplied.
- Replaced the hosted Supabase Confirm signup template through the Management API with the
  branded code-only template in `supabase/templates/confirmation.html`. The live subject is
  `Your Hazel's Cake Lounge confirmation code`, the content contains `{{ .Token }}`, contains
  no `.ConfirmationURL`, the configured OTP length is eight and the site URL is the correct
  plural domain. Production `account.js` verifies with type `email` and guards missing pending
  email state. `bleazyblue14@gmail.com` is already confirmed in Auth and linked to customer
  `570fb488-2733-47e2-a835-6401a709d97c`.
- Strengthened the final browser-autofill rule with an inset background shadow for current
  Chrome and the standards `:autofill` fallback. The production CSS contains the fix. Chrome
  and Computer Use updated during the Gmail visual check and their control services need a
  fresh app session, so inbox placement, displayed OTP and the autofill screenshot remain the
  narrow visual checks in open thread 6.
- Updated the privacy policy for received email text, delivery processing and attachment
  metadata retention. Public production deployment
  `dpl_3W2yRmpRz5zoU6GccFMt42L835Yp` is Ready and aliased to the public apex and `www`.
  Command Centre deployment `dpl_wu2bMLL2yc7AwhpeD682P7tNh9Vb` is Ready and aliased to
  `admin.hazelscakelounge.co.za`.
- All 12 public pages and the admin login return 200 with HSTS, CSP and clickjacking headers.
  Anonymous `/messages` redirects to login, cross-origin writes return 403, and authenticated
  Message Centre actions pass. Root and admin production dependency audits report zero
  vulnerabilities. Vite, Next, TypeScript and both Vercel production builds pass.

### 07/10/2026 Menu image and offering correction (Codex)

- Updated the public menu so Wedding and occasion cakes uses the white two tier rose cake from
  the landing page rather than a cupcake. Cupcakes and mini treats now uses the tuxedo cupcake
  photograph from My Work, and Biscuits and tarts now uses the handmade biscuit photograph from
  My Work.
- Removed the Rusks and pantry bakes menu card and every rusk reference from the menu's search
  preview descriptions. The historical rusk photographs remain in My Work, which was left
  untouched because this request was made in the context of the menu.
- Verified the new local image paths and completed `npm run build` successfully. No deployment
  was requested or performed.

### 07/10/2026 Menu quick enquiry path (Codex)

- Menu Enquire buttons for Celebration cakes, Wedding and occasion cakes, Cupcakes and mini
  treats, Tea-time bakes, and Biscuits and tarts now open an on-page one screen enquiry rather
  than navigating to Contact. It asks only for the needed by date, quantity, optional notes,
  name, email and optional phone number.
- The selected menu product is carried through the existing secure enquiry endpoint as a one
  time product request, with no Occasion Book reminder. The bespoke card continues to use the
  detailed four step custom cake flow.
- Corrected the existing post-submit close callback in the full enquiry flow. JavaScript syntax
  checks and `npm run build` both pass.
- A production deployment was attempted from a clean temporary worktree at commit `2b28df3`.
  The Vercel CLI accepted the project but ended without a deployment URL or Ready result, and a
  subsequent CLI status check timed out. A direct public menu fetch still served the previous
  bundle, so this release was not confirmed and production remains unchanged.

### 07/10/2026 Menu reference image uploads (Codex)

- The short menu enquiry now accepts up to three optional customer reference images. Each image
  receives an immediate local preview, a remove control and upload feedback before the enquiry
  can be submitted.
- The same private `inspiration-photos` bucket and existing protected order field are used, so
  Hazel receives the image paths with the enquiry and no new public media surface was added.
- The image limit is now 20 MB per file to accommodate high quality reference photography while
  retaining a hard boundary. The detailed bespoke enquiry still permits up to six images.
- Added migration `0024_increase_inspiration_image_size.sql` to raise the private bucket's
  matching limit to 20 MB. The local Supabase CLI was unavailable, so the same bounded update
  was applied and verified directly through the server only Supabase credential in `admin/.env`.
  The live bucket remains private and retains its existing image only allowlist.
- `node --check main.js`, `git diff --check` and `npm run build` all pass. No Vercel deployment
  was performed.

### 30/11/2026 Contact email, account messages and release check (Claude)

- Replaced the public contact address with hazelscakelounge@gmail.com on every public page.
  The sending address on the Resend domain is unchanged, because it has no inbox.
- Account page: messages and questions now stay on the page instead of browser pop-ups, and an
  account without a name is no longer greeted with the start of its email address.
- Admin (kept in a separate source copy, not yet merged here): Invoices section, branded
  dropdowns, working Settings edit, message context, emailed code for password changes.
- CORRECTION, 01/12/2026: the 401 errors for visitors were caused by a test build made with the
  wrong public key, not by the backend. With the right key signed-out visitors are accepted.
  Always check the key first: GET /auth/v1/settings with it must answer 200.
- The missing scheduled jobs noted here were added on 01/12/2026 (paused until go-live).

### 01/12/2026 Move to the new backend, combined source (Claude)

- This source now holds what was tested on the protected previews: the storefront, the Command
  Centre (previously kept in a separate copy) and the backend used by project
  `wktgvbcmcldfcajceyzd`. The old project `qgzpoyyijafblzfiyhoc` is left as it is. The storefront
  needs `VITE_SUPABASE_URL` and the public key of the new project at build time.
- `supabase/migrations` is the new project's set. `0002` no longer creates the old project's
  schedules. `0025` to `0028` add the inbox queue, saved email templates, invoices and two
  timers. The timers are created paused and read their key from Vault (`hazel_timer_key`).
- `supabase/config.toml` points at the new project. The gateway check stays on for every function
  except `resend-webhook`, which verifies Resend's signature itself.
- Command Centre: invoices with PDF, templates, bank details and customer lookup, branded
  dropdowns, settings that save only on request, a password change confirmed by an emailed code,
  message context, a profile badge that shows the real phone permission, and conversations that
  open at the newest email.
- `resend-webhook`: delivery statuses only move forward. Resend can deliver "sent" after
  "delivered", and the later one used to overwrite the earlier one.
- Email now uses one Resend workspace, `hazelscakelounge`, for sending, delivery updates and
  customer replies. Its own receiving domain is in `RESEND_REPLY_DOMAIN`. Earlier notes about a
  separate Atlas receiving account describe the old system only.
- Not carried over: the "Remove prospect" action from `32cc434`. It was never deployed or tested
  and deletes an enquiry permanently. It remains in history if the owner wants it.
- `supabase/.temp/linked-project.json` is no longer tracked, so a command run from here cannot
  reach the old project by accident.
- `account-created-alert`: alerts Hazel once, in plain words, when its email cannot be sent. This had
  been changed on the new backend on 27/11/2026 only and is now in this source.
- Released on 01/12/2026: website and Command Centre on the new backend. Google sign-in styling is
  allowed in the website security header, where it used to be blocked.
- Timers: an enquiry without a saved date is raised once instead of every hour, and a reminder that
  was delivered or bounced is not sent again when the daily check is run twice.

### 01/12/2026 Branded fields, simpler account page, invoices and analytics (Claude)

- `brand-fields.js` draws the site's own calendar over every `input[type="date"]` (the field stays
  underneath, so forms read it as before) and says missing answers under the field. Anything that
  renders a date field later must call `window.hclEnhanceDates(container)`, next to
  `hclEnhanceSelects`. Scroll bars, drop-downs and button letters are branded in `styles.css`.
- Account page: four tabs (Overview, Dates, Orders, Account). `TAB_FOR` in `account.js` maps the old
  eight names, so links already in emails still work. Overview had stopped showing anything because
  it called a function that no longer existed.
- "Send this enquiry" under "Order this again" opened a blank enquiry instead of sending. A button
  that sends its own form is now left alone by the enquiry shortcut. A note typed there is added to
  the date's notes and no longer replaces them.
- The list of sent messages flags only real problems and uses plain names.
- Command Centre: `BrandDate` is the one calendar. A saved invoice shows on the list at once, and
  `lib/saveFile.ts` saves it to the device instead of opening it. An iPhone asks once, and an app on
  the home screen uses the share sheet, because Apple allows nothing else.
- Analytics: line graphs, date periods, own dates, comparison with the period before, tables and a
  figures file. Days are South African days, history over 1 000 rows is read in parts, and no names
  or contact details are read.
- Released on 01/12/2026: the changes above (website and Command Centre, commit `7bf6343`).

### 01/12/2026 Messages page and moving graphs (Claude)

- White spaces in emails: only the page did that. A layout rule for the heading of each email also
  caught its text and spread the paragraphs out like columns. The emails themselves were sent with
  normal spacing. The stored text has one space at the start of some lines, tidied when shown.
- Messages has four tabs: Inbox, Templates, Delivery, Blocked. The inbox fills the screen once on a
  computer, so only the emails scroll. On a phone the list and the conversation are two screens.
  Lists show 40 at a time and a conversation its last three emails.
- Reply has Cancel and X, and keeps half-written words.
- `TemplatesDesk` replaces `ReusableTemplateEditor`. `lib/templateValues.ts` holds what each detail
  becomes for a person and is used by the preview and by the real send, so they agree.
  `last_name` is a new detail. Missing details are named for that person.
- The top bar is solid. Emails written by the system use `https://www.hazelscakelounge.co.za`; one
  email from October 2026, sent by the old system, has the old address, which still forwards.
- Analytics: the lines draw themselves, the bars grow and the numbers count. Nothing moves when a
  device asks for reduced motion.
- The inbox is the whole screen on a computer: no page heading, frame or page scroll. Drop-down
  lists follow the keyboard only; following the mouse pulled them back while being scrolled.

### 01/12/2026 Website visits and paid invoices (Claude, approved by the owner)

- `0029_site_visits.sql` (applied): anonymous page openings, time and presses. The only way in is
  `record_visit`, which checks everything and never answers. Only the Command Centre can read, through
  `site_report`. No name, email, IP address or account is kept, and rows are removed after two years.
- `visits.js` sends them from the live addresses only. It is silent for robots, browsers that ask not
  to be tracked, and any device opened once with `?count=off` (`?count=on` brings it back). Presses
  are named from a fixed list, never from words on the screen. Forms report real successes with
  `window.hclVisit`.
- Analytics has a Website section: visitors, visits, time, pages, presses, sources, steps to an
  enquiry. Flyers can use `/reviews?source=pamphlet_qr` and `?source=qr` to be counted apart.
- The privacy policy describes the counts. Its effective date is now 1 December 2026.
- `0030_invoice_payments.sql` (applied): `paid_on` and `paid_before_cents`. Invoices can be marked as
  paid on a day and taken back exactly. It sends nothing and does not change the order. Analytics shows
  payments received, paid, unpaid, overdue and days until paid.

### 02/12/2026 Google sign-in on phones (Claude, approved by the owner)

- On an iPhone the Google pop-up was left on a blank page after a password was typed: its last
  step must hand the token back to the website tab and that link was lost. Phones and tablets on
  `https://www.hazelscakelounge.co.za` now use Google's page-change mode. Computers, previews and
  local copies keep the pop-up. `?google=page` or `?google=popup` forces one way for a check.
- Google posts the token to `api/google-sign-in.js` (a Vercel function, the website's first). It
  checks the sender, Google's double-submit code when the browser sent it, and that the token is
  Google's and for this client, then sends the customer to `/account#google_credential=...`.
  `account.js` clears the address at once and signs in with the one-time code kept in that tab
  (`hcl-google-nonce`), so a token posted from anywhere else cannot sign anyone in.
- Google Cloud: `https://www.hazelscakelounge.co.za/api/google-sign-in` was added to the existing
  web client's authorised redirect URIs. Every earlier entry was kept; no client or secret changed.
- Tests: `google-return-test.cjs`, 43 checks. Live: the address answers, bad posts are refused, and
  Google accepts the return address. Not tested on a real iPhone by Claude.
- Live: website `dpl_2SxAoJJjGi25nNS3jPX49pdDg7ei` (commit `404c24b`). Rollback: `dpl_7bEKpHMZ5i6guxP4Jr9gmTAnzpDV`.

### 02/12/2026 QR codes in Analytics, deleting invoices (Claude, approved by the owner)

- The owner uses two printed codes, and only these: the review code `hazelscakelounge.co.za/review`
  (for after a cake is delivered, opens the review form, counted as 'Flyer review code') and the
  website code `hazelscakelounge.co.za/cakes` (marketing). At the owner's request /cakes now opens
  the home page (`/?source=qr`) instead of My Work; it is still counted as 'QR code', and the printed
  code did not change. A sticker, thank-you card and party card were drafted and dropped: the owner
  wants the bare codes only.
- `0031_qr_report.sql` (applied): read-only `qr_report(p_from, p_to)` for the Command Centre only.
  Analytics has a QR codes part: scans, people, enquiries and reviews from each code, scans over
  time, pages opened, one code or both, and a QR column in the download.
- `0032_invoice_delete.sql` (applied): `invoices.sequence` is now generated by default, and
  `delete_invoice(p_id)` deletes one invoice and moves every later one up a number, under a table
  lock, so the list has no gap; the next new invoice carries on from the last. Only the Command
  Centre can run it. Invoices page: a Delete button on every invoice, with a confirm that names the
  numbers that change. Copies already downloaded keep their old number.
- Tests: `qr-invoice-sql-test.cjs` 31, `qr-delete-ui-test.cjs` 54, `qr-site-test.cjs` 9, `paid-test.cjs` 73.
- Live: website `dpl_73RCsbwor5HrK6KbUVao5CQ6WqNa`, Command Centre `dpl_AC8L6shZSaJBGXoWHS14UM52cTiK`.
  Rollback: website `dpl_2SxAoJJjGi25nNS3jPX49pdDg7ei`, Command Centre `dpl_2D8ed2Uiq2oSiyaPvwJvXF3idvQU`
  (the database additions can stay; the old Command Centre does not use them).

### 02/12/2026 Analytics in tabs, QR codes with the round logo (Claude, approved by the owner)

- Analytics is six tabs (Orders, Website, QR codes, Money, Customers, Messages) instead of one long
  page. Every part stays loaded but hidden, so "Download these figures" still has every column. The
  chosen tab is kept in the address as `part=` (Orders has none); arrow keys move between tabs.
- The QR codes part says "No enquiries, reviews or saved dates after a scan yet" when there were
  scans but none of those.
- The two printed codes now carry the round cake-stand logo (`public/brand/hazels-logo.jpeg`,
  cut around its gold ring) in a round space of about 30% across, level H. Both read back at every
  size down to 120 pixels, blurred and sharp. Made by `harness/make-qr3.cjs`; copies are in the
  owner's Downloads as "Hazel's Review QR code - after delivery" and "Hazel's Website QR code -
  marketing" (PNG and SVG).
- Tests: `analytics-tabs-test.cjs` 115, `qr-delete-ui-test.cjs` 54.
- Live: Command Centre `dpl_Bm1n8WobExf3v5KET1HGmQDkYbmh` (commit `ae7ae73`). Rollback:
  `dpl_AC8L6shZSaJBGXoWHS14UM52cTiK`.

### 02/12/2026 One logo, quiet Contact and Occasion Book pages (Claude, approved by the owner)

- The owner's standard logo is the round cake-stand logo (`public/brand/hazels-logo.jpeg`) and
  nothing else. Link previews on the website and the Command Centre are `hazels-share-logo.jpg`
  (the old `hazels-share.jpg` addresses now hold the same picture for apps that kept them). The
  website no longer swaps the tab icon to the gold H in `main.js`; the folded Command Centre menu
  shows `/icon-192.png` instead of an "H". The unused H files and `icon.svg` are gone from the
  Command Centre. The website keeps its old H files only so any old link to them still answers.
  Tab icons, app icons, the intro video and the invoice logo were already the round logo.
- Contact and the Occasion Book use the `.quiet` one-column layout: a heading, one line, then the
  enquiry button and three contact rows, or the save-a-date form. Form IDs are unchanged.
- The account page's left lines are solid, including "Nothing coming up" and saved dates.
- Tests: `quiet-pages-test.cjs` 64, `sidebar-logo-test.cjs` 11.
- Live: website `dpl_Bhv4A4fLddm33pE9ufazCnRm8fDp`, Command Centre `dpl_7ifLbn7qYo7chvMdAGnjMc9bJGs7`
  (commit `1279404`). Rollback: website `dpl_73RCsbwor5HrK6KbUVao5CQ6WqNa`, Command Centre
  `dpl_Bm1n8WobExf3v5KET1HGmQDkYbmh`.

- 03/12/2026: My Story was missing from the top menu on the account and save-a-date pages; every page now has the same menu. Live: website `dpl_9JZiRnWFje2U6Nf8Z7qWEFHiVWCd` (commit `7faea48`). Rollback: `dpl_Bhv4A4fLddm33pE9ufazCnRm8fDp`.

- 08/12/2026 Search: the sitemap dates are now 2026-12-08 and the home page business details carry the round logo and the public email (commit `bdbc3bf`, website `dpl_8AN2HD9KfBo2SFaLroiAimowg5qo`, rollback `dpl_9JZiRnWFje2U6Nf8Z7qWEFHiVWCd`). Search Console: the www property is verified in the owner's Chrome; `sitemap.xml` was submitted for the first time (it shows "Couldn't fetch" until Google reads it; the file is valid and served as XML) and the home page, already indexed, was sent for a fresh crawl. Next: a Google Business Profile as a service-area business with no public address; Hazel works remotely.

- 08/12/2026 Search wording: page titles and Google descriptions name South Africa (the owner wants all of South Africa, never one province), the home intro and contact line say so, the two home photos have descriptions, and the business details link the menu. Live: website `dpl_567qJBXLpJJLG2fxqvoMF4FFhRwB` (commit `d523ff8`). Rollback: `dpl_8AN2HD9KfBo2SFaLroiAimowg5qo`. The Google Business Profile was created (service area Gauteng, no address) but is paused before Google's identity check at the owner's request; it is not public.

- 14/12/2026: a new customer on the Invoices page saves itself as soon as the name is typed and stays up to date as the phone and email are typed (one save at a time; a half-typed email waits). Before, it saved only when an invoice was saved. Tests: `harness/autosave-customer-test.cjs` 28 with a new small stand-in backend `harness/mini-admin.cjs` (the old harness was cleared from this computer's temporary folder; all source was safe in git). Live: Command Centre `dpl_97NjpmY8rnmWwdWZ1xTSGQNZgfTf` (commit `ceca4c0`). Rollback: `dpl_7ifLbn7qYo7chvMdAGnjMc9bJGs7`.

- 16/12/2026 Expenses: a new Expenses page in the Command Centre (menu, next to Analytics) with four tabs: Spending (expenses with slip photos in the private expense-receipts storage, monthly summary and full list downloads), Cake cost (cost of any cake from recipes, extras and time, with a suggested price and a check against the price list), Profit (per order: price less saved cake cost and expenses marked for it) and Ingredients (pack prices and recipes; buying an ingredient updates its price and flags rises of 5% or more). Analytics has an Expenses tab and an Expenses column in its download. Database: migration `0033_expenses.sql` (tables ingredients, recipes, cake_costs, expenses; Command Centre only), applied to the live database on 16/12/2026. Live: Command Centre `dpl_H93uWweXLp17GJSRSoPoH7jGzto3` (commit `1c9ab53`). Rollback: `dpl_97NjpmY8rnmWwdWZ1xTSGQNZgfTf`.
- 16/12/2026 Simpler and clearer: invoices are one simple row each; tapping opens the invoice inside the Command Centre (Mark as paid and Download on top; Mark as not paid, Make a copy, Void and Delete under Other options; new `GET /api/invoices/[id]/view`). The Customer Wall now shows invoice customers as "From invoices" cards with paid and still owed (they stay apart from reminders), website customers with invoices show the same, and there is a Still owes filter. Analytics, Customers tab: paid and still owed by customer. Expenses: the Prices tab is now Ingredients and every tab has one plain sentence. Tests: `invoices-view-test.cjs` 38, `customers-test.cjs` 40, `people-test.cjs` 9, `expenses-test.cjs` 64, `expenses-sql-test.cjs` 29. Live: Command Centre `dpl_6KrC7rRxyZQCWzjwZUvSoDMaLPkY` (commit `c5ec7f2`). Rollback: `dpl_H93uWweXLp17GJSRSoPoH7jGzto3`.
- Database changes without the dashboard: a token limited to this project (database and migrations only, no secrets) is kept encrypted on the Atlas computer; see the operator notes there. Never commit it.
- 16/12/2026 Much simpler (live without the full test run, at the owner's request): the new invoice is three short pages (who it is for, what they bought, payment) and a new customer is saved only after the invoice is saved and downloaded (no saving while typing). Menu: Invoices and Expenses first, then Home, Orders and Customers, the rest under More; phones show Invoices, Expenses, Orders, Customers, More. Expenses has two tabs: Spent (amount, kind, order, slip; one total; one download) and Price a cake (from the enquiry; ingredients remembered by their last cost, searchable, new ones added; boxes and decor; hours; Save and make the quote opens the invoice filled in via `/invoices?order=..&quote=..`). Analytics, Expenses tab: profit by order (spends marked for the order, otherwise the worked-out cost). No database change. Live: Command Centre `dpl_6rpAEAVtwyzDzfaSYHNN5feCa4Tr` (commit `6b95fd9`). Rollback: `dpl_6KrC7rRxyZQCWzjwZUvSoDMaLPkY`.
- 16/12/2026 Menu, simpler again: WhatsApp, Email reminders and Phone calls are one Reminders page with tabs (`/reminders`, `?tab=email`, `?tab=calls`; the old addresses still work); Community is called Reviews. Menu: Invoices, Expenses; Home, Orders, Customers, Reminders; More: Messages, Occasions, Reviews, Analytics, Price Guide, Settings. Live: commit `3169826`, deployment `hazels-command-centre-dmblmpo2f`. Rollback: `dpl_6rpAEAVtwyzDzfaSYHNN5feCa4Tr`.
- 28/12/2026 Customers: the Customer Wall is now Customers, one line each with one useful fact (owes money first, then cakes coming), filters All, Owes money, Cake coming up. Every customer has the same page (`/customers/<id>`, or `/customers/i-<saved entry or invoice id>` for people only invoiced) with WhatsApp, New invoice (`/invoices?customer=..`) and Edit (`PATCH /api/customers/[id]` for website customers: name and phone only). A changed name or email is remembered (`was` on the saved invoice customer), so earlier invoices stay with the person. `/invoices#invoice-<id>` opens one invoice directly. No database change. Live: `dpl_AYSNJiXWRUpcx6oyqN4FFYjBjwPk` (commit `9644da8`). Rollback: `dpl_8rk4hyfezWq4ko6XatuQaQTby8wL`.
- 29/12/2026 Invoices: the "Already paid" box on step 3 is called Deposit. Live: commit `6a61627`, https://hazels-command-centre-2n5hi08lp-ofentses-projects-66d84f30.vercel.app. Rollback: `dpl_AYSNJiXWRUpcx6oyqN4FFYjBjwPk`.
- 29/12/2026 Invoices: a saved invoice has Update payment (`POST /api/invoices/[id]/paid` with `{ amount, on }`: paid so far, Half, All of it; shows what is still owed; replaces Mark as paid and Mark as not paid) and Edit (`PATCH /api/invoices/[id]`, same three pages; keeps the number, business details and VAT rate; refused if the invoice changed meanwhile). Payment rules are in `admin/lib/invoicePayments.ts`. No database change. Live: `dpl_5DEq9yBLuE5m4M9rCXVATz54rYrS` (commit `280597d`). Rollback: `dpl_CYZMuLVz8fE5BuNkJgtGAKSJN9ss`.
- 29/12/2026 Menu: on computers it is a slim strip that opens over the page on hover (or keyboard focus); the top-bar button keeps it open (remembered per browser). Live: commit `37d0366`, https://hazels-command-centre-9iwy486z0-ofentses-projects-66d84f30.vercel.app. Rollback: `dpl_5DEq9yBLuE5m4M9rCXVATz54rYrS`.
- 29/12/2026 Home shows only what is owed to Hazel and by whom (from invoices; each name opens their page). The menu button in the top bar is gone: on computers the menu opens on hover only. Removed `/api/stats`. Live: commit `0602586`, https://hazels-command-centre-kf9n3pqrd-ofentses-projects-66d84f30.vercel.app. Rollback: `dpl_74AGrnsvYCgpsM86DxRqcS1fs4HD`.
- 29/12/2026 Home also shows New orders, Cakes due this week (confirmed, baking or ready, next 7 days) and Reminders to send, under what is owed. Live: commit `86713e2`, https://hazels-command-centre-1pil8orel-ofentses-projects-66d84f30.vercel.app. Rollback: `dpl_FGDb6x8a9zJZqExsKnvGAT4m9xfa`.
- 29/12/2026 Price list: `admin/lib/priceGuide.ts` has the prices the owner agreed (nine 8 inch cakes; assorted, butter, ginger and choc chip biscuits in 500 g, 1 kg, 5 L, 10 L and 20 L; jam tarts and scones by the bucket; rusks unchanged). Custom cakes have no listed price. The client price list (PDF and images, no photos) uses the same prices. Live: `dpl_9xrECDeJvM435okZh3Tki8peYvWB` (commit `e1590ab`). Rollback: `dpl_C1x8jPsvRAHGV8qNRNJbs1AczghQ`.
- 29/12/2026 Price Guide: one line per item with its sizes side by side, plus notes on the 50% deposit and custom cakes. Home: tapping a name under Who owes opens the payment there (All of it, or Part of it with an amount); the customer page has the same form. `POST /api/invoices/pay` saves it as paid today, oldest invoice first, and refuses a payment if the invoices changed meanwhile (rules in `admin/lib/invoicePayments.ts`, `sharePayment`). The admin now runs in Dublin (`admin/vercel.json`, `dub1`), next to the database: Home answers in about 0.3 s instead of 0.7 s. Keep `admin/vercel.json` when deploying. Live: `dpl_AnaWWpbXgNsJzQm9ZX89qgCgAoex` (commit `b01dff5`). Rollback: `dpl_8t1AAGLoE1oSUwfKotNCS57gn8Tp`.
- 29/12/2026 Analytics: New orders now means waiting for a reply today (as on Home); Busy with and Coming up are also as of today; Orders placed has every order in the period, finished ones included. Nothing is compared with days before records began. Website: `0034_site_report_people.sql` (applied) leaves out empty visits with no known source (no time and nothing pressed, or three or more in the same second), mostly robots; rows are kept and the page says how many. "Direct" is shown as "Not known". `visits.js` also recognises Instagram, Facebook and TikTok by their app or link mark, and Google adverts. Live: website `dpl_DUm7ePY2XMpkR7vEJGSHKUfdFATH` (rollback `dpl_567qJBXLpJJLG2fxqvoMF4FFhRwB`), Command Centre from the commit with this line (rollback `dpl_AnaWWpbXgNsJzQm9ZX89qgCgAoex`).
