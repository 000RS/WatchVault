# RS9 — Release candidate

This release extends RS8's editorial experience to the full WatchVault route map. Existing Supabase tables, RLS, and user data are retained. No database migration is required.

## Experience
- Immersive edition: screening room, collection gallery, discovery workbench, timeline, editorial print-style detail pages, insights spreads, creation tools, people/network hub, settings and diagnostics.
- Essential edition: compact collection dashboard, condensed navigation and page workspaces, list-first browsing, quieter image treatment and reduced motion; the same features and data.
- Device-local appearance preference available from navigation, settings and the authentication screen.
- Personalized discovery: combines positive/negative rating signals, completion, favorites, rewatching, swipe preferences, medium/category/genre/language affinities, catalogue quality and diversification. Explains recommendations and supports dismissal, reset and familiarity/adventure preference. No claim of model training or external AI accuracy.

## Reliability and security
Account-scoped reads, cache invalidation and stale-write protection; deterministic recommendation scores; duplicate title filtering; import size cap and spreadsheet formula escaping; tighter API argument checks; service-worker cache isolation; dependency updates.

## Verification
- `npm test`: 10 automated unit tests covering chronicle and recommendation behaviors.
- `npm run build`: production build succeeded across the full route map with non-production configuration.
- `git diff --check`: whitespace validation.
- `npm audit --omit=dev`: zero known dependency vulnerabilities at time of local check.

The local Chromium executable was unavailable; the deployed preview still requires interactive, signed-in acceptance testing with actual Supabase, TMDB and AniList credentials. No production deployment or production data mutation was performed in this release. Check registration, login/logout, import/export, saving/rating/progress, social, streaming data, push permissions and account isolation before merging to main. The preview sample catalogue is fictional; real catalogue and data are used on the authenticated app.
