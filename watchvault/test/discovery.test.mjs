import test from 'node:test';
import assert from 'node:assert/strict';
import { sameAnime, collapseAnime, groupVaultEntries, makeSavedIndex, identityKey } from '../lib/animeIdentity.mjs';
import { rankDiscovery, discoveryProfile } from '../lib/discoveryRank.mjs';
const show={source:'tmdb',sourceId:'100',mediaType:'tv',category:'anime',title:'Re:ZERO -Starting Life in Another World-',year:2016,genres:['Fantasy','Action']};
const season={source:'anilist',sourceId:'200',mediaType:'anime',category:'anime',format:'TV',title:'Re:ZERO -Starting Life in Another World- Season 2',year:2020,genres:['Fantasy','Action']};
const s3={...season,sourceId:'300',title:'Re:ZERO -Starting Life in Another World- 3rd Season',year:2024};
const row=(i,extra={})=>({source:i.source,source_id:i.sourceId,media_type:i.mediaType,title:i.title,category:i.category,year:i.year,genres:i.genres,status:'completed',meta:{animeFormat:i.format},...extra});
test('numbered seasons collapse into canonical series with aliases for search',()=>{
  const results=collapseAnime([s3,season,show]);
  assert.equal(results.length,1);assert.equal(identityKey(results[0]),identityKey(show));
  assert.ok(results[0].animeAliases.includes(season.title)); assert.ok(results[0].animeAliases.includes(s3.title));
});
test('cross-provider lookup works both directions and between seasons',()=>{
  assert.equal(makeSavedIndex([row(show)]).lookup(season).source_id,'100');
  assert.equal(makeSavedIndex([row(season)]).lookup(show).source_id,'200');
  assert.equal(makeSavedIndex([row(season)]).lookup(s3).source_id,'200');
});
test('remakes, spin-offs, films and specials are not merged',()=>{
  const remake={...season,title:show.title,year:2024};
  assert.equal(sameAnime(show,remake),false);
  assert.equal(sameAnime(show,{...season,title:show.title+': Frozen Bonds',format:'MOVIE',isMovie:true}),false);
  assert.equal(sameAnime(show,{...season,title:show.title+': Spin-off'}),false);
  assert.equal(sameAnime(show,{...season,format:'OVA'}),false);
  assert.equal(sameAnime(show,{...show,sourceId:'101'}),false);
});
test('ambiguous alternate parent matches are not chosen',()=>{
  const other={...show,sourceId:'101',year:2019};
  assert.equal(makeSavedIndex([row(show),row(other)]).lookup(season),undefined);
  assert.equal(collapseAnime([season,show,other]).length,3);
});
test('vault grouping retains original records and metadata without mutating them',()=>{
  const entries=[row(season,{id:'a',rating:9,episodes_watched:13}),row(show,{id:'b',notes:'keep',episodes_watched:30}),row(s3,{id:'c',status:'watching',episodes_watched:3})];
  const before=JSON.stringify(entries);
  const groups=groupVaultEntries(entries);
  assert.equal(groups.length,1);assert.equal(groups[0].entry.id,'b');assert.deepEqual(new Set(groups[0].members.map(e=>e.id)),new Set(['a','b','c']));
  assert.equal(JSON.stringify(entries),before);
});
test('Swipe and discovery exclude all saved statuses, already swiped IDs and duplicate seasons',()=>{
  const plan={...show,sourceId:'101',title:'Planned anime'};
  const skipped={...show,sourceId:'102',title:'Not for me'};
  const fresh={...show,sourceId:'103',title:'Fresh show'};
  const result=rankDiscovery([show,season,s3,plan,skipped,fresh,fresh],{entries:[row(show),row(plan,{status:'plan'})],votes:[row(skipped,{verdict:'skip'})]});
  assert.deepEqual(result.map(identityKey),[identityKey(fresh)]);
});
test('ranker learns positive and negative genres deterministically',()=>{
  const entries=Array.from({length:12},(_,n)=>row({...show,sourceId:String(n)}, {rating:9,favourite:true,genres:['Fantasy']}));
  entries.push(...Array.from({length:12},(_,n)=>row({...show,sourceId:'drop-'+n},{status:'dropped',genres:['Horror']})));
  const a={...show,sourceId:'a',title:'New fantasy',genres:['Fantasy']};
  const b={...show,sourceId:'b',title:'New horror',genres:['Horror']};
  assert.ok(discoveryProfile(entries).get('genre:fantasy')>0);
  assert.ok(discoveryProfile(entries).get('genre:horror')<0);
  assert.deepEqual(rankDiscovery([b,a],{entries}).map(i=>i.sourceId),['a','b']);
});
