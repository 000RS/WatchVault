'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useEntries } from '@/lib/store';
import { searchSimilarity, recoveryThreshold } from '@/lib/searchRecovery.mjs';
import { statusLabel } from '@/lib/categories';
import Poster from './Poster';
import { DetailSheet, flagOf } from './Tiles';
import { Icon } from './Icons';

const norm = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/**
 * Ctrl/⌘ K or "/" from anywhere: jump to a title in your vault, a page, or search Explore.
 * `pages` = [{ href, label }].
 */
export default function QuickJump({ pages }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const [entry, setEntry] = useState(null);
  const input = useRef(null);
  const router = useRouter();
  const { entries } = useEntries();

  useEffect(() => {
    const key = (e) => {
      const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    const fromButton = () => setOpen(true);
    window.addEventListener('keydown', key);
    window.addEventListener('wv:quickjump', fromButton);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('wv:quickjump', fromButton);
    };
  }, []);
  useEffect(() => {
    if (open) {
      setQ('');
      setI(0);
      setTimeout(() => input.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo(() => {
    const n = norm(q.trim());
    const out = [];
    if (n) {
      for (const e of entries || []) {
        const t = norm(e.title), o = norm(e.original_title);
        const fuzzy = searchSimilarity(q,[e.title,e.original_title]);
        const score = t.startsWith(n) ? 0 : t.includes(n) ? 1 : o.includes(n) ? 2 : fuzzy >= Math.max(.75,recoveryThreshold(q)) ? 3+(1-fuzzy) : -1;
        if (score >= 0) out.push({ kind: 'entry', e, score });
      }
      out.sort((a, b) => a.score - b.score || (b.e.updated_at || '').localeCompare(a.e.updated_at || ''));
      out.splice(7);
    }
    const pg = pages.filter((p) => !n || norm(p.label).includes(n)).slice(0, n ? 4 : 8).map((p) => ({ kind: 'page', p }));
    const explore = n ? [{ kind: 'explore', q: q.trim() }] : [];
    return [...out, ...pg, ...explore];
  }, [q, entries, pages]);

  function choose(r) {
    if (!r) return;
    setOpen(false);
    if (r.kind === 'entry') setEntry(r.e);
    else if (r.kind === 'page') router.push(r.p.href);
    else router.push(`/explore?q=${encodeURIComponent(r.q)}`);
  }

  return (
    <>
      {open && (
        <div className="qj-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="qj panel" role="dialog" aria-label="Quick jump">
            <div className="qj-input-row">
              <Icon.Search width={18} height={18} />
              <input
                ref={input}
                id="quick-jump"
                className="qj-input"
                placeholder="Find in your vault, go to a page, or search everything"
                value={q}
                onChange={(e) => (setQ(e.target.value), setI(0))}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') (e.preventDefault(), setI((x) => Math.min(results.length - 1, x + 1)));
                  else if (e.key === 'ArrowUp') (e.preventDefault(), setI((x) => Math.max(0, x - 1)));
                  else if (e.key === 'Enter') choose(results[i]);
                  else if (e.key === 'Escape') setOpen(false);
                }}
              />
              <kbd className="qj-kbd">Esc</kbd>
            </div>
            <ul className="qj-list" role="listbox">
              {results.map((r, n) => (
                <li key={r.kind === 'entry' ? r.e.id : r.kind === 'page' ? r.p.href : 'explore'} role="option" aria-selected={n === i}>
                  <button className={`qj-item ${n === i ? 'on' : ''}`} onMouseEnter={() => setI(n)} onClick={() => choose(r)}>
                    {r.kind === 'entry' ? (
                      <>
                        <Poster src={r.e.poster_url} title={r.e.title} size="sm" />
                        <span className="qj-text">
                          <b>{r.e.title}</b>
                          <span className="muted small">{[r.e.year, flagOf(r.e.origin_country), statusLabel(r.e)].filter(Boolean).join(' · ')}</span>
                        </span>
                      </>
                    ) : r.kind === 'page' ? (
                      <span className="qj-text">
                        <b>{r.p.label}</b>
                        <span className="muted small">Go to page</span>
                      </span>
                    ) : (
                      <span className="qj-text">
                        <b>Search everything for “{r.q}”</b>
                        <span className="muted small">Films, series, anime, books, games…</span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            <p className="qj-foot muted small">↑ ↓ to move · Enter to open · Ctrl K or / from anywhere</p>
          </div>
        </div>
      )}
      {entry && <DetailSheet entry={entry} open onClose={() => setEntry(null)} />}
    </>
  );
}
