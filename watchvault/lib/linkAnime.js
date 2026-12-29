'use client';

// Moves anime saved from AniList (one entry per season) onto TMDB (one entry per show, with every season).
// Runs in the browser against the cached /api/tmdb route, one title at a time with a few in parallel,
// so one bad title can never stop the rest. Progress, rating and notes are kept, and several
// AniList seasons of the same show merge into one entry.

import { sameAnime, animeKind, seasonNames } from './animeIdentity.mjs';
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
  const queries = new Set(seasonNames(e));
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
  let pool = [...found.values()].filter((c) => c.mediaType === want && c.category==='anime');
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

  if (!sameAnime(e,t)) throw new Error('This match is not certain enough to change your record. Keep the original or choose an exact show.');
  if (existing) throw new Error('Already grouped with the saved full show. Keep this season record to preserve its separate progress, rating and episode history.');
  if (animeKind(e)!=='series'||!counts.length) throw new Error('Full season information is unavailable. Keep the original record.');
  // Only promote an individual record when it is clearly the first season.
  // A later season is not proof that earlier seasons were watched.
  if ((hint&&hint>1) || (e.year&&t.year&&Math.abs(e.year-t.year)>1)) throw new Error('This is a later season. Keep its original progress rather than guessing which earlier episodes you watched.');
  const known=e.episodes_watched || (e.status==='completed'?e.total_episodes||0:0);
  if(known>counts[0]) throw new Error('Episode totals do not match. Keep the original record for review.');
  const status=e.status==='completed' && (counts.length>1||known<counts[0]) ? 'watching' : e.status;
  const snapshot=snapshotFromTitle({...t,animeAliases:[e.title,e.original_title,...(e.meta?.animeAliases||[])].filter(Boolean)});
  const row={...snapshot,meta:{...e.meta,...snapshot.meta},category:'anime',...progressFor(t,{status,episodes:known})};
  await updateEntry(e.id,row,{delay:0});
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
        if (isClear(cands) && sameAnime(e,first.item) && animeKind(e)==="series" && !seasonNames(e).length && !getStoreEntries().some(x=>x.id!==e.id&&sameAnime(x,e))) {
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
  await Promise.all(Array.from({ length: Math.min(1, todo.length) }, worker));
  // Nothing like it on TMDB (an OVA, a special, a short): it stays as it is and stops being counted.
  if (notOnTmdb.length) keepOnAnilist(notOnTmdb);
  return { done, review, failed, kept: notOnTmdb.length };
}
