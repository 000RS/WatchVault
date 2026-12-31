'use client';

import { makeSavedIndex, identityKey } from '@/lib/animeIdentity.mjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getStoreEntries, useEntries } from '@/lib/store';
import { LANGUAGES } from '@/lib/catalog';
import { PRESETS, TROPE, TROPES, cachedTags, entryKey, fingerprintFromWatched, matchFingerprint, tagsForMany, watchedPool } from '@/lib/tags';
import { dubOf, whenDubsReady } from '@/lib/dubs';
import { prefsOf, savePrefs } from '@/lib/prefs';
import { TitleTile } from '@/components/Tiles';
import { toast } from '@/lib/toast';
import AutoMore from '@/components/AutoMore';

const TABS = [
  { id: 'mine', label: 'Your fingerprint' },
  { id: 'explore', label: 'Explore fingerprints' },
  { id: 'make', label: 'Make your own' },
];

/**
 * Story Fingerprint: the story elements you love, drawn as a fingerprint, plus ready-made ones to explore
 * and your own to build. Each one finds the films, series and anime that fit it best.
 */
export default function FingerprintPage() {
  const { entries, profile } = useEntries();
  const [tab, setTab] = useState('mine');
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some((x) => x.id === t)) setTab(t);
  }, []);

  // Your fingerprint comes from everything you've watched: genres at once, story tags as they're read
  const pool = useMemo(() => watchedPool(entries || []), [entries]);
  const [tags, setTags] = useState(() => new Map());
  const [progress, setProgress] = useState(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!pool.length) return;
    setDone(false);
    let live = true;
    const map = new Map();
    for (const e of pool) {
      const c = cachedTags(e);
      if (c) map.set(entryKey(e), c);
    }
    setTags(new Map(map));
    const todo = pool.filter((e) => !map.has(entryKey(e)) && (e.source === 'tmdb' || e.source === 'anilist'));
    if (!todo.length) return setDone(true);
    let pending = 0;
    tagsForMany(
      todo,
      (d, t) => live && setProgress(d < t ? { d, t } : null),
      (k, v) => {
        map.set(k, v);
        if (++pending >= 15 && live) (pending = 0), setTags(new Map(map));
      }
    ).then(() => live && (setTags(new Map(map)), setProgress(null), setDone(true)));
    return () => {
      live = false;
    };
  }, [pool.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const result = useMemo(() => fingerprintFromWatched(pool, tags), [pool, tags]);
  const mine = result.fp;
  // What fits is worked out once early and once when every title has been read, not on every update
  const stage = done ? 'final' : 'early';
  const frozen = useRef({ stage: null, fp: null });
  if (mine && frozen.current.stage !== stage && (stage === 'final' || !frozen.current.fp)) frozen.current = { stage, fp: mine };
  const matchFp = frozen.current.fp;
  const saved = prefsOf(profile).fingerprints || [];

  return (
    <>
      <header className="page-head">
        <div className="head-text">
          <h1 className="h-page">Story Fingerprint</h1>
          <p className="muted">Every story has a fingerprint: the elements it&apos;s made of. Yours comes from everything you've watched. Explore others, or make your own, and see what fits.</p>
        </div>
      </header>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab-btn ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'mine' && (
        <>
          {!pool.length && <p className="notice">Mark a few films or series as Completed or Watching and your fingerprint appears here.</p>}
          {pool.length > 0 && !mine && <p className="notice">Reading the story details of what you&apos;ve watched…</p>}
          {mine && (
            <>
              <FingerprintCard fp={mine} big>
                <p className="muted small fp-why">
                  From {result.counted.toLocaleString()} {result.counted === 1 ? 'title' : 'titles'} you&apos;ve watched
                  {progress ? ` · sharpening with story details: ${progress.d} of ${progress.t}` : ''}
                </p>
                {progress && (
                  <div className="progressbar">
                    <i style={{ width: `${(progress.d / progress.t) * 100}%` }} />
                  </div>
                )}
                <div className="fp-explain">
                  {result.loved.slice(0, 6).map((t) => (
                    <p key={t.id} className="small fp-why">
                      <b>{t.label}</b> <span className="muted">· in {t.n} of your titles, like {t.titles.slice(0, 3).join(', ')}</span>
                    </p>
                  ))}
                </div>
                {result.avoid.length > 0 && <p className="small">Shows up most in what you drop or rate low: {result.avoid.slice(0, 3).map((t) => t.label.toLowerCase()).join(', ')}</p>}
              </FingerprintCard>
              {matchFp && <Matches key={frozen.current.stage} fp={matchFp} />}
            </>
          )}
        </>
      )}

      {tab === 'explore' && <ExploreFingerprints mine={matchFp} saved={saved} profile={profile} />}
      {tab === 'make' && <MakeFingerprint start={matchFp} saved={saved} profile={profile} onSaved={() => setTab('explore')} />}
    </>
  );
}

/** The fingerprint itself: one bar per story element, how much it matters. */
function FingerprintCard({ fp, big = false, children, onClick, active }) {
  const rows = Object.entries(fp.w || {}).sort((a, b) => b[1] - a[1]);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`panel fp-card ${big ? 'big' : ''} ${active ? 'on' : ''} ${onClick ? 'as-button' : ''}`} onClick={onClick}>
      <div className="fp-card-head">
        <b>{fp.name}</b>
        {fp.blurb && <span className="muted small">{fp.blurb}</span>}
      </div>
      <div className="fp-rows">
        {rows.slice(0, big ? 8 : 4).map(([id, w]) => (
          <div key={id} className="fp-row">
            <span className="small">{TROPE[id]?.label}</span>
            <span className="fp-bar" aria-hidden="true">
              <i style={{ width: `${Math.round(w * 100)}%` }} />
            </span>
          </div>
        ))}
        {(fp.never || []).length > 0 && <span className="muted small">Never: {fp.never.map((id) => TROPE[id]?.label.toLowerCase()).join(', ')}</span>}
      </div>
      {children}
    </Tag>
  );
}

/** Titles that fit a fingerprint, with filters. Leaves out what's in your vault. */
function Matches({ fp }) {
  const { lookup, entries } = useEntries();
  const [media, setMedia] = useState('tv');
  const [opt, setOpt] = useState({ language: '', ended: false, dub: false, gems: false, hideSaved:true, minRating: '' });
  const [res, setRes] = useState(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState(false);
  const key = JSON.stringify([fp.w, fp.never, media, opt]);
  const live = useRef(0);
  async function load(p) {
    const id = live.current;
    setBusy(true);
    try {
      let r = await matchFingerprint(fp, { media, page: p, skip: (i) => opt.hideSaved&&Boolean(lookup(i)), ...opt });
      if (media === 'anime' && opt.dub) {
        await whenDubsReady(r.map((x) => x.item));
        r = r.filter((x) => ['dub', 'partial'].includes(dubOf(x.item)));
      }
      if (id !== live.current) return;
      setRes((old) => {
        const have = makeSavedIndex((p === 1 ? [] : old || []).map(x=>x.item));
        const saved=makeSavedIndex(getStoreEntries());
        const fresh = r.filter((x) => !have.lookup(x.item) && (!opt.hideSaved||!saved.lookup(x.item)));
        if (p > 1 && !fresh.length) setEnd(true);
        return [...(p === 1 ? [] : old || []), ...fresh];
      });
      setPage(p);
      if (p >= 12) setEnd(true);
    } catch {
      if (id === live.current) (setRes((o) => o || []), setEnd(true));
    } finally {
      if (id === live.current) setBusy(false);
    }
  }
  useEffect(() => {
    live.current += 1;
    setRes(null);
    setEnd(false);
    if(entries)load(1);
  }, [key,Boolean(entries)]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setOpt({ ...opt, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <section className="section" id="fp-results" style={{ scrollMarginTop: 80 }}>
      <div className="spread">
        <h2 className="h-section">What fits {fp.id === 'mine' ? 'you' : `“${fp.name}”`}</h2>
        <div className="tabs" role="tablist">
          {[
            ['tv', 'Series & dramas'],
            ['movie', 'Films'],
            ['anime', 'Anime'],
          ].map(([id, l]) => (
            <button key={id} role="tab" aria-selected={media === id} className={`tab-btn ${media === id ? 'on' : ''}`} onClick={() => setMedia(id)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="toolbar">
        {media !== 'anime' && (
          <select className="select" value={opt.language} onChange={set('language')} aria-label="Original language">
            <option value="">Any language</option>
            {LANGUAGES.map(([c, n]) => (
              <option key={c} value={c}>
                {n}
              </option>
            ))}
          </select>
        )}
        <select className="select" value={opt.minRating} onChange={set('minRating')} aria-label="Minimum rating">
          <option value="">Any rating</option>
          {[6, 7, 7.5, 8].map((r) => (
            <option key={r} value={r}>
              Rated {r}+
            </option>
          ))}
        </select>
        {media !== 'movie' && (
          <label className="row small">
            <input type="checkbox" checked={opt.ended} onChange={set('ended')} /> Finished shows only
          </label>
        )}
        {media === 'anime' && (
          <label className="row small">
            <input type="checkbox" checked={opt.dub} onChange={set('dub')} /> English dub
          </label>
        )}
        <label className="row small">
          <input type="checkbox" checked={opt.gems} onChange={set('gems')} /> Hidden gems
        </label>
      </div>
      <label className="discovery-toggle"><input type="checkbox" checked={opt.hideSaved} onChange={set("hideSaved")} /> Hide titles already in my vault</label>
      {!res && (
        <div className="grid-posters">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton" />
          ))}
        </div>
      )}
      {res && !res.length && <p className="muted">Nothing fits yet. Try another type, fewer filters, or a different fingerprint.</p>}
      {res && res.length > 0 && (
        <div className="grid-posters">
          {res.map(({ item, fit, hits }) => (
            <div key={`${item.mediaType}${item.sourceId}`} className="perfect-item">
              <TitleTile item={item} />
              <span className="perfect-why small">
                <b>{Math.round(fit * 100)}% fit</b>
                {hits.length > 0 && <span className="muted"> · {hits.slice(0, 2).map((id) => TROPE[id].label.toLowerCase()).join(', ')}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
      <AutoMore active={Boolean(res?.length) && !end} busy={busy} onMore={() => load(page + 1)} />
    </section>
  );
}

function ExploreFingerprints({ mine, saved, profile }) {
  const all = [...saved.map((s) => ({ ...s, custom: true })), ...PRESETS];
  const [pick, setPick] = useState(all[0]?.id || null);
  const [blend, setBlend] = useState(false);
  const cur = all.find((f) => f.id === pick);
  // "Blend with mine": half this fingerprint, half yours
  const shown = useMemo(() => {
    if (!cur || !blend || !mine) return cur;
    const w = {};
    for (const [id, v] of Object.entries(cur.w)) w[id] = (w[id] || 0) + v / 2;
    for (const [id, v] of Object.entries(mine.w)) w[id] = (w[id] || 0) + v / 2;
    return { ...cur, id: `${cur.id}+mine`, name: `${cur.name} + you`, w, never: [...new Set([...(cur.never || []), ...(mine.never || [])])] };
  }, [cur, blend, mine]);

  return (
    <>
      <div className="fp-grid">
        {all.map((f) => (
          <FingerprintCard key={f.id} fp={f} active={pick === f.id} onClick={() => (setPick(f.id), setTimeout(() => document.getElementById('fp-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60))} />
        ))}
      </div>
      {cur && (
        <div className="row" style={{ gap: 10 }}>
          {mine && (
            <label className="row small">
              <input type="checkbox" checked={blend} onChange={(e) => setBlend(e.target.checked)} /> Blend with my fingerprint
            </label>
          )}
          {cur.custom && (
            <button className="btn sm ghost" onClick={() => savePrefs(profile, { fingerprints: saved.filter((s) => s.id !== cur.id) }).then(() => (setPick(PRESETS[0].id), toast('Deleted')))}>
              Delete “{cur.name}”
            </button>
          )}
        </div>
      )}
      {shown && <Matches key={shown.id} fp={shown} />}
    </>
  );
}

function MakeFingerprint({ start, saved, profile, onSaved }) {
  const [w, setW] = useState(() => (start ? { ...start.w } : { revenge: 0.8, twist: 0.6 }));
  const [never, setNever] = useState(() => start?.never || []);
  const [name, setName] = useState('');
  const [run, setRun] = useState(null);
  const toggle = (id) => {
    if (w[id] != null) {
      const n = { ...w };
      delete n[id];
      setW(n);
      setNever([...never, id]);
    } else if (never.includes(id)) setNever(never.filter((x) => x !== id));
    else setW({ ...w, [id]: 0.7 });
  };
  const fp = { id: 'custom', name: name.trim() || 'My fingerprint', w, never };

  async function save() {
    if (!Object.keys(w).length) return toast('Pick at least one story element');
    const n = name.trim() || `My fingerprint ${saved.length + 1}`;
    await savePrefs(profile, { fingerprints: [{ id: `c${Date.now()}`, name: n, w, never }, ...saved].slice(0, 12) });
    toast(`Saved “${n}”`);
    onSaved?.();
  }

  return (
    <>
      <section className="panel stack" style={{ padding: 20 }}>
        <p className="muted small">Tap a story element to add it, again to make it a never, and once more to clear it. Then set how much each one matters.</p>
        <div className="chips wrap trope-chips">
          {TROPES.map((t) => (
            <button key={t.id} className={`chip ${w[t.id] != null ? 'on' : ''} ${never.includes(t.id) ? 'never' : ''}`} onClick={() => toggle(t.id)} aria-pressed={w[t.id] != null || never.includes(t.id)}>
              {w[t.id] != null ? '✓ ' : never.includes(t.id) ? '✕ ' : ''}
              {t.label}
            </button>
          ))}
        </div>
        {Object.keys(w).length > 0 && (
          <div className="fp-sliders">
            {Object.entries(w).map(([id, v]) => (
              <label key={id} className="fp-slider">
                <span className="small">{TROPE[id].label}</span>
                <input type="range" min="10" max="100" step="5" value={Math.round(v * 100)} onChange={(e) => setW({ ...w, [id]: Number(e.target.value) / 100 })} aria-label={`How much ${TROPE[id].label} matters`} />
                <span className="muted small">{Math.round(v * 100)}</span>
              </label>
            ))}
          </div>
        )}
        <div className="row">
          <input className="input" style={{ flex: '1 1 200px', width: 'auto' }} placeholder="Name it (e.g. Sunday revenge night)" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          <button className="btn primary" onClick={() => setRun({ ...fp, w: { ...w }, never: [...never], id: `run${Date.now()}` })} disabled={!Object.keys(w).length}>
            Find what fits
          </button>
          <button className="btn" onClick={save}>
            Save fingerprint
          </button>
        </div>
      </section>
      <FingerprintCard fp={fp} big />
      {run && <Matches key={run.id} fp={run} />}
    </>
  );
}
