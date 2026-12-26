import test from 'node:test';
import assert from 'node:assert/strict';
import {createEntryJournal} from '../lib/entryJournal.mjs';
import {recoveryQueries,searchRank,searchSimilarity,shouldRecover,recoveryThreshold} from '../lib/searchRecovery.mjs';

const key=e=>e.source+':'+e.media_type+':'+e.source_id;
const row=(id,sourceId='42',patch={})=>({id,source:'tmdb',media_type:'tv',source_id:sourceId,status:'watching',episodes_watched:0,...patch});

test('a refresh that began before a title was added cannot remove the temporary or saved row',()=>{
  const journal=createEntryJournal(key), start=journal.startRefresh();
  const done=journal.begin([key(row('tmp-1'))]);
  assert.deepEqual(journal.reconcile([], [row('tmp-1')],start),[row('tmp-1')]);
  done();
  assert.deepEqual(journal.reconcile([], [row('uuid')],start),[row('uuid')]);
});
test('a stale response cannot revert an episode or explicit dropped status after save',()=>{
  const journal=createEntryJournal(key),start=journal.startRefresh();
  const done=journal.begin([key(row('uuid'))]);done();
  const latest=row('uuid','42',{status:'dropped',episodes_watched:7});
  assert.deepEqual(journal.reconcile([row('uuid'),row('other','99')],[latest],start).sort((a,b)=>a.id.localeCompare(b.id)),[row('other','99'),latest]);
});
test('active writes before refresh remain protected; later refresh adopts external changes',()=>{
  const journal=createEntryJournal(key),done=journal.begin([key(row('uuid'))]),start=journal.startRefresh();
  const latest=row('uuid','42',{episodes_watched:9});done();
  assert.deepEqual(journal.reconcile([row('uuid')],[latest],start),[latest]);
  assert.deepEqual(journal.reconcile([row('uuid')],[latest],journal.startRefresh()),[row('uuid')]);
});
test('stale refresh cannot resurrect a removed entry or old source identity',()=>{
  const journal=createEntryJournal(key),start=journal.startRefresh();
  const old=row('uuid'),next=row('uuid','43');
  const done=journal.begin([key(old),key(next)]);done();
  assert.deepEqual(journal.reconcile([old],[next],start),[next]);
  const second=journal.startRefresh(),remove=journal.begin([key(next)]);remove();
  assert.deepEqual(journal.reconcile([next],[],second),[]);
});
test('missing letter in a long title retrieves meaningful suffixes and correct candidate ranks first',()=>{
  const q='lif in another world';
  assert(recoveryQueries(q).includes('in another world'));
  assert(recoveryQueries(q).includes('another world'));
  assert(searchRank(q,{title:'Life in Another World'}).score>searchRank(q,{title:'Another World',voteCount:9000}).score);
  assert(searchSimilarity(q,['Life in Another World'])>=recoveryThreshold(q));
});
test('short missing-letters and transposed queries have bounded fallback alternatives',()=>{
  assert(recoveryQueries('lif').includes('life'));
  assert(recoveryQueries('intersteller').length<=10);
  assert(searchSimilarity('intersteller',['Interstellar'])>.89);
  assert(searchSimilarity('hte avengers',['The Avengers'])>.85);
  assert(recoveryQueries('chota bheem').includes('chhota bheem'));
});
test('provider counts do not suppress recovery for irrelevant results; exact title avoids requests',()=>{
  assert(shouldRecover('lif in another world',Array.from({length:20},()=>({title:'The Matrix'}))));
  assert(!shouldRecover('Life in Another World',[{title:'Life in Another World'}]));
  assert(searchRank('Dark',{title:'Dark'}).score>searchRank('Dark',{title:'Darkness',voteCount:1000000}).score);
});
test('native exact matches and partial prefixes remain searchable',()=>{
  assert.equal(searchSimilarity('進撃の巨人',['進撃の巨人']),1);
  assert(searchSimilarity('LIF',['Life'])>.89);
  assert(searchSimilarity('Life in Another World',['Life in Another World: A Story'])>.85);
});
