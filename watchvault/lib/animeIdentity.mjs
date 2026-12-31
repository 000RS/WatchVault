// Shared catalogue identity. Conservative, Unicode-aware and independent of React/Supabase.
export const identityKey = t => `${t?.source}:${t?.mediaType ?? t?.media_type}:${t?.sourceId ?? t?.source_id}`;
export const normalizeName = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const seasonSuffix = /[\s:：–—-]+(?:season\s*\d{1,2}|\d{1,2}(?:st|nd|rd|th)\s+season|s\d{1,2}|(?:the\s+)?final\s+season)(?:[\s:：–—-]+(?:part|cour)\s*\d{1,2})?\s*$/i;
export function seasonBase(n) { return String(n || '').replace(seasonSuffix, '').trim(); }
export function animeKind(t) {
  if (!(t?.category === 'anime' || t?.mediaType === 'anime' || t?.media_type === 'anime')) return null;
  const format = String(t.format || t.meta?.animeFormat || '').toLowerCase();
  if (t.isMovie || (t.mediaType ?? t.media_type) === 'movie' || format === 'movie') return 'film';
  if (format && !['tv','tv short'].includes(format)) return 'other';
  // Legacy one-episode AniList rows may be specials or films: don't infer that they are TV.
  if (!format && t.source === 'anilist' && (t.totalEpisodes ?? t.total_episodes) === 1) return 'other';
  return 'series';
}
function names(t) {
  return [...new Set([t?.title, t?.originalTitle, t?.original_title, ...(t?.names || []), ...(t?.altTitles || []), ...(t?.animeAliases || []), ...(t?.meta?.animeAliases || [])].filter(Boolean))];
}
function keys(t) { return new Set(names(t).map(normalizeName).filter(n => n.length >= 2)); }
function bases(t) { return new Set(names(t).map(seasonBase).map(normalizeName).filter(n => n.length >= 2)); }
const overlaps = (a,b) => [...a].some(x => b.has(x));
export const seasonNames = t => names(t).map(n => seasonBase(n)).filter((n,i) => n && n !== names(t)[i]);
const yearOf = t => Number(t?.year) || 0;
export function sameAnime(a,b) {
  if (!a || !b) return false;
  if (identityKey(a) === identityKey(b)) return true;
  const kind = animeKind(a);
  if (!kind || kind !== animeKind(b) || kind === 'other') return false;
  // Never conflate separate IDs from the full-series provider.
  if (a.source === 'tmdb' && b.source === 'tmdb') return false;
  const x=yearOf(a), y=yearOf(b);
  if (overlaps(keys(a), keys(b)) && (!x || !y || Math.abs(x-y)<=1)) return true;
  if (kind !== 'series' || !(seasonNames(a).length || seasonNames(b).length) || !overlaps(bases(a), bases(b))) return false;
  if (!x || !y) return false;
  // A numbered season cannot have aired before its unnumbered parent.
  if (a.source === 'tmdb' && !seasonNames(a).length) return x <= y+1 && y-x <= 25;
  if (b.source === 'tmdb' && !seasonNames(b).length) return y <= x+1 && x-y <= 25;
  if (!seasonNames(a).length) return x <= y+1 && y-x <= 25;
  if (!seasonNames(b).length) return y <= x+1 && x-y <= 25;
  return Math.abs(x-y) <= 15;
}
function priority(t) { return (t.source === 'tmdb' ? 100 : 0) + (!seasonNames(t).length ? 10 : 0) + (t.totalSeasons || t.total_seasons || 0); }
export function makeSavedIndex(entries=[]) {
  const exact=new Map(), aliases=new Map();
  for (const e of entries || []) {
    exact.set(identityKey(e),e);
    if (animeKind(e)) for(const k of bases(e)) {
      if(!aliases.has(k)) aliases.set(k,[]);
      aliases.get(k).push(e);
    }
  }
  return { exact, lookup(t) {
    if (!t) return undefined;
    const hit=exact.get(identityKey(t));
    if(hit) return hit;
    if(!animeKind(t)) return;
    const matches=[...new Set([...bases(t)].flatMap(k=>aliases.get(k)||[]))].filter(e=>sameAnime(t,e));
    const parents=matches.filter(e=>e.source==='tmdb');
    if(parents.length>1) return; // ambiguous remake, don't guess
    return parents[0] || matches.sort((a,b)=>priority(b)-priority(a)||yearOf(a)-yearOf(b))[0];
  }};
}
// Build groups by indexed aliases rather than comparing every entry in a large vault.
function indexedGroups(items) {
  const groups=[], exact=new Map(), byBase=new Map(), order=new Map(items.map((item,i)=>[item,i]));
  const sorted=[...items].sort((a,b)=>priority(b)-priority(a)||yearOf(a)-yearOf(b));
  for(const item of sorted) {
    const id=identityKey(item), prior=exact.get(id);
    if(prior){prior.push(item);continue;}
    const bs=animeKind(item)?bases(item):new Set();
    const candidates=[...new Set([...bs].flatMap(k=>byBase.get(k)||[]))].filter(g=>sameAnime(g[0],item));
    const group=candidates.length===1?candidates[0]:[item];
    if(candidates.length===1)group.push(item);
    else {
      groups.push(group);
      for(const k of bs){
        if(!byBase.has(k))byBase.set(k,[]);
        byBase.get(k).push(group);
      }
    }
    exact.set(id,group);
  }
  return groups.map(g=>({entry:g[0],members:g,pos:Math.min(...g.map(i=>order.get(i)))})).sort((a,b)=>a.pos-b.pos);
}
export function collapseAnime(items=[]) {
  return indexedGroups(items).map(({entry,members})=>members.length===1?entry:({...entry,animeAliases:[...new Set(members.flatMap(names))]}));
}
export function groupVaultEntries(entries=[]) { return indexedGroups(entries); }
