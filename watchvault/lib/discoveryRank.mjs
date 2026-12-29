import { collapseAnime, makeSavedIndex, identityKey, groupVaultEntries } from './animeIdentity.mjs';
const normalizeGenre=g=>String(g).toLowerCase().replace(/sci-fi/g,'science fiction').split(/\s*&\s*|\s+and\s+/);
const features=t=>[...new Set([...(t.genres||[]).flatMap(normalizeGenre).map(x=>'genre:'+x), 'category:'+t.category, (t.language||t.original_language)?'language:'+(t.language||t.original_language):null].filter(Boolean))];
function signal(e) {
  if(e.status==='plan') return 0.12;
  if(e.status==='dropped') return -1.4;
  if(typeof e.rating==='number') return (e.rating-6)/2 + (e.favourite?1.6:0);
  if(e.status==='completed') return 0.85+(e.favourite?1.6:0);
  return e.status==='watching'?0.45:0;
}
export function discoveryProfile(entries=[],votes=[]) {
  const w=new Map(), n=new Map();
  function add(e,value) { for(const f of features(e)) { w.set(f,(w.get(f)||0)+value); n.set(f,(n.get(f)||0)+1); } }
  for(const group of groupVaultEntries(entries)) {const e=[...group.members].sort((a,b)=>Math.abs(signal(b))-Math.abs(signal(a)))[0];add(e,signal(e));}
  for(const v of votes) if(v.verdict==='skip'||v.verdict==='like') add(v,v.verdict==='skip'?-0.8:0.65);
  return new Map([...w].map(([f,v])=>[f,v/(n.get(f)+4)]));
}
export function rankDiscovery(items,{entries=[],votes=[],excludeSaved=true,limit=100}={}) {
  const saved=makeSavedIndex(entries), voted=makeSavedIndex(votes), profile=discoveryProfile(entries,votes);
  const pool=collapseAnime(items).filter(t=>(!excludeSaved||!saved.lookup(t))&&!voted.lookup(t));
  const rated=pool.map(t=>{
    const f=features(t); const pref=f.reduce((s,k)=>s+(profile.get(k)||0)*(k.startsWith('genre:')?1:0.55),0)/Math.max(1,Math.sqrt(f.length));
    const rating=Number(t.rating)||6.5, count=Number(t.voteCount)||0;
    const quality=(rating-6.5)*((count+10)/(count+120));
    return {t,s:pref*3+quality*.45+Math.log1p(Number(t.popularity)||0)*.025};
  }).sort((a,b)=>b.s-a.s||identityKey(a.t).localeCompare(identityKey(b.t)));
  const result=[], used=new Map();
  while(rated.length&&result.length<limit) {
    let best=0, score=-Infinity;
    for(let i=0;i<rated.length;i++) {
      const r=rated[i], g=(r.t.genres||[])[0]||r.t.category;
      const s=r.s-(used.get(g)||0)*.23;
      if(s>score){score=s;best=i;}
    }
    const {t}=rated.splice(best,1)[0], g=(t.genres||[])[0]||t.category;
    used.set(g,(used.get(g)||0)+1); result.push(t);
  }
  return result;
}
