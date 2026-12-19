# R/S — storybook redesign (review branch)
- The existing authenticated routes remain in place; the shared shell, cover, typography, navigation and palette are updated.
- Six selectable palettes persist locally by account. This release introduces a Chronicle with backlog estimates, date-based diary recall, a weekly briefing, release-calendar export, catalogue hidden gems, a similarity trail, list comparison, passport, printable personal yearbook and copyable recommendations.
- /preview is an independent, local-only demonstration with fictional sample records. It is not an authenticated test account and never writes to Supabase.
- Original illustration is included in public/rs-atlas.webp.
- Existing data model, authentication and APIs are intentionally retained. Cross-account inbox, automatic playback ingestion, community moderation, extension store publishing and external tracking integrations are not claimed as implemented.
- Review in a Vercel preview deployment before merging. Test actual auth, existing sync, persistence and notifications in a staging environment with non-production records.
- Cron authorization now denies requests if the cron secret is absent. Configure CRON_SECRET before enabling scheduled notifications.
- Run the helper tests via node --test test/chronicle.test.mjs.
