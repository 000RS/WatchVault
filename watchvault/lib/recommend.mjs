// A deterministic, explainable, privacy-preserving content recommender.
// Signals are inferred locally from the user's own ratings, watch states and swipe feedback.
// Scores rank candidates against each other; they are NOT predicted ratings or probabilities.
const num=(n,def=0)=>n===null||n===undefined||n===''||!Number.isFinite(Number(n))?def:Number(n);
const clamp=(x,min=0,max=1)=>Math.min(max,Math.max(min,x));
const strings=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.trim()):[];
const norm=s=>String(s||'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const identity=e=>[e.source||'custom',e.media_type||e.mediaType||'',String(e.source_id??e.sourceId??e.id??'')].join(':');
const label=e=>norm(e.title);
const category=e=>e.category||e.media_type||e.mediaType||'other';
const medium=e=>e.media_type||e.mediaType||'';
const language=e=>e.original_language||e.language||'';
const genres=e=>[...new Set(strings(e.genres).map(norm))];
const year=e=>num(e.year,0);
const broad=new Set(['drama','animation']);
function add(m,k,v){if(k)m.set(k,(m.get(k)||0)+v)}
function affinity(m,k){const v=m.get(k)||0;return Math.tanh(v/5)}
function ratingOf(e){return e.source==='tmdb'&&e.tmdb_rating!=null?num(e.tmdb_rating,0):num(e.rating,0)}
function tasteSignal(e){
  const status=e.status;
  let w=status==='completed'?2.2:status==='watching'?1.6:status==='dropped'||status==='stopped'?-2.6:status==='plan'?.35:0;
  if(e.rating!=null){const r=clamp(num(e.rating,6),0,10);w=(r-6)*1.25+(status==='dropped'?-1:.3)}
  if(e.favourite)w+=3;
  w+=Math.min(2,num(e.rewatch_count)*.6);
  return w;
}
export function buildTasteModel(entries=[],{swipes=[],hidden=[]}={}){
 const model={g:new Map(),c:new Map(),l:new Map(),m:new Map(),evidence:0,hidden:new Set(hidden),saved:new Set(),twins:new Set(),excluded:new Set(),likes:[]};
 for(const e of entries){
   model.saved.add(identity(e));
   if(category(e)==='anime'&&label(e)&&year(e))model.twins.add(label(e)+'|'+year(e));
   if(model.hidden.has(category(e)))continue;
   const w=tasteSignal(e);if(!w)continue;
   if(e.status!=='plan'&&e.status!=='clips')model.evidence++;
   for(const g of genres(e))add(model.g,g,w*(broad.has(g)?.35:1));
   add(model.c,category(e),w);add(model.l,language(e),w);add(model.m,medium(e),w);
   if(w>=3)model.likes.push({e,w});
 }
 for(const s of swipes){
   // A seen swipe is neutral unless rated; a like/skip really is preference feedback.
   const w=s.verdict==='like'?1.8:s.verdict==='skip'?-2.2:0;
   model.excluded.add(identity(s));
   for(const g of genres(s))add(model.g,g,w*(broad.has(g)?.35:1));
   add(model.c,category(s),w);
 }
 model.likes.sort((a,b)=>b.w-a.w||label(a.e).localeCompare(label(b.e)));
 return model;
}
function quality(e){
  const rating=ratingOf(e);const votes=Math.max(0,num(e.voteCount??e.vote_count,0));
  if(!rating)return .52;
  // shrink thinly-rated entries towards a neutral prior; missing vote counts don't equal zero quality.
  const n=votes||20;return clamp((rating*n+6.5*90)/(n+90)/10);
}
export function rankRecommendations(candidates=[],entries=[],opts={}){
 const model=opts.model||buildTasteModel(entries,opts);
 const exploration=typeof opts.exploration==='number'?clamp(opts.exploration):({familiar:.12,balanced:.42,adventure:.8}[opts.preference]??.42);
 const omitted=new Set(opts.omitted||[]);
 const pool=new Map();
 for(const e of candidates){
   if(!e||!e.title||!e.source||!(e.source_id??e.sourceId??e.id)||e.adult===true)continue;
   const k=identity(e);
   if(omitted.has(k)||model.hidden.has(category(e))||(!opts.includeSaved&&(model.saved.has(k)||model.excluded.has(k)||(category(e)==='anime'&&year(e)&&model.twins.has(label(e)+'|'+year(e))))))continue;
   if(opts.category&&opts.category!=='all'&&category(e)!==opts.category)continue;
   const g=genres(e);
   const gs=g.length?g.map(x=>affinity(model.g,x)):[];const match=gs.length?gs.reduce((a,b)=>a+b,0)/gs.length:0;
   const categoryFit=affinity(model.c,category(e));const lang=affinity(model.l,language(e));
   const mediumFit=affinity(model.m,medium(e));
   const taste=(match*.55+categoryFit*.22+lang*.13+mediumFit*.1);
   const novelty=1-Math.max(0,match)*.75-Math.max(0,categoryFit)*.25;
   const q=quality(e);
   const strength=clamp(model.evidence/8);
   const score=q*.42+strength*((1-exploration)*.62*taste+exploration*.20*novelty)+(1-strength)*.12;
   const positives=strings(e.genres).filter(x=>(model.g.get(norm(x))||0)>1).sort((a,b)=>(model.g.get(norm(b))||0)-(model.g.get(norm(a))||0));
   const reason=positives.length?'You enjoy '+positives.slice(0,2).join(' and '):categoryFit>.3?'You often collect this medium':q>.75?'Strong catalogue ratings, adjusted for vote count':strength<.4?'A discovery to help learn your taste':'A different direction from your usual picks';
   const row={item:e,score,reason,taste,category:category(e),genres:g,confidence:strength<.4?'Learning':strength<.8?'Developing':'Established'};
   if(!pool.has(k)||pool.get(k).score<score)pool.set(k,row);
 }
 const sorted=[...pool.values()].sort((a,b)=>b.score-a.score||identity(a.item).localeCompare(identity(b.item)));
 const result=[];const cap=Math.max(1,Math.min(100,num(opts.limit,24)));
 // Greedy diversification controls repetition across dominant genres and media without shuffling.
 while(sorted.length&&result.length<cap){
   let best=0;let bestScore=-Infinity;
   for(let i=0;i<sorted.length;i++){
     const row=sorted[i];const recent=result.slice(-4);
     const repeats=recent.filter(r=>r.category===row.category).length;
     const same=recent.filter(r=>row.genres.length&&r.genres.length&&r.genres.some(g=>row.genres.includes(g))).length;
     const adjusted=row.score-(repeats*.032+same*.017)*(exploration+.35);
     if(adjusted>bestScore){best=i;bestScore=adjusted}
   }
   result.push(sorted.splice(best,1)[0]);
 }
 return result;
}
export function buildRecommendationCandidates(entries=[],candidates=[],opts={}){
  return rankRecommendations(candidates,entries,opts).map(r=>({...r.item,recommendationReason:r.reason,recommendationConfidence:r.confidence}));
}
