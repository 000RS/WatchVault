'use client';

// Adding titles and keeping their details complete, shared by every page.

import { getTitle } from './catalog';
import { keyOfTitle, progressFor, snapshotFromTitle } from './list';
import { findAnimeTwin, removeEntries, saveEntries, saveEntry, updateEntry } from './store';
import { getStoreEntries } from './store';
import { toast } from './toast';
import { STATUS_LABEL } from './categories';
import { mergeInto } from './linkAnime';

/** Add a catalogue title with a status ("completed", "watching" + 50% for a half-watched movie, ...). */
const RANK = { completed: 8, watching: 7, on_hold: 6, stopped: 5, tried: 4, dropped: 3, clips: 2, plan: 1 };

export async function addTitle(title, status = 'completed', extra = {}) {
  const { fields = {}, ...progress } = extra;
  const row = {
    ...snapshotFromTitle(title),
    category: title.category,
    ...progressFor(title, { status, ...progress }),
    ...fields,
  };
  // Same anime already saved from AniList: upgrade that entry instead of adding a second copy.
  const twin = findAnimeTwin(getStoreEntries(), title);
  if (twin) {
    try {
      // Upgrade the old AniList copy into this TMDB title, keeping the furthest progress.
      if ((RANK[row.status] || 0) > (RANK[twin.status] || 0)) await updateEntry(twin.id, { status: row.status }, { delay: 0 });
      await mergeInto({ ...twin, status: (RANK[row.status] || 0) > (RANK[twin.status] || 0) ? row.status : twin.status }, title);
      return getStoreEntries().find((e) => e.source === title.source && e.media_type === title.mediaType && String(e.source_id) === String(title.sourceId));
    } catch (e) {
      toast(e.message, { kind: 'error' });
      throw e;
    }
  }
  try {
    const saved = await saveEntry(row);
    if (!title.detailed && title.source === 'tmdb') fillDetails(saved);
    // Keep the provider identity stable while the user logs progress. The existing
    // Link Anime / Vault Doctor flow can explicitly merge an AniList season later.
    return saved;
  } catch (e) {
    toast(e.message, { kind: 'error' });
    throw e;
  }
}

export function quickAddLabel(status, pct) {
  if (status === 'watching' && pct === 50) return 'Half watched';
  return STATUS_LABEL[status];
}

const filling = new Set();
/** Fetch seasons, episodes, runtime and genres for an entry saved from a search result. `force` refreshes everything (Vault Doctor). */
export async function fillDetails(entry, { force = false } = {}) {
  if (!entry || entry.source !== 'tmdb' || filling.has(entry.id) || String(entry.id).startsWith('tmp-')) return entry;
  const needs = entry.media_type === 'tv' ? !entry.season_episode_counts?.length || !entry.genres : !entry.runtime || !entry.genres;
  if (!needs && !force) return entry;
  filling.add(entry.id);
  try {
    const t = await getTitle('tmdb', entry.media_type, entry.source_id);
    // Details may arrive after the user has entered an episode or another status.
    // Calculate against the latest row, not the row that started the fetch.
    const latest = getStoreEntries().find(e => e.id === entry.id && e.source === entry.source && e.source_id === entry.source_id);
    if (!latest) return entry;
    entry = latest;
    const snap = snapshotFromTitle(t);
    // Re-derive progress now that season sizes are known (keeps the same spot / completion).
    const progress =
      entry.media_type === 'tv'
        ? progressFor(t, {
            status: entry.status,
            episodes: entry.current_season ? null : entry.episodes_watched,
            season: entry.current_season,
            episode: entry.current_episode,
          })
        : {};
    const patch = { ...snap, ...progress };
    // Your own notes on the title (how you watched it, the app it's on) always win over catalogue data.
    if (snap.meta || entry.meta) patch.meta = { ...(snap.meta || {}), ...(entry.meta || {}) };
    if (force && entry.status === 'completed') Object.assign(patch, progressFor(t, { status: 'completed' }));
    delete patch.source;
    delete patch.source_id;
    delete patch.media_type;
    return await updateEntry(entry.id, patch, { delay: 0 });
  } catch {
    return entry;
  } finally {
    filling.delete(entry.id);
  }
}

export const titleHref = (source, mediaType, id) => `/title/${source}/${mediaType}/${id}`;
export const entryHref = (e) => titleHref(e.source, e.media_type, e.source_id);
export const itemHref = (t) => titleHref(t.source, t.mediaType, t.sourceId);
export { keyOfTitle };

/**
 * Fetch cast, crew and studios for titles that don't have them yet, so Stats can rank people.
 * Runs a few at a time and reports progress. Stops when `signal.aborted` is set.
 */
export async function backfillCredits(entries, { onProgress, signal, concurrency = 4 } = {}) {
  const { creditsFor } = await import('./catalog');
  const todo = entries.filter((e) => !e.credits && !String(e.id).startsWith('tmp-'));
  let done = 0;
  let failed = 0;
  let i = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (i < todo.length && !signal?.aborted) {
        const e = todo[i++];
        try {
          const c = await creditsFor(e.source, e.media_type === 'anime' ? 'tv' : e.media_type, e.source_id);
          const patch = { credits: c };
          if (c.vote && !e.tmdb_rating) patch.tmdb_rating = Number(Number(c.vote).toFixed(1));
          if (c.date && !e.release_date) patch.release_date = c.date;
          if (c.rt && !e.runtime) patch.runtime = c.rt;
          await updateEntry(e.id, patch, { delay: 0 });
        } catch {
          failed++;
        }
        done++;
        onProgress?.({ done, total: todo.length, failed });
      }
    })
  );
  return { done, failed, total: todo.length };
}

/** Remove titles, with Undo in the toast for a few seconds (puts them back exactly as they were). */
export async function removeWithUndo(list, label) {
  const rows = list.map(({ id, user_id, created_at, updated_at, ...rest }) => rest);
  await removeEntries(list.map((e) => e.id));
  toast(label || (list.length === 1 ? `Removed ${list[0].title}` : `Removed ${list.length} titles`), {
    ms: 7000,
    action: {
      label: 'Undo',
      run: () =>
        saveEntries(rows)
          .then(() => toast(list.length === 1 ? `${list[0].title} is back` : `${list.length} titles are back`))
          .catch((e) => toast(e.message, { kind: 'error' })),
    },
  });
}
