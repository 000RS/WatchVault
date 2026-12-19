import test from 'node:test';
import assert from 'node:assert/strict';
import {remainingMinutes,backlogSummary,timeMachine,compareCollections,frequencies,reportFor,releaseCalendar} from '../lib/chronicle.mjs';
const movie={id:1,source:'tmdb',source_id:1,media_type:'movie',title:'A, B',runtime:100,status:'watching',movie_progress_pct:50,genres:['Drama']};
const tv={id:2,source:'tmdb',source_id:1,media_type:'tv',title:'Series',status:'plan',total_episodes:10,episodes_watched:4,runtime:45,genres:['Drama','Comedy']};
test('remaining watch time and unknown-length series',()=>{assert.equal(remainingMinutes(movie),50);assert.equal(remainingMinutes(tv),270);assert.equal(remainingMinutes({...tv,total_episodes:null}),null);assert.equal(backlogSummary([movie,tv],2).weeks,3);assert.equal(backlogSummary([movie,{...tv,total_episodes:null}]).unknown,1)});
test('identity includes media type and avoids duplicate matches',()=>{assert.equal(compareCollections([movie,tv],[{...movie,id:99}]).both.length,1);assert.equal(compareCollections([movie],[tv]).left.length,1)});
test('dated history ignores missing watch dates',()=>{assert.equal(timeMachine([movie,{...tv,watched_on:'2026-01-01'}],'2026').length,1);assert.deepEqual(frequencies([movie,tv],'genres')[0],{name:'Drama',count:2})});
test('weekly report and compliant calendar escaping',()=>{const now=new Date('2026-12-19T00:00:00Z');const upcoming={...movie,release_date:'2026-12-24'};assert.equal(reportFor([upcoming],now).future.length,1);const ics=releaseCalendar([upcoming],now);assert.ok(ics.includes('DTSTART;VALUE=DATE:20261224'));assert.ok(ics.includes('SUMMARY:A\\, B'));assert.ok(ics.endsWith('END:VCALENDAR\r\n'))});
