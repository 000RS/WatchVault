'use client';
import { collapseAnime, identityKey, groupVaultEntries } from './animeIdentity.mjs';

// Story elements ("tropes") for any film, series or anime, from free sources:
// TMDB keywords for films and series, AniList tags (with a 0-100 strength) for anime.
// Everything is cached on the device, so each title is looked up once a month at most.

import { anilist, normalizeAni, normalizeTmdb, tmdb, ANI_FIELDS } from './catalog';
import { isScreen } from './categories';

/** The vocabulary: what people actually say they like in a story. `m` = words matched in raw tags. */
export const TROPES = [
  { id: 'action', label: 'Action and fights', m: ['action'], ani: [] },
  { id: 'romance', label: 'Romance', m: ['romance', 'love story', 'love'], ani: [] },
  { id: 'comedy', label: 'Comedy', m: ['comedy', 'sitcom'], ani: [] },
  { id: 'thriller', label: 'Suspense and thrills', m: ['thriller', 'suspense'], ani: [] },
  { id: 'horror', label: 'Horror', m: ['horror'], ani: [] },
  { id: 'revenge', label: 'Revenge', m: ['revenge', 'vengeance', 'avenger'], ani: ['Revenge'] },
  { id: 'underdog', label: 'Underdog rises', m: ['underdog', 'weak to strong', 'zero to hero', 'rags to riches'], ani: [] },
  { id: 'slowburn', label: 'Slow-burn romance', m: ['slow burn', 'slow-burn'], ani: [] },
  { id: 'enemies', label: 'Enemies to lovers', m: ['enemies to lovers', 'hate love'], ani: [] },
  { id: 'lovetriangle', label: 'Love triangle', m: ['love triangle'], ani: ['Love Triangle'] },
  { id: 'arranged', label: 'Arranged or fake marriage', m: ['arranged marriage', 'contract marriage', 'fake relationship', 'marriage of convenience'], ani: [] },
  { id: 'forbidden', label: 'Forbidden love', m: ['forbidden love', 'star-crossed', 'secret love'], ani: [] },
  { id: 'romcom', label: 'Romantic comedy', m: ['romantic comedy', 'rom-com'], ani: [] },
  { id: 'twist', label: 'Plot twists', m: ['plot twist', 'twist ending', 'unreliable narrator'], ani: [] },
  { id: 'mystery', label: 'Mystery and detectives', m: ['detective', 'investigation', 'whodunit', 'murder mystery', 'police'], ani: ['Detective'] },
  { id: 'serialkiller', label: 'Serial killers', m: ['serial killer'], ani: [] },
  { id: 'heist', label: 'Heists and cons', m: ['heist', 'con artist', 'robbery', 'bank robbery', 'swindle'], ani: ['Heist'] },
  { id: 'crime', label: 'Gangsters and the mob', m: ['gangster', 'mafia', 'organized crime', 'yakuza', 'drug cartel', 'drug lord'], ani: ['Mafia', 'Yakuza'] },
  { id: 'politics', label: 'Political intrigue', m: ['politics', 'political', 'conspiracy', 'corruption', 'power struggle', 'royal court'], ani: ['Politics'] },
  { id: 'war', label: 'War and soldiers', m: ['war', 'military', 'soldier', 'battle'], ani: ['War', 'Military'] },
  { id: 'historical', label: 'History and period', m: ['historical', 'period drama', 'ottoman', 'joseon', 'mughal', '19th century', 'medieval', 'ancient'], ani: ['Historical'] },
  { id: 'samurai', label: 'Samurai and martial arts', m: ['samurai', 'martial arts', 'kung fu', 'swordsman', 'wuxia'], ani: ['Samurai', 'Martial Arts'] },
  { id: 'antihero', label: 'Anti-heroes', m: ['anti hero', 'antihero', 'anti-hero', 'villain protagonist'], ani: ['Anti-Hero'] },
  { id: 'femalelead', label: 'Strong female lead', m: ['female protagonist', 'strong female', 'woman director', 'female lead'], ani: ['Female Protagonist'] },
  { id: 'foundfamily', label: 'Found family', m: ['found family', 'unlikely friendship', 'misfit'], ani: ['Found Family'] },
  { id: 'friendship', label: 'Friendship', m: ['friendship', 'best friend', 'buddy'], ani: [] },
  { id: 'family', label: 'Family drama', m: ['family drama', 'family relationships', 'father son relationship', 'mother daughter relationship', 'siblings', 'family life'], ani: ['Family Life'] },
  { id: 'comingofage', label: 'Coming of age', m: ['coming of age', 'teenager', 'high school', 'school life'], ani: ['Coming of Age', 'School'] },
  { id: 'workplace', label: 'Work and office life', m: ['workplace', 'office', 'job', 'workplace comedy', 'startup'], ani: ['Workplace'] },
  { id: 'medical', label: 'Doctors and hospitals', m: ['doctor', 'hospital', 'medical', 'surgeon'], ani: [] },
  { id: 'legal', label: 'Lawyers and courtrooms', m: ['lawyer', 'courtroom', 'legal drama', 'trial', 'prosecutor'], ani: [] },
  { id: 'sports', label: 'Sports', m: ['sports', 'football', 'soccer', 'basketball', 'cricket', 'boxing', 'volleyball', 'baseball'], ani: [] },
  { id: 'survival', label: 'Survival', m: ['survival', 'death game', 'battle royale', 'stranded'], ani: ['Survival', 'Death Game'] },
  { id: 'dystopia', label: 'Dystopia and the end of the world', m: ['dystopia', 'dystopian', 'post-apocalyptic', 'apocalypse', 'zombie apocalypse'], ani: ['Dystopian', 'Post-Apocalyptic'] },
  { id: 'timetravel', label: 'Time travel and loops', m: ['time travel', 'time loop', 'time manipulation', 'parallel world', 'alternate timeline'], ani: ['Time Loop', 'Time Manipulation'] },
  { id: 'isekai', label: 'Another world and rebirth', m: ['isekai', 'reincarnation', 'transported to another world', 'second chance'], ani: ['Isekai', 'Reincarnation'] },
  { id: 'powers', label: 'Powers and power-ups', m: ['superpower', 'super power', 'superhero', 'overpowered', 'power fantasy', 'level up'], ani: ['Super Power'] },
  { id: 'magic', label: 'Magic and fantasy worlds', m: ['magic', 'wizard', 'witch', 'sword and sorcery', 'dragon', 'mythology'], ani: ['Magic'] },
  { id: 'scifi', label: 'Space and future tech', m: ['space', 'artificial intelligence', 'robot', 'cyberpunk', 'alien', 'mecha', 'spaceship'], ani: ['Space', 'Cyberpunk', 'Artificial Intelligence', 'Mecha'] },
  { id: 'supernatural', label: 'Ghosts and the supernatural', m: ['ghost', 'supernatural', 'demon', 'spirit', 'vampire', 'curse', 'possession'], ani: ['Vampire', 'Ghost'] },
  { id: 'psych', label: 'Mind games', m: ['psychological', 'mind game', 'manipulation', 'mind control', 'gaslighting'], ani: [] },
  { id: 'spy', label: 'Spies and double lives', m: ['spy', 'espionage', 'secret identity', 'double life', 'undercover', 'secret agent'], ani: [] },
  { id: 'gambling', label: 'Gambling and high stakes', m: ['gambling', 'casino', 'poker'], ani: ['Gambling'] },
  { id: 'tragedy', label: 'Tragedy and tearjerkers', m: ['tragedy', 'tragic', 'tearjerker', 'grief', 'terminal illness', 'death of loved one'], ani: ['Tragedy'] },
  { id: 'cozy', label: 'Cosy and feel-good', m: ['feel-good', 'feel good', 'heartwarming', 'wholesome', 'iyashikei', 'slice of life'], ani: ['Iyashikei'] },
  { id: 'darkcomedy', label: 'Dark comedy and satire', m: ['dark comedy', 'black comedy', 'satire', 'parody'], ani: ['Satire', 'Parody'] },
  { id: 'smalltown', label: 'Small towns and villages', m: ['small town', 'village', 'rural', 'countryside'], ani: [] },
  { id: 'truestory', label: 'True stories', m: ['based on true story', 'biography', 'biographical', 'true crime', 'based on real events'], ani: [] },
  { id: 'music', label: 'Music and performers', m: ['musician', 'band', 'singer', 'idol', 'music'], ani: ['Idol'] },
  { id: 'food', label: 'Food and cooking', m: ['cooking', 'chef', 'food', 'restaurant'], ani: ['Food'] },
  { id: 'ensemble', label: 'Big ensemble casts', m: ['ensemble cast', 'multiple storylines'], ani: ['Ensemble Cast'] },
];
export const TROPE = Object.fromEntries(TROPES.map((t) => [t.id, t]));

/** Raw tag names → { tropeId: strength 0..1 }. */
export function toTropes(raw) {
  const out = {};
  for (const { name, rank } of raw) {
    const n = String(name).toLowerCase();
    for (const t of TROPES) {
      if (t.m.some((w) => n === w || n.includes(w))) out[t.id] = Math.max(out[t.id] || 0, rank == null ? 0.7 : rank / 100);
    }
  }
  return out;
}

/* ---------------- Cache ---------------- */

const KEY = 'wv:tags';
const MONTH = 30 * 864e5;
let mem = null;
const load = () => {
  if (mem) return mem;
  try {
    mem = JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    mem = {};
  }
  return mem;
};
let saveTimer = null;
const save = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      // Keep the newest 2,500 titles
      const entries = Object.entries(mem).sort((a, b) => b[1].at - a[1].at).slice(0, 2500);
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      /* full or blocked */
    }
  }, 400);
};

const keyOf = (x) => `${x.source}:${x.mediaType || x.media_type}:${x.sourceId || x.source_id}`;

/** { tropes: {id: strength}, raw: [names], kw: [{id,name}] } for one title. */
export async function tagsFor(x) {
  const c = load();
  const k = keyOf(x);
  if (c[k] && Date.now() - c[k].at < MONTH) return c[k];
  const source = x.source;
  const media = x.mediaType || x.media_type;
  const id = x.sourceId || x.source_id;
  let raw = [];
  let kw = [];
  try {
    if (source === 'tmdb' && (media === 'movie' || media === 'tv')) {
      const d = await tmdb(`${media}/${id}/keywords`);
      kw = (d.keywords || d.results || []).map((k) => ({ id: k.id, name: k.name }));
      raw = kw.map((k) => ({ name: k.name }));
    } else if (source === 'anilist') {
      const d = await anilist(`query ($id: Int) { Media(id: $id) { tags { name rank isMediaSpoiler } genres } }`, { id: Number(id) });
      raw = (d.Media?.tags || []).filter((t) => !t.isMediaSpoiler).map((t) => ({ name: t.name, rank: t.rank }));
      raw.push(...(d.Media?.genres || []).map((g) => ({ name: g, rank: 60 })));
    }
  } catch {
    return { tropes: {}, raw: [], kw: [] };
  }
  const v = { at: Date.now(), tropes: toTropes(raw), raw: raw.slice(0, 20).map((r) => r.name), kw: kw.slice(0, 30) };
  c[k] = v;
  save();
  return v;
}

/**
 * Story elements a title already carries without asking anyone: its genres (stored with every title you save).
 * Weaker than real tags (0.5), but instant, so a fingerprint shows straight away.
 */
export function genreTropes(e) {
  return toTropes((e.genres || []).map((g) => ({ name: g, rank: 50 })));
}

/** Tags for many titles, six at a time. `onEach(key, tags)` as each one arrives. */
export async function tagsForMany(list, onProgress = () => {}, onEach = () => {}) {
  const out = new Map();
  let i = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(6, list.length) }, async () => {
      while (i < list.length) {
        const x = list[i++];
        const v = await tagsFor(x);
        out.set(keyOf(x), v);
        onEach(keyOf(x), v);
        onProgress(++done, list.length);
      }
    })
  );
  return out;
}
export const cachedTags = (x) => load()[keyOf(x)] || null;

/* ---------------- Taste Engine 2.0 ---------------- */

/** How much you liked a title, from what you did with it. */
export function signal(e) {
  if (e.status === 'dropped') return -1.5;
  if (e.status === 'plan' || e.status === 'clips') return 0;
  let s = e.rating != null ? (e.rating >= 8 ? 2 : e.rating >= 6 ? 0.6 : -1.5) : e.status === 'completed' ? 1 : 0.4;
  if (e.favourite) s += 1;
  if ((e.rewatch_count || 0) > 0) s += 0.5;
  return s;
}

/** The titles worth learning from: rated, finished, dropped or favourite, newest first. */
export const learnable = (entries) => entries.filter((e) => isScreen(e) && (e.source === 'tmdb' || e.source === 'anilist') && signal(e) !== 0).sort((a, b) => Math.abs(signal(b)) - Math.abs(signal(a)) || String(b.updated_at).localeCompare(String(a.updated_at)));

/**
 * Your story taste: [{ id, label, score, n, titles }] loved first, and the ones that put you off.
 * score is centred on zero; n = how many of your titles carry it.
 */
export function storyTaste(entries, tagMap) {
  const acc = {};
  for (const e of entries) {
    const t = tagMap.get(keyOf(e));
    if (!t) continue;
    const s = signal(e);
    for (const [id, strength] of Object.entries(t.tropes)) {
      const a = (acc[id] ||= { id, label: TROPE[id].label, sum: 0, n: 0, titles: [], kw: new Map() });
      a.sum += s * strength;
      a.n += 1;
      if (s > 0) a.titles.push(e.title);
      for (const k of t.kw || []) if (TROPE[id].m.some((w) => k.name.toLowerCase().includes(w))) a.kw.set(k.id, k.name);
    }
  }
  const all = Object.values(acc)
    .filter((a) => a.n >= 2)
    .map((a) => ({ ...a, score: a.sum / Math.sqrt(a.n), titles: [...new Set(a.titles)].slice(0, 4), kw: [...a.kw.keys()] }));
  return {
    loved: all.filter((a) => a.score > 0.6).sort((a, b) => b.score - a.score),
    avoid: all.filter((a) => a.score < -0.3).sort((a, b) => a.score - b.score),
  };
}

/* ---------------- Finding titles by trope ---------------- */

const KW = 'wv:kwids';
/** TMDB keyword ids for a trope (looked up once, then cached). */
export async function keywordIds(tropeId) {
  let c = {};
  try {
    c = JSON.parse(localStorage.getItem(KW) || '{}');
  } catch {
    /* fresh */
  }
  if (c[tropeId]) return c[tropeId];
  const t = TROPE[tropeId];
  const ids = new Set();
  for (const term of t.m.slice(0, 3)) {
    const d = await tmdb('search/keyword', { query: term }).catch(() => ({ results: [] }));
    const exact = (d.results || []).filter((r) => r.name.toLowerCase() === term);
    for (const r of (exact.length ? exact : (d.results || []).slice(0, 1))) ids.add(r.id);
  }
  c[tropeId] = [...ids];
  try {
    localStorage.setItem(KW, JSON.stringify(c));
  } catch {
    /* ignore */
  }
  return c[tropeId];
}

/**
 * Titles with these story elements. opts: { must: [tropeIds], never: [tropeIds], media: 'tv'|'movie'|'anime',
 * language, ended, maxEpisodes, maxRuntime, minRating, fromYear, gems, page }.
 */
export async function findByTropes(opts) {
  const { must = [], never = [], media = 'tv', page = 1 } = opts;
  if (media === 'anime') {
    const tagIn = must.flatMap((id) => TROPE[id]?.ani || []);
    const tagNot = never.flatMap((id) => TROPE[id]?.ani || []);
    const vars = { p: page, tin: tagIn.length ? tagIn : undefined, tnot: tagNot.length ? tagNot : undefined, st: opts.ended ? 'FINISHED' : undefined, eps: opts.maxEpisodes ? Number(opts.maxEpisodes) + 1 : undefined, sc: opts.minRating ? Math.round(Number(opts.minRating) * 10) : undefined, y: opts.fromYear ? Number(`${opts.fromYear}0000`) : undefined, pop: opts.gems ? 60000 : undefined };
    const q = `query ($p: Int, $tin: [String], $tnot: [String], $st: MediaStatus, $eps: Int, $sc: Int, $y: FuzzyDateInt, $pop: Int) { Page(page: $p, perPage: 40) { media(type: ANIME, isAdult: false, tag_in: $tin, tag_not_in: $tnot, status: $st, episodes_lesser: $eps, averageScore_greater: $sc, startDate_greater: $y, popularity_lesser: $pop, sort: [SCORE_DESC, POPULARITY_DESC], format_in: [TV, ONA, MOVIE, TV_SHORT]) { ${ANI_FIELDS} tags { name rank isMediaSpoiler } } } }`;
    const d = await anilist(q, vars);
    return (d.Page?.media || []).map((m) => ({ ...normalizeAni(m), tropes: toTropes((m.tags || []).filter((t) => !t.isMediaSpoiler).map((t) => ({ name: t.name, rank: t.rank }))) })).filter((i) => i.poster);
  }
  const mustIds = (await Promise.all(must.map(keywordIds))).map((ids) => ids.join('|')).filter(Boolean);
  const neverIds = (await Promise.all(never.map(keywordIds))).flat();
  const date = media === 'movie' ? 'primary_release_date.gte' : 'first_air_date.gte';
  const params = {
    // Any of the must-haves (results are ranked by how many they match below)
    with_keywords: mustIds.join('|'),
    without_keywords: neverIds.join(','),
    sort_by: opts.gems ? 'vote_average.desc' : 'vote_count.desc',
    'vote_count.gte': opts.gems ? '40' : '80',
    ...(opts.gems ? { 'vote_count.lte': '1500' } : {}),
    ...(opts.minRating ? { 'vote_average.gte': String(opts.minRating) } : {}),
    ...(opts.language ? { with_original_language: opts.language } : {}),
    ...(opts.country ? { with_origin_country: opts.country } : {}),
    ...(opts.fromYear ? { [date]: `${opts.fromYear}-01-01` } : {}),
    ...(media === 'tv' && opts.ended ? { with_status: '3|4' } : {}),
    ...(media === 'movie' && opts.maxRuntime ? { 'with_runtime.lte': String(opts.maxRuntime) } : {}),
    ...(media === 'tv' ? { without_genres: '10767,10763,10764' } : {}),
    page: String(page),
  };
  const d = await tmdb(`discover/${media}`, params);
  return (d.results || []).map((r) => normalizeTmdb(r, media)).filter((i) => i.poster);
}

/* ---------------- Fingerprints ---------------- */

/** Ready-made fingerprints to explore. w = how much each story element matters (0..1). */
export const PRESETS = [
  { id: 'dark', name: 'Dark and twisty', blurb: 'Twists, mind games and a mystery to crack', w: { twist: 0.9, psych: 0.8, mystery: 0.7, serialkiller: 0.4 }, never: ['cozy'] },
  { id: 'revenge', name: 'Revenge saga', blurb: 'Wronged, patient, unstoppable', w: { revenge: 1, antihero: 0.7, politics: 0.5, crime: 0.4 }, never: [] },
  { id: 'slowburn', name: 'Slow-burn love', blurb: 'The longing is the point', w: { slowburn: 1, forbidden: 0.6, lovetriangle: 0.4, romcom: 0.3 }, never: [] },
  { id: 'underdog', name: 'Underdog rising', blurb: 'From nobody to the top', w: { underdog: 1, sports: 0.6, friendship: 0.5, powers: 0.4 }, never: [] },
  { id: 'cozy', name: 'Cosy comfort', blurb: 'Warm, gentle, nothing terrible happens', w: { cozy: 1, friendship: 0.6, food: 0.4, family: 0.4 }, never: ['tragedy', 'serialkiller'] },
  { id: 'epic', name: 'Epic worlds', blurb: 'Kingdoms, magic and war', w: { magic: 0.9, war: 0.6, politics: 0.5, historical: 0.4 }, never: [] },
  { id: 'mind', name: 'Mind-benders', blurb: 'Time, tech and reality that slips', w: { timetravel: 0.9, scifi: 0.7, twist: 0.6, psych: 0.5 }, never: [] },
  { id: 'cases', name: 'Cases and courtrooms', blurb: 'Lawyers, doctors and detectives at work', w: { legal: 0.9, mystery: 0.6, workplace: 0.4, medical: 0.3 }, never: [] },
  { id: 'mob', name: 'Gangsters and heists', blurb: 'Crews, cons and the people who run the city', w: { crime: 0.9, heist: 0.8, antihero: 0.5, spy: 0.4 }, never: [] },
  { id: 'tears', name: 'Tearjerkers', blurb: 'Bring tissues', w: { tragedy: 1, family: 0.6, comingofage: 0.4 }, never: [] },
  { id: 'family', name: 'Family ties', blurb: 'Sagas of parents, siblings and in-laws', w: { family: 1, arranged: 0.5, smalltown: 0.4, forbidden: 0.3 }, never: [] },
  { id: 'survive', name: 'Survive this', blurb: 'Games, wastelands and last stands', w: { survival: 1, dystopia: 0.8, ensemble: 0.4 }, never: ['cozy'] },
];

/** Your fingerprint, from your story taste: the elements you love, scaled 0..1, and the two you avoid most. */
export function fingerprintFromTaste(taste) {
  if (!taste?.loved?.length) return null;
  const top = taste.loved.slice(0, 8);
  const max = top[0].score;
  return { id: 'mine', name: 'Your fingerprint', w: Object.fromEntries(top.map((t) => [t.id, Math.max(0.15, t.score / max)])), never: taste.avoid.slice(0, 2).map((t) => t.id) };
}

/** How well a title's story elements fit a fingerprint, 0..1. */
export function fitScore(fp, tropes = {}) {
  const ws = Object.entries(fp.w || {});
  const total = ws.reduce((a, [, w]) => a + w, 0) || 1;
  if ((fp.never || []).some((id) => (tropes[id] || 0) >= 0.5)) return 0;
  return ws.reduce((a, [id, w]) => a + w * (tropes[id] || 0), 0) / total;
}

/**
 * Titles that match a fingerprint, best fit first: { item, fit, hits }.
 * opts: media ('tv'|'movie'|'anime'), skip(item) → true to leave out (e.g. already in your vault), plus findByTropes filters.
 */
export async function matchFingerprint(fp, { media = 'tv', skip = () => false, page = 1, ...filters } = {}) {
  // The three strongest elements find candidates; page 1 also tries the top one alone, so there's always plenty
  const ranked = Object.entries(fp.w || {}).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const must = ranked.slice(0, 3);
  if (!must.length) return [];
  const asks = [
    { must, page: page * 2 - 1 },
    { must, page: page * 2 },
    { must: [ranked[(page - 1) % ranked.length]], page },
  ];
  const pages = await Promise.all(asks.map((a) => findByTropes({ ...filters, must: a.must, never: fp.never || [], media, page: a.page }).catch(() => [])));
  const seen = new Set();
  const items = collapseAnime(pages.flat()).filter((i) => {
    const k = identityKey(i);
    if (seen.has(k) || skip(i)) return false;
    seen.add(k);
    return true;
  });
  const tags = media === 'anime' ? null : await tagsForMany(items.slice(0, 60));
  return items
    .slice(0, 60)
    .map((i) => {
      const tropes = i.tropes || tags?.get(`${i.source}:${i.mediaType}:${i.sourceId}`)?.tropes || {};
      return { item: i, fit: fitScore(fp, tropes), hits: Object.keys(fp.w).filter((id) => tropes[id]) };
    })
    .filter((r) => r.fit > 0)
    .sort((a, b) => b.fit - a.fit || (b.item.rating || 0) - (a.item.rating || 0));
}

/* ---------------- Your fingerprint, from everything you've watched ---------------- */

export const entryKey = keyOf;

/** Every film, series and anime you've watched (finished, watching or dropped), newest first. */
export function watchedPool(entries, cap = 600) {
  return groupVaultEntries((entries || []).filter((e) => isScreen(e) && ['completed', 'watching', 'dropped'].includes(e.status))).map(g=>g.members.find(e=>e.favourite)||g.members.find(e=>e.status==='completed')||g.entry)
    .sort((a, b) => String(b.watched_to || b.updated_at || '').localeCompare(String(a.watched_to || a.updated_at || '')))
    .slice(0, cap);
}

/** How much a watched title says about you: finishing counts most, favourites and high ratings more, drops count against. */
function weightOf(e) {
  let w = e.status === 'completed' ? 1 : e.status === 'watching' ? 0.7 : -0.6;
  if (e.favourite) w += 0.5;
  if ((e.rewatch_count || 0) > 0) w += 0.4;
  if (e.rating != null) w += e.rating >= 8 ? 0.5 : e.rating <= 5 ? -0.9 : 0;
  return w;
}

/**
 * Your fingerprint from what you've watched. Uses each title's story tags when they've been read, and its genres
 * until then, so it appears at once and sharpens as tags arrive.
 * → { fp, loved: [{ id, label, n, share, titles }], avoid: [...], counted }
 */
export function fingerprintFromWatched(pool, tagMap = new Map()) {
  const acc = {};
  let counted = 0;
  for (const e of pool) {
    const tags = tagMap.get(keyOf(e));
    const tropes = { ...genreTropes(e), ...(tags?.tropes || {}) };
    if (!Object.keys(tropes).length) continue;
    counted += 1;
    const w = weightOf(e);
    for (const [id, strength] of Object.entries(tropes)) {
      const a = (acc[id] ||= { id, label: TROPE[id].label, pos: 0, neg: 0, n: 0, titles: [] });
      if (w > 0) {
        a.pos += w * strength;
        a.n += 1;
        if (a.titles.length < 4 && !a.titles.includes(e.title)) a.titles.push(e.title);
      } else a.neg += -w * strength;
    }
  }
  const min = counted >= 15 ? 2 : 1;
  const all = Object.values(acc).map((a) => ({ ...a, share: counted ? a.n / counted : 0 }));
  const loved = all.filter((a) => a.n >= min && a.pos > 0).sort((a, b) => b.pos - a.pos);
  // Put off by: elements that show up in your drops and low ratings far more than in what you finish
  const lovedTop = new Set(loved.slice(0, 10).map((a) => a.id));
  const avoid = all.filter((a) => !lovedTop.has(a.id) && a.neg > 0.8 && a.neg > a.pos).sort((a, b) => b.neg - a.neg);
  if (!loved.length) return { fp: null, loved, avoid, counted };
  const top = loved.slice(0, 10);
  const max = top[0].pos;
  return {
    fp: { id: 'mine', name: 'Your fingerprint', w: Object.fromEntries(top.map((t) => [t.id, Math.max(0.12, t.pos / max)])), never: avoid.slice(0, 2).map((t) => t.id) },
    loved,
    avoid,
    counted,
  };
}
