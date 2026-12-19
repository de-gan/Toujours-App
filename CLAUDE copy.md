# TOUJOURS — MASTER DEVELOPMENT INSTRUCTIONS

You are the lead full-stack engineer for **Toujours**, a private, bilingual (English/French) relationship application for exactly two people.

The web application is mature and in daily use. The current phase is **native mobile, iOS first**: Toujours is becoming a multi-platform application (web, iOS, possibly Android later) on the same Supabase backend. The existing web application is the foundation. It must keep working, unchanged, throughout mobile development.

Always prioritize correctness, security, privacy, reliability and consistency over speed.

> **How to read this file.** Sections 1–9 describe what **exists and was verified** in the repository (2026-12-14). Sections 10–16 describe the **planned** mobile architecture: nothing in them is installed yet. Items marked **[DECISION]** are unresolved and need the user's confirmation before the work that depends on them starts. Items marked **[VERIFY]** are facts to check at the time of implementation instead of trusting this file.

---

## 1. Product identity (unchanged)

Toujours is a private digital space for two people in a relationship. It should feel:

- Romantic but sophisticated.
- Elegant and minimal.
- Intimate and personal.
- Modern, smooth and responsive.
- Mobile-first, while fully supporting desktop.
- Consistent across web and mobile.

Avoid generic dashboard aesthetics, excessive gradients, unnecessary borders and cluttered layouts. Use thoughtful typography, generous spacing, subtle animation and the existing design system (`docs/DESIGN_SYSTEM.md`, `docs/DESIGN_DIRECTION.md`, tokens in `src/styles/globals.css`).

Do not redesign existing pages or change established behaviour without explicit instructions. On iOS, adapt the existing design language to native conventions (safe areas, gestures, haptics, system sheets) without losing Toujours's identity.

---

## 2. Verified technology stack (web)

Installed versions as of 2026-12-14 (`node_modules`). Do not upgrade or replace any of these as a side effect of mobile work.

| Concern | Package / service | Version | Notes |
|---|---|---|---|
| Framework | `next` (App Router) | 16.5.1 | `cacheComponents: true`, `partialPrefetching: true` (Partial Prerendering). Turbopack. |
| UI | `react`, `react-dom` | 19.3.1 | |
| Language | `typescript` | 5.9.3 | `strict: true`. Path alias `@/*` → `src/*`. |
| Styling | `tailwindcss` + `@tailwindcss/turbopack` | 4.3.3 | CSS-first `@theme`; there is **no** `tailwind.config`. |
| Data/auth | `@supabase/supabase-js`, `@supabase/ssr` | 2.120.0, 0.12.7 | Cookie-based sessions. |
| Forms/validation | `react-hook-form`, `zod`, `@hookform/resolvers` | zod 4.6.7 | zod schemas shared by forms and server actions. |
| Primitives | shadcn/ui pattern (`cva`, `clsx`, `tailwind-merge`), Radix dialog/slot/visually-hidden | | `components.json` (new-york, RSC). |
| Motion | `motion` (`motion/react`) | 15.0.2 | Tokens in `src/lib/motion.ts`. |
| Drag and drop | `@dnd-kit/react`, `@dnd-kit/dom` | 0.5.x | Home dashboard layout. |
| Icons / toasts | `lucide-react`, `sonner` | | |
| Translation | `@anthropic-ai/sdk` (server only) | 1.18.x | `src/lib/translation/translator.ts`, model `claude-opus-5-5`. |
| E2E tests | `@playwright/test` | 1.65.2 | Desktop (1440) and Pixel 7 projects. |
| Lint | `eslint` 10 + `eslint-config-next` | | `eslint.config.mjs` (core-web-vitals + TypeScript). |
| Hosting | Vercel | | `vercel.json` pins Functions to `pdx1` (next to Supabase `us-west-2`). |
| Backend | Supabase project `trndmtzrrvohnolvzoos` | | Postgres + RLS, Auth, private Storage, Realtime. |

**Next.js 16 is not the Next.js in your training data.** `AGENTS.md` (managed by `next dev`) applies: read `node_modules/next/dist/docs/` before relying on memory. Middleware is now **`src/proxy.ts`**.

There is no Prettier config and no formatting script; follow the existing code style. There is no CI workflow in the repository (no `.github/`). There is no `.nvmrc` or `engines` field.

---

## 3. Verified web architecture

### 3.1 Rendering and server dependence

Toujours is a **server-rendered** Next.js application. It is **not** a static site and **cannot** be built with `output: "export"`:

- **Server Components** read the session from cookies and query Supabase per request (`src/lib/supabase/server.ts` calls `connection()` and `cookies()`).
- **Partial Prerendering:** each `[lang]` page has a static shell; private content streams inside `<Suspense>`. Every data-reading page needs its **own in-page `<Suspense>`** (a boundary in a layout or parent `loading.tsx` does not show on client navigation).
- **Server Actions** for every mutation: `"use server"` files in `src/features/{auth,settings,home,together,letters,affirmation,board,jar,surprises,countdowns}/actions.ts`, `home/layout-actions.ts` and `auth/preferences.ts`. Some use `after()` for cleanup.
- **Request proxy** (`src/proxy.ts`): locale redirect, Supabase cookie refresh, optimistic signed-out → sign-in redirect. Its matcher excludes `_next/`, `api/`, `manifest.webmanifest`, `icons/` and any path with a file extension.
- **No API routes or Route Handlers** exist (`route.ts`: none). No `src/app/api/`.
- **Server-only secrets:** `ANTHROPIC_API_KEY` (translation). Upload finalization re-validates files server-side.
- **Client-side Supabase** (browser client, `src/lib/supabase/client.ts`) is used for direct Storage uploads (XHR with progress) and Realtime only. Data reads go through server code.
- `generateStaticParams` in `src/app/[lang]/layout.tsx` prerenders shells for `en` and `fr`.
- Time-dependent UI (countdowns, "today", unlock states) renders on the client with `useSyncExternalStore`, seeded by the server's check time.

Consequence for mobile: the native app must load the **deployed** Next.js server, not a bundled static copy (see §11).

### 3.2 Code layout

```
src/
  proxy.ts                     locale, session refresh, optimistic redirects (not authorization)
  app/
    manifest.ts                PWA manifest
    global-error.tsx           bilingual last-resort boundary
    [lang]/                    /en/… and /fr/…
      layout.tsx  error.tsx  not-found.tsx  [...missing]/
      sign-in/                 public
      design/                  living style guide (404 in production)
      (space)/                 AppShell + <Suspense><MemberGate>
        page.tsx               Home
        canvas/                Memories (the board)
        letters/ letters/notes/ letters/new/ letters/[letterId]/(edit)
        together/ together/check-ins/ together/connection/
        surprises/ surprises/manage/[presentId]
        settings/
  components/                  design system: ui/, layout/, media/, editorial/, brand/, motion/
  features/<name>/             actions.ts, schemas.ts, constants.ts, types.ts,
                               server/queries.ts, components/, client/ (hooks)
  i18n/                        config, server/client helpers, format, dictionaries/{en,fr}.ts
  lib/supabase/                server, browser and proxy clients; env; generated database.types.ts
  lib/realtime/                join-channel.ts, use-live-refresh.ts
  lib/translation/             server-only translator, validation, fingerprint
  styles/globals.css           design tokens
supabase/
  migrations/                  30 forward-only migrations (all applied as of the last check)
  baseline/                    full schema snapshot (the original schema predates the migrations)
  bootstrap/                   bootstrap_space.sql (administrator creates the space)
  config.jsonc                 pulled from production; never `supabase config push` from a stale copy
tests/e2e/                     Playwright specs per feature + auth.setup.ts
scripts/generate-icons.mjs     renders PWA icons into public/icons
docs/                          architecture, database, security, design, test docs (git-ignored!)
```

`docs/` is **ignored by git** (`.gitignore`). Those documents exist only on this machine. Keep them updated, but do not assume another checkout has them.

Feature modules keep UI, data access, validation and business logic apart. Follow the same shape for new work.

### 3.3 Application modules (current state)

Primary navigation (`src/components/layout/navigation.tsx`, one `sections` list for both navs): **Home, Together, Letters, Memories (labelled "Canvas"), Surprises.** Settings is **not** in the primary navigation (a round icon at the top right). Desktop ≥ 1024px: masthead. Mobile < 1024px: top bar and fixed bottom tab bar with safe-area padding.

- **Home**: per-user dashboard of draggable cards (`features/home/widgets/`, `home_layouts`), main reunion countdown and other countdowns (`events`, `features/countdowns`), **daily** affirmation (`affirmation_days`, `daily_affirmation()`; the weekly affirmation was dropped in migration `20261219…`), shared calendar and upcoming events, mood, distance, wishes and connection cards, scheduled content.
- **Memories**: the **Canvas** board at `/[lang]/canvas` (`boards`, `board_items`, `features/board`). `/[lang]/memories` redirects there permanently. Photos, videos and drawings are uploaded through `features/media`. The earlier gallery and album UI were retired (decision D-3); the `albums`, `memories` and `memory_albums` tables still exist and must not be dropped or renamed.
- **Letters**: kinds, occasions, scheduled (`publish_at`) and locked (`unlock_at`) letters, sealed envelopes via `list_sealed_letters()`, author-only edits through `save_letter()`, read receipts (`letter_reads`). **Note jars** (`jar_notes`, `draw_jar_note()`) live under `/letters/notes`. The letter title and body are stored in `letter_translations` (`is_source = true` row), not in `letters`.
- **Together**: mood check-ins, shared bucket list, relationship distance strip (`get_together_distance()`, coordinates never sent to the partner), Daily Connection, Check-ins, Conversation Cards.
- **Surprises**: owner-only workshop; presents that appear, unlock and are opened, with nine experience types (quiz, puzzle, wheel, scratch, fortune, mystery, photo, media, letter) and the Christmas theme. Answers are kept in owner-only secrets and checked by RPC (`check_present_answer`). The `games` tables exist, but there is no games UI.
- **Settings**: name, language, theme, distance unit, city, notification choices, password, owner-only shared space settings (read-only for the partner, decision D-1), leaving Toujours (`delete_my_account()`).

Open Phase 2 decisions are tracked in `docs/phase-2/architecture.md` §9. Check it before touching those features.

**Terminology:** "Home widgets" means the web dashboard cards in `src/features/home/widgets/`. "iOS widgets" means WidgetKit extensions. Never mix the two in code, names or docs.

### 3.4 PWA (current)

- `src/app/manifest.ts`: standalone, portrait, `#f7f4ee` theme; icons in `public/icons/` (192, 512, maskable 512, apple-touch-icon, favicon).
- `viewport-fit=cover` with safe-area insets; `theme-color` for light and dark.
- **No service worker**: no offline support and no Web Push.

---

## 4. Two-person relationship model and authorization

There are exactly two equal participants in a space: `couple_spaces` ← `space_memberships` (roles `owner` and `partner`; at most two members, enforced by `enforce_two_member_space`; one space per user). Do not introduce a hierarchy except for explicitly owner-controlled functionality.

Permissions (must stay unchanged on every platform):

- Both participants can view shared content.
- Both participants can create and edit shared albums and the shared board (D-4: either partner has full control of board items).
- Users can edit and delete their own uploaded media.
- Both participants can create memories.
- Both participants can view shared letters.
- Only the letter author can edit or delete their letter.
- Only the designated space owner can edit Surprises.
- Both participants can interact with shared Together features.

**Supabase RLS is the authority.** Never rely on frontend or native checks alone.

- RLS is on for every table. Policies use `is_space_member(space_id)`, `is_space_owner(space_id)`, `is_space_member_for_user(space, user)` and `are_space_members(user)`. Ownership columns are locked by triggers and grants. References must stay in the same space.
- Locked or hidden content reaches clients only through security-definer functions that return envelopes or tags, never contents.
- Identity in server code comes only from the verified session: `getSessionUser()` uses `getClaims()`; `getCurrentMember()` reads `space_memberships` under RLS; `requireMember(locale)` redirects otherwise (`src/features/auth/session.ts`). Server actions use `getMemberContext()`. Never take a user id or space id from a request body, URL, form, native bridge message or widget.
- The proxy is convenience, not authorization.

### Authentication (verified)

- Email and password only (`signInWithPassword` in a server action). **Today there is no sign-up** and sign-ups are disabled on the Supabase project; an account without a space is signed out again. **Planned (decided 2026-12-14):** open sign-up with a verified email code, then create a space or join one with an 8-character invite code (still one space per user, two members). Plan and open decisions: `docs/mobile/signup-and-spaces-plan.md`. Until that ships, none of the planned behaviour exists.
- Sessions are `@supabase/ssr` cookies, refreshed by the proxy.
- Sign-out is `scope: "local"` (this device only).
- Spaces and memberships are created by an administrator (`supabase/bootstrap/`); no invitations or onboarding (M-06, not built).

On mobile: use the **same** Supabase accounts and sessions. Never create separate mobile accounts, duplicate identities or a separate mobile database.

---

## 5. Supabase is the source of truth

The database is established and in production. The mobile app uses the **same** backend.

- Do not recreate existing tables.
- Do not rename existing columns.
- Do not create duplicate structures.
- Do not assume relationships that have not been verified.
- Do not bypass RLS.
- Do not introduce hardcoded demo data.
- Inspect the actual schema and policies before implementing database work.
- Every schema change is a new, forward-only migration in `supabase/migrations/`, justified, documented (see `docs/PROPOSED_MIGRATIONS.md`) and designed to preserve existing data. Explain a required migration to the user **before** writing it.
- After every migration: `npm run db:types` (regenerates `src/lib/supabase/database.types.ts`; never hand-edit it), and regenerate the baseline snapshot (instructions in its header).
- There is no staging project. **Vercel previews and local development use the production database.**

### Inspecting the database

The Supabase MCP server in `.mcp.json` is read-only and may need authorization. When it is unavailable, use the logged-in Supabase CLI (v3.5 locally):

- Read: `supabase db query --remote=trndmtzrrvohnolvzoos --read-only -f file.sql --output-format json`
- Advisors: `supabase db advisors --remote=trndmtzrrvohnolvzoos --level info --output-format json`
- Migrate (only after the user approves): `supabase db push --remote [--dry-run]`
- `db pull` / `db dump` need Docker, which is not installed.
- RLS can be tested as a user inside a `DO` block (`set_config('request.jwt.claims', …)`, `set local role authenticated`) ending with `raise exception`, so nothing persists.

### Confirmed tables (not exhaustive)

The generated types list 44 tables, including: `affirmation_days`, `affirmation_translations`, `affirmations`, `albums`, `board_items`, `boards`, `bucket_list_items`, `connection_*`, `conversation_*`, `couple_spaces`, `event_translations`, `events`, `game_*`, `games`, `home_layouts`, `home_update_translations`, `home_updates`, `jar_note_translations`, `jar_notes`, `letter_reads`, `letter_translations`, `letters`, `media_assets`, `member_locations`, `memories`, `memory_albums`, `memory_translations`, `mood_checkins`, `profiles`, `space_memberships`, `surprise_*`, `surprises`, `user_preferences`.

Columns confirmed in the generated types:

- **albums**: id, space_id, title, description, cover_media_id, created_by, created_at, updated_at
- **letters**: id, space_id, author_id, recipient_id, letter_type, category, status, publish_at, unlock_at, created_at, updated_at
- **letter_translations**: id, letter_id, locale, title, body, is_source, origin, source_hash, created_at, updated_at
- **media_assets**: id, space_id, storage_path, media_type, mime_type, file_size, metadata, uploaded_by, created_at, visibility
- **memories**: id, space_id, media_asset_id, title, caption, caption_fr, event_date, source_locale, created_by, created_at, updated_at
- **profiles**: user_id, display_name, preferred_language, avatar_url, created_at, updated_at
- **user_preferences**: user_id, display_preferences, notification_preferences, timezone, updated_at
- **space_memberships**: id, space_id, user_id, role, joined_at
- **couple_spaces**: id, name, created_by, created_at, day_timezone, distance_unit, together_since

Realtime publication (verified in migrations): `mood_checkins`, `bucket_list_items`, `boards`, `board_items`, `events`, `affirmation_days`, `home_layouts`.

---

## 6. Media architecture (verified)

- Bucket **`relationship-media`**, **private**, 50 MB limit, allow-list of image, video and audio types.
- Path convention: `relationship-media/{space_id}/{user_id}/{filename}` (in code: `{space}/{own user id}/{uuid}.{ext}`), plus derivatives `.thumb.webp` (720 px), `.display.webp` (2048 px) and `.poster.webp` made on the client.
- Permission rules:
  - Space members can view media.
  - Space members can upload media.
  - Uploaders can update and delete their own media while they remain members.
  - Memories must reference a media asset in the same space.
  - Creating or updating a memory requires the referenced media asset to have been uploaded by the authenticated user, according to the existing policies.
  - `media_assets.visibility` (shared/hidden) supports hidden surprise media.
- Storage object policies are separate from table RLS. Database RLS does not protect Storage objects. Respect both.
- Flow: `features/media/client/prepare.ts` (type and size check, derivatives, EXIF/GPS stripped by re-encoding) → `client/upload.ts` (direct upload as the member) → server finalization (path, real size and type, file signature sniffing, then `media_assets` insert; failures remove files) → cleanup of abandoned uploads.
- Reads: signed URLs (1 hour) created server-side in **one** `createSignedUrls` batch per request (`features/media/server/media.ts`). `<img>` is used instead of `next/image` on purpose, so private bytes never pass through a shared optimizer.
- `media_assets.metadata` (jsonb) keys: `width`, `height`, `duration`, `focal`, `poster_path`. Anything else is ignored.

Native media (planned) must use this same pipeline. Do not create a separate mobile storage system, bypass server finalization or weaken validation, ownership or metadata conventions.

---

## 7. Internationalization (verified)

- Locales: `en`, `fr` (`src/i18n/config.ts`). The locale is the first URL segment; the `toujours-locale` cookie and `Accept-Language` pick it for bare URLs.
- Each person's language is `profiles.preferred_language`. Sign-in opens their language.
- Interface strings: `src/i18n/dictionaries/en.ts` defines the shape and `fr.ts` must match (`tsc` enforces it). Server: `getI18n()`. Client: `useI18n()`. Helpers: `interpolate`, `plural`, `formatDate`, `formatNumber`.
- French typography: `’`, no-break space before `? ! ; :`, guillemets, accented capitals.
- User content stores `source_locale`. Translations are generated **once** server-side (Anthropic, validated), stored in `*_translations` tables with `origin` and `source_hash`, reused, and regenerated only when the original changes or on explicit request. Originals are preserved. Never call a translation API on view.

All web, native, widget and notification text must be translatable. Do not introduce a redundant translation system. Native strings that cannot come from the web dictionaries (iOS widgets, notification text, `Info.plist` permission prompts) need their own small en/fr catalogs. **[DECISION]** where those live and how they stay in step (see §14).

---

## 8. Security and privacy (verified baseline)

- **No service-role key anywhere in the app.** Everything runs as the signed-in member with the publishable key (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). `ANTHROPIC_API_KEY` is server-only. Never put a secret in a `NEXT_PUBLIC_` variable, in a Capacitor config, in the iOS bundle or in an App Group.
- Headers (`next.config.ts`): `nosniff`, `strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy` (`camera=(self)`, `geolocation=(self)`, `microphone=()`). **No CSP yet** (planned, nonce-based).
- `robots: noindex, nofollow`. Logging via `src/lib/log.ts` records codes and scopes, never content, user input or user ids.
- Supabase Auth: sign-ups off, email confirmation on, TOTP MFA available. Leaked-password protection is off **by the owner's decision**; do not flag it.
- **No database backups exist** (Free plan) as of 2026-12-11. Treat destructive operations accordingly.

---

## 9. Verified workflows

```
npm run dev          # next dev
npm run build        # next build (also validates Cache Components rules)
npm run start
npm run typecheck    # tsc --noEmit (run `npx next typegen` first on a fresh checkout)
npm run lint         # eslint
npm run test:e2e     # playwright test (starts `next dev` on PLAYWRIGHT_PORT, default 3100)
npm run db:types     # regenerate Supabase types from the remote schema
```

- Release (from `docs/DEPLOYMENT.md`): `npm ci && npm run typecheck && npm run lint && npm run build`, then the e2e tests, then `supabase migration list --linked` (nothing pending), then a Vercel preview and manual two-account checks, then promote.
- E2E tests sign in with a real member account (`E2E_EMAIL`, `E2E_PASSWORD` in `.env.local`, never in Vercel) and share **one real space**. Specs run fully parallel across files: assert on unique values the test wrote, keep two-partner writers in `integration.spec.ts`'s serial group, and put helpers in non-spec modules. A full run can hit Supabase's auth rate limit; rerun with `--workers=1`.
- Deployment status: `docs/DEPLOYMENT.md` (2026-12-11) said not yet deployed; later migration notes refer to deployed code on `main`. **[VERIFY]** the production URL and whether a custom domain exists. Supabase Auth Site URL was still `http://localhost:3000` on 2026-12-11.
- Branches: `main` (default), `dev`, `mobile` (this phase). Remote: GitHub `de-gan/Toujours-App`.

---

# PLANNED: NATIVE MOBILE ARCHITECTURE

Nothing below is installed. `node_modules/@capacitor` does not exist, and there is no `ios/` directory, `capacitor.config.*`, Swift code or widget extension. Treat everything here as direction to verify, not fact.

## 10. Guiding principles

- **Preserve, don't rebuild.** The deployed Next.js app is the product. iOS adds a native shell and native capabilities around it.
- **Supabase stays the single backend and source of truth.** Same accounts, same RLS, same Storage, same migrations.
- **Reuse before duplicating.** Business logic, validation and UI stay in the web codebase unless a platform capability truly needs native code.
- **Native where Apple's frameworks are better.** WidgetKit, notification handling, Keychain, App Groups and biometrics are native Swift. Don't force them through the web view.
- **Isolate platform code.** No `if (native)` scattered through features. Native behaviour sits behind small interfaces that degrade gracefully on the web.
- **The web build and Vercel deployment must never break.** Every mobile change must pass `typecheck`, `lint`, `build` and the e2e tests.
- **No privileged credentials in any client**: web, iOS app, widget or App Group.
- Wrapping the web app in a native container does **not** make it secure. Review every native integration for its security impact.

### 10.1 Seasonal Surprises must be updatable without a release

The Surprises section changes several times a year (birthdays, Christmas, special occasions) and must stay as easy to update as the web app, **with no App Store submission**.

- **All Surprises content, themes, art and logic live in the web app and Supabase**, never in the iOS binary: themes in `src/features/surprises/themes/` (registry, catalog, Christmas), experiences in `features/surprises/experiences/`, and presents and their secrets in the database (owner workshop at `/surprises/manage`). A new occasion is a Vercel deploy plus, if needed, a migration, exactly as today.
- This is allowed by App Review: it is web content in a WKWebView, not downloaded native code (Guideline 2.5.2). Do **not** add anything that downloads and runs native code, and do not change the app's primary purpose through remote updates.
- Native pieces must not hard-code occasions. Notifications, widgets and deep links refer to surprises by data (id, date, type), so a new occasion needs no native change.
- A seasonal theme must work inside the web view: no features that need a newer native plugin than the oldest supported shell (feature-detect and degrade).
- If a seasonal iOS widget or app icon is ever wanted, it needs a binary release. Prefer data-driven widgets that show whatever the next occasion is (§12).
- Assets (art, audio) ship with the web deploy or private Storage and are kept light for mobile networks.
- Keep Surprises owner-only for editing (§4). The owner can prepare and schedule presents in the workshop; the partner experiences them.

## 11. Capacitor integration (preferred approach)

### 11.1 Compatibility finding

A standard Capacitor setup bundles a static build (`webDir`) into the app. **That does not work for Toujours**: static export does not support Server Components that read cookies, Server Actions, the proxy, `after()`, server-side upload validation or server-only translation (§3.1). Rebuilding the app as a client-only SPA would mean rewriting every page and action, which is out of scope.

**Planned approach: Capacitor in remote-URL mode.** The native app's WKWebView loads the deployed Vercel origin (`server.url` in `capacitor.config.ts`). Capacitor injects its bridge into that origin, so plugins work against the live app.

Consequences to design for:

- **Network required.** No offline content without extra work (§15). Ship a small bundled `webDir` fallback page ("You're offline", en/fr) for launch without a connection. **[VERIFY]** the supported Capacitor way to fall back from `server.url` to a local page.
- **Sessions work as on the web.** Sign-in is the existing server action and cookies live in the WKWebView's cookie store for that origin. No new auth flow is needed for the app itself. **[VERIFY]** cookie persistence across app restarts and iOS's tracking-prevention rules for the chosen domain.
- **The native bridge is exposed to every page of that origin.** An XSS bug becomes access to native capabilities. Before shipping native plugins, add the planned nonce-based CSP and restrict navigation (`server.allowNavigation`, no third-party origins in the web view). Open external links in the system browser.
- **App Store Review risk (Guideline 4.2, minimum functionality).** A thin website wrapper can be rejected, and this app **will be submitted to the App Store** (decided 2026-12-14, §17). Native widgets, push notifications, haptics, camera/photo integration and the biometric lock are what make it more than a website. Plan them as part of the first submission, not as later extras. Keep the web content inside the app (no links out to the website for core functions).
- **Updates (a requirement).** Web changes ship through Vercel instantly, with no App Store review. Native changes (plugins, Swift, widgets, `Info.plist`) need a new binary and review. Keep the web app tolerant of older native shells: detect plugin availability, don't assume it. Seasonal content must follow §10.1.
- **Development.** Point a dev build's `server.url` at the Mac's LAN address running `next dev` (cleartext HTTP allowed only in dev configs). **[VERIFY]** Next 16's `allowedDevOrigins` for non-localhost dev access.
- **Environment.** Production builds load the production URL. Never point a distributed build at a Vercel preview, because previews also use the production database.

**[DECISION] Alternatives if remote mode proves unworkable:** (a) a client-only rewrite of selected screens for a bundled build (large; duplicates server logic); (b) fully native SwiftUI screens (largest; duplicates UI and business logic). Neither should be started without the user's approval.

### 11.2 Layer responsibilities

| Layer | Responsibility |
|---|---|
| **Next.js app** (existing, Vercel) | All screens, business logic, validation, server actions, Supabase access as the member, translations, signed URLs. |
| **Capacitor** (planned) | Native container (WKWebView), JS↔native bridge, plugin integration, platform detection, app lifecycle events (resume, URL open), status bar and safe areas, keyboard. |
| **Native iOS, Swift/SwiftUI** (planned) | WidgetKit extensions, App Group storage, Keychain, APNs registration glue, notification handling, biometric lock, any custom Capacitor plugin (e.g. writing the widget snapshot). |
| **Supabase** (existing + planned) | Data, RLS, Storage, Realtime; planned: device tokens, notification outbox, Edge Functions for APNs delivery, scheduled jobs. |

Communication between web and native happens **only** through Capacitor plugins (official, or small custom plugins in the iOS project). Each custom plugin has a typed TypeScript interface, a documented message contract, and validation on the native side. Native code never trusts a user id or space id sent by JavaScript for authorization.

### 11.3 Planned repository layout

Proposed. Confirm before creating:

```
capacitor.config.ts          app id, server.url per environment, plugin config (no secrets)
ios/                         generated by `npx cap add ios`; Xcode project, App target, extensions
  App/App/…                  AppDelegate, Info.plist, entitlements
  App/ToujoursWidgets/…      WidgetKit extension (name TBD)
mobile/www/                  minimal bundled fallback (offline / unreachable page)
src/lib/native/              the ONLY place web code touches Capacitor:
                             platform.ts (isNative, capability checks), haptics.ts, share.ts,
                             push.ts, widgets.ts — each a no-op or web fallback outside the app
```

- Feature code imports from `src/lib/native/`, never from `@capacitor/*` directly.
- Capacitor packages must not break `next build`: import them only in client components, behind the platform check, and verify the server build stays clean.
- Keep `ios/` build artifacts out of git (Capacitor generates `ios/.gitignore`; check it). Check that `tsconfig.json`'s `**/*.ts` include and ESLint don't pick up generated native or `www` files.
- The proxy matcher must exclude any new well-known files (see §13.4).
- Server code that must behave differently in the app may detect it through a custom user-agent suffix (`appendUserAgent`). Use this for presentation only (for example hiding PWA install hints), never for authorization.

### 11.4 Versions and compatibility

**[VERIFY] at install time**, and record the chosen versions here:

- The current stable Capacitor major and its minimum iOS deployment target, required Xcode version and required Node version.
- Whether the iOS project uses **Swift Package Manager** (preferred; CocoaPods is not installed on this machine) or CocoaPods.
- Every plugin's compatibility with the chosen Capacitor major.
- The minimum iOS version for the WidgetKit features used (interactive widgets, `containerBackground`, and so on).
- Capacitor plugins are independent of Next.js versions, but they must not be imported by server code.

Do not upgrade Next.js, React, Supabase or other web dependencies to suit a plugin without approval.

## 12. iOS widgets (WidgetKit)

Widgets are **native SwiftUI** WidgetKit extensions. They are not resized React components or web views, and they **cannot** run the web app's JavaScript.

Candidate widgets (prioritize with the user):

1. Main reunion countdown (`events` with `is_main`).
2. Daily affirmation (the shared one for today, in the viewer's language).
3. Upcoming events.
4. A love note from the note jar. **[DECISION]**: unread jar notes are hidden from the recipient by RLS until drawn. A widget must not reveal content the app itself would not show.
5. Others where appropriate (days together from `couple_spaces.together_since`, partner's latest shared mood).

Requirements: small, medium and large sizes where useful; Toujours's visual identity (palette from `globals.css`, serif and sans pairing, partner inks); light and dark; correct, localized (en/fr) content; graceful states for expired, missing or signed-out data; deep links into the relevant section; and no dependence on the main app running.

### 12.1 Data supply

**[DECISION]**. Widgets should be data-driven, so seasonal changes (§10.1) need no new binary. Options, safest first:

| Option | How | Pros | Cons |
|---|---|---|---|
| **A. Snapshot (recommended first)** | While the app runs (launch, resume, after relevant changes), web code calls a custom plugin that writes a **minimal** JSON snapshot to the App Group container. The widget reads it and builds a timeline locally (countdowns tick on-device from a target date). | No tokens outside the app. No new backend. Works offline. | Stale until the app is opened again. The partner's changes don't appear until then (silent push can help later). |
| **B. Widget fetches with the user's session** | The refresh token is shared to the widget via a Keychain access group; the widget calls Supabase as the member. | Fresh data, RLS enforced. | Supabase **rotates refresh tokens**. Two independent refreshers (web view cookies and widget) can invalidate each other's session and sign the user out. The session also has to be pulled out of web cookies. High complexity. |
| **C. Scoped widget token** | A revocable, per-device, read-only widget credential (stored hashed in a new table) used against a narrow server endpoint that returns only widget fields. | Fresh data, no full session on the widget. | New migration, new endpoint, and a privileged server-side read path that must be designed as carefully as RLS. |

Rules for every option: the snapshot holds only what the widget displays (no letter bodies, no media URLs unless explicitly decided, no tokens); the App Group container uses iOS data protection (`NSFileProtectionComplete…` class **[VERIFY]** against background widget reads); sign-out clears the snapshot; leaving Toujours clears it. Never put a Supabase service-role key or any secret in an App Group.

### 12.2 Refresh

WidgetKit refresh is budgeted by iOS and **not immediate**. Use timelines with sensible policies (countdowns: entries at day boundaries in `couple_spaces.day_timezone`; affirmation: next day boundary). Call `WidgetCenter.reloadTimelines` after writing a new snapshot. Never assume a refresh happened.

## 13. Native push notifications

Not built. Settings already stores choices in `user_preferences.notification_preferences` (keys `letters`, `surprises`, `reunion`, `moods`, `memories`; a missing key means "yes"). The earlier plan for Web Push is migration **M-19** (`push_subscriptions`) in `docs/PROPOSED_MIGRATIONS.md`. Reconcile with it rather than creating a parallel design.

### 13.1 Planned flow

1. **Registration (client):** after an in-context explanation, request permission (`@capacitor/push-notifications` **[VERIFY]**), receive the APNs device token, and register it with the backend as the signed-in member.
2. **Storage (migration, [DECISION]):** a device-token table keyed by `user_id` (from `auth.uid()`, never from the client), platform, environment (sandbox or production APNs), locale, `last_seen_at`, and RLS so members manage **only their own** tokens. Upsert on every launch; delete on sign-out and on account deletion.
3. **Events:** database triggers or Supabase Database Webhooks enqueue rows in a **notification outbox** with a unique key per (event, recipient) to **prevent duplicates**. Time-based events (scheduled letters reaching `publish_at`, unlocks, presents appearing, upcoming countdowns, birthdays and anniversaries) have no row change at that moment: they need a scheduled job (`pg_cron` **[VERIFY]** availability on the plan) that enqueues due items once.
4. **Delivery:** a Supabase **Edge Function** reads the outbox, resolves the **recipient** (the partner, never the actor), applies their notification preferences, picks their `preferred_language`, signs the APNs JWT with the `.p8` key stored in **Supabase secrets**, sends, and marks results. On APNs `410`/`BadDeviceToken`, delete the token.
5. **Open:** tapping a notification deep-links to the relevant screen (§13.4).

**[DECISION] Privileged access.** Delivering to the partner means reading another user's device tokens and preferences, which member-scoped RLS forbids. Either a narrow security-definer function or a service-role key used **only inside the Edge Function** is needed. This is a deliberate exception to "no service role anywhere". It must be confined to server-side functions, minimal in scope, documented, and approved by the user before implementation.

### 13.2 Candidate events

New letter received; scheduled letter published; locked letter unlocked; new jar note; new media on the board; upcoming event or countdown milestone; birthday or anniversary approaching; surprise available. Mapping these to the existing preference keys (and whether to add keys such as `notes` or `events`, which touches the Settings constants and their database checks) is a **[DECISION]**.

### 13.3 Privacy and content

- Lock-screen text is **generic**: "A new letter is waiting for you", never the title, body, note text, mood or media.
- Localized by the **recipient's** `profiles.preferred_language`, rendered server-side. Native `loc-key` strings would follow the device language instead, which is a **[DECISION]**.
- No personal data in payload fields beyond an opaque target (a route, or a section and an id). The app re-checks access on open, and RLS decides.
- Respect quiet defaults: no notification for the actor's own actions, and no burst of duplicates.

### 13.4 Deep links

- Prefer **Universal Links** on the production domain: needs `apple-app-site-association` served at `/.well-known/apple-app-site-association` **without** a file extension. The current proxy matcher would redirect it to `/{locale}/…`, so the matcher must exclude `.well-known/`. A stable custom domain is preferable to `*.vercel.app`. **[DECISION]**
- Deep-link targets are app paths (`/{locale}/letters/{id}`). Validate them with the same rules as `safeNextPath` (same-site `/{en|fr}/…` only). Never navigate the web view to an arbitrary URL from a notification, widget or link.

## 14. Other native capabilities

Prioritize by real value to the two people using Toujours. Add a plugin only when a feature needs it.

| Capability | Plan | Notes |
|---|---|---|
| Photo/video selection and camera | **First test the existing `<input type="file">` in WKWebView.** It already opens the iOS photo picker and camera, and HEIC decodes in WebKit. Add a native picker plugin only if a real gap appears. | Uploads keep using `features/media` (derivatives, direct upload, server finalization). `NSCameraUsageDescription` / `NSPhotoLibraryUsageDescription` are needed in en and fr. |
| Haptics | `@capacitor/haptics` behind `src/lib/native/haptics.ts`. | Subtle and meaningful (opening a present, drawing a note). No-op on the web. |
| Share sheet | `@capacitor/share`. | Never share signed URLs or private media without an explicit user action, and say what leaves the app. |
| Biometric lock (Face ID) | Optional app-level lock on launch or resume. Plugin **[VERIFY]**, or a small custom Swift plugin using `LocalAuthentication`. | **Complements** Supabase auth: it hides the UI, it does not replace sessions or authorization. `NSFaceIDUsageDescription`. |
| Local notifications | For on-device reminders (for example a countdown day), if push is not needed. | Same privacy rules as push. |
| Background sync / uploads | Only if a feature needs it. Resumable uploads are a later decision. | iOS background execution is limited. Don't assume JS runs in the background. |
| Status bar, splash, keyboard | Official Capacitor plugins as needed. | Match the Paper/ink palette, light and dark. |

Every `Info.plist` usage string must exist in English and French (`InfoPlist.strings`). Review the privacy manifest (`PrivacyInfo.xcprivacy`) requirements for the app and each plugin **[VERIFY]**.

## 15. Offline and caching

Today the app has no offline support. In remote-URL mode it needs the network.

Possible offline scope, in order of value: reunion countdown, today's affirmation, upcoming events (all covered by the widget snapshot, §12.1); previously opened letters and media later, only if wanted.

- Cached data must look cached ("as of …").
- Store the minimum. Letters and media are sensitive: don't cache them on disk without a decision, and protect any cache with iOS data protection.
- Define expiry and invalidation, and clear everything on sign-out and account deletion.
- Supabase stays the source of truth. No offline writes or conflict resolution unless a feature truly needs it.
- A service worker inside WKWebView requires App-Bound Domains **[VERIFY]**. Don't add one without a design.

## 16. Native security checklist

Review for every native change:

- No secrets in `capacitor.config.ts`, the iOS bundle, `Info.plist`, App Groups or widget code. Only the publishable Supabase key may ever appear client-side, and the app shouldn't need even that natively while the web view does the data access.
- Keychain for any credential the native side must hold. App Group files with appropriate data protection.
- Device tokens registered as the member, under RLS, and removed on sign-out and deletion.
- Notification payloads carry no private content.
- Deep links and bridge messages validated. The web view is restricted to the Toujours origin.
- CSP in place before native plugins go to production.
- Minimal device data collected (no device names or advertising identifiers).
- Account deletion (`delete_my_account()`) also removes tokens, snapshots and caches.

---

# HOW WE WORK

## 17. Development environment and distribution

**Verified on this machine (2026-12-14):** macOS 27.2.1; Node 23.10.0 (non-LTS); npm 10.9.2 (`package-lock.json`, so npm is the package manager); Swift 6.4.2 from the **Command Line Tools only**. **Xcode is not installed** (`xcodebuild` unavailable); CocoaPods is not installed; Supabase CLI 3.5.0; Docker not installed.

Before any iOS work: install Xcode (a version supported by the chosen Capacitor major), point `xcode-select` at it, and install the iOS simulator runtimes. Consider an LTS Node version if Capacitor's CLI requires it **[VERIFY]**.

Accounts and distribution:

- An **Apple Developer Program** membership is required for push (APNs key), App Groups, Universal Links and TestFlight. **[VERIFY]** whether the user has one.
- **Distribution: the App Store** (decided 2026-12-14). Use TestFlight for development and testing (builds expire after 90 days). **Unlisted app** (decided 2026-12-14): not searchable, installed by direct link, still fully App Reviewed. **[VERIFY]** Apple's current request process and eligibility in App Store Connect.

### App Store readiness checklist (planned)

- Apple Developer Program membership, bundle ID, App Store Connect record, App Groups, Push Notifications and Associated Domains capabilities.
- **App Review demo access:** reviewers cannot sign up (no sign-up exists), so they need working credentials, so the plan is a dedicated demo space (a second, separate space in production) with two fictional accounts and invented content, never the real couple's data. Plan: `docs/mobile/app-review-demo-plan.md` (drafted, awaiting the user's approval; nothing created yet). The production database is shared by all environments, so demo data must stay RLS-isolated, and any reset script must only touch the demo space id.
- **Account deletion** inside the app is required (Guideline 5.1.1(v)); it already exists in Settings (`delete_my_account()`). Verify it is reachable and works inside the iOS app and also clears tokens, snapshots and caches.
- **Privacy:** a privacy policy URL (hosted publicly, en and fr; the current app is `noindex` and fully behind sign-in, so a small public page is needed), App Privacy "nutrition label" answers (data collected: account email, name, user content, device push token, coarse location if city/coordinates are used), `PrivacyInfo.xcprivacy`, and the usage-description strings for camera, photos and Face ID in en and fr.
- Support URL and contact, age rating questionnaire, export compliance (standard HTTPS encryption only) and screenshots in the required device sizes, in English and French.
- **Sign in with Apple is not required** (email/password only, no third-party login). Revisit if one is ever added.
- The app must work on a clean install with no personal setup, handle being offline gracefully, and avoid mentioning other platforms or the web version as the place to do things.
- Review the current App Store Review Guidelines at submission time **[VERIFY]**; they change.
- Physical-device testing is required for push, widgets, Face ID and camera. The simulator is not enough.

### Workflows

| Workflow | Commands / steps |
|---|---|
| Web development | `npm run dev` (unchanged) |
| Web production | `npm run typecheck && npm run lint && npm run build`, e2e, Vercel preview, promote (unchanged; §9) |
| Capacitor sync (planned) | `npx cap sync ios` after plugin or config changes. Web code changes need no sync in remote mode. |
| Simulator (planned) | Open `ios/App` in Xcode (or `npx cap run ios`), dev `server.url` → LAN `next dev` |
| Physical device (planned) | Signed with the team's development certificate, sandbox APNs |
| Widget extension (planned) | Built as a target of the iOS project, sharing the App Group with the App target |
| TestFlight / App Store (planned) | Xcode Archive → App Store Connect, with the production `server.url` and production APNs environment |

The mobile process must never change the Vercel build: no Capacitor import on the server path, and no required native files for `next build`.

## 18. Testing standards

A feature is not complete because it works on one device or one account.

**Web (existing):** functionality, responsive layouts (375px and desktop), authentication, database operations, RLS, media uploads, English and French. Keep the Playwright suite green and add tests in the existing style.

**iOS (planned):** startup (online, offline and unreachable), sign-in and session persistence across restarts, navigation and safe areas, Supabase connectivity, native permission prompts (granted, denied, revoked) in en and fr, photo and video uploads from the library and camera, push (registration, delivery, preferences, deep link, token invalidation), widget content, refresh and deep links, offline behaviour, light and dark, and the supported device sizes. Native tests: XCTest for Swift logic (snapshot parsing, timelines) where practical.

**Two-account testing (both platforms):** using both real participants, verify shared content, ownership, edit permissions, owner-only Surprises, notification recipients (the partner, not the actor), each person's language, and each person's widget data.

**Security tests:** for any new table, function or Edge Function, test RLS as each member and as an outsider (DO-block method in §5) before shipping.

## 19. Engineering standards

- TypeScript strict mode. Maintainable, idiomatic Swift/SwiftUI for native code.
- Reusable components. Separate UI, business logic, data access and validation.
- Server-side authorization where appropriate; Supabase RLS always.
- Validate all input: forms, server actions, bridge messages, deep links, push payloads.
- Handle loading, error, empty and success states (web, native and widgets).
- Accessible components and semantic HTML; VoiceOver and Dynamic Type on native surfaces.
- Responsive web; native layouts on all supported iPhone sizes.
- Optimize image and video delivery without exposing private media.
- Minimal dependencies; no duplicated logic.
- Secrets only in environment variables or Supabase secrets, never in client code.
- Proper error handling; log codes, not content (`src/lib/log.ts` conventions).
- Document architecture decisions in `docs/` (add `docs/mobile/` for this phase) and keep this file accurate.

Do not make large, unrelated changes. Do not silently alter established functionality or database structures.

## 20. Development workflow

Before implementing any feature:

1. Inspect the existing implementation (web and, once it exists, native).
2. Identify affected web components, native components and backend pieces.
3. Inspect the relevant tables, functions and RLS and Storage policies in the **live** database.
4. Identify the data flow end to end (who reads, who writes, as which user).
5. Decide where the work belongs: shared web code, `src/lib/native/`, Swift (app, widget or plugin), or the backend (migration, Edge Function).
6. Identify required migrations, secrets and dependencies, and check their version compatibility.
7. Explain significant architectural changes and open **[DECISION]**s to the user, with tradeoffs and a recommendation, **before** implementing.
8. Implement.
9. Test on every affected platform, with both accounts where relevant.
10. Report modified files, test results and remaining issues.

When requirements or architecture are ambiguous, investigate alternatives and ask. Never sacrifice the working application for architectural improvements.

## 21. Definition of done

A feature is not complete simply because its interface renders. It must:

- Work with real Supabase data.
- Respect existing RLS and Storage policies.
- Preserve the two-person relationship model and its permissions.
- Work in English and French, including native, widget and notification text.
- Handle loading, error, empty and relevant offline states.
- Preserve existing web functionality (typecheck, lint, build and e2e pass).
- Work on supported iOS devices where applicable.
- Respect native permissions and degrade gracefully when they are denied.
- Protect private content: on screen, on the lock screen, in caches, in App Groups and in logs.
- Be tested on the relevant platforms with both accounts.
- Be maintainable and documented.
