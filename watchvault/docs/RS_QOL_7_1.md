# R.S. 7.1 — Quality-of-life release
Based on the live main branch (not the separate RS9 editorial prototype). No Supabase schema changes.

## Corrections
- Track optimistic and confirmed entry writes by source/type/ID identity across refreshes; serialize episode updates for the same row. Pending adds keep their place and display a saving state until the stable DB ID exists.
- Dialog focus and scroll no longer reset on every parent render; editing exposes saving/saved/error state.
- Metadata enrichment reads the latest user progress after fetching title details. Newly saved AniList entries retain their identity until explicitly linked via the existing Vault Doctor/Link Anime flow.
- Search retrieves bounded partial phrases and spelling variants when results are weak, scores candidates against the original text, respects filters, ranks AniList aliases and removes duplicate matches without dropping non-Latin names. Typed results include titles already in the vault; Quick Find accepts close spellings.
- Quiet, readable visual polish; no overlapping poster fan, decorative chapter numbers, or constant background animations. CSS-native transitions and persistent interface motion option in Settings, with reduced-motion accessibility support.

## Tests and rollout
Run `npm test` (12 unit and mocked integration regression tests) and `npm run build`. The test fixtures cover a delayed add during refresh, sequential episode edits, stable source identity, missing letters, transpositions, filtered and exact catalogue searches. They do not use the user's real database or live catalogue tokens.

Acceptance test on Vercel preview: search `lif in another world` in Movies and All; try a newly saved TV title and anime in Watching/Dropped/Watched, enter season/episode quickly, wait for sync, close/reopen and verify progress in Vault. Toggle Settings → Motion and check navigation. Preview is intentionally separate from main until acceptance.
