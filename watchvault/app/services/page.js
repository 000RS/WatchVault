'use client';

import { ChapterHeading } from '@/components/EditorialWorkspace';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useEntries, saveProfile } from '@/lib/store';
import { streamingFor, streamingServices } from '@/lib/catalog';
import { devicePref, setDevicePref } from '@/lib/prefs';
import { isScreen } from '@/lib/categories';
import Poster from '@/components/Poster';
import { toast } from '@/lib/toast';

/** Which services carry the most of what you want to watch, what each costs you per title, and what to rotate to next. */
export default function ServicesPage() {
  const { entries, profile } = useEntries();
  const mine = new Set(profile?.services || []);
  const [scope, setScope] = useState('plan'); // plan | plan+watching
  const [map, setMap] = useState(null);
  const [progress, setProgress] = useState(null);
  const [all, setAll] = useState([]);
  const [prices, setPrices] = useState(() => devicePref('prices', {}));
  const [open, setOpen] = useState(null);

  const pool = useMemo(() => (entries || []).filter((e) => isScreen(e) && e.source === 'tmdb' && (e.status === 'plan' || (scope !== 'plan' && e.status === 'watching'))), [entries, scope]);

  useEffect(() => {
    streamingServices('tv').then(setAll).catch(() => {});
  }, []);
  useEffect(() => {
    if (!pool.length) return setMap(new Map());
    let live = true;
    setMap(null);
    streamingFor(pool, (d, t) => live && setProgress(t ? { d, t } : null)).then((m) => live && (setMap(m), setProgress(null)));
    return () => {
      live = false;
    };
  }, [pool]);

  const rows = useMemo(() => {
    if (!map) return [];
    const by = new Map();
    for (const e of pool) {
      for (const p of map.get(`${e.media_type}:${e.source_id}`) || []) {
        const r = by.get(p.id) || { ...p, titles: [] };
        r.titles.push(e);
        by.set(p.id, r);
      }
    }
    return [...by.values()].sort((a, b) => b.titles.length - a.titles.length);
  }, [map, pool]);

  const covered = new Set(rows.filter((r) => mine.has(r.id)).flatMap((r) => r.titles.map((t) => t.id)));
  const nowhere = map ? pool.filter((e) => !(map.get(`${e.media_type}:${e.source_id}`) || []).length) : [];
  // Best next service: the one that adds the most titles you can't already stream
  const next = rows.filter((r) => !mine.has(r.id)).map((r) => ({ ...r, adds: r.titles.filter((t) => !covered.has(t.id)).length })).sort((a, b) => b.adds - a.adds)[0];

  async function toggle(id, name) {
    const set = new Set(mine);
    set.has(id) ? set.delete(id) : set.add(id);
    try {
      await saveProfile({ services: [...set] });
      toast(set.has(id) ? `${name} added to your services` : `${name} removed`);
    } catch (e) {
      toast(e.message, { kind: 'error' });
    }
  }
  const setPrice = (id, v) => {
    const p = { ...prices, [id]: v };
    setPrices(p);
    setDevicePref('prices', p);
  };

  return (
    <>
      <ChapterHeading>
        <div className="head-text">
          <h1 className="h-page">My services</h1>
          <p className="muted">Which streaming services carry what you want to watch, in your country. Prices stay on this device.</p>
        </div>
        <div className="tabs" role="tablist">
          <button role="tab" className={`tab-btn ${scope === 'plan' ? 'on' : ''}`} onClick={() => setScope('plan')}>
            Plan to watch
          </button>
          <button role="tab" className={`tab-btn ${scope !== 'plan' ? 'on' : ''}`} onClick={() => setScope('both')}>
            + Watching
          </button>
        </div>
      </ChapterHeading>

      {!pool.length && <p className="notice">Nothing in Plan to watch yet. Save a few films or series and come back.</p>}
      {progress && (
        <div className="stack-sm">
          <p className="muted">
            Checking where {progress.t} titles stream… {progress.d} done
          </p>
          <div className="progressbar">
            <i style={{ width: `${(progress.d / Math.max(progress.t, 1)) * 100}%` }} />
          </div>
        </div>
      )}

      {map && pool.length > 0 && (
        <>
          <div className="doctor-summary">
            <div className="doctor-stat">
              <b>{covered.size}</b>
              <span className="muted small">of {pool.length} you can stream now</span>
            </div>
            <div className={`doctor-stat ${nowhere.length ? 'warn' : ''}`}>
              <b>{nowhere.length}</b>
              <span className="muted small">not streaming anywhere here</span>
            </div>
            {next && next.adds > 0 && (
              <div className="doctor-stat warn">
                <b>{next.name}</b>
                <span className="muted small">would add {next.adds} more. A month of it clears the most.</span>
              </div>
            )}
          </div>

          <section className="section">
            <h2 className="h-section">Services ranked by your watchlist</h2>
            <div className="group">
              {rows.map((r) => {
                const price = Number(prices[r.id]) || 0;
                return (
                  <div key={r.id} className={`group-row svc-row ${mine.has(r.id) ? 'mine' : ''}`}>
                    <span className="row svc-name">
                      {r.logo && <img src={r.logo} alt="" width="32" height="32" className="svc-logo" />}
                      <span className="stack-sm">
                        <b>{r.name}</b>
                        <span className="muted small">
                          {r.titles.length} {r.titles.length === 1 ? 'title' : 'titles'}
                          {price ? ` · $${(price / r.titles.length).toFixed(2)} a title for a month` : ''}
                        </span>
                      </span>
                    </span>
                    <span className="svc-bar" aria-hidden="true">
                      <i style={{ width: `${(r.titles.length / rows[0].titles.length) * 100}%` }} />
                    </span>
                    <span className="row" style={{ gap: 6 }}>
                      <input className="input svc-price" inputMode="decimal" placeholder="$/month" value={prices[r.id] || ''} onChange={(e) => setPrice(r.id, e.target.value.replace(/[^\d.]/g, '').slice(0, 6))} aria-label={`${r.name} price per month`} />
                      <button className="btn sm ghost" onClick={() => setOpen(open === r.id ? null : r.id)}>
                        {open === r.id ? 'Hide' : 'Titles'}
                      </button>
                      <button className={`btn sm ${mine.has(r.id) ? 'primary' : ''}`} onClick={() => toggle(r.id, r.name)}>
                        {mine.has(r.id) ? 'I have it' : 'I don’t'}
                      </button>
                    </span>
                    {open === r.id && (
                      <div className="svc-titles">
                        {r.titles.map((t) => (
                          <span key={t.id} className="svc-title">
                            <Poster src={t.poster_url} title={t.title} size="sm" />
                            <span className="small">{t.title}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {!rows.length && <p className="muted">None of these titles stream in your country right now.</p>}
          </section>

          {nowhere.length > 0 && (
            <section className="section">
              <h2 className="h-section">Not streaming here right now</h2>
              <p className="muted small">Available to rent or buy, in cinemas, or not in your country yet. Release radar tells you when that changes.</p>
              <div className="chips wrap">
                {nowhere.slice(0, 40).map((e) => (
                  <span key={e.id} className="pill">
                    {e.title}
                  </span>
                ))}
              </div>
            </section>
          )}
          {all.length > 0 && (
            <p className="muted small">
              Have a service that isn&apos;t listed? Add it in <Link href="/settings" className="link">Settings</Link>. Where-to-watch data comes from JustWatch via TMDB.
            </p>
          )}
        </>
      )}
    </>
  );
}

