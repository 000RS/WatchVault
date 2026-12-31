# R.S. 7.2 — Discovery and catalogue quality

- Shared Unicode-aware catalogue identity, explicit numbered anime season normalization, and conservative cross-provider matching. Prefer the full TMDB series; retain standalone movies/OVAs, remakes, and ambiguous matches.
- Existing rows are grouped visually without deleting or rewriting historical watch logs. Vault Doctor only promotes verified first-season records; later seasons retain their independent data. A full-show tracker can be explicitly started with progress entered by the user.
- Search and Fingerprint provide Hide titles already in my vault. Search retains the earlier bounded typo recovery, adds season aliases, and avoids unmounting the open editor.
- Personal Swipe waits for vault/history, excludes every saved status and previous votes, uses deterministic preference/quality/diversity ranking, guards stale results, and waits for saves. Undo does not delete a preexisting or subsequently edited record.
- For You draws on ratings, favourites, completion, drops, swipe likes/skips, genre, category, language and quality. Story Fingerprint continues matching weighted story tags and avoids repeated season records.
- Stats shows distinct watched titles separately from recorded episode/time estimates. Taste shows learned genre preferences.
- Services removed from main navigation; provider availability is on title details and service preferences remain in Settings. Old /services links redirect.
- Lists, top lists, friends, and other utilities remain available via grouped navigation.
- No new Supabase migration or user-data deletion. Existing duplicate season records intentionally remain editable. For titles with ambiguous or missing catalogue mappings, keep individual records; exact live-provider coverage varies.
- Local checks: npm test, npm run build (placeholder public env vars), git diff --check. Authenticated live Supabase flows should be checked with a test account before production.
