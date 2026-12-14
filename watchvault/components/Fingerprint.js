'use client';

import { useEffect, useState } from 'react';
import { TROPE, cachedTags, tagsFor } from '@/lib/tags';

/** A title's story fingerprint: its strongest story elements as bars, from AniList tags or TMDB keywords. */
export default function Fingerprint({ item, max = 6 }) {
  const [t, setT] = useState(() => (item ? cachedTags(item) : null));
  useEffect(() => {
    if (!item || t) return;
    let live = true;
    tagsFor(item).then((v) => live && setT(v));
    return () => {
      live = false;
    };
  }, [item]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return null;
  const top = Object.entries(t.tropes || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, max);
  if (!top.length) return null;
  return (
    <div className="fingerprint" aria-label="Story fingerprint">
      <span className="field-label">Story fingerprint</span>
      {top.map(([id, v]) => (
        <div key={id} className="fp-row">
          <span className="small">{TROPE[id].label}</span>
          <span className="fp-bar" aria-hidden="true">
            <i style={{ width: `${Math.round(v * 100)}%` }} />
          </span>
        </div>
      ))}
      <span className="muted small">{item.source === 'anilist' ? 'From AniList tags' : 'From TMDB keywords'}</span>
    </div>
  );
}
