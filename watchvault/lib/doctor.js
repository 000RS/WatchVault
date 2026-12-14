'use client';

// Vault Doctor: finds the things that quietly make a vault less trustworthy, and fixes them only when you say so.

import { isScreen, kindInfo } from './categories';
import { progressFor } from './list';
import { needsLinking } from './linkAnime';
import { removeEntries, updateEntry } from './store';

const RANK = { completed: 8, watching: 7, dropped: 3, clips: 2, plan: 1 };
export const nameKey = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\u0080-￿]+/g, '');
const kindKey = (e) => (isScreen(e) ? 'screen' : kindInfo(e).noun);
export const pairKey = (a, b) => [a.id, b.id].sort().join('|');

/** Which of two copies to keep: the catalogue one with full seasons, then whichever got further. */
function keeper(a, b) {
  const score = (e) => (e.source === 'tmdb' ? 100 : 0) + (RANK[e.status] || 0) * 10 + Math.min(9, (e.episodes_watched || 0) / 10) + (e.rating != null ? 1 : 0);
  return score(a) >= score(b) ? [a, b] : [b, a];
}

/** Every check, with the entries it found. `ignore` = pair keys you said are fine. */
export function examine(entries = [], { ignore = [] } = {}) {
  const skip = new Set(ignore);
  const groups = new Map();
  for (const e of entries) {
    const k = `${kindKey(e)}:${nameKey(e.title)}`;
    if (nameKey(e.title)) groups.set(k, [...(groups.get(k) || []), e]);
  }
  const duplicates = [];
  for (const list of groups.values()) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const sameYear = !a.year || !b.year || Math.abs(a.year - b.year) <= 1;
        const sameThing = a.source === b.source && a.source_id === b.source_id && a.media_type === b.media_type;
        if ((sameYear || sameThing) && !skip.has(pairKey(a, b))) duplicates.push(keeper(a, b));
      }
  }
  const total = (e) => e.total_episodes ?? (e.season_episode_counts?.length ? e.season_episode_counts.reduce((x, y) => x + y, 0) : null);
  const over = entries.filter((e) => isScreen(e) && e.media_type !== 'movie' && total(e) && (e.episodes_watched || 0) > total(e));
  const behind = entries.filter((e) => isScreen(e) && e.media_type !== 'movie' && e.status === 'completed' && total(e) && (e.episodes_watched || 0) < total(e));
  const planned = entries.filter((e) => e.status === 'plan' && (e.episodes_watched || 0) > 0);
  const missing = entries.filter((e) => e.source === 'tmdb' && (!e.poster_url || !e.year || !e.genres?.length));
  const unrated = entries.filter((e) => e.status === 'completed' && e.rating == null);
  const anime = needsLinking(entries);
  return { duplicates, over, behind, planned, missing, unrated, anime, issues: duplicates.length + over.length + behind.length + planned.length + missing.length + anime.length };
}

/** Fold a duplicate into the copy you keep: furthest progress, better status, every note, tag and rating. */
export async function mergePair(keep, drop) {
  const patch = {};
  if ((drop.episodes_watched || 0) > (keep.episodes_watched || 0)) Object.assign(patch, { episodes_watched: drop.episodes_watched, current_season: drop.current_season, current_episode: drop.current_episode });
  if ((RANK[drop.status] || 0) > (RANK[keep.status] || 0)) patch.status = drop.status;
  if (keep.rating == null && drop.rating != null) patch.rating = drop.rating;
  if (drop.notes && drop.notes !== keep.notes) patch.notes = [keep.notes, drop.notes].filter(Boolean).join('\n');
  if (drop.review && !keep.review) patch.review = drop.review;
  if (drop.favourite && !keep.favourite) patch.favourite = true;
  if (drop.tags?.length) patch.tags = [...new Set([...(keep.tags || []), ...drop.tags])];
  if ((drop.rewatch_count || 0) > (keep.rewatch_count || 0)) patch.rewatch_count = drop.rewatch_count;
  if (drop.watched_from && !keep.watched_from) Object.assign(patch, { watched_from: drop.watched_from, watched_to: drop.watched_to });
  if (drop.meta && Object.keys(drop.meta).length) patch.meta = { ...drop.meta, ...(keep.meta || {}) };
  if (Object.keys(patch).length) await updateEntry(keep.id, patch, { delay: 0 });
  await removeEntries([drop.id]);
}

const totalOf = (e) => e.total_episodes ?? (e.season_episode_counts?.length ? e.season_episode_counts.reduce((x, y) => x + y, 0) : 0);
/** More episodes watched than the show has: bring it down to the show's length, same status. */
export async function fixOver(list) {
  for (const e of list) await updateEntry(e.id, progressFor(e, { status: e.status, episodes: totalOf(e) }), { delay: 0 });
}
export async function fixBehind(list) {
  for (const e of list) await updateEntry(e.id, progressFor(e, { status: 'completed' }), { delay: 0 });
}
export async function fixPlanned(list) {
  for (const e of list) await updateEntry(e.id, { status: 'watching' }, { delay: 0 });
}
