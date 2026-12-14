'use client';

// Adding without searching: say what you watched, paste a link, or show a screenshot.

import { anilist, getTitle, normalizeAni, normalizeTmdb, searchEverything, tmdb, ANI_FIELDS } from './catalog';
import { progressFor } from './list';
import { getStoreEntries, titleKeys, updateEntry } from './store';
import { addTitle } from './actions';

/* ---------------- 1. What you said → updates ---------------- */

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, a: 1, an: 1, couple: 2, few: 3 };
const num = (w) => (w == null ? null : /^\d+$/.test(w) ? Number(w) : NUM[String(w).toLowerCase()] ?? null);
const tidy = (t) =>
  String(t || '')
    .replace(/\b(yesterday|today|tonight|last night|this morning|this week|last week|again|finally|on (netflix|prime|prime video|disney\+?|hotstar|crunchyroll|youtube|hulu|max|apple tv\+?|jiocinema|zee5|sonyliv|neon))\b.*$/i, '')
    .replace(/\b(and it was|it was|which was|loved it|liked it|hated it|so good|amazing|great|terrible)\b.*$/i, '')
    .replace(/\b(rated it|i'?d give it|gave it)\b.*$/i, '')
    .replace(/\(?\b\d+(\.\d)?\s*(\/|out of)\s*10\b\)?/i, '')
    .replace(/^(the (movie|film|show|series|anime|drama)\s+)/i, '')
    .replace(/[\s,.!?:;-]+$/, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim();

/**
 * Plain-language parser for when the AI guide isn't set up. Handles the common ways people say it:
 * "finished season 2 of Dark", "watched 3 episodes of One Piece", "started Frieren", "dropped The Witcher",
 * "want to watch Dune", "saw Oppenheimer, 9/10", "I'm on episode 5 of Blue Lock".
 */
export function parseSaid(text) {
  const clauses = String(text || '')
    .replace(/\s+/g, ' ')
    .split(/[.;\n]+|,\s*(?=(?:and\s+)?(?:i\s+|then\s+)?(?:also\s+)?(?:watched|finished|started|began|dropped|quit|gave|want|wanna|saw|binged|completed|rewatched|am|i'm|added|rated|caught)\b)|\band\s+(?=(?:i\s+|then\s+)?(?:also\s+)?(?:watched|finished|started|began|dropped|quit|gave|want|wanna|saw|binged|completed|rewatched|added|rated|caught)\b)/i)
    .map((c) => c.trim())
    .filter(Boolean);
  const out = [];
  for (const c of clauses) {
    const s = c.replace(/^(and |then |also |so |i |i've |i have |i just |just |we )+/i, '').trim();
    const rate = s.match(/(\d+(?:\.\d)?)\s*(?:\/|out of)\s*10/i) || s.match(/\b(?:rated it|gave it|i'?d give it)\s+(?:a\s+)?(\d+(?:\.\d)?)/i);
    const rating = rate ? Math.min(10, Number(rate[1])) : null;
    let m;
    if ((m = s.match(/^(?:finished|completed|done with|wrapped up|watched)\s+(?:all of\s+)?season\s+(\w+)\s+of\s+(.+)/i))) out.push({ title: tidy(m[2]), action: 'season', season: num(m[1]), rating });
    else if ((m = s.match(/^(?:watched|saw|binged|caught up on|did)\s+(\w+)\s+(?:more\s+)?(?:episodes?|eps?)\s+of\s+(.+)/i))) out.push({ title: tidy(m[2]), action: 'episodes', episodes: num(m[1]) || 1, rating });
    else if ((m = s.match(/^(?:am|i'm|im)?\s*(?:on|up to|at)\s+episode\s+(\d+)\s+(?:of\s+season\s+(\d+)\s+)?of\s+(.+)/i))) out.push({ title: tidy(m[3]), action: 'watching', episode: Number(m[1]), season: m[2] ? Number(m[2]) : null, rating });
    else if ((m = s.match(/^(?:started|began|am watching|i'm watching|started watching|picked up)\s+(.+)/i))) out.push({ title: tidy(m[1]), action: 'watching', rating });
    else if ((m = s.match(/^(?:dropped|quit|gave up on|stopped watching|abandoned)\s+(.+)/i))) out.push({ title: tidy(m[1]), action: 'dropped', rating });
    else if ((m = s.match(/^(?:want to watch|wanna watch|need to watch|plan to watch|add|added|save|should watch)\s+(.+)/i))) out.push({ title: tidy(m[1]), action: 'plan', rating });
    else if ((m = s.match(/^(?:saw|seen|watched|finished|completed|rewatched|binged|read|played)\s+(.+)/i))) out.push({ title: tidy(m[1]), action: 'completed', rating });
    else if (rating && (m = s.match(/^(?:rated\s+)?(.+?)\s+(?:a\s+)?\d/i))) out.push({ title: tidy(m[1]), action: 'rate', rating });
  }
  return out.filter((u) => u.title && u.title.length > 1);
}

/** For each update: the title in your vault, or the likely catalogue matches. */
export async function resolveUpdates(updates) {
  const byKey = new Map();
  for (const e of getStoreEntries()) for (const k of titleKeys(e.title, e.original_title)) if (!byKey.has(k)) byKey.set(k, e);
  return Promise.all(
    updates.map(async (u) => {
      const entry = titleKeys(u.title).map((k) => byKey.get(k)).find(Boolean) || null;
      if (entry) return { ...u, entry, choices: [], pick: null };
      const type = u.kind === 'movie' ? 'movie' : u.kind === 'anime' ? 'anime' : 'all';
      const choices = await searchEverything(u.title, { type })
        .then((r) => r.items.filter((i) => ['movie', 'tv', 'anime'].includes(i.mediaType)).slice(0, 4))
        .catch(() => []);
      return { ...u, entry: null, choices, pick: choices[0] || null };
    })
  );
}

const STATUS_FOR = { completed: 'completed', watching: 'watching', episodes: 'watching', season: 'watching', plan: 'plan', dropped: 'dropped', rate: 'completed' };

/** In plain words, what saving this update will do. */
export function describeUpdate(u) {
  const name = u.entry?.title || u.pick?.title || u.title;
  const bits = {
    completed: 'mark as completed',
    watching: u.episode ? `on episode ${u.episode}${u.season ? ` of season ${u.season}` : ''}` : 'mark as watching',
    episodes: `+${u.episodes} episode${u.episodes === 1 ? '' : 's'}`,
    season: `finished season ${u.season}`,
    plan: 'add to Plan to watch',
    dropped: 'mark as dropped',
    rate: 'rate it',
  };
  return { name, what: [bits[u.action] || u.action, u.rating != null ? `${u.rating}/10` : null].filter(Boolean).join(' · '), isNew: !u.entry };
}

/** Save one update. */
export async function applyUpdate(u) {
  const status = STATUS_FOR[u.action] || 'completed';
  if (u.entry) {
    const e = u.entry;
    let patch = {};
    if (u.action === 'completed') patch = progressFor(e, { status: 'completed' });
    else if (u.action === 'season') patch = progressFor(e, { status: (e.season_episode_counts?.length || 0) > 0 && u.season >= e.season_episode_counts.length ? 'completed' : 'watching', seasons: u.season });
    else if (u.action === 'episodes') patch = progressFor(e, { status: 'watching', episodes: (e.episodes_watched || 0) + (u.episodes || 1) });
    else if (u.action === 'watching') patch = u.episode ? progressFor(e, { status: 'watching', ...(e.season_episode_counts?.length ? { season: u.season || e.current_season || 1, episode: u.episode } : { episodes: u.episode }) }) : { status: 'watching' };
    else if (u.action !== 'rate') patch = { status };
    if (u.rating != null) patch.rating = u.rating;
    return updateEntry(e.id, patch, { delay: 0 });
  }
  if (!u.pick) throw new Error(`Couldn't find “${u.title}”`);
  let item = u.pick;
  // Seasons and episode counts are needed to put progress in the right place
  if ((u.action === 'season' || u.action === 'episodes' || u.episode) && !item.seasons?.length) item = await getTitle(item.source, item.mediaType, item.sourceId).catch(() => item);
  const extra = u.action === 'season' ? { seasons: u.season } : u.action === 'episodes' ? { episodes: u.episodes } : u.action === 'watching' && u.episode ? (item.seasons?.length ? { season: u.season || 1, episode: u.episode } : { episodes: u.episode }) : {};
  return addTitle(item, status === 'watching' && u.action === 'season' && item.seasons?.length && u.season >= item.seasons.length ? 'completed' : status, { ...extra, ...(u.rating != null ? { fields: { rating: u.rating } } : {}) });
}

/* ---------------- 2. A link (or a shared page) → a title ---------------- */

/** Strip what sites add to page titles: "Watch Squid Game | Netflix Official Site" → "Squid Game". */
export function cleanShared(text) {
  return String(text || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s*[|–—-]\s*(Netflix|Prime Video|Amazon|Disney\+?|Hotstar|YouTube|IMDb|Letterboxd|Crunchyroll|Apple TV\+?|Max|Hulu|JioCinema|ZEE5|SonyLIV|MyAnimeList|AniList|Rotten Tomatoes|TMDB|The Movie Database).*$/i, '')
    .replace(/^(Watch|Stream)\s+/i, '')
    .replace(/\b(Official\s+)?(Final\s+)?(Teaser\s+)?Trailer(\s*\d+)?\b.*$/i, '')
    .replace(/\s*\((TV Series|TV Mini Series|\d{4}(–\d{0,4})?)\)?.*$/i, '')
    .replace(/\s*[|:-]\s*$/, '')
    .trim();
}

/** { item } when the link names one title for sure, otherwise { query } to search for. */
export async function resolveLink(url, sharedTitle = '') {
  const u = String(url || '').trim();
  let m;
  if ((m = u.match(/themoviedb\.org\/(movie|tv)\/(\d+)/))) return { item: await getTitle('tmdb', m[1], m[2]) };
  if ((m = u.match(/imdb\.com\/(?:[a-z-]+\/)?title\/(tt\d+)/i))) {
    const d = await tmdb(`find/${m[1]}`, { external_source: 'imdb_id' });
    const r = d.movie_results?.[0] || d.tv_results?.[0];
    if (r) return { item: normalizeTmdb(r, d.movie_results?.[0] ? 'movie' : 'tv') };
  }
  if ((m = u.match(/anilist\.co\/anime\/(\d+)/))) return { item: await getTitle('anilist', 'anime', m[1]) };
  if ((m = u.match(/myanimelist\.net\/anime\/(\d+)/))) {
    const d = await anilist(`query ($id: Int) { Media(idMal: $id, type: ANIME) { ${ANI_FIELDS} } }`, { id: Number(m[1]) });
    if (d.Media) return { item: normalizeAni(d.Media) };
  }
  if ((m = u.match(/letterboxd\.com\/film\/([a-z0-9-]+)/i))) return { query: m[1].replace(/-\d{4}$/, '').replace(/-/g, ' ') };
  const q = cleanShared(sharedTitle);
  if (q) return { query: q };
  // Some links carry the name in the path (e.g. /watch/the-bear)
  const slug = u.match(/\/([a-z0-9]+(?:-[a-z0-9]+){1,8})\/?(?:\?|$)/i);
  return { query: slug ? slug[1].replace(/-/g, ' ') : '' };
}

/* ---------------- 3. A screenshot of an anime → trace.moe ---------------- */

/** Shrink a picture before sending it anywhere (faster, and well under upload limits). */
export async function shrinkImage(file, max = 1024) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.85);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    return { dataUrl, blob };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Which anime (and which episode, at what minute) a screenshot is from. Free, from trace.moe. */
export async function traceAnime(blob) {
  const res = await fetch('https://api.trace.moe/search?cutBorders', { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'image/jpeg' } });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || d.error) throw new Error(d.error || (res.status === 402 || res.status === 429 ? 'The free screenshot search is busy. Try again in a minute.' : 'Screenshot search failed.'));
  const hits = (d.result || []).filter((r) => r.similarity >= 0.8);
  const ids = [...new Set(hits.map((r) => (typeof r.anilist === 'object' ? r.anilist.id : r.anilist)))].slice(0, 4);
  if (!ids.length) return [];
  const a = await anilist(`query ($ids: [Int]) { Page(perPage: 4) { media(id_in: $ids, type: ANIME) { ${ANI_FIELDS} } } }`, { ids });
  const items = new Map((a.Page?.media || []).map((m) => [m.id, normalizeAni(m)]));
  return ids
    .map((id) => {
      const h = hits.find((r) => (typeof r.anilist === 'object' ? r.anilist.id : r.anilist) === id);
      const at = Math.floor(h.from || 0);
      return items.get(id) && { item: items.get(id), episode: h.episode || null, at: `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`, similarity: h.similarity };
    })
    .filter(Boolean);
}
