'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { backlogSummary, compareCollections, entryIdentity, frequencies, reportFor, releaseCalendar, timeMachine, dateOf } from '@/lib/chronicle.mjs';
import { CATEGORIES, CATEGORY_LABEL, statusLabel } from '@/lib/categories';
import { browseTitles, BROWSE_TYPES, moreLike } from '@/lib/catalog';
import { myLists, diary } from '@/lib/social4';
import { EntryTile, TitleTile } from './Tiles';
import { SamplePlate } from './Storybook';
import { entryHref } from '@/lib/actions';

const TABS=[['planner','Backlog planner'],['time','Time machine'],['briefing','Weekly briefing'],['gems','Hidden gems'],['rabbit','Rabbit hole'],['compare','Compare'],['passport','Taste passport'],['book','Book of you'],['share','Recommendation cards']];
function download(name,body,type) {const u=URL.createObjectURL(new Blob([body],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);}
function Panel({title,children,desc}) {return <section className="rs-paper-panel"><div className="rs-panel-head"><h2>{title}</h2>{desc && <p>{desc}</p>}</div>{children}</section>;}
function ShortRows({entries,demo,onOpen,empty='Nothing here yet.'}) {
  if(!entries.length) return <p className="muted">{empty}</p>;
  return <div className="rs-short-rows">{entries.slice(0,20).map((e,i)=>demo ? <button type="button" key={e.id+'-'+i} onClick={()=>onOpen?.(e)}><b>{e.title}</b><span>{CATEGORY_LABEL[e.category]||e.category}</span></button> : <Link key={entryIdentity(e)+'-'+i} href={entryHref(e)}><b>{e.title}</b><span>{CATEGORY_LABEL[e.category]||statusLabel(e)||e.year}</span></Link>)}</div>;
}
function EntriesGrid({entries,demo,onOpen}) {return <div className={demo?'rs-demo-grid':'grid-posters'}>{entries.slice(0,16).map((e,i)=>demo?<SamplePlate key={e.id} entry={e} variant={i} onOpen={onOpen}/>:<EntryTile key={e.id} entry={e}/>)}</div>;}

export default function ChronicleTools({entries=[],demo=false,onOpen,initial='planner',accountId}) {
  const [tab,setTab]=useState(initial);
  const [hours,setHours]=useState(6);
  const [period,setPeriod]=useState(()=>new Date().toISOString().slice(0,7));
  const [compareLeft,setLeft]=useState('completed');
  const [compareRight,setRight]=useState('plan');
  const [lists,setLists]=useState([]);
  const [listError,setListError]=useState('');
  const [dateRows,setDateRows]=useState([]);
  const [diaryNotice,setDiaryNotice]=useState('');
  const [kind,setKind]=useState('movies');
  const [round,setRound]=useState(1);
  const [candidates,setCandidates]=useState([]);
  const [loading,setLoading]=useState(false);
  const [err,setErr]=useState('');
  const [root,setRoot]=useState('');
  const [related,setRelated]=useState([]);
  const [mystery,setMystery]=useState(null);
  const [message,setMessage]=useState('');
  const [shareTitle,setShareTitle]=useState('');
  const [shareNotice,setShareNotice]=useState('');

  useEffect(()=>{ if(demo || !accountId || tab!=='compare')return;let alive=true;setListError('');myLists({fresh:true}).then(v=>alive&&setLists(v||[])).catch(e=>alive&&setListError(e.message));return()=>{alive=false}; },[demo,accountId,tab]);
  useEffect(()=>{ if(demo||!accountId||tab!=='time')return;let alive=true;setDiaryNotice('');setDateRows([]);const from=period+'-01';const d=new Date(from+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);const to=new Date(d.getTime()-86400000).toISOString().slice(0,10);diary(accountId,{from,to}).then(v=>alive&&setDateRows(v||[])).catch(()=>alive&&setDiaryNotice('Diary records could not be loaded; showing dated entries only.'));return()=>{alive=false};},[demo,accountId,tab,period]);
  const backlog=useMemo(()=>backlogSummary(entries,hours),[entries,hours]);
  const favorites=useMemo(()=>entries.filter(e=>e.favourite || Number(e.rating)>=8),[entries]);
  const countries=useMemo(()=>frequencies(entries.filter(e=>e.status==='completed'),'origin_country'),[entries]);
  const genres=useMemo(()=>frequencies(favorites,'genres'),[favorites]);
  const report=useMemo(()=>reportFor(entries),[entries]);
  const dated=useMemo(()=>timeMachine(entries,period),[entries,period]);
  const datedLogged=useMemo(()=>{const byId=new Map(entries.map(e=>[e.id,e]));const matched=new Map(dated.map(e=>[entryIdentity(e),e]));for(const r of dateRows){const e=byId.get(r.entry_id);if(e)matched.set(entryIdentity(e),{...e,watched_on:r.watched_on});}return [...matched.values()]},[dated,dateRows,entries]);
  const groups=[['all','Entire vault'],['completed','Completed'],['watching','In progress'],['plan','Saved'],['favorites','Favourites'],...lists.map(l=>['list:'+l.id,l.name])];
  const groupBy=id=>id==='all'?entries:id==='favorites'?favorites:id.startsWith('list:')?(lists.find(l=>'list:'+l.id===id)?.items||[]):entries.filter(e=>e.status===id);
  const comparison=compareCollections(groupBy(compareLeft),groupBy(compareRight));
  const shareEntry=entries.find(e=>e.id===shareTitle);
  const relatedChoices=entries.filter(e=>demo||e.source==='tmdb').slice(0,150);

  async function findGems() {
    setErr('');setLoading(true);
    if(demo){setCandidates(entries.filter(e=>e.status==='plan').slice().sort((a,b)=>(b.rating||0)-(a.rating||0)));setLoading(false);return;}
    try {const next=await browseTitles({typeId:kind,sort:'gems',page:round,minRating:7});const seen=new Set(entries.map(entryIdentity));const fresh=next.items.filter(t=>!seen.has(entryIdentity(t)));const preferred=new Set(genres.slice(0,5).map(g=>g.name));setCandidates(fresh.sort((a,b)=>(b.genres||[]).filter(g=>preferred.has(g)).length-(a.genres||[]).filter(g=>preferred.has(g)).length));setRound(r=>Math.min(r+1,Math.max(1,next.totalPages)));}catch(e){setErr(e.message||'The catalogue is unavailable.');}finally{setLoading(false);}
  }
  async function findRelated() {
    const e=relatedChoices.find(x=>x.id===root);
    if(!e)return;setLoading(true);setErr('');
    try {if(demo)setRelated(entries.filter(x=>x.id!==e.id&&x.genres?.some(g=>e.genres?.includes(g))));else {const list=await moreLike({source:e.source,sourceId:e.source_id,mediaType:e.media_type,genres:e.genres,originalLanguage:e.original_language});setRelated(list.filter(t=>!entries.some(x=>entryIdentity(x)===entryIdentity(t))));}}catch(e){setErr(e.message||'Related titles are unavailable.');}finally{setLoading(false);}
  }
  const selectTab=(v)=>{setTab(v);setErr('');setLoading(false);};
  async function copyCard() {
    if (!shareEntry)return;
    const link=demo?'':window.location.origin+entryHref(shareEntry);
    const text=[shareEntry.title,message,link].filter(Boolean).join('\n');
    try{await navigator.clipboard.writeText(text);setShareNotice('Recommendation copied. Share it with anyone you choose.');}catch{setShareNotice('Copy this text manually: '+text);}
  }
  return <div className="rs-chronicle">
    <nav className="rs-tool-tabs" aria-label="Chronicle tools">{TABS.map(([id,label])=><button key={id} className={tab===id?'on':''} aria-pressed={tab===id} onClick={()=>selectTab(id)}>{label}</button>)}</nav>
    {tab==='planner'&&<Panel title="The backlog, at your pace" desc="An estimate for saved and in-progress films and series with known episode counts. Unknown runtimes are approximated; other media and unknown-length series are excluded from the hours.">
      <div className="rs-metrics"><div><b>{backlog.queue.length}</b><span>In your queue</span></div><div><b>{Math.round(backlog.hours)}h</b><span>Estimated screen time</span></div><div><b>{backlog.weeks??'—'}</b><span>Weeks at this pace</span></div></div>
      <label className="rs-range">Hours per week <strong>{hours}h</strong><input type="range" min="1" max="25" value={hours} onChange={e=>setHours(Number(e.target.value))}/></label>
      {!!backlog.unknown&&<p className="muted">{backlog.unknown} items have no reliable time estimate.</p>}
      <div className="rs-panel-head"><h3>Shorter picks from your queue</h3></div><ShortRows entries={backlog.known.slice().sort((a,b)=>a.minutes-b.minutes).map(x=>x.entry)} demo={demo} onOpen={onOpen} empty="Add a film or a series with known episode counts to plan your time."/>
      <div className="rs-mystery"><button className="btn primary" disabled={!backlog.queue.length} onClick={()=>setMystery(backlog.queue[Math.floor(Math.random()*backlog.queue.length)])}>Open a secret door</button>{mystery&&<p>Try <button className="as-text-link" onClick={()=>demo?onOpen(mystery):window.location.assign(entryHref(mystery))}>{mystery.title}</button> next.</p>}</div>
    </Panel>}
    {tab==='time'&&<Panel title="Time machine" desc="Return to a month in your own viewing history. Dates come from your recorded watch dates and available diary events, not release years."><label className="field"><span>Month</span><input type="month" className="input" value={period} onChange={e=>{if(e.target.value)setPeriod(e.target.value)}}/></label>{diaryNotice&&<p className="muted">{diaryNotice}</p>}<EntriesGrid entries={datedLogged} demo={demo} onOpen={onOpen}/>{!datedLogged.length&&<p>No dated entries in this month. {!demo&&<Link className="link" href="/diary">Open your diary.</Link>}</p>}</Panel>}
    {tab==='briefing'&&<Panel title="Your weekly briefing" desc="A fresh snapshot from your own vault. Scheduled dates reflect known title release dates; the live episode schedule is on Release radar."><div className="rs-metrics"><div><b>{report.recent.length}</b><span>Recently dated</span></div><div><b>{report.continuing.length}</b><span>In progress</span></div><div><b>{report.future.length}</b><span>Next seven days</span></div></div><h3>Keep going</h3><ShortRows entries={report.continuing} demo={demo} onOpen={onOpen}/><h3>Known upcoming releases</h3><ShortRows entries={report.future} demo={demo} onOpen={onOpen} empty="No known release dates in the next seven days."/><div className="row"><button className="btn primary" onClick={()=>download('rs-releases.ics',releaseCalendar(entries),'text/calendar')}>Export release calendar (.ics)</button>{!demo&&<Link className="btn" href="/calendar">Live Release radar</Link>}</div></Panel>}
    {tab==='gems'&&<Panel title="Hidden gems" desc={demo?'Explore the fictional sample shelf. In your real vault this uses current catalogue results, excludes exact saved matches and prioritises your favourite genres.':'Lower-profile, well-rated catalogue picks. Your favourite genres influence the order; exact saved matches are excluded.'}><label className="field"><span>Type</span><select className="select" value={kind} onChange={e=>{setKind(e.target.value);setRound(1);setCandidates([])}}>{BROWSE_TYPES.map(t=><option value={t.id} key={t.id}>{t.label}</option>)}</select></label><button className="btn primary" disabled={loading} onClick={findGems}>{loading?'Finding…':candidates.length?'Find another page':'Find hidden gems'}</button>{err&&<p className="notice error">{err}</p>}<div className={demo?'rs-demo-grid':'grid-posters'}>{candidates.slice(0,16).map((t,i)=>demo?<SamplePlate key={t.id} variant={i} entry={t} onOpen={onOpen}/>:<TitleTile key={entryIdentity(t)} item={t}/>)}</div>{!loading&&!candidates.length&&!err&&<p className="muted">Choose a type and find a new discovery.</p>}</Panel>}
    {tab==='rabbit'&&<Panel title="Down the rabbit hole" desc="Choose a title you know and uncover related worlds. In the real vault this uses the existing movie and series similarity catalogue."><label className="field"><span>Start with</span><select className="select" value={root} onChange={e=>{setRoot(e.target.value);setRelated([])}}><option value="">Select a title</option>{relatedChoices.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label><button className="btn primary" disabled={!root||loading} onClick={findRelated}>{loading?'Searching…':'Find related worlds'}</button>{err&&<p className="notice error">{err}</p>}<div className={demo?'rs-demo-grid':'grid-posters'}>{related.slice(0,16).map((t,i)=>demo?<SamplePlate key={t.id} variant={i} entry={t} onOpen={onOpen}/>:<TitleTile key={entryIdentity(t)} item={t}/>)}</div></Panel>}
    {tab==='compare'&&<Panel title="Vault compare" desc="Compare two collections or status groups. Matches use the exact catalogue source and ID, so cross-provider duplicates may need Vault Doctor."><div className="rs-select-pair"><label className="field"><span>First collection</span><select className="select" value={compareLeft} onChange={e=>setLeft(e.target.value)}>{groups.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><label className="field"><span>Second collection</span><select className="select" value={compareRight} onChange={e=>setRight(e.target.value)}>{groups.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>{listError&&<p className="muted">{listError}</p>}<div className="rs-metrics"><div><b>{comparison.left.length}</b><span>Only first</span></div><div><b>{comparison.both.length}</b><span>Shared</span></div><div><b>{comparison.right.length}</b><span>Only second</span></div></div><h3>Shared titles</h3><ShortRows entries={comparison.both} demo={demo} onOpen={onOpen} empty="No exact matches."/><h3>Only first</h3><ShortRows entries={comparison.left} demo={demo} onOpen={onOpen}/><h3>Only second</h3><ShortRows entries={comparison.right} demo={demo} onOpen={onOpen}/></Panel>}
    {tab==='passport'&&<Panel title="Taste passport" desc="Your completed stories by country of origin, and genres in your favourites. This describes your collection, not your nationality or personality."><div className="rs-stamp-grid">{countries.map(({name,count})=><div className="rs-pass-stamp" key={name}><span>{name}</span><b>{count}</b><small>{count===1?'Title':'Titles'}</small></div>)}</div>{!countries.length&&<p>No country data on your completed titles yet.</p>}<h3>Favourite genres</h3>{genres.slice(0,10).map(({name,count})=><div className="rs-genre" key={name}><span>{name}</span><div><i style={{width:(count/(genres[0]?.count||1)*100)+'%'}}/></div><b>{count}</b></div>)}</Panel>}
    {tab==='book'&&<Panel title="The book of you" desc="A collector's edition of your own library. Print or save as PDF using your browser."><article id="rs-collector-edition" className="rs-collector"><img src="/rs-atlas.webp" alt="Illustrated world atlas"/><h2>My story atlas</h2><p>{entries.length} titles · {entries.filter(e=>e.status==='completed').length} completed · {countries.length} countries</p><h3>My favourites</h3><EntriesGrid entries={favorites.slice(0,12)} demo={demo} onOpen={onOpen}/><h3>Favourite worlds</h3><p>{genres.slice(0,8).map(g=>g.name).join(' · ')||'Your next chapter is waiting.'}</p></article><button className="btn primary" onClick={()=>window.print()}>Print / Save as PDF</button>{!demo&&<Link href="/wrapped" className="link">Open your full Wrapped</Link>}</Panel>}
    {tab==='share'&&<Panel title="Send a recommendation" desc="Write a personal recommendation and copy a card to send through your preferred messaging app. This is not an in-app inbox."><label className="field"><span>Title</span><select className="select" value={shareTitle} onChange={e=>{setShareTitle(e.target.value);setShareNotice('')}}><option value="">Pick one from your vault</option>{entries.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label><label className="field"><span>Why they will love it</span><textarea className="textarea" rows="4" value={message} maxLength="1000" onChange={e=>setMessage(e.target.value)} placeholder="This reminded me of your favourite story…"/></label><button className="btn primary" disabled={!shareEntry} onClick={copyCard}>Copy recommendation</button>{shareNotice&&<p role="status">{shareNotice}</p>}</Panel>}
  </div>;
}
