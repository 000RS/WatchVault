// Reading and writing list entries in Supabase, plus helpers that build entry rows.

import { getSupabase } from './supabase';
import { LEGACY_STATUS, episodesUpTo, normalizeStatus, spotFromEpisodes } from './categories';

const CONFLICT = 'user_id,source,media_type,source_id';

export const entryKey = (source, mediaType, sourceId) => `${source}:${mediaType}:${sourceId}`;
export const keyOfEntry = (e) => entryKey(e.source, e.media_type, e.source_id);
export const keyOfTitle = (t) => entryKey(t.source, t.mediaType, t.sourceId);

/** Title facts we keep with each entry so the list loads without asking TMDB. */
export function snapshotFromTitle(t) {
  return {
    source: t.source,
    source_id: String(t.sourceId),
    media_type: t.mediaType,
    title: t.title,
    original_title: t.originalTitle || null,
    poster_url: t.poster || null,
    year: t.year || null,
    origin_country: t.countries?.[0] || null,
    original_language: t.language || null,
    total_episodes: t.totalEpisodes ?? null,
    total_seasons: t.totalSeasons ?? null,
    season_episode_counts: t.seasons?.length ? t.seasons.map((s) => s.episodes || 0) : null,
    runtime: t.runtime || null,
    genres: t.genres?.length ? t.genres.slice(0, 6) : null,
    popularity: t.popularity ?? null,
    tmdb_rating: t.source === 'tmdb' && t.rating ? Number(Number(t.rating).toFixed(1)) : null,
    release_date: /^\d{4}-\d{2}-\d{2}$/.test(t.date || '') ? t.date : null,
    ...((t.meta || t.format || t.animeAliases?.length || t.names?.length) ? { meta: { ...t.meta, ...(t.format ? { animeFormat:t.format } : {}), ...((t.animeAliases?.length || t.names?.length) ? { animeAliases:[...new Set([...(t.animeAliases||[]),...(t.names||[])])].slice(0,30) } : {}) } } : {}),
  };
}

/* Columns added in upgrade_v4.sql. Until that has run, they are left out of saves so nothing breaks. */
export const V4_COLUMNS = ['review', 'review_spoiler', 'tags', 'rewatch_count', 'episode_log', 'best_episode', 'credits', 'tmdb_rating', 'release_date'];
export const V5_COLUMNS = ['meta', 'favourite'];
let v4 = null;
let v5 = null;
export function hasV5() {
  if (!v5) {
    v5 = (async () => {
      const sb = getSupabase();
      if (!sb) return false;
      const { error } = await sb.from('entries').select('meta').limit(1);
      return !error;
    })();
  }
  return v5;
}
export function hasV4() {
  if (!v4) {
    v4 = (async () => {
      const sb = getSupabase();
      if (!sb) return false;
      const { error } = await sb.from('entries').select('review').limit(1);
      return !error;
    })();
  }
  return v4;
}
async function fitSchema(row) {
  const r = { ...row };
  if (r.status) r.status = normalizeStatus(r.status);
  if (!(await hasV5())) for (const c of V5_COLUMNS) delete r[c];
  if (!(await hasV4())) for (const c of V4_COLUMNS) delete r[c];
  return r;
}

/**
 * Progress fields for a status plus whatever we know ("5 episodes", "3 seasons",
 * "S2 E5", "half"). Fills a series to the end when it is completed.
 */
export function progressFor(t, { status, episodes, seasons, season, episode, pct }) {
  const counts = t.seasons?.length ? t.seasons.map((s) => s.episodes || 0) : t.season_episode_counts || null;
  const total = t.totalEpisodes ?? t.total_episodes ?? (counts ? counts.reduce((a, b) => a + b, 0) : null);
  const mediaType = t.mediaType || t.media_type;

  // Places count visits; music, games, events and trips just keep a status.
  if (mediaType === 'place') {
    const visits = episodes ?? t.episodes_watched ?? 0;
    return { status, episodes_watched: status === 'completed' || status === 'watching' ? Math.max(1, visits) : visits || null, current_season: null, current_episode: null, movie_progress_pct: null };
  }
  if (['music', 'event', 'travel', 'custom'].includes(mediaType) || (mediaType === 'game' && episodes == null)) {
    return { status, episodes_watched: episodes ?? t.episodes_watched ?? null, current_season: null, current_episode: null, movie_progress_pct: null };
  }

  if (mediaType === 'movie') {
    const p = status === 'completed' ? 100 : pct ?? (status === 'watching' ? 50 : 0);
    return { status: p >= 100 && status === 'watching' ? 'completed' : status, movie_progress_pct: p, current_season: null, current_episode: null, episodes_watched: null };
  }

  if (counts?.length) {
    let s = null;
    let ep = 0;
    if (status === 'completed') {
      s = counts.length;
      ep = counts[counts.length - 1];
    } else if (season) {
      s = Math.min(season, counts.length);
      ep = Math.min(episode || 0, counts[s - 1] || episode || 0);
    } else if (seasons) {
      s = Math.min(seasons, counts.length);
      ep = counts[s - 1];
    } else if (episodes) {
      ({ season: s, episode: ep } = spotFromEpisodes(counts, episodes));
    }
    const watched = s ? episodesUpTo(counts, s, ep) : 0;
    // Reaching the last episode while "watching" means finished; an explicit Dropped/On hold stays.
    const done = status === 'watching' && total && watched >= total;
    return {
      status: done ? 'completed' : status,
      current_season: s,
      current_episode: s ? ep : null,
      episodes_watched: watched,
      movie_progress_pct: null,
    };
  }

  const watched = status === 'completed' && total ? total : episodes ?? 0;
  return {
    status: status === 'watching' && total && watched >= total ? 'completed' : status,
    episodes_watched: watched,
    current_season: null,
    current_episode: null,
    movie_progress_pct: null,
  };
}

async function client(expectedOwner) {
  const sb = getSupabase();
  if (!sb) throw new Error('The database is not connected.');
  const { data } = await sb.auth.getSession();
  const userId = data.session?.user?.id;
  if (!userId) throw new Error('You are signed out. Sign in again to save changes.');
  if(expectedOwner&&expectedOwner!==userId)throw new Error('Your account changed. Please try again.');
  return { sb, userId };
}

export async function fetchList(expectedOwner) {
  const { sb,userId } = await client(expectedOwner);
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('entries').select('*').eq('user_id',userId).order('updated_at', { ascending: false }).range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  // Statuses from older versions (On hold, Stopped, Tried) fold into the four, once.
  const legacy = rows.filter((r) => LEGACY_STATUS[r.status]);
  if (legacy.length) {
    const groups = new Map();
    for (const r of legacy) groups.set(LEGACY_STATUS[r.status], [...(groups.get(LEGACY_STATUS[r.status]) || []), r.id]);
    for (const [status, ids] of groups) for (let i = 0; i < ids.length; i += 200) sb.from('entries').update({ status }).eq('user_id',userId).in('id', ids.slice(i, i + 200)).then(() => {}, () => {});
    for (const r of legacy) r.status = LEGACY_STATUS[r.status];
  }
  return rows;
}

export async function insertOrUpdate(row,expectedOwner) {
  const { sb, userId } = await client(expectedOwner);
  const { data, error } = await sb.from('entries').upsert(await fitSchema({ ...row, user_id: userId }), { onConflict: CONFLICT }).select().single();
  if (error) throw new Error(friendly(error));
  return data;
}

export async function insertMany(rows,expectedOwner) {
  const { sb, userId } = await client(expectedOwner);
  const saved = [];
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = await Promise.all(rows.slice(i, i + 200).map((r) => fitSchema({ ...r, user_id: userId })));
    const { data, error } = await sb.from('entries').upsert(chunk, { onConflict: CONFLICT }).select();
    if (error) throw new Error(friendly(error));
    saved.push(...data);
  }
  return saved;
}

export async function patchRow(id, patch,expectedOwner) {
  const { sb,userId } = await client(expectedOwner);
  const { data, error } = await sb.from('entries').update(await fitSchema(patch)).eq('user_id',userId).eq('id', id).select().single();
  if (error) throw new Error(friendly(error));
  return data;
}

export async function patchRows(ids, patch,expectedOwner) {
  const { sb,userId } = await client(expectedOwner);
  const { data, error } = await sb.from('entries').update(await fitSchema(patch)).eq('user_id',userId).in('id', ids).select();
  if (error) throw new Error(friendly(error));
  return data;
}

export async function deleteRows(ids,expectedOwner) {
  const { sb,userId } = await client(expectedOwner);
  const { error } = await sb.from('entries').delete().eq('user_id',userId).in('id', ids);
  if (error) throw new Error(friendly(error));
}

function friendly(error) {
  const m = error.message || '';
  if (/column .* does not exist|schema cache|relation .* does not exist/i.test(m)) return 'The database needs an upgrade. Run supabase/upgrade_v5.sql in Supabase (see README).';
  if (/entries_(source|media_type)_check/i.test(m)) return 'Books, games, places and the other new shelves need the version 5 database upgrade. Run supabase/upgrade_v5.sql in Supabase (see README).';
  if (/entries_status_check|violates check constraint/i.test(m)) return 'The new statuses need the v3 database upgrade. Run supabase/upgrade_v3.sql in Supabase (see README).';
  if (/duplicate key/i.test(m)) return 'This title is already in your list.';
  if (/JWT|token/i.test(m)) return 'Your session expired. Sign in again.';
  return m;
}

export function toCsv(rows) {
  const cols = ['title', 'category', 'media_type', 'status', 'current_season', 'current_episode', 'episodes_watched', 'total_episodes', 'total_seasons', 'movie_progress_pct', 'rating', 'rewatch_count', 'year', 'origin_country', 'original_language', 'genres', 'tags', 'watched_from', 'watched_to', 'review', 'notes', 'source', 'source_id', 'updated_at'];
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    let s = Array.isArray(v) ? v.join(' ') : String(v);
    if(typeof v!=='number' && /^[\s]*[=+@-]/.test(s))s="'"+s;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}
