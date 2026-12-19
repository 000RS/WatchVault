# R/S 8 — new application experience
Separate review branch; main and database unchanged.
The authenticated home and guest preview use the same rebuilt navigable experience: cinematic screening room, indexed collection, discovery spotlight, journal timeline, release horizon, personal portrait and Chronicle. The old customisable home remains accessible from All tools. Advanced routes retain their original functionality and get new top navigation and a directory. Existing authentication, Supabase data store, catalogue and mutation helpers remain intact.
Guest data is fictional and persisted only in this browser. Catalogue search and save use existing live services for a signed-in account. Existing episode logging, advanced filters, social data and other actions are available on the corresponding full pages. The guest journal uses dated sample entries, and the signed-in journal summary uses saved entry dates; detailed logs remain on the full diary. 
The design is intentionally one cohesive editorial theme; six original palettes are retained for advanced screens. No external tracker integrations, schema migration or production deployment are included.

