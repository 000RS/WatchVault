'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Shelf from './Shelf';
import { useEntries } from '@/lib/store';
import { findByTropes, learnable, storyTaste, tagsForMany } from '@/lib/tags';
import { isScreen } from '@/lib/categories';

/** Taste Engine 2.0: the story elements you love and avoid, learned from your ratings, drops and favourites. */
export default function StoryTaste() {
  const { entries } = useEntries();
  const [tags, setTags] = useState(null);
  const [progress, setProgress] = useState(null);
  const pool = useMemo(() => learnable(entries || []).slice(0, 150), [entries]);

  useEffect(() => {
    if (!pool.length) return;
    let live = true;
    tagsForMany(pool, (d, t) => live && t > 8 && setProgress({ d, t })).then((m) => live && (setTags(m), setProgress(null)));
    return () => {
      live = false;
    };
  }, [pool.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const taste = useMemo(() => (tags ? storyTaste(pool, tags) : null), [tags, pool]);
  // Where to look for picks: the kinds of screen you actually watch
  const media = useMemo(() => {
    const c = { tv: 0, movie: 0, anime: 0 };
    for (const e of entries || []) if (isScreen(e) && e.status !== 'plan') c[e.category === 'anime' ? 'anime' : e.media_type === 'movie' ? 'movie' : 'tv'] += 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1]).filter(([, n]) => n > 0).map(([m]) => m);
  }, [entries]);

  if (!pool.length)
    return (
      <section className="panel stack" style={{ padding: 20 }}>
        <h2 className="h-section">Your story taste</h2>
        <p className="muted">Rate a few things you&apos;ve finished (or drop what you didn&apos;t like) and this learns which story elements you love.</p>
      </section>
    );

  return (
    <section className="panel stack story-taste" style={{ padding: 22 }}>
      <div className="spread">
        <h2 className="h-section">What you love in a story</h2>
        <Link href="/perfect" className="btn sm">
          Build a perfect watch
        </Link>
      </div>
      {!taste && (
        <div className="stack-sm">
          <p className="muted small">Reading the story elements of {pool.length} titles you&apos;ve rated, finished or dropped{progress ? ` · ${progress.d} of ${progress.t}` : ''}. This happens once; after that it&apos;s instant.</p>
          <div className="progressbar">
            <i style={{ width: `${progress ? (progress.d / progress.t) * 100 : 8}%` }} />
          </div>
        </div>
      )}
      {taste && (
        <>
          {!taste.loved.length && <p className="muted">Not enough yet. Rate more of what you finish and this fills in.</p>}
          <div className="trope-grid">
            {taste.loved.slice(0, 8).map((t) => (
              <div key={t.id} className="trope-card">
                <b>{t.label}</b>
                <span className="fp-bar" aria-hidden="true">
                  <i style={{ width: `${Math.min(100, (t.score / taste.loved[0].score) * 100)}%` }} />
                </span>
                <span className="muted small">{t.titles.length ? `Like ${t.titles.slice(0, 3).join(', ')}` : `${t.n} of your titles`}</span>
              </div>
            ))}
          </div>
          {taste.avoid.length > 0 && (
            <p className="small">
              <span className="muted">Tends to put you off: </span>
              {taste.avoid.slice(0, 5).map((t) => t.label.toLowerCase()).join(', ')}
            </p>
          )}
          {taste.loved.slice(0, 3).map((t, i) => {
            const m = media[i % Math.max(1, media.length)] || 'tv';
            const other = media.find((x) => x !== m);
            return (
              <div key={t.id} className="stack">
                <Shelf
                  title={`Because you love ${t.label.toLowerCase()}`}
                  subtitle={m === 'anime' ? 'Anime' : m === 'movie' ? 'Films' : 'Series and dramas'}
                  hideAdded
                  load={() => findByTropes({ must: [t.id], never: taste.avoid.slice(0, 2).map((a) => a.id), media: m })}
                />
                {i === 0 && other && (
                  <Shelf
                    title={`${t.label} beyond ${m === 'anime' ? 'anime' : m === 'movie' ? 'films' : 'series'}`}
                    subtitle={`The same kind of story, in ${other === 'anime' ? 'anime' : other === 'movie' ? 'films' : 'series and dramas'}`}
                    hideAdded
                    load={() => findByTropes({ must: [t.id], media: other })}
                  />
                )}
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}
