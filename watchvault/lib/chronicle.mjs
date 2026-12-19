// Pure, dependency-free helpers, shared by the signed-in chronicle and guest preview.
export function entryIdentity(e) { return [e.source || 'custom', e.media_type || e.mediaType || '', String(e.source_id ?? e.sourceId ?? e.id)].join(':'); }
const positive = n => Number.isFinite(Number(n)) && Number(n)>0 ? Number(n) : 0;

export function remainingMinutes(e) {
  if (!['plan','watching','on_hold'].includes(e.status)) return null;
  const runtime = positive(e.runtime);
  if (e.media_type === 'movie') return Math.max(0, (runtime || 120) * (1 - Math.min(100, Math.max(0, Number(e.movie_progress_pct)||0))/100));
  if (!['tv','anime'].includes(e.media_type)) return null;
  const total = positive(e.total_episodes) || (e.season_episode_counts || []).reduce((n,x)=>n+positive(x),0);
  if (!total) return null;
  return Math.max(0, total-Math.max(0, Number(e.episodes_watched)||0)) * (runtime || (e.media_type === 'anime' || e.category === 'anime' ? 24 : 45));
}
export function backlogSummary(entries, weeklyHours = 5) {
  const queue = entries.filter(e=>['plan','watching','on_hold'].includes(e.status));
  const known = queue.map(entry=>({entry,minutes:remainingMinutes(entry)})).filter(x=>x.minutes != null);
  const minutes = known.reduce((s,x)=>s+x.minutes,0);
  const hours = minutes/60;
  return { queue, known, unknown:queue.length-known.length, hours, weeks:weeklyHours>0 ? Math.ceil(hours/weeklyHours) : null };
}
export function dateOf(e) {
  // An actual completion date is stronger evidence than a database update timestamp.
  return e.watched_to || e.watched_on || e.watched_from || null;
}
export function timeMachine(entries, period) {
  return entries.filter(e=>{const d=dateOf(e);return !!d && String(d).slice(0,period.length)===period;}).sort((a,b)=>String(dateOf(b)).localeCompare(String(dateOf(a))));
}
export function compareCollections(a,b) {
  const left=new Map(a.map(e=>[entryIdentity(e),e]));
  const right=new Map(b.map(e=>[entryIdentity(e),e]));
  const both=[...left].filter(([id])=>right.has(id)).map(([,e])=>e);
  return {both, left:[...left].filter(([id])=>!right.has(id)).map(([,e])=>e),right:[...right].filter(([id])=>!left.has(id)).map(([,e])=>e)};
}
export function frequencies(entries, field) {
  const counts=new Map();
  for(const e of entries)for(const value of new Set(Array.isArray(e[field])?e[field]:[e[field]])){if(value)counts.set(value,(counts.get(value)||0)+1);}
  return [...counts].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||String(a.name).localeCompare(String(b.name)));
}
export function reportFor(entries, now=new Date()) {
  const today=now.toISOString().slice(0,10);
  const end=new Date(now.getTime()+7*86400000).toISOString().slice(0,10);
  const from=new Date(now.getTime()-7*86400000).toISOString().slice(0,10);
  const recent=entries.filter(e=>{const d=dateOf(e);return d && d>=from && d<=today;});
  const future=entries.filter(e=>e.release_date && e.release_date>=today && e.release_date<=end).sort((a,b)=>a.release_date.localeCompare(b.release_date));
  return {recent, future, continuing:entries.filter(e=>e.status==='watching'), saved:entries.filter(e=>e.status==='plan')};
}
function icsEscape(s) { return String(s??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,'); }
export function releaseCalendar(entries, now=new Date()) {
  const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//RS//Personal release calendar//EN','CALSCALE:GREGORIAN',...entries.filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.release_date||'') && e.release_date>=now.toISOString().slice(0,10)).map(e=>['BEGIN:VEVENT','UID:'+icsEscape(entryIdentity(e))+'@rs-calendar','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+e.release_date.replace(/-/g,''),'SUMMARY:'+icsEscape(e.title),'END:VEVENT'].join('\r\n')),'END:VCALENDAR',''].join('\r\n');
}
