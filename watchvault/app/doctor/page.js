'use client';

import { ChapterHeading } from '@/components/EditorialWorkspace';

import { useMemo, useState } from 'react';
import { useEntries } from '@/lib/store';
import { examine, fixBehind, fixOver, fixPlanned, mergePair, pairKey } from '@/lib/doctor';
import { fillDetails } from '@/lib/actions';
import { prefsOf, savePrefs } from '@/lib/prefs';
import { statusLabel } from '@/lib/categories';
import { flagOf } from '@/components/Tiles';
import Poster from '@/components/Poster';
import LinkAnimeBanner from '@/components/LinkAnimeBanner';
import { BulkSheet } from '@/components/BulkEdit';
import { Icon } from '@/components/Icons';
import { toast } from '@/lib/toast';

const line = (e) => [e.year, flagOf(e.origin_country), statusLabel(e), e.episodes_watched ? `${e.episodes_watched}${e.total_episodes ? ` of ${e.total_episodes}` : ''} eps` : null, e.rating != null ? `${e.rating}/10` : null, e.source === 'anilist' ? 'AniList copy' : null].filter(Boolean).join(' · ');

export default function DoctorPage() {
  const { entries, profile } = useEntries();
  const ignore = prefsOf(profile).doctorIgnore || [];
  const r = useMemo(() => examine(entries || [], { ignore }), [entries, ignore.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = useState('');
  const [steps, setSteps] = useState(null);

  async function run(key, fn, msg) {
    setBusy(key);
    try {
      await fn();
      toast(msg);
    } catch (e) {
      toast(e.message, { kind: 'error' });
    } finally {
      setBusy('');
    }
  }

  if (!entries) return <div className="skeleton" style={{ height: 300, aspectRatio: 'auto' }} />;
  const clean = !r.issues;

  return (
    <>
      <ChapterHeading>
        <div className="head-text">
          <h1 className="h-page">Vault Doctor</h1>
          <p className="muted">Checks your {entries.length.toLocaleString()} titles for copies, wrong progress and missing details. Nothing changes until you press a button.</p>
        </div>
      </ChapterHeading>

      <div className="doctor-summary">
        {[
          ['Possible copies', r.duplicates.length],
          ['Progress to fix', r.over.length + r.behind.length + r.planned.length],
          ['Missing details', r.missing.length],
          ['Anime to update', r.anime.length],
          ['Finished, not rated', r.unrated.length],
        ].map(([label, n]) => (
          <div key={label} className={`doctor-stat ${n ? 'warn' : ''}`}>
            <b>{n}</b>
            <span className="muted small">{label}</span>
          </div>
        ))}
      </div>
      {clean && <p className="notice">Your vault is in good shape: no copies, no progress problems, nothing missing.</p>}

      {r.duplicates.length > 0 && (
        <section className="section">
          <h2 className="h-section">Possible copies</h2>
          <p className="muted">Same name and year, so probably one title saved twice. Merging keeps the furthest progress, the better status, and every rating, note and tag. Not the same? Say so and it won&apos;t ask again.</p>
          <div className="stack-sm">
            {r.duplicates.slice(0, 40).map(([keep, drop]) => (
              <div key={pairKey(keep, drop)} className="panel doctor-pair">
                {[keep, drop].map((e, i) => (
                  <div key={e.id} className="doctor-copy">
                    <Poster src={e.poster_url} title={e.title} size="sm" />
                    <span className="stack-sm">
                      <span className="kicker">{i ? 'Merge in' : 'Keep'}</span>
                      <b>{e.title}</b>
                      <span className="muted small">{line(e)}</span>
                    </span>
                  </div>
                ))}
                <div className="row doctor-actions">
                  <button className="btn sm primary" disabled={!!busy} onClick={() => run(keep.id, () => mergePair(keep, drop), `Merged into ${keep.title}`)}>
                    Merge
                  </button>
                  <button className="btn sm ghost" onClick={() => savePrefs(profile, { doctorIgnore: [...ignore, pairKey(keep, drop)] }).then(() => toast('Kept both'))}>
                    They&apos;re different
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {r.over.length + r.behind.length + r.planned.length > 0 && (
        <section className="section">
          <h2 className="h-section">Progress to fix</h2>
          <div className="group">
            {r.over.length > 0 && (
              <Check title={`${r.over.length} with more episodes than the show has`} hint="Usually a season count that changed. Fixing sets them to the show's length." list={r.over} action="Fix" busy={busy === 'over'} onFix={() => run('over', () => fixOver(r.over), 'Episode counts fixed')} />
            )}
            {r.behind.length > 0 && (
              <Check title={`${r.behind.length} marked Completed but not every episode ticked`} hint="Fixing ticks every episode, so your hours and stats count them." list={r.behind} action="Tick all episodes" busy={busy === 'behind'} onFix={() => run('behind', () => fixBehind(r.behind), 'Episodes ticked')} />
            )}
            {r.planned.length > 0 && (
              <Check title={`${r.planned.length} in Plan to watch with episodes watched`} hint="You've started these. Fixing moves them to Watching." list={r.planned} action="Move to Watching" busy={busy === 'planned'} onFix={() => run('planned', () => fixPlanned(r.planned), 'Moved to Watching')} />
            )}
          </div>
        </section>
      )}

      {r.missing.length > 0 && (
        <section className="section">
          <h2 className="h-section">Missing details</h2>
          <div className="group">
            <Check
              title={`${r.missing.length} without a poster, year or genres`}
              hint="Fetching them again fills what's missing. Your status, progress and notes stay."
              list={r.missing}
              action="Fetch details"
              busy={busy === 'missing'}
              onFix={() => run('missing', async () => { for (const e of r.missing.slice(0, 60)) await fillDetails(e, { force: true }); }, 'Details refreshed')}
            />
          </div>
        </section>
      )}

      {r.anime.length > 0 && (
        <section className="section">
          <h2 className="h-section">Anime saved one season at a time</h2>
          <LinkAnimeBanner />
        </section>
      )}

      {r.unrated.length > 0 && (
        <section className="section">
          <h2 className="h-section">Finished, not rated</h2>
          <div className="group">
            <Check title={`${r.unrated.length} finished titles without a rating`} hint="Ratings make Taste, Perfect watch and your stats much sharper. Rate them one by one, skipping any you like." list={r.unrated} action="Rate one by one" onFix={() => setSteps(r.unrated.slice(0, 50).map((e) => e.id))} />
          </div>
        </section>
      )}
      {steps && <BulkSheet open ids={steps} onClose={() => setSteps(null)} onDone={() => setSteps(null)} />}
    </>
  );
}

function Check({ title, hint, list, action, onFix, busy }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="group-row doctor-check">
      <div className="stack-sm" style={{ flex: 1, minWidth: 0 }}>
        <b>{title}</b>
        <span className="muted small">{hint}</span>
        {open && (
          <ul className="doctor-list">
            {list.slice(0, 30).map((e) => (
              <li key={e.id}>
                {e.title} <span className="muted small">{line(e)}</span>
              </li>
            ))}
            {list.length > 30 && <li className="muted small">and {list.length - 30} more</li>}
          </ul>
        )}
      </div>
      <div className="row">
        <button className="btn sm ghost" onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Show'}
        </button>
        <button className="btn sm primary" disabled={busy} onClick={onFix}>
          {busy ? 'Working…' : action}
        </button>
      </div>
    </div>
  );
}

