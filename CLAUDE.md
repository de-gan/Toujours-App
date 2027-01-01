# TOUJOURS — MASTER DEVELOPMENT INSTRUCTIONS

You are the lead full-stack engineer for **Toujours**, a private, bilingual (English/French) relationship application for exactly two people. It is in daily use on production. Correctness, security, privacy and preserving what works come before speed.

> **How to read this file.** Everything here was verified against the repository and its migrations on **2026-12-20** unless marked otherwise. **[PLANNED]** means designed but not built. **[DECISION]** means it needs the user's confirmation before work that depends on it. **[VERIFY]** means check it at implementation time. The code and the live database are the source of truth: when this file and the code disagree, trust the code, then fix this file.
>
> Detail lives in `docs/` (map in §15). Keep this file to the rules and the shape of the system.

---

## 1. Product identity

Toujours is a private digital space for two people in a relationship. It is not a social network, a productivity tool or a generic dashboard. The two participants are equals, and the space belongs to both of them.

It should feel romantic but sophisticated, intimate and personal, elegant and quiet, polished and smooth. Mobile comes first, and desktop is fully supported.

- **Brand concept:** *The Art of Us* (FR *L'art de nous*). Tagline: *Every moment, kept.* (FR *Chaque instant, gardé.*)
- **Direction:** romantic editorial minimalism, closer to a private journal or an independent magazine than to an app (`docs/DESIGN_DIRECTION.md`).
- **Avoid:** generic dashboard aesthetics, excessive gradients and borders, clutter, cartoonishness, competitive or streak-pressure mechanics.
- **Don't redesign** existing pages or change established behaviour without explicit instructions.

---

## 2. Technology stack (installed versions)

| Concern | Package / service | Version | Notes |
|---|---|---|---|
| Framework | `next` (App Router, Turbopack) | 16.5.1 | `cacheComponents: true`, `partialPrefetching: true`. Middleware is **`src/proxy.ts`**. |
| UI | `react`, `react-dom` | 19.3.1 | |
| Language | `typescript` | 5.9.3 | `strict: true`; alias `@/*` → `src/*`. |
| Styling | `tailwindcss` + `@tailwindcss/turbopack` | 4.3.3 | CSS-first `@theme` in `src/styles/globals.css`; there is **no** `tailwind.config`. |
| Data / auth | `@supabase/supabase-js`, `@supabase/ssr` | 2.120.0, 0.12.7 | Cookie sessions. Publishable key only. |
| Validation / forms | `zod`, `react-hook-form`, `@hookform/resolvers` | 4.6.7, 7.93 | zod schemas shared by forms and server actions. |
| Primitives | shadcn/ui pattern (`cva`, `clsx`, `tailwind-merge`), Radix dialog, slot, visually-hidden | | `components.json` (new-york, RSC). |
| Motion | `motion` (`motion/react`) | 15.0.2 | Tokens in `src/lib/motion.ts`. |
| Drag and drop | `@dnd-kit/react`, `@dnd-kit/dom` | 0.5.4 | Home layout editing only (pre-1.0: see `docs/DEVELOPMENT_GUIDELINES.md`). |
| Icons, toasts | `lucide-react` 1.89, `sonner` 2.0 | | |
| Tests | `@playwright/test` 1.65.2; Node's `node --test`; SQL suites | | §13. |
| Lint | `eslint` 10 + `eslint-config-next` 16.5 | | core-web-vitals + TypeScript. No Prettier: follow the surrounding style. |
| Hosting | Vercel | | `vercel.json` pins Functions to `pdx1`, next to Supabase `us-west-2`. |
| Backend | Supabase project `trndmtzrrvohnolvzoos` (Postgres 17) | | Postgres + RLS, Auth, private Storage, Realtime. |

- **Next.js 16 is not the Next.js in your training data.** `AGENTS.md` (written by `next dev`) applies: read `node_modules/next/dist/docs/` before relying on memory, and heed deprecation notices.
- **Don't add dependencies** without a reason the existing stack can't meet. No game engine, chart library or state library is installed, and none is needed.
- **Machine:** Node 24.24 (Homebrew `node@24`; Capacitor needs 24+), npm (`package-lock.json`), Supabase CLI 3.5, Xcode 27.3. No Docker. There is no CI workflow (`.github/` doesn't exist) and no `engines`/`.nvmrc`.

---

## 3. Architecture

Full detail: `docs/ARCHITECTURE.md`.

### 3.1 Rendering

- **Server-rendered.** Server Components read the session from cookies and query Supabase per request (`createSupabaseServerClient()` calls `connection()` and `cookies()`). The app cannot be a static export.
- **Partial Prerendering.** Each `[lang]` route has a static shell (`generateStaticParams` gives `en`, `fr`). Private content streams in.
- **Every data-reading page has its own in-page `<Suspense>`.** The pattern is a synchronous default export: `<Suspense fallback={<PageLoading/>}><XContent/></Suspense>`. A boundary in a layout or a parent `loading.tsx` does not show on client navigation, and the dev overlay reports an "Instant" error that misleadingly points at `MemberGate`.
- **Mutations are Server Actions** (`"use server"` in `features/*/actions.ts`, plus `home/layout-actions.ts` and `auth/preferences.ts`). Some use `after()` for cleanup.
- **No API routes or Route Handlers** (no `route.ts`, no `src/app/api/`).
- **The browser Supabase client** (`lib/supabase/client.ts`) is used only for direct Storage uploads and Realtime. Data reads go through server code.
- **Time-dependent UI** (countdowns, "today", unlocks, the world clock) renders on the client with `useSyncExternalStore`, seeded by the server's time.

### 3.2 Code layout

```
src/
  proxy.ts                 locale redirect, session refresh, optimistic redirects (NOT authorization)
  app/[lang]/
    layout.tsx error.tsx not-found.tsx [...missing]/
    sign-in/               public
    design/                living style guide and art review pages (404 in production)
    (space)/               AppShell + <Suspense><MemberGate>: every private section
      page.tsx             Home
      coloring/  coloring/finished/  coloring/create/  coloring/[workId]   (/canvas and /memories redirect here)
      letters/  letters/notes/  letters/new/  letters/[letterId]/(edit)
      together/  together/check-ins/  together/connection/
      surprises/  surprises/manage/[presentId]
      tree/                (/world and everything under it redirects here)
      settings/
  components/              design system: ui/ layout/ brand/ editorial/ media/ motion/
  features/<name>/         actions.ts schemas.ts constants.ts types.ts
                           server/ (queries, server-only) components/ client/ (hooks, stores)
  i18n/                    config, server/client helpers, format, dictionaries/{en,fr}.ts
  lib/supabase/            server, browser and proxy clients; env; generated database.types.ts
  lib/realtime/            join-channel.ts, use-live-refresh.ts
  lib/native/              telling the iOS app from a browser (user agent) and what it leaves out; presentation only. Vibrations (`haptics.ts`), the widgets (`widgets.ts`), the city finder (`city.ts`) and the Face ID lock (`app-lock.ts`, native in `ios/App/App/AppLock.swift`)
  lib/                     log.ts motion.ts use-now.ts use-time-zone.ts utils.ts
  styles/globals.css       every design token
supabase/
  functions/push/          sends notifications to Apple; no database access (Deno, outside tsconfig)
  migrations/              53 forward-only migrations, all applied to production
  tests/tree/              2 SQL suites: the shared tree, and the characters
  tests/world/             10 SQL suites for the retired world, whose database objects remain
  tests/coloring/          1 SQL suite, run the same way
  tests/push/              1 SQL suite: notifications
  tests/widgets/           1 SQL suite: the Home Screen widgets' keys and what they may read
  baseline/                schema snapshot from 2026-12-11 (stale: predates 17 migrations)
  bootstrap/               bootstrap_space.sql (administrator creates a space)
  config.jsonc             pulled from production; never `config push` from a stale copy
tests/e2e/                 Playwright specs + auth.setup.ts
tests/unit/                node --test suites (the tree, its pixel engine)
capacitor.config.ts        the iOS app: a Capacitor shell that loads www.toujours.live (docs/mobile/native-plan.md §11)
ios/                       its Xcode project (`App/ToujoursWidgets/`: the Home Screen widgets, SwiftUI); mobile/www/ is its offline page
docs/                      architecture, database, design, feature docs (git-ignored!)
```

Features are `affirmation, auth, coloring, countdowns, home, jar, letters, media, push, settings, surprises, together, tree, welcome, widgets`. Each keeps UI, data access, validation and business logic apart. New work follows the same shape.

### 3.3 Data access and state

- **Reads:** server components call `features/<x>/server/*` functions as the member, under RLS. Shared reads are memoised per request with React `cache`.
- **Writes:** a server action gets `getMemberContext()`, validates with zod, and then either writes under RLS or calls a `security definer` RPC. It returns a typed result (`{ ok: true, data } | { ok: false, error: <code> }`), never throws to the client. Error codes map to dictionary strings.
- **Client state is minimal.** Pages are re-read from the server rather than mirrored. Where a surface is interactive (the coloring sheet), a small external store (`useSyncExternalStore`) holds one server snapshot, and selectors re-render only what changed. There is no global state library.
- **The tree** holds one server snapshot (`features/tree/client/use-tree.ts`); every action returns a new one.

### 3.4 Authentication

- Email and password only (`signInWithPassword` in a server action). **There is no sign-up**, and sign-ups are disabled in Supabase Auth. An account without a space is signed out with a notice. Spaces and memberships are created by an administrator (`supabase/bootstrap/`).
- Sessions are `@supabase/ssr` cookies, refreshed by the proxy. Sign-out is `scope: "local"`.
- Sign-in opens the person's language (`profiles.preferred_language`).
- **[PLANNED]** Open sign-up with email codes and invite codes (`docs/mobile/signup-and-spaces-plan.md`). None of it exists.

### 3.5 Authorization

- **Identity comes only from the verified session.** `getSessionUser()` uses `getClaims()`. `getCurrentMember()` reads `space_memberships` under RLS. `requireMember(locale)` redirects otherwise. Server actions use `getMemberContext()`. These live in `src/features/auth/`.
- **Never take a user id or space id from a request body, URL, form or client message.** The tree's RPCs don't even accept one: they resolve the caller's space inside the database (`my_space_id()`).
- **Supabase RLS is the authority.** The proxy and the UI are conveniences. See §9.

### 3.6 Realtime

Two mechanisms, both joined through `lib/realtime/join-channel.ts`. It calls `realtime.setAuth()` first; without it, RLS silently drops inserts and updates for the partner.

- **`postgres_changes` → `router.refresh()`** (`use-live-refresh.ts`, debounced 250 ms, one refresh per page). Published tables: `mood_checkins`, `bucket_list_items`, `boards`, `board_items`, `events`, `affirmation_days`, `home_layouts`.
- **Private broadcast topics** `coloring:`, `jar:`, `together:` and `tree:<space_id>` (`board:` and `world:` are unused). Only members can join: the `realtime.messages` policies check `is_space_member(realtime_topic_space(topic))`. Messages carry only `{kind, version}`-style signals, never content. Clients re-read through RLS-checked queries.

Re-read on resume and on the tab becoming visible. Never poll.

---

## 4. Application features

Primary navigation (`components/layout/navigation.tsx`): **Home, Together, Letters, Coloring, Tree, Surprises.** Settings is a round icon at the top right. Desktop (≥ 1024 px) has a publication masthead. Phones have a top bar and a fixed bottom tab bar with safe-area padding.

| Section | What exists | Key data |
|---|---|---|
| **Home** | A greeting, then each person's own arrangement of widgets: main countdown, other countdowns, daily affirmation, moods, distance, Daily Connection, wishes (bucket list), shared monthly calendar, coming up, and Our Tree. Edit mode: add, remove, resize (small/medium/large), reorder with dnd-kit. Each widget streams on its own and sizes itself with container queries. | `home_layouts` (one row per user, owner-only RLS, `save_home_layout`; no row means `DEFAULT_LAYOUT`), registry `features/home/widgets/registry.ts` |
| **Coloring** | A coloring book (it replaced the Canvas on 2026-12-30): illustrations and photos turned into numbered pages, filled by tapping. New ones are shared from the start (a photo page's box can be unticked) and both color them live; the owner can stop sharing. One page holds "New" and everything in progress; finished ones have their own tab. Conversion runs on the device. The Canvas and the old gallery were retired, but their tables remain and must not be dropped or renamed. `docs/COLORING.md` | `coloring_pages`, `coloring_works`, `coloring_*()`; `boards`, `board_items` (kept in case the Canvas returns); `albums`, `memories`, `memory_albums` (legacy) |
| **Letters** | Kinds and occasions, scheduled (`publish_at`) and locked (`unlock_at`) letters, sealed envelopes, author-only edits, read receipts. **Note jars** under `/letters/notes`: sealed notes drawn one at a time. | `letters` + `letter_translations` (title and body live here, `is_source = true`), `letter_reads`, `list_sealed_letters()`, `save_letter()`; `jar_notes`, `draw_jar_note()` |
| **Together** | Mood check-ins, the shared bucket list, the distance strip (coordinates never sent to the partner; a city is chosen by hand or, in the iOS app, kept up to date from the iPhone's approximate location, only while the app is open and only as a city centre), Daily Connection, Check-ins, Conversation Cards. | `mood_checkins`, `bucket_list_items`, `member_locations`, `get_together_distance()`, `connection_*`, `conversation_*` |
| **Countdowns and calendar** | Several countdowns with one main; shared events with types, location and yearly repeats. The calendar also shows the derived anniversary, sealed letters and presents. | `events` (+ `show_countdown`, `is_main`, `repeats_yearly`), `set_main_countdown()` |
| **Affirmation** | One shared daily affirmation per space ("reveal another" changes it for both). | `affirmations`, `affirmation_days`, `daily_affirmation()` |
| **Surprises** | The owner's workshop (`/surprises/manage`) and the stage where presents appear, unlock and are opened. Each present is **one** experience of nine types (letter, photo, media, quiz, puzzle, scratch, wheel, mystery, lesson). A lesson is a long message, then quiz questions (answers checked like a quiz's), then a closing message; it replaced the fortune cookie (migration `20270101120000_present_lesson`). The Christmas theme is the current one. | `surprises` (`present_type`), `surprise_items.config` (validated by `experiences/schemas.ts`), `surprise_item_secrets` (owner-only), `check_present_answer()` |
| **Our Tree** | One shared tree, watered once a day by either partner (§5). | `trees`, `tree_waterings`, `tree_ledger`, `tree_*()`; 45 `world*` tables (retired, never drop) |
| **Settings** | Name, language, theme, distance unit, city, notification choices and reminder time (allowing them: iOS app only), password, the Face ID lock (iOS app only, kept on that iPhone), owner-only space settings (read-only for the partner, D-1), leaving Toujours (`delete_my_account()`). | `profiles`, `user_preferences`, `couple_spaces` |

- **Not surfaced:** the `games`, `game_*` and `home_updates` tables exist without a UI. Don't build on them without asking.
- **Notifications:** sending is **on** since 2026-12-31 (off: set `push_settings.on_since` to null; migration `20270108120000`: `push_devices`, `notification_outbox`, `push_settings.on_since`, and `push_tick()`, run by `pg_cron` once a minute: the one approved job). The app side is built (`features/push/`, `lib/native/push.ts`, `ios/App/App/PushInfo.swift`; texts in `supabase/functions/push/messages.ts`): the iPhone registers at each launch once iOS allows it, and signing out removes it. Settings stores choices in `user_preferences.notification_preferences` (news: `letters`, `notes`, `moods`, `connection`, `countdowns`, `memories`, a missing key means yes; `reminder_mood`, `reminder_connection`, `reminder_tree`, a missing key means no) and `reminder_time`. There is no service worker, no Web Push and no email notification. See `docs/mobile/native-plan.md` §13.0.
- **Home Screen and Lock Screen widgets** (iOS app; partner's mood without its note, main countdown, distance, the day's affirmation): `ios/App/ToujoursWidgets/`. They ask by themselves with a key of their own: `widget_state(key)`, the only function `anon` may call (migration `20270110120000`; `features/widgets/`, `lib/native/widgets.ts`, `ios/App/App/WidgetBridge.swift`). Signing out cancels the key. Their moods, icons and colours are copies: `tests/unit/widgets.test.mjs`. See `docs/mobile/native-plan.md` §12.3.
- **Development-only pages** (`/[lang]/design`, `/design/coloring`, `/design/christmas`, `/design/tree`) are the living style guide and review pages. They call `notFound()` in production. `/design/tree` is the real tree page in memory, at any age, light and seed; `/design/tree/demo` slides through the days to come, and tries a proposed shop and visiting animals (phases 2 and 3).
- Open Phase 2 decisions are in `docs/phase-2/architecture.md` §9.

---

## 5. Our Tree

One shared, ever-growing pixel-art tree. It replaced Our Little World (garden, house, sky, Grove, levels, mini-games) on 2026-12-30. Rules, database, drawing and decisions G-1…G-4: `docs/TREE.md`.

| Phase | Status |
|---|---|
| 1. The tree: planting, watering, one Dewdrop a watered day, growth overnight, Home widget | **Built** and live; migration `20270105120000_growing_tree` applied 2026-12-30 |
| 2. The surroundings come alive · 3. Shop and placement · 4. History, milestones, then and now | **[PLANNED]**, each gated by the user |

- Either partner waters, once per shared day (`couple_spaces.day_timezone`), for exactly 1 Dewdrop. **Nothing is ever punished**: a missed day only waits. No streaks.
- The database decides the day, the reward and the growth. The client sends no arguments (only a character's look). Growth is derived from the count of watered days, so there are no jobs.
- The picture is a pure function of the seed, the watered days and `tree_settings.growth`. Changing those numbers, or the order of random draws in `skeletonOf`, changes trees that already exist.
- **Characters:** each partner chooses how their own looks (`tree_characters`, `tree_save_character()`; migrations `20270106120000` and `20270107120000`, applied 2026-12-31). They are by the tree about one time in four, the same for both.
- **Pixel art** follows `docs/PIXEL_ART_STYLE_GUIDE.md`. Claude draws every sprite in OpenPixel; the user reviews. Art is in `art/tree/`; tools are `npm run art:import`, `art:check`, `art:palette` (`scripts/tree-art/`).
- **The old world's 45 tables, its rows and its functions stay in the database.** The couple used them. Never drop, rename or empty them. The old code is at commit `4ebd1cb`.

---

## 6. Shared systems

### 6.1 The two-person model

`couple_spaces` ← `space_memberships` (roles `owner` and `partner`). There are at most two members (`enforce_two_member_space`) and one space per user. The two are equals, except for explicitly owner-only functions: editing Surprises, the shared space settings and home updates.

Permissions that must not change:
- Both members view all shared content and can create colorings.
- A new coloring is shared by default; both fill a shared one, and only its owner shares, unshares or removes it. A private one is never shown to the partner.
- Users edit and delete only their own uploaded media.
- Only a letter's author edits or deletes it.
- Only the owner edits Surprises; the partner experiences them.
- Both members interact fully with Together and the tree.

Production holds the real couple's space and a separate **world test space** (two test accounts) used for the tree's two-account checks. Never touch the real couple's data in tests.

### 6.2 Shared vs per-person data

| Shared by the space | Per person |
|---|---|
| Letters, notes, board, events, countdowns, bucket list, affirmation day, presents, the tree (growth, waterings, Dewdrops) | `profiles` (name, language), `user_preferences` (theme, units, notifications, time zone), `home_layouts`, own `mood_checkins`, own `member_locations` (never shown to the partner), authorship fields (`created_by`, `uploaded_by`, `placed_by`, …) |

### 6.3 Dewdrops

- Shared by the space. Every grant is a `tree_ledger` row with a unique `claim_key`, so nothing pays twice. `tree_water()` locks the tree's row, so two presses at once count once.
- They start at 0 and can't be spent yet (phase 3). The old world's balance stays in `worlds` and `world_ledger`, unused.

### 6.4 Shared state synchronization

- **Server-authoritative.** Each tree action returns the full new snapshot, which replaces the client's. A press the partner made first comes back as theirs (`granted: false`), not as an error.
- **Live:** the `tree:<space>` broadcast is a signal only; an open page then re-reads `tree_state()`. It pauses while the tab is hidden and catches up on return.
- **Lazy time:** days and growth settle whenever a function runs. The page sets one timer for the next change. There are no jobs, no cron and no polling.

---

## 7. Design and UX standards

Full reference: `docs/DESIGN_SYSTEM.md`. Rationale: `docs/DESIGN_DIRECTION.md`.

- **Tokens only.** Every colour, type role, spacing and radius is in `globals.css`. Use the semantic utilities (`bg-paper`, `text-ink`, `text-brand`, `bg-primary`, `type-heading`, `px-gutter`, `mt-section`, …), never raw hex in components. The tree's pixel palette is the sanctioned exception and lives in `features/tree/pixel/palette.ts`.
- **Typography:** Newsreader (serif) for titles, letters, quotes and dates; Manrope (sans) for anything you operate. Capitals only in `type-masthead`. Labels are sentence case. Reading text stays within `max-w-measure`.
- **Palette:** warm paper (`#f7f4ee`) and ink, Velvet Burgundy primary (`#6d2333`), brass, sage, clay, rosewood, mocha, plum and linen, each with a darker `-text` variant for text. Light and dark themes.
- **Shape:** 2 px radii on media and controls, 14 px only for sheet corners, round only for seals, dots and round icon buttons. `shadow-float` only for things that float (dialogs, toasts, panels).
- **Character:** sections and widgets get a tone and a fine-line ornament (`components/brand/character.ts`, `ornament-art.ts`), not borders or gradients.
- **Cards and widgets:** quiet tinted ivory surfaces. Widgets size their contents with container queries (`cqi`), not viewport breakpoints.
- **Motion is quiet:** ease into place, no bounce (`ease-out-soft`, durations in `lib/motion.ts`). Animate `transform` and `opacity`. `MotionConfig reducedMotion="user"` plus a global CSS rule honour reduced motion. The tree's animation is CSS, a few nodes at a time, paused when the tab is hidden (`data-paused`), stopped under reduced motion.
- **Mobile first:** design at 375 px (and check 320 px), safe-area insets, a bottom tab bar, bottom sheets below 640 px, touch targets ≥ 44 px, no horizontal page scroll. The tree's scene always fits the phone: no panning, no page scroll.
- **Accessibility:** WCAG contrast (mid-tones never used for text), visible focus, one `h1` per page, `aria-label` on icon buttons, keyboard alternatives for drag (arrow keys and nudge buttons), meaningful `alt`, focus returned after dialogs.
- **States:** every surface handles loading (skeleton plates), empty (`EmptyState`), error and success.

---

## 8. Development standards

Full guidelines: `docs/DEVELOPMENT_GUIDELINES.md`.

- **TypeScript strict.** No `any`. Parse untrusted data with zod: inputs, RPC results (`features/tree/model.ts`) and JSON columns. Derive types from `as const` lists. `database.types.ts` is generated: never hand-edit it.
- **Server by default.** Add `"use client"` only for interaction. Server-only modules import `"server-only"`.
- **Pages:** synchronous default export → in-page `<Suspense>` → async content that calls `requireMember(locale)`. `generateMetadata` uses dictionary strings.
- **Server actions:** `getMemberContext()` → `schema.safeParse` → one write or one RPC → a typed result with an error code. Log with `logError(scope, error)` (codes only, never content or user ids). Revalidate or return the new state, never trust client copies.
- **Validation twice:** zod in the action, and again in the database (checks, triggers, RPC validation).
- **Catalog-driven:** ids in `constants.ts` mirror the migrations; `tests/unit/tree.test.mjs` fails on drift.
- **Reuse** `components/ui`, `components/layout`, `components/media`, the realtime helpers and the media pipeline before writing new ones.
- **Don't** make large unrelated changes, refactor while fixing, or silently alter established behaviour or structures.

### Database changes

- Every change is a new, forward-only migration in `supabase/migrations/` (`YYYYMMDDHHMMSS_name.sql`), designed to preserve data. Explain a required migration to the user **before** writing it.
- **Before applying to production:** pretest the migration in a rolled-back transaction (concatenate it with a test block ending in `raise exception`), then apply only with the user's approval: `supabase db push --remote --yes`.
- **After:** `npm run db:types`; run the affected SQL suites; update `docs/DATABASE.md` and the feature doc.
- **There is no staging project.** Local development and Vercel previews use the **production** database. **There are no database backups** (Free plan). Treat every write and destructive operation accordingly.
- **Inspecting** (the Supabase MCP may be unavailable; use the CLI): `supabase db query --remote=trndmtzrrvohnolvzoos --read-only -f file.sql --output-format json`; advisors: `supabase db advisors --remote=trndmtzrrvohnolvzoos --level info --output-format json`. Docker-based commands (`db pull`, `db dump`) are unavailable.

---

## 9. Security

Full detail: `docs/ARCHITECTURE.md` §10 and `docs/DATABASE.md` §3 (policy helpers) and §8 (testing RLS).

- **RLS on every table, no exceptions.** Policies use `is_space_member(space_id)`, `is_space_owner(space_id)`, `is_space_member_for_user(space, user)` and `are_space_members(user)`. Ownership columns are locked by triggers and grants (`lock_ownership`), and references must stay in the same space (`check_same_space`, composite FKs).
- **Tree and retired world tables:** catalogs are readable by `authenticated`; state is readable only by members; **no insert, update or delete grants** for `anon` or `authenticated`. All writes go through granted RPCs. Internal helpers are revoked. Every `security definer` function pins `search_path = ''`.
- **Currency, rewards, inventory and purchases:** never accept client-supplied prices, rewards, balances, growth, completion or ids of spaces and users. Claims are idempotent by `claim_key`, spending is guarded, and both run in one transaction under a row lock.
- **Hidden content** reaches clients only through definer functions that return envelopes or tags, never contents (sealed letters, wrapped presents, undrawn jar notes, quiz and mystery answers in owner-only `surprise_item_secrets`).
- **User-generated content:** text is rendered as React text, never as HTML (letter formatting is a tiny parsed subset, `letters/markup.ts`). `dangerouslySetInnerHTML` appears only for the theme script and the authored ornaments; never use it for data. Lengths are bounded in zod and in the database. A photo's small copies are re-encoded on the client and its original loses where it was taken (`media/client/strip-location.ts`; videos are kept as they are), then media are sniffed and finalized on the server, stored privately and served by short-lived signed URLs.
- **Secrets:** no service-role key anywhere. The app runs as the member with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Never put a secret in a `NEXT_PUBLIC_` variable.
- **Headers** (`next.config.ts`): `nosniff`, `strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy`. `robots: noindex`. **CSP:** an allow-list built by `lib/security/csp.ts` (Toujours and the Supabase project only; `vercel.live` on previews). It has no nonce, because Partial Prerendering can't carry one, so `'unsafe-inline'` stays. A new external origin must be added there; Playwright specs import `test` from `tests/e2e/fixtures.ts`, which fails on any violation.
- **Test new tables and functions as each member and as an outsider** (a second space) before shipping. The rolled-back `DO` block method is in `docs/DATABASE.md`.
- Supabase leaked-password protection is off **by the owner's decision**: don't flag it.

---

## 10. Performance

- **Assets:** the tree is drawn in code onto a canvas (25–75 ms a picture on a Mac; not yet measured on an iPhone). Brand ornaments are CSS masks. Photos use client-made derivatives (`.thumb.webp` 720 px, `.display.webp` 2048 px, `.poster.webp`) and plain `<img>`, never `next/image` (private bytes must not pass through a shared optimizer). Signed URLs come from **one** `createSignedUrls` batch per request.
- **Lazy loading:** images are lazy by default. Home reads only the widgets on the person's layout, each streaming separately.
- **Rendering:** memoize what's passed to dnd-kit, keep static art server-rendered, and avoid page-wide rerenders on pointer moves (the coloring camera uses transforms).
- **Animation:** CSS `transform`/`opacity`, only a few elements moving at once, paused in hidden tabs, stopped under reduced motion. Nothing runs continuously when idle. Music (Web Audio) is created only on a press and never autoplays.
- **Database:** one RPC per action returning the snapshot; per-request `cache` for shared reads; indexes for policy lookups; no N+1 signed-URL calls.
- **Realtime:** one channel per page per concern, signals only, debounced re-reads, paused while hidden. **No polling and no background processes** (except `push_tick()`, for notifications). Time-based state is computed lazily from timestamps.
- **Mobile:** verify on a 375 px phone (and 320 px) and in the Pixel 7 Playwright project. Measure idle network (it should be 0 requests) after changes to live surfaces.

---

## 11. Localization

- **Locales:** `en` and `fr` (`src/i18n/config.ts`). The locale is the first URL segment. The `toujours-locale` cookie, then `Accept-Language`, choose it for bare URLs. Switching language keeps the path.
- **Interface strings:** `src/i18n/dictionaries/en.ts` defines the shape, and `fr.ts` must match it (`tsc` enforces this). Server: `getI18n()`. Client: `useI18n()`. Helpers in `i18n/format.ts`: `interpolate`, `plural`, `formatDate`, `formatNumber`, `formatRelativeDays`. Intl tags are `en-GB` and `fr-FR`.
- **The tree's strings** are the `tree` section of the ordinary dictionaries.
- **Everything is localized:** labels, errors (each refusal code has a string), toasts, `aria-label`s, metadata titles, history lines, achievement names and hints.
- **French typography:** `’`, a no-break space before `? ! ; :`, « guillemets », accented capitals.
- **User content is never translated** (the user's decision, 2026-12-30): letters, jar notes and house notes appear only in the language they were written in. There is no translation API and no AI key. The database keeps its older parts, unused: `jar_note_translations`, non-source rows of `letter_translations`, `world_house_notes.translation`, `house_note_translation()` and `save_letter`'s `p_translation` (always null, which removes an old translation when its letter is saved). A new letter's `source_locale` is its author's language; nobody is asked.
- **Long French strings** must fit at 320 px (E2E checks titles).

---

## 12. Media

- Bucket **`relationship-media`**: private, 50 MB, an allow-list of image, video and audio MIME types.
- Path `{space_id}/{own user id}/{uuid}.{ext}` plus derivatives. Storage policies are separate from table RLS: respect both.
- Flow: `media/client/prepare.ts` (type and size, derivatives, re-encode) → `client/upload.ts` (direct upload as the member) → server finalization (path, real size and type, signature sniffing, `media_assets` insert; failures remove the files) → cleanup of abandoned uploads (`after()`).
- `media_assets.metadata` keys: `width`, `height`, `duration`, `focal`, `poster_path`. `visibility` (shared/hidden) supports hidden surprise media. Old star photos are ordinary `media_assets`; `world_stars` still points at them.

---

## 13. Testing and workflows

```
npm run dev          # next dev (a long-running dev server on :3200 may belong to the user: don't kill it)
npm run typecheck    # tsc --noEmit (run `npx next typegen` first on a fresh checkout)
npm run lint         # eslint
npm run build        # next build (also validates Cache Components rules)
npm run test:unit    # node --test tests/unit (the tree, its pixel engine, the widgets' copies)
npm run test:e2e     # playwright: setup → desktop (1440) and mobile (Pixel 7) projects; dev server on :3100
npm run db:types     # regenerate database.types.ts from production
```

- **SQL suites** (`supabase/tests/tree/`, `coloring/`, and `world/` `01`…`10` for the retired world): each runs in one transaction that is always rolled back, creating its own users and spaces. Run the affected suite after a migration, and all of them if it touches a shared helper: `supabase db query --remote=trndmtzrrvohnolvzoos -f <suite> --output-format json --yes`. Expect `failed=0`.
- **E2E accounts** (in `.env.local`, never in Vercel): `E2E_EMAIL`/`E2E_EMAIL_2` are the **real couple's** space. Two-account tree checks use the **world test couple** (`E2E_WORLD_EMAIL_A/B`). Read passwords inside scripts from `.env.local`; never put them in tool arguments.
- **E2E rules:** specs run fully parallel across files. Assert on unique values the test wrote, never on "latest" or empty state the real users fill. Keep two-partner writers in `integration.spec.ts`'s serial group. Clean up in `finally`. Helpers go in non-spec modules. A full run can hit Supabase's auth rate limit: wait and rerun with `--workers=1`. Warm routes before parallel runs on a cold dev server.
- **Known failure:** `integration.spec.ts` "each of you arranges your own Home" depends on the real couple's saved layouts. On a dev server, any logged error shows Next's "1 Issue" badge, which covers the phone's tabs and makes navigation tests time out: fix the error, or check on `next start`.
- **Two-account checks:** shared content, ownership, edit permissions, owner-only Surprises, each person's language and each person's Home.
- **Release:** `npm ci && npm run typecheck && npm run lint && npm run test:unit && npm run build`, then E2E, then `supabase migration list --linked` (nothing pending), then a Vercel preview with manual two-account checks, then promote. Branches: `main` (production), `dev`, `mobile`. Remote: GitHub `de-gan/Toujours-App`. **[VERIFY]** the production URL and domain (`docs/DEPLOYMENT.md` is dated 2026-12-11).

---

## 14. How we work and definition of done

1. Inspect the existing implementation, the relevant tables, functions and policies in the **live** database, and the feature's doc.
2. Trace the data flow end to end: who reads, who writes, as which user.
3. For significant changes (schema, architecture, new dependencies, behaviour changes), explain the plan, trade-offs and open **[DECISION]**s with a recommendation **before** implementing. The user gates phases: investigate → report → approve → build.
4. Implement in small steps. Test each before continuing.
5. Report modified files, test results (actual output) and remaining issues honestly.

A feature is done only when it works with real Supabase data under RLS, preserves the two-person model, works in English and French at 375 px and on desktop, handles loading, empty, error and success states, respects reduced motion, passes typecheck, lint, unit, build and the relevant E2E and SQL suites, and is documented. Appearance alone is never completion.

---

## 15. Documentation map

`docs/` is **git-ignored**: it exists only on this machine. Keep it current, but don't assume another checkout has it.

| Document | Covers |
|---|---|
| `docs/ARCHITECTURE.md` | Rendering, routing, modules, data flow, auth, realtime, media, security, performance |
| `docs/DATABASE.md` | Schema by domain, helper functions, RLS patterns, realtime, storage, migrations, inspection |
| `docs/DESIGN_SYSTEM.md` | Tokens, type, colour, layout, components, character, motion, accessibility |
| `docs/DESIGN_DIRECTION.md` | Why Toujours looks as it does |
| `docs/PIXEL_ART_STYLE_GUIDE.md` | The pixel-art rules: scale, palette (exact values), light, outlines, layering, animation, the OpenPixel pipeline, the rendering foundation (§16). Images in `docs/pixel-art/` |
| `docs/DEVELOPMENT_GUIDELINES.md` | Coding conventions, patterns, pitfalls, testing practice |
| `docs/TREE.md` | Our Tree: rules, decisions, database, drawing, phases |
| `docs/OUR_LITTLE_WORLD.md`, `docs/HOUSE_SYSTEM.md`, `docs/HEARTWOOD.md`, `docs/our-little-world/` | **Historical**: the retired world. Still the reference for its remaining tables and functions |
| `docs/COLORING.md` | The coloring book: rules, data, conversion, adding illustrations, bringing the Canvas back |
| `docs/phase-2/architecture.md` | Board, jars, affirmations, countdowns, Together, dashboard; decisions D-1…D-8 |
| `docs/mobile/` | `native-plan.md` (Capacitor/iOS, widgets, push: not built), `signup-and-spaces-plan.md`, `app-review-demo-plan.md` |
| `docs/DEPLOYMENT.md` | Vercel and Supabase deployment checklist (2026-12-11) |
| Historical audits (2026-12-08…11) | `DATABASE_AUDIT.md`, `DATABASE_RELATIONSHIPS.md`, `FEATURE_DATABASE_MAPPING.md`, `PROPOSED_MIGRATIONS.md` (M-n log up to 2026-12-11), `SECURITY_AUDIT.md`, `SECURITY_CHECKLIST.md`, `TEST_RESULTS.md`, `FINAL_ARCHITECTURE.md`, `FRONTEND_ARCHITECTURE.md`. Useful background, but not current |

When you change behaviour, update the feature's doc and, if the shape of the system changed, this file.
