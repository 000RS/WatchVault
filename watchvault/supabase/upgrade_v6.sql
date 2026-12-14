-- WatchVault 6: one place for your own settings (menu layout, dismissed Vault Doctor findings, Perfect watch presets).
-- Safe to run more than once. Until it's run, these settings are kept in your browser instead.
alter table public.profiles add column if not exists prefs jsonb not null default '{}'::jsonb;
