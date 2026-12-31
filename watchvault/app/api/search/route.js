// Title and people search: retrieve exact query candidates first, then bounded
// fallback phrases and spelling variants; rank all candidates by the ORIGINAL query.
import { tmdbServer, mapLimit } from '@/lib/tmdbServer';
import { normalizeTmdb, normalizePerson } from '@/lib/catalog';
import { searchRank, searchSimilarity, recoveryQueries, recoveryThreshold, shouldRecover } from '@/lib/searchRecovery.mjs';

const LANG_COUNTRY = { hi: ['IN'], ta: ['IN'], te: ['IN'], ml: ['IN'], kn: ['IN'], bn: ['IN', 'BD'], mr: ['IN'], pa: ['IN', 'PK'], ur: ['PK', 'IN'], ko: ['KR'], ja: ['JP'], zh: ['CN', 'TW', 'HK'], cn: ['CN', 'HK'], th: ['TH'], tr: ['TR'], fa: ['IR'], id: ['ID'], tl: ['PH'], vi: ['VN'] };
const responseHeaders = {'cache-control':'public, s-maxage=3600, stale-while-revalidate=86400'};
export async function GET(request) {
  const sp=request.nextUrl.searchParams;
  const q=(sp.get('q')||'').trim().slice(0,120);
  const requested=sp.get('type')||'all';
  const type=['all','movie','tv','anime'].includes(requested)?requested:'all';
  const year=Number(sp.get('year'))||null;
  const language=sp.get('language')||'';
  const country=(sp.get('country')||'').toUpperCase();
  if(!q)return Response.json({items:[],people:[],didYouMean:null});
  const path=type==='movie'?'search/movie':type==='tv'?'search/tv':'search/multi';
  const byItem=new Map(),byPerson=new Map();
  function take(data,direct) {
    for (const raw of data?.results || []) {
      if(raw.adult)continue;
      const mt=raw.media_type || (type==='movie'?'movie':'tv');
      if(mt==='person'){
        if(type!=='all'||year||language||country)continue;
        const item=normalizePerson(raw),similarity=searchSimilarity(q,[item.name]);
        if(similarity<recoveryThreshold(q))continue;
        const score=similarity+Math.min(.065,Math.log10((item.popularity||0)+1)/65)+(direct?.015:0);
        if(!byPerson.has(item.id)||byPerson.get(item.id).score<score)byPerson.set(item.id,{...item,score});
        continue;
      }
      if(!['movie','tv'].includes(mt))continue;
      const item=normalizeTmdb(raw,mt);
      if(type==='anime'&&item.category!=='anime')continue;
      if(year&&item.year!==year)continue;
      if(language&&item.language!==language)continue;
      if(country&&!(item.countries?.length?item.countries.includes(country):LANG_COUNTRY[item.language]?.includes(country)))continue;
      const {similarity,score}=searchRank(q,item,{direct});
      // A genuine provider result can include a searchable alternate title that
      // the short result doesn't expose. Retain direct hits but reject unrelated
      // fallback results when their original title has no plausible resemblance.
      if(!direct&&similarity<recoveryThreshold(q))continue;
      const id=mt+':'+item.sourceId;
      if(!byItem.has(id)||byItem.get(id).score<score)byItem.set(id,{...item,score,similarity,direct});
    }
  }
  try{
    const search=v=>tmdbServer(path,{query:v,include_adult:'false'});
    take(await search(q),true);
    const first=[...byItem.values()];
    // Raw result count is NOT evidence of a match; check relevant, filtered hits.
    if(q.length>=2 && shouldRecover(q,[...first,...byPerson.values()])){
      const variants=recoveryQueries(q,10);
      const more=await mapLimit(variants,4,search);
      more.forEach(res=>take(res,false));
    }
    const list=[...byItem.values()].sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title));
    const best=list[0];
    const didYouMean=best&&!best.direct&&best.similarity>=recoveryThreshold(q)&&!first.some(i=>i.similarity>=.89)?best.title:null;
    const items=list.slice(0,40).map(({direct,similarity,...item})=>item);
    const people=[...byPerson.values()].sort((a,b)=>b.score-a.score).slice(0,8);
    return Response.json({items,people,didYouMean},{headers:responseHeaders});
  }catch(error){
    return Response.json({error:error.message||'Search failed',items:[],people:[]},{status:error.status||500});
  }
}
