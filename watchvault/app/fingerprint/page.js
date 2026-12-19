'use client';

import { useEffect, useMemo, useState } from 'react';
import { useEntries } from '@/lib/store';
import { LANGUAGES } from '@/lib/catalog';
import { PRESETS, TROPE, TROPES, fingerprintFromTaste, learnable, matchFingerprint, storyTaste, tagsForMany } from '@/lib/tags';
import { dubOf, whenDubsReady } from '@/lib/dubs';
import { prefsOf, savePrefs } from '@/lib/prefs';
import { TitleTile } from '@/components/Tiles';
import { toast } from '@/lib/toast';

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

  // Your fingerprint is learned from what you've rated, finished, dropped and favourited
  const pool = useMemo(() => learnable(entries || []).slice(0, 150), [entries]);
  const [tags, setTags] = useState(null);
  const [progress, setProgress] = useState(null);
  useEffect(() => {
    if (!pool.length) return;
    let live = true;
    tagsForMany(pool, (d, t) => live && t > 8 && setProgress({ d, t })).then((m) => live && (setTags(m), setProgress(null)));
    return () => {
      live = false;
    };
  }, [pool.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const taste = useMemo(() => (tags ? storyTaste(pool, tags) : null), [tags, pool]);
  const mine = useMemo(() => fingerprintFromTaste(taste), [taste]);
  const saved = prefsOf(profile).fingerprints || [];

  return (
    <>
      <header className="page-head">
        <div className="head-text">
          <h1 className="h-page">Story Fingerprint</h1>
          <p className="muted">Every story has a fingerprint: the elements it&apos;s made of. Yours comes from what you love. Explore others, or make your own, and see what fits.</p>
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
          {!pool.length && <p className="notice">Rate a few things you&apos;ve finished, or drop what you didn&apos;t like, and your fingerprint appears here.</p>}
          {pool.length > 0 && !taste && (
            <div className="stack-sm">
              <p className="muted small">Reading the story elements of {pool.length} titles{progress ? ` · ${progress.d} of ${progress.t}` : ''}. This happens once; after that it&apos;s instant.</p>
              <div className="progressbar">
                <i style={{ width: `${progress ? (progress.d / progress.t) * 100 : 8}%` }} />
              </div>
            </div>
          )}
          {taste && !mine && <p className="notice">Not enough to draw it yet. Rate more of what you finish and it fills in.</p>}
          {mine && (
            <>
              <FingerprintCard fp={mine} big>
                {taste.loved.slice(0, 4).map((t) => (
                  <p key={t.id} className="muted small fp-why">
                    <b>{t.label}</b>: {t.titles.length ? `like ${t.titles.slice(0, 3).join(', ')}` : `${t.n} of your titles`}
                  </p>
                ))}
                {taste.avoid.length > 0 && <p className="small">Puts you off: {taste.avoid.slice(0, 4).map((t) => t.label.toLowerCase()).join(', ')}</p>}
              </FingerprintCard>
              <Matches fp={mine} />
            </>
          )}
        </>
      )}

      {tab === 'explore' && <ExploreFingerprints mine={mine} saved={saved} profile={profile} />}
      {tab === 'make' && <MakeFingerprint start={mine} saved={saved} profile={profile} onSaved={() => setTab('explore')} />}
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
  const { lookup } = useEntries();
  const [media, setMedia] = useState('tv');
  const [opt, setOpt] = useState({ language: '', ended: false, dub: false, gems: false, minRating: '' });
  const [res, setRes] = useState(null);
  const key = JSON.stringify([fp.w, fp.never, media, opt]);
  useEffect(() => {
    let live = true;
    setRes(null);
    (async () => {
      let r = await matchFingerprint(fp, { media, skip: (i) => Boolean(lookup(i)), ...opt });
      if (media === 'anime' && opt.dub) {
        await whenDubsReady(r.map((x) => x.item));
        r = r.filter((x) => ['dub', 'partial'].includes(dubOf(x.item)));
      }
      if (live) setRes(r);
    })().catch(() => live && setRes([]));
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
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
