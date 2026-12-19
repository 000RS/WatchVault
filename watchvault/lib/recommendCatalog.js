'use client';
import {browseTitles,similarTitles} from './catalog';
import {tasteProfile,tasteGenreIds} from './taste';
import {buildTasteModel,buildRecommendationCandidates} from './recommend.mjs';

// Small, bounded candidate pool: genre matches, familiar shelves, a discovery lane and up to two loved-title seeds.
export async function recommendedCatalog(entries,{hidden=[],preference='balanced',round=1,omitted=[],swipes=[]}={}){
 const disabled=new Set(hidden), profile=tasteProfile(entries,disabled);
 const model=buildTasteModel(entries,{hidden,swipes});
 const preferred=['movies','series','anime','kdrama','indian','animation_series'].filter(c=>!disabled.has(c)).sort((a,b)=>(model.c.get(b)||0)-(model.c.get(a)||0));
 const selected=[...new Set([...preferred.slice(0,2),...preferred.slice(2,4)])].slice(0,4);
 const page=Math.max(1,Math.min(5,round));
 const tasks=selected.map((typeId,i)=>browseTitles({typeId,page,sort:preference==='adventure'||i>=2?'gems':'taste',tasteGenres:tasteGenreIds(profile,typeId==='movies'?'movie':'tv',3),minRating:6.5}).then(d=>d.items));
 const seeds=model.likes.filter(({e})=>e.source==='tmdb'&&['movie','tv'].includes(e.media_type)).slice(0,2);
 for(const {e} of seeds)tasks.push(similarTitles(e.media_type,e.source_id,{language:e.original_language,genres:e.genres||[],page}).catch(()=>[]));
 if(!tasks.length)return [];
 const settled=await Promise.allSettled(tasks);
 if(settled.every(x=>x.status==='rejected'))throw new Error('The catalogue is temporarily unavailable. Try again.');
 const candidates=settled.flatMap(x=>x.status==='fulfilled'?(x.value||[]):[]);
 return buildRecommendationCandidates(entries,candidates,{model,preference,omitted,limit:36});
}
