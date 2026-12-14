'use client';

import { useEffect, useMemo, useState } from 'react';
import { useEntries } from '@/lib/store';
import { LANGUAGES } from '@/lib/catalog';
import { TROPES, TROPE, findByTropes, learnable, storyTaste, tagsForMany, cachedTags } from '@/lib/tags';
import { dubOf, whenDubsReady } from '@/lib/dubs';
import { prefsOf, savePrefs } from '@/lib/prefs';
import { TitleTile } from '@/components/Tiles';
import Shelf from '@/components/Shelf';
import { toast } from '@/lib/toast';

const MEDIA = [
  ['tv', 'Series & dramas'],
  ['movie', 'Films'],
  ['anime', 'Anime'],
];
const EMPTY = { media: 'tv', must: [], never: [], language: '', ended: false, dub: false, gems: false, minRating: '', fromYear: '', maxEpisodes: '', maxRuntime: '', hideMine: true };

/** Build My Perfect Watch: must-haves, never-agains and hard limits, ranked by how well each title fits. */
export default function PerfectPage() {
  const { entries, lookup, profile } = useEntries();
  const presets = prefsOf(profile).perfect || [];
  const [f, setF] = useState(EMPTY);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState(new Map());
  const [page, setPage] = useState(1);

  // Your story taste, if it's been worked out on the Taste page (cached tags only: no waiting here)
  const taste = useMemo(() => {
    const pool = learnable(entries || []).slice(0, 150);
    const m = new Map(pool.map((e) => [`${e.source}:${e.media_type}:${e.source_id}`, cachedTags(e)]).filter(([, v]) => v));
    return m.size >= 5 ? storyTaste(pool, m) : null;
  }, [entries]);
  const loved = new Set((taste?.loved || []).slice(0, 6).map((t) => t.id));

  const cycle = (id) => {
    const must = f.must.includes(id), never = f.never.includes(id);
    if (!must && !never) setF({ ...f, must: [...f.must, id] });
    else if (must) setF({ ...f, must: f.must.filter((x) => x !== id), never: [...f.never, id] });
    else setF({ ...f, never: f.never.filter((x) => x !== id) });
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function search(p = 1) {
    setBusy(true);
    if (p === 1) setRes(null);
    try {
      let items = await findByTropes({ ...f, page: p }).catch(async (e) => {
        // A tag the anime database doesn't know: try again without the exclusions
        if (f.media === 'anime' && f.never.length) return findByTropes({ ...f, never: [], page: p });
        throw e;
      });
      if (f.hideMine) items = items.filter((i) => !lookup(i));
      if (f.media === 'anime' && f.dub) {
        await whenDubsReady(items);
        items = items.filter((i) => ['dub', 'partial'].includes(dubOf(i)));
      }
      // How well each fits: must-haves it carries (and how strongly), minus anything on the never list
      const tagMap = f.media === 'anime' ? null : await tagsForMany(items.slice(0, 30));
      const fit = new Map();
      for (const i of items) {
        const tr = i.tropes || tagMap?.get(`${i.source}:${i.mediaType}:${i.sourceId}`)?.tropes || {};
        const hits = f.must.filter((id) => tr[id]);
        const bad = f.never.filter((id) => tr[id]);
        const bonus = Object.keys(tr).filter((id) => loved.has(id) && !f.must.includes(id));
        fit.set(i, { hits, bad, bonus, score: hits.reduce((a, id) => a + tr[id], 0) * 2 + bonus.length * 0.3 - bad.length * 3 + (i.rating || 0) / 10 });
      }
      items = items.filter((i) => !fit.get(i).bad.length).sort((a, b) => fit.get(b).score - fit.get(a).score);
      setWhy((w) => new Map([...(p === 1 ? [] : w), ...[...fit].map(([i, v]) => [`${i.mediaType}:${i.sourceId}`, v])]));
      setRes((r) => (p === 1 ? items : [...(r || []), ...items.filter((i) => !(r || []).some((x) => x.sourceId === i.sourceId))]));
      setPage(p);
    } catch (e) {
      toast(e.message || 'Search failed', { kind: 'error' });
      setRes((r) => r || []);
    } finally {
      setBusy(false);
    }
  }

  async function savePreset() {
    const name = window.prompt('Name this search', [f.must.map((id) => TROPE[id].label).join(' + '), MEDIA.find((m) => m[0] === f.media)[1]].filter(Boolean).join(', ').slice(0, 40));
    if (!name) return;
    await savePrefs(profile, { perfect: [{ name, f }, ...presets.filter((p) => p.name !== name)].slice(0, 8) });
    toast('Saved');
  }

  useEffect(() => {
    if (taste && !f.must.length && !res) setF((x) => ({ ...x, must: [...loved].slice(0, 2) }));
  }, [taste]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <header className="page-head">
        <div className="head-text">
          <h1 className="h-page">Perfect watch</h1>
          <p className="muted">Say what it must have, what it must never have, and your limits. Tap a story element once for must have, twice for never.</p>
        </div>
      </header>

      {presets.length > 0 && (
        <div className="chips wrap" aria-label="Saved searches">
          {presets.map((p) => (
            <button key={p.name} className="chip" onClick={() => (setF({ ...EMPTY, ...p.f }), setRes(null))}>
              ★ {p.name}
            </button>
          ))}
        </div>
      )}

      <section className="panel stack perfect-form" style={{ padding: 20 }}>
        <div className="tabs" role="tablist">
          {MEDIA.map(([id, l]) => (
            <button key={id} role="tab" aria-selected={f.media === id} className={`tab-btn ${f.media === id ? 'on' : ''}`} onClick={() => setF({ ...f, media: id, dub: id === 'anime' ? f.dub : false })}>
              {l}
            </button>
          ))}
        </div>

        <div className="field-block">
          <span className="field-label">Story elements {loved.size > 0 && <span className="muted small">· ♥ = ones you love</span>}</span>
          <div className="chips wrap trope-chips">
            {TROPES.filter((t) => f.media === 'anime' ? true : t.id !== 'isekai').map((t) => {
              const must = f.must.includes(t.id), never = f.never.includes(t.id);
              return (
                <button key={t.id} className={`chip ${must ? 'on' : ''} ${never ? 'never' : ''}`} onClick={() => cycle(t.id)} aria-pressed={must || never} title={must ? 'Must have (tap for never)' : never ? 'Never (tap to clear)' : 'Tap: must have'}>
                  {must ? '✓ ' : never ? '✕ ' : loved.has(t.id) ? '♥ ' : ''}
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="toolbar">
          {f.media !== 'anime' && (
            <select className="select" value={f.language} onChange={set('language')} aria-label="Original language">
              <option value="">Any language</option>
              {LANGUAGES.map(([c, n]) => (
                <option key={c} value={c}>
                  {n}
                </option>
              ))}
            </select>
          )}
          <select className="select" value={f.minRating} onChange={set('minRating')} aria-label="Minimum rating">
            <option value="">Any rating</option>
            {[6, 7, 7.5, 8].map((r) => (
              <option key={r} value={r}>
                Rated {r}+
              </option>
            ))}
          </select>
          <select className="select" value={f.fromYear} onChange={set('fromYear')} aria-label="From year">
            <option value="">Any year</option>
            {[2020, 2015, 2010, 2000, 1990].map((y) => (
              <option key={y} value={y}>
                {y} or later
              </option>
            ))}
          </select>
          {f.media === 'movie' ? (
            <select className="select" value={f.maxRuntime} onChange={set('maxRuntime')} aria-label="Longest film">
              <option value="">Any length</option>
              {[100, 120, 150].map((m) => (
                <option key={m} value={m}>
                  Under {m} min
                </option>
              ))}
            </select>
          ) : f.media === 'anime' ? (
            <select className="select" value={f.maxEpisodes} onChange={set('maxEpisodes')} aria-label="Most episodes">
              <option value="">Any length</option>
              {[13, 26, 50].map((m) => (
                <option key={m} value={m}>
                  Up to {m} episodes
                </option>
              ))}
            </select>
          ) : null}
        </div>
        <div className="row" style={{ gap: 18 }}>
          {f.media !== 'movie' && (
            <label className="row small">
              <input type="checkbox" checked={f.ended} onChange={set('ended')} /> Finished shows only
            </label>
          )}
          {f.media === 'anime' && (
            <label className="row small">
              <input type="checkbox" checked={f.dub} onChange={set('dub')} /> English dub
            </label>
          )}
          <label className="row small">
            <input type="checkbox" checked={f.gems} onChange={set('gems')} /> Hidden gems only
          </label>
          <label className="row small">
            <input type="checkbox" checked={f.hideMine} onChange={set('hideMine')} /> Skip what&apos;s in my vault
          </label>
        </div>
        <div className="row">
          <button className="btn primary" disabled={busy} onClick={() => search(1)}>
            {busy && !res ? 'Looking…' : 'Find my perfect watch'}
          </button>
          <button className="btn ghost" onClick={savePreset}>
            Save this search
          </button>
          {(f.must.length > 0 || f.never.length > 0) && (
            <button className="btn ghost" onClick={() => setF({ ...f, must: [], never: [] })}>
              Clear elements
            </button>
          )}
        </div>
      </section>

      {res && (
        <section className="section">
          <h2 className="h-section">
            {res.length ? `${res.length} that fit` : 'Nothing fits all of that'} <span className="muted small">best fit first</span>
          </h2>
          {!res.length && <p className="muted">Try fewer must-haves, a wider rating or year, or switch off Hidden gems.</p>}
          <div className="grid-posters">
            {res.map((i) => {
              const w = why.get(`${i.mediaType}:${i.sourceId}`);
              return (
                <div key={`${i.mediaType}${i.sourceId}`} className="perfect-item">
                  <TitleTile item={i} />
                  {w && (w.hits.length > 0 || w.bonus.length > 0) && (
                    <span className="perfect-why small">
                      {w.hits.map((id) => TROPE[id].label).join(' · ')}
                      {w.bonus.length > 0 && <span className="muted">{w.hits.length ? ' · ' : ''}♥ {TROPE[w.bonus[0]].label.toLowerCase()}</span>}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {res.length > 0 && (
            <button className="btn" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => search(page + 1)}>
              {busy ? 'Loading…' : 'Show more'}
            </button>
          )}
        </section>
      )}

      {!res && taste?.loved?.length > 0 && (
        <Shelf
          title="Hidden gems for you"
          subtitle={`Highly rated, little known, with ${taste.loved[0].label.toLowerCase()}`}
          hideAdded
          load={() => findByTropes({ must: [taste.loved[0].id], never: taste.avoid.slice(0, 2).map((a) => a.id), media: 'tv', gems: true })}
        />
      )}
      {!res && !taste && <p className="muted small">Tip: open Taste once and Perfect watch learns which story elements you love, marking them ♥ here.</p>}
    </>
  );
}
