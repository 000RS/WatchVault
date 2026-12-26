import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

function fixture() {
  const movie=(id,title)=>({id,media_type:'movie',title,original_title:title,release_date:'2024-01-01',original_language:'en',genre_ids:[],vote_count:200});
  return { movie, calls:[], wrong:movie(1,'Random Detective'), right:movie(2,'Life in Another World'), partial:movie(3,'Another World') };
}
async function routeWithMock(f) {
  globalThis.__rsSearchMock={
    tmdbServer:async (path,{query})=>{
      f.calls.push({path,query});
      if(query==='lif in another world')return {results:[f.wrong]};
      if(query==='in another world'||query==='another world')return {results:[f.right,f.partial,{...f.right,id:99,adult:true}]};
      if(query==='Life in Another World')return {results:[f.right]};
      return {results:[]};
    },
    mapLimit:async(items,limit,fn)=>{assert(limit<=4);return Promise.all(items.map(fn))},
    normalizeTmdb:(r,type)=>({source:'tmdb',sourceId:String(r.id),mediaType:type,title:r.title,originalTitle:r.original_title,year:Number(r.release_date.slice(0,4)),language:r.original_language,countries:[],category:'movies',voteCount:r.vote_count}),
    normalizePerson:r=>r,
  };
  let source=await readFile(new URL('../app/api/search/route.js',import.meta.url),'utf8');
  source=source.replace("import { tmdbServer, mapLimit } from '@/lib/tmdbServer';","const {tmdbServer,mapLimit}=globalThis.__rsSearchMock;")
    .replace("import { normalizeTmdb, normalizePerson } from '@/lib/catalog';","const {normalizeTmdb,normalizePerson}=globalThis.__rsSearchMock;")
    .replace("'@/lib/searchRecovery.mjs'",JSON.stringify(new URL('../lib/searchRecovery.mjs',import.meta.url).href));
  return import('data:text/javascript;base64,'+Buffer.from(source+'\n// '+Math.random()).toString('base64'));
}
test('search API: an actual typo triggers candidate retrieval, ranks the corrected title and omits adult hits',async()=>{
  const f=fixture(),api=await routeWithMock(f);
  const r=await api.GET({nextUrl:new URL('https://example.invalid/api/search?q=lif+in+another+world&type=movie')});
  assert.equal(r.status,200);
  const d=await r.json();assert.equal(d.items[0].title,'Life in Another World');assert.equal(d.didYouMean,'Life in Another World');
  assert(!d.items.some(i=>i.sourceId==='99'));assert(f.calls.some(c=>c.query==='in another world'));assert(f.calls.length<=11);
  assert(f.calls.every(c=>c.path==='search/movie'));
});
test('search API: exact results do not trigger extra provider requests',async()=>{
  const f=fixture(),api=await routeWithMock(f);
  const r=await api.GET({nextUrl:new URL('https://example.invalid/api/search?q=Life+in+Another+World&type=movie')});
  const d=await r.json();assert.equal(d.items[0].title,'Life in Another World');assert.equal(d.didYouMean,null);assert.equal(f.calls.length,1);
});
