'use client';

// Moves anime saved from AniList (one entry per season) onto TMDB (one entry per show, with every season).
// Runs in the browser against the cached /api/tmdb route, one title at a time with a few in parallel,
// so one bad title can never stop the rest. Progress, rating and notes are kept, and several
// AniList seasons of the same show merge into one entry.

import { normalizeTmdb, tmdb } from './catalog';
import { keyOfEntry, keyOfTitle, progressFor, snapshotFromTitle } from './list';
import { queryVariants, scoreCandidate } from './match';
import { getStoreEntries, refresh, removeEntries, updateEntry } from './store';

const RANK = { completed: 8, watching: 7, on_hold: 6, stopped: 5, tried: 4, dropped: 3, clips: 2, plan: 1 };
const AUTO = 0.82;
const KEEP_KEY = 'wv:keep-anilist';

export function keptOnAnilist() {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEEP_KEY) || '[]'));
  } catch {
    return new Set();
  }
}
/** "Keep as is": remembered on the entry itself, so it holds on every device (and in this browser as a backup). */
export function keepOnAnilist(ids) {
  try {
    const s = keptOnAnilist();
    ids.forEach((id) => s.add(id));
    localStorage.setItem(KEEP_KEY, JSON.stringify([...s]));
  } catch {
    /* storage blocked: the saved flag below still works */
  }
  const byId = new Map(getStoreEntries().map((e) => [e.id, e]));
  for (const id of ids) {
    const e = byId.get(id);
    if (e && !e.meta?.anilistOnly) updateEntry(id, { meta: { ...(e.meta || {}), anilistOnly: true } }, { delay: 0 }).catch(() => {});
  }
}

/**
 * Anime still saved one season at a time. Manga is never counted (it lives on AniList, not TMDB),
 * nor anything you chose to keep as it is.
 */
export function needsLinking(entries, kept = keptOnAnilist()) {
  return (entries || []).filter((e) => e.source === 'anilist' && e.media_type === 'anime' && !e.meta?.anilistOnly && !kept.has(e.id));
}

/** A match good enough to use without asking. */
const isClear = ([first, second]) => Boolean(first && first.score >= AUTO && (!second || first.score - second.score >= 0.03));

/**
 * Right after an anime is added from AniList (Swipe, the season list, search, an import), move it onto
 * the full TMDB show so it never needs the update. Titles TMDB doesn't have are marked to stay as they are.
 */
export async function linkOneQuietly(entry) {
  if (!entry || entry.source !== 'anilist' || entry.media_type !== 'anime' || String(entry.id).startsWith('tmp-')) return;
  try {
    const cands = await tmdbCandidatesFor(entry);
    if (isClear(cands)) await mergeInto(entry, cands[0].item);
    else if (!cands.some((c) => c.score >= 0.3)) keepOnAnilist([entry.id]);
  } catch {
    /* offline or busy: the banner offers it later */
  }
}

/** "Attack on Titan Season 3 Part 2" → 3 */
function seasonHint(title) {
  const t = String(title || '');
  const m = t.match(/\bseason\s*(\d{1,2})\b/i) || t.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i) || t.match(/\bS(\d{1,2})\b/);
  if (m) return Number(m[1]);
  if (/\bfinal season\b/i.test(t)) return 99;
  return null;
}

/** Best TMDB candidates for one AniList entry, highest score first. */
export async function tmdbCandidatesFor(e) {
  const names = [...new Set([e.title, e.original_title].filter(Boolean))];
  const queries = new Set();
  for (const n of names) for (const v of queryVariants(n).slice(0, 2)) queries.add(v);
  const found = new Map();
  await Promise.all(
    [...queries].slice(0, 4).map(async (q) => {
      const [tv, movie] = await Promise.all([
        tmdb('search/tv', { query: q, include_adult: 'false' }).catch(() => ({ results: [] })),
        tmdb('search/movie', { query: q, include_adult: 'false' }).catch(() => ({ results: [] })),
      ]);
      for (const r of (tv.results || []).slice(0, 6)) found.set(`tv:${r.id}`, normalizeTmdb(r, 'tv'));
      for (const r of (movie.results || []).slice(0, 4)) found.set(`movie:${r.id}`, normalizeTmdb(r, 'movie'));
    })
  );
  const looksLikeMovie = /\b(movie|film|the movie|gekijouban)\b/i.test(e.title || '') || (e.total_episodes === 1 && !e.season_episode_counts);
  // A series season is only ever matched to a series, and a film to a film: no Spy x Family films offered for the show.
  const want = looksLikeMovie ? 'movie' : 'tv';
  let pool = [...found.values()].filter((c) => c.mediaType === want);
  if (!pool.length) pool = [...found.values()];
  const scored = pool.map((c) => {
    let best = 0;
    for (const q of queries) best = Math.max(best, scoreCandidate(c, { q, kind: 'anime', extraNames: names }));
    if (c.category !== 'anime') best -= 0.12;
    // Same name, different show (Ranma ½ from 1989 and the 2024 remake): the show has to have started by
    // the time this season aired, and the closest start wins. Later seasons keep their own year, so an
    // earlier start is never punished, only one that comes after.
    if (e.year && c.year) {
      if (c.year > e.year + 1) best -= 0.25;
      else best += Math.max(0, 0.08 - (e.year - c.year) * 0.004);
    }
    // Not capped at 1, so the year can still split two perfect name matches.
    return { item: c, score: Math.max(0, best) };
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, 4);
}

async function details(item) {
  try {
    return { ...normalizeTmdb(await tmdb(`${item.mediaType}/${item.sourceId}`), item.mediaType), popularity: item.popularity };
  } catch {
    return item;
  }
}

/** Merge one AniList entry into a chosen TMDB title. */
export async function mergeInto(e, item) {
  const t = await details(item);
  // Use the current entry after the catalogue call, not its pre-fetch progress.
  e = getStoreEntries().find(row => row.id === e.id && row.source === e.source && row.source_id === e.source_id);
  if (!e) throw new Error('This entry changed. Reopen Vault Doctor and try again.');
  const key = keyOfTitle(t);
  const existing = getStoreEntries().find((x) => x.id !== e.id && keyOfEntry(x) === key);
  const hint = seasonHint(e.title);
  const counts = t.seasons?.map((s) => s.episodes) || [];

  if (existing) {
    // Another season of a show already in the list: keep whichever got further, and the better status.
    const status = (RANK[e.status] || 0) > (RANK[existing.status] || 0) ? e.status : existing.status;
    const fromHint = hint && counts.length ? counts.slice(0, Math.min(hint, counts.length)).reduce((a, b) => a + b, 0) : 0;
    const episodes = Math.max(existing.episodes_watched || 0, fromHint, e.episodes_watched || 0);
    const p = progressFor(t, { status, episodes: status === 'completed' ? null : episodes });
    await updateEntry(
      existing.id,
      {
        status: p.status,
        current_season: p.current_season,
        current_episode: p.current_episode,
        episodes_watched: p.episodes_watched,
        rating: existing.rating ?? e.rating ?? null,
        notes: [existing.notes, e.notes].filter(Boolean).join('\n') || null,
      },
      { delay: 0 }
    );
    await removeEntries([e.id]);
    return 'merged';
  }

  let episodes = e.episodes_watched || 0;
  // "Season 3" finished on AniList means seasons 1–3 on TMDB.
  if (hint && counts.length && (e.status === 'completed' || e.status === 'stopped')) {
    episodes = counts.slice(0, Math.min(hint, counts.length)).reduce((a, b) => a + b, 0);
  }
  // Finished season 3 of a 5-season show and stopped there: counts as Dropped on the full show.
  const status = e.status === 'completed' && hint && hint < counts.length ? 'dropped' : e.status;
  const row = { ...snapshotFromTitle(t), category: 'anime', ...progressFor(t, { status, episodes: status === 'completed' ? null : episodes }) };
  await updateEntry(e.id, row, { delay: 0 });
  return 'linked';
}

/**
 * Link every AniList anime that has a confident TMDB match.
 * Returns { done, review: [{ entry, candidates }], failed: [{ entry, error }] }.
 */
export async function linkAnimeToTmdb(onProgress = () => {}) {
  await refresh();
  const kept = keptOnAnilist();
  const todo = needsLinking(getStoreEntries(), kept);
  // Anything kept in this browser before the choice was saved to your account: save it now.
  const local = getStoreEntries().filter((e) => kept.has(e.id) && !e.meta?.anilistOnly);
  if (local.length) keepOnAnilist(local.map((e) => e.id));
  const notOnTmdb = [];
  const review = [];
  const failed = [];
  let done = 0;
  let finished = 0;
  onProgress(0, todo.length);

  let next = 0;
  async function worker() {
    while (next < todo.length) {
      const e = todo[next++];
      try {
        const cands = await tmdbCandidatesFor(e);
        const first = cands[0];
        if (isClear(cands)) {
          try {
            await mergeInto(e, first.item);
          } catch (err) {
            // Two seasons of one show finished at the same moment: reload and merge into the copy that won.
            if (!/already in your list|duplicate/i.test(err.message || '')) throw err;
            await refresh();
            await mergeInto(e, first.item);
          }
          done++;
        } else if (!cands.some((c) => c.score >= 0.3)) notOnTmdb.push(e.id);
        else review.push({ entry: e, candidates: cands.filter((c) => c.score >= 0.3).map((c) => c.item) });
      } catch (err) {
        failed.push({ entry: e, error: err.message || String(err) });
      }
      onProgress(++finished, todo.length);
    }
  }
  // Merges must not race each other for the same show, so keep this small.
  await Promise.all(Array.from({ length: Math.min(3, todo.length) }, worker));
  // Nothing like it on TMDB (an OVA, a special, a short): it stays as it is and stops being counted.
  if (notOnTmdb.length) keepOnAnilist(notOnTmdb);
  return { done, review, failed, kept: notOnTmdb.length };
}
