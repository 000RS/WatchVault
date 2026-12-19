'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Poster from './Poster';
import { entryHref } from '@/lib/actions';
import { CATEGORY_LABEL, statusLabel } from '@/lib/categories';

export const THEMES = [
  ['atlas', 'Story Atlas'], ['velvet', 'Velvet Archive'], ['paper', 'Paper Worlds'],
  ['midnight', 'Midnight Cinema'], ['ink', 'Japanese Ink'], ['retro', 'Retro Future'],
];

export function useStoryTheme(key = 'guest') {
  const [theme, setTheme] = useState('atlas');
  useEffect(() => {
    try { const saved = localStorage.getItem('rs:theme:' + key); setTheme(THEMES.some(([id]) => id === saved) ? saved : 'atlas'); } catch { setTheme('atlas'); }
  }, [key]);
  function change(next) {
    if (!THEMES.some(([id]) => id === next)) return;
    setTheme(next);
    try { localStorage.setItem('rs:theme:' + key, next); } catch {}
  }
  return [theme, change];
}

export function ThemePicker({ value, onChange }) {
  return <label className="rs-theme"><span>Theme</span><select aria-label="Visual theme" value={value} onChange={e => onChange(e.target.value)}>{THEMES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>;
}

export function StoryCover({ entries = [], name, showcase = [], demo = false, actions, onOpen, onExplore }) {
  const completed = entries.filter(e => e.status === 'completed').length;
  const progressing = entries.filter(e => e.status === 'watching').length;
  const countries = new Set(entries.map(e => e.origin_country).filter(Boolean)).size;
  const count = entries.length;
  return <section className="rs-cover">
    <div className="rs-cover-art">
      <img src="/rs-atlas.webp" alt="An illustrated book opening into an imaginative landscape" fetchPriority="high" />
      <div className="rs-cover-art-caption">Your collection is a world of its own.</div>
    </div>
    <div className="rs-cover-text">
      <span className="rs-annotation">The personal atlas</span>
      <h1>{name ? <>Welcome back,<br/><em>{name}.</em></> : <>Your stories.<br/><em>Your world.</em></>}</h1>
      <p>Every film, story, album and adventure you love, brought together in one living collection.</p>
      <div className="rs-cover-counts"><div><strong>{count.toLocaleString()}</strong><span>Collected</span></div><div><strong>{completed.toLocaleString()}</strong><span>Completed</span></div><div><strong>{countries}</strong><span>{countries === 1 ? 'Country' : 'Countries'}</span></div></div>
      <div className="rs-cover-actions">{demo ? <button type="button" className="rs-solid" onClick={onExplore}>Explore the atlas <span aria-hidden="true">↗</span></button> : <><Link href="/list" className="rs-solid">Open your vault <span aria-hidden="true">↗</span></Link><Link href="/add" className="rs-outline">+ Add a title</Link></>}</div>
      {showcase.length > 0 && <div className="rs-cover-mini" aria-label="Your showcase">{showcase.slice(0, 5).map((e,i) => demo ? <button key={e.id} title={e.title} onClick={() => onOpen(e)} className={'rs-mini-plate rs-sample-'+i}><span>{e.title}</span></button> : <Link key={e.id} href={entryHref(e)} title={e.title}><Poster src={e.poster_url} title={e.title}/></Link>)}</div>}
      {actions && <div className="rs-cover-extra">{actions}</div>}
      {progressing > 0 && <span className="rs-cover-foot">{progressing} in progress — pick up where you left off.</span>}
    </div>
  </section>;
}

const DOORS = [
  ['/explore','Explore','Find something unexpected','explore','↗'],
  ['/calendar','Release radar','Keep up with what comes next','radar','◷'],
  ['/diary','Diary','Revisit the moments you loved','diary','✎'],
  ['/chronicle','Your chronicle','Plan, compare and rediscover','portrait','✳'],
];
export function ChapterDoors({ onGo }) {
  return <section className="rs-door-grid" aria-label="Explore your collection">{DOORS.map(([url,title,desc,kind,glyph]) => onGo ? <button key={url} type="button" className={'rs-door '+kind} onClick={() => onGo(url)}><span aria-hidden="true" className="rs-door-sign">{glyph}</span><strong>{title}</strong><span>{desc}</span></button> : <Link key={url} href={url} className={'rs-door '+kind}><span aria-hidden="true" className="rs-door-sign">{glyph}</span><strong>{title}</strong><span>{desc}</span></Link>)}</section>;
}

export function SamplePlate({ entry, variant = 0, onOpen, onSave, saved }) {
  return <article className="rs-sample-card">
    <button type="button" className={'rs-sample-art rs-sample-'+(variant%6)} onClick={() => onOpen(entry)} aria-label={'Details for '+entry.title}>
      <span className="rs-art-title">{entry.title}</span>
      <span className="rs-art-category">{CATEGORY_LABEL[entry.category] || entry.category}</span>
    </button>
    <div className="rs-sample-meta"><div><strong>{entry.title}</strong><span>{entry.year} · {entry.rating ? entry.rating+'/10' : statusLabel(entry)}</span></div>{onSave && <button type="button" className="rs-tiny" onClick={() => onSave(entry)} aria-label={(saved?'Remove ':'Save ')+entry.title}>{saved?'✓':'+'}</button>}</div>
  </article>;
}
