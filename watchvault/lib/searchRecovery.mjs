// Candidate retrieval and ranking for imperfect title searches. Fuzzy scoring
// cannot recover a title if the provider never returned it: first retrieve
// plausible candidates from a small, bounded set of clean/partial queries.
import { norm, bestSimilarity, spellingVariants } from './match.js';

const STOP = new Set(['a','an','the','in','of','on','at','to','and','or','with','for','is','my']);
const normalized = s => String(s || '').normalize('NFKC').toLocaleLowerCase().trim();
export const titleNames = item => [item.title, item.originalTitle, item.original_title, item.name, ...(item.names || []), ...(item.altTitles || []), ...(item.animeAliases || []), ...(item.meta?.animeAliases || [])].filter(Boolean);
export function searchSimilarity(query, names) {
  const q = normalized(query);
  if (!q) return 0;
  const terms = names.filter(Boolean);
  if (terms.some(n => normalized(n) === q || (norm(q) && norm(q) === norm(n)))) return 1;
  const ascii = norm(q);
  let score = bestSimilarity(query, terms);
  // Native scripts and short prefixes should work too; do not discard their
  // characters just because the transliteration matcher is Latin-based.
  for (const name of terms) {
    const n = normalized(name);
    if (q.length >= 2 && (n.startsWith(q) || (ascii && norm(n).startsWith(ascii)))) {
      const length = Math.min(1, q.length / Math.max(q.length, n.length));
      score = Math.max(score, .83 + .13 * length);
    } else if (q.length >= 3 && n.includes(q)) score = Math.max(score, .79 + .12 * Math.min(1,q.length/n.length));
  }
  return Math.min(1, score);
}
export function recoveryQueries(query, limit=10) {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const words = raw.split(/\s+/).filter(Boolean);
  const out = new Map();
  const add = value => {
    const v=String(value || '').replace(/\s+/g,' ').trim();
    if(v.length >= 2 && normalized(v)!==normalized(raw) && !out.has(normalized(v))) out.set(normalized(v),v);
  };
  const useful = v => !STOP.has(normalized(v)) && v.length >= 3;
  // Long query: preserve a multiword phrase even if the first or a middle
  // word contains one missing, extra, or mistyped character.
  if (words.length >= 3) {
    for (const subset of [words.slice(1),words.slice(0,-1),words.slice(-2),words.slice(0,2)]) {
      if(subset.some(useful)) add(subset.join(' '));
    }
    // Remove a single suspicious/mistyped interior word, retaining context.
    for(let i=1;i<Math.min(words.length-1,5);i++) {
      const rest=words.filter((_,j)=>j!==i);
      if(rest.some(useful)) add(rest.join(' '));
    }
  }
  if (words.length >= 2) {
    for (const word of [...words].filter(useful).sort((a,b)=>b.length-a.length).slice(0,3)) add(word);
  } else if (/^[a-z]{3,}$/i.test(raw)) {
    // Common dropped last letters: "lif" -> "life"; a truncated prefix
    // retrieves common variants without hundreds of edit-distance requests.
    add(raw+'e');add(raw+'s');add(raw.slice(0,-1)); 
    if(raw.length>=5){add(raw.slice(0,Math.max(3,raw.length-2)));add(raw.slice(0,Math.ceil(raw.length*.65)))}
    // Adjacent transpositions, capped at three candidates.
    for(let i=0;i<Math.min(3,raw.length-1);i++) add(raw.slice(0,i)+raw[i+1]+raw[i]+raw.slice(i+2));
  }
  // Preserve the title matcher's transliteration behavior alongside general typos.
  const translit=spellingVariants(raw);
  // Leave room for regional spelling variants, even for long multiword titles.
  const core=[...out.values()].slice(0,Math.max(0,limit-2));
  return [...new Map([...core,...translit,...out.values()].map(v=>[normalized(v),v])).values()].slice(0,limit);
}
export function searchRank(query,item,{direct=false}={}) {
  const similarity=searchSimilarity(query,titleNames(item));
  // Exact matches outrank popularity and partial fallback queries.
  const popularity=Math.min(.07,Math.log10((Number(item.voteCount)||Number(item.popularity)||0)+1)/65);
  return {similarity,score:similarity+(similarity===1?.15:0)+popularity+(direct?.015:0)};
}
export function recoveryThreshold(query) {
  const n=norm(query).replace(/\s/g,'').length || normalized(query).length;
  return n<=3?.70:n<=5?.67:.60;
}
export function shouldRecover(query,candidates) {
  return !candidates.some(item=>searchSimilarity(query,titleNames(item))>=.89);
}
