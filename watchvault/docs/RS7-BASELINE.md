# R.S. 7 — redesign baseline and release gates

Baseline: main commit `0d886b03155c3cd662601043f7e2788e56a39420`, inspected on 19 December 2026. This is a source-level initial review, not a live security audit or proof of feature parity.

## Design direction

Keep the R.S. name provisionally. A living editorial storybook: illustrated cover, catalogue, discovery magazine, journal, observatory, portrait and cinematic feature spread. One shared navigation and interaction vocabulary, with route-specific compositions. Phase 1 adds scoped styling, preserves the existing data model, and makes the current navigation item available to assistive technology. Existing artwork is reused; no new external asset dependencies.

## Baseline inventory

The checked tree has 130 tracked files, 35 page routes, 9 API routes and 23 table definitions across the SQL schema and upgrades.

| Area | Source routes to preserve and test |
| --- | --- |
| Home / identity | /, /u/[username], /more, /settings |
| Vault / progress | /list, /add, /doctor, /title/[src]/[type]/[id], /collection/[id] |
| Library imports / collections | /import, /lists, /lists/[id], /top |
| Discovery | /explore, /search, /perfect, /person/[id], /studio/[id], /tonight, /swipe |
| History and analytics | /activity, /diary, /stats, /taste, /fingerprint, /wrapped, /wrapped/[year] |
| Release intelligence | /calendar, /services |
| Social | /friends, /together, /blends, /blends/[id] |
| Feedback | /feedback, /admin/feedback |

Test every existing category, status, entry edit, episode transition, filtering/sorting, bulk action, import and export format, public/private profile, friend flow, share link, release alert, and mobile view. Reuse `lib/` functions and original routes where practical. No route may be removed merely for visual simplicity.

## Findings and release gates

| Severity | Evidence in source | Required follow-up |
| --- | --- | --- |
| High | package.json has dev/build/start scripts but no automated test script; no test files or CI workflow in the checked tree | Establish test runner, build check and browser regression coverage before behavior changes. |
| High | SQL defines 23 tables; the supplied dashboard screenshot showed 15 before the view. The eight v5 tables are swipes, swipe_rooms, swipe_room_members, swipe_room_votes, battles, battle_votes, challenges and challenge_members | Verify actual deployed migration history and all tables before running new migrations. Screenshot alone is not proof of missing tables. |
| High | upgrade_v5.sql defines shared_entries with an explicit can_view(user_id) predicate and selected fields; it is not a plain unrestricted projection | Validate intended sharing with anonymous, unrelated authenticated, accepted friend and owner accounts. Do not change view invoker mode blindly: it could break legitimate sharing because base entries RLS is owner-only. Review metadata and review fields for privacy. |
| High | upgrade_v2.sql allows reading all profile rows; subsequent migrations add services, goals, preferences and taste to that table | Determine which columns should be publicly exposed and design a safe public projection or restricted privileges. Review actual privileges in staging; do not assume private settings are intended to be public. |
| High | cron/notify/route.js checks CRON_SECRET only when it is configured, while using a service-role key when notifications are set up | Require explicit authorization or disable the route when the secret is absent. Verify deployment config and use local tests; never expose secrets. |
| High | lib/store.js uses a global in-memory pending map and localStorage snapshot; network failures revert changes rather than creating a durable mutation queue. Pending or in-flight changes and account changes need regression tests | Test offline edits, reconnect, simultaneous changes, account switching and failed saves. Add account-scoped durable mutations and conflict handling before claiming offline writes are reliable. |
| Medium | app/api/ai/route.js authenticates callers; per-user quotas need verification | Add usage budgets, request size limits and monitored failure handling. Verify external provider permissions and data-use requirements independently before a public/commercial launch. |

## Implementation sequence

1. Keep main untouched. Review phase 1 on this development branch.
2. Validate the full build and screenshot layouts at mobile/tablet/desktop sizes, using isolated test data. If the user already has a staging Supabase project use that; otherwise avoid altering live records.
3. Resolve the live-schema/permissions questions and add regression tests.
4. Improve Home, Vault, Explore, Diary, Radar, title pages and identity views with feature parity.
5. Deliver connected-account integration, richer recommendation/discovery, notifications and sharing only once provider permissions are confirmed.
6. Release via a reviewed pull request after regression, accessibility, security, licensing and recovery checks.

No production database migrations are part of phase 1. Do not merge or deploy to production until checks pass. Branch preview may be generated automatically by existing Vercel integrations; check that it is isolated before performing authenticated tests.

## Phase 1 verification status

Static inspection only. Local dependency installation/build and browser rendering have not completed; the local checkout and browser runtime were unavailable. Review the branch preview and run the production build plus browser regression tests before any merge.
