import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
const tick=()=>new Promise(r=>setTimeout(r,5));
const key=e=>e.source+':'+e.media_type+':'+e.source_id;
const base={source:'tmdb',source_id:'42',media_type:'tv',status:'watching',episodes_watched:0};
async function fixture() {
  // Isolate the actual store module against deterministic Supabase/list mocks.
  // Only imports are replaced; the editing, queueing and refresh code is unmodified.
  let rows=[],nextFetch=null,insert=null,patches=[];
  const db={
    deleteRows:async ids=>{rows=rows.filter(r=>!ids.includes(r.id))},
    fetchList:async()=>{const hold=nextFetch;nextFetch=null;return hold?hold.promise:rows.map(r=>({...r}))},
    insertMany:async input=>input.map((r,i)=>({...r,id:'bulk'+i})),
    insertOrUpdate:async r=>{if(insert)await insert.promise;const done={...r,id:'real-42'};rows=[done];return done},
    keyOfEntry:key,
    patchRow:async(id,patch)=>{const job={id,patch,...deferred()};patches.push(job);await job.promise;const changed={...rows.find(r=>r.id===id),...patch,id};rows=rows.map(r=>r.id===id?changed:r);return changed},
    patchRows:async()=>[],
  };
  globalThis.__rsStoreFixture=db;
  const source=(await readFile(new URL('../lib/store.js',import.meta.url),'utf8'))
    .replace("import { useMemo, useSyncExternalStore } from 'react';","const useMemo=()=>{},useSyncExternalStore=()=>{};")
    .replace(/import \{ deleteRows[^\n]+from '\.\/list';/,"const {deleteRows,fetchList,insertMany,insertOrUpdate,keyOfEntry,patchRow,patchRows}=globalThis.__rsStoreFixture;")
    .replace("import { getSupabase } from './supabase';","const getSupabase=()=>null;")
    .replace("'./entryJournal.mjs'",JSON.stringify(new URL('../lib/entryJournal.mjs',import.meta.url).href))
    .replace("'./animeIdentity.mjs'",JSON.stringify(new URL('../lib/animeIdentity.mjs',import.meta.url).href));
  const store=await import('data:text/javascript;base64,'+Buffer.from(source+'\n// '+Math.random()).toString('base64'));
  store.initStore('fixture-user');await store.refresh();
  return {store,patches,setFetch:d=>{nextFetch=d},setInsert:d=>{insert=d}};
}
test('real store: adding while background refresh is in flight keeps the new entry, then accepts episode edits',async()=>{
  const {store,patches,setFetch,setInsert}=await fixture();
  const refreshHold=deferred(),addHold=deferred();setFetch(refreshHold);setInsert(addHold);
  const fresh=store.refresh(),adding=store.saveEntry(base);
  await tick();
  assert.match(store.getStoreEntries()[0].id,/^tmp-/);
  addHold.resolve();const saved=await adding;
  assert.equal(saved.id,'real-42');
  refreshHold.resolve([]);await fresh;
  assert.equal(store.getStoreEntries()[0].id,'real-42');
  const updating=store.updateEntry(saved.id,{status:'dropped',episodes_watched:7},{delay:0});
  await tick();assert.equal(store.getStoreEntries()[0].episodes_watched,7);
  assert.equal(patches.length,1);patches[0].resolve();await updating;
  assert.equal(store.getStoreEntries()[0].status,'dropped');
  assert.equal(store.getStoreEntries()[0].episodes_watched,7);
});
test('real store: a slow save cannot overwrite an optimistically entered later episode',async()=>{
  const {store,patches}=await fixture();const saved=await store.saveEntry(base);
  const first=store.updateEntry(saved.id,{episodes_watched:1},{delay:0});await tick();
  const next=store.updateEntry(saved.id,{episodes_watched:2},{delay:0});await tick();
  assert.equal(store.getStoreEntries()[0].episodes_watched,2);
  assert.equal(patches.length,1,'writes serialized per entry');
  patches[0].resolve();await first;await tick();
  assert.equal(store.getStoreEntries()[0].episodes_watched,2,'old response cannot undo the newer edit');
  assert.equal(patches.length,2);patches[1].resolve();await next;
  assert.equal(store.getStoreEntries()[0].episodes_watched,2);
});
