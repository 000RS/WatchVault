'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Poster from './Poster';
import Sheet from './Sheet';
import EntryEditor from './EntryEditor';
import { Credits, WhereToWatch } from './TitleExtras';
import { Icon } from './Icons';
import { ListsField } from './EntryExtras';
import { CATEGORY_LABEL, CATEGORY_SHORT, audioLabel, completionPct, isScreen, kindInfo, kindOf, progressLabel, statusLabel, statusesFor } from '@/lib/categories';
import { itemByline } from '@/lib/shelves';
import { ItemLinks } from './ItemLinks';
import { getTitleFull } from '@/lib/catalog';
import { addTitle, entryHref, itemHref } from '@/lib/actions';
import { toast } from '@/lib/toast';
import { useEntries } from '@/lib/store';
import { tilt } from './tilt';
import { DUB_LABEL, useDub } from '@/lib/dubs';
import Fingerprint from './Fingerprint';

const ADD_OPTIONS = [
  { status: 'completed', label: 'Watched it', primary: true },
  { status: 'completed', label: 'Watched today', hint: 'logs it in your diary', today: true },
  { status: 'completed', label: 'Saw it in a cinema', hint: 'counts as watched', cinema: true, movieOnly: true },
  { status: 'watching', label: 'Watched half', pct: 50, movieOnly: true },
  { status: 'watching', label: 'Watching now' },
  { status: 'plan', label: 'Plan to watch' },
  { status: 'dropped', label: 'Dropped it', hint: 'stopped, not going back' },
  { status: 'clips', label: 'Seen clips', hint: 'reels, TikTok' },
];

/** Add buttons in the words of the kind: "Read it", "Been there", "Want to play". */
function optionsFor(item) {
  if (isScreen(item)) return ADD_OPTIONS;
  const k = kindOf(item);
  const sts = statusesFor(item);
  const today = { book: 'Finished today', manga: 'Read today', game: 'Finished today', music: 'Listened today', podcast: 'Listened today', place: 'Been today', event: 'Went today', travel: 'Back from it', custom: 'Done today' }[k];
  const out = [];
  for (const st of sts) {
    out.push({ status: st.id, label: st.label, primary: st.id === 'completed' });
    if (st.id === 'completed' && today) out.push({ status: 'completed', label: today, hint: 'logs it in your diary', today: true });
  }
  return out;
}

export function AddOptions({ item, onAdded }) {
  const [busy, setBusy] = useState(false);
  const isMovie = item.mediaType === 'movie';
  async function add(o) {
    setBusy(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      await addTitle(item, o.status, o.pct != null ? { pct: o.pct } : o.today ? { fields: { watched_from: today, watched_to: today } } : o.cinema ? { fields: { meta: { ...(item.meta || {}), cinema: true } } } : {});
      toast(`${item.title}: ${o.pct === 50 ? 'half watched' : o.cinema ? 'seen in a cinema' : statusLabel(item, o.status).toLowerCase()}`);
      onAdded?.();
    } catch {
      /* addTitle already showed the error */
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="add-grid">
      {optionsFor(item).filter((o) => (!o.movieOnly || isMovie) && (!o.showOnly || !isMovie)).map((o) => (
        <button key={o.label} className={`btn ${o.primary ? 'primary' : ''}`} disabled={busy} onClick={() => add(o)}>
          {o.label}
          {o.hint && <small>{o.hint}</small>}
        </button>
      ))}
    </div>
  );
}

/**
 * Everything about a title in a panel over the current page, so browsing never
 * loses your place. `item` is a catalogue title, `entry` one of your saved titles.
 */
export function DetailSheet({ item, entry: given, open, onClose }) {
  const { lookup, index } = useEntries();
  const src = item?.source || given?.source;
  const type = item?.mediaType || given?.media_type;
  const id = item?.sourceId || given?.source_id;
  const [full, setFull] = useState(null);

  const screen = isScreen(item || given);
  useEffect(() => {
    if (!open || full) return;
    if (!screen) return setFull({ title: item || null, cast: [], crew: [], companies: [], providers: null });
    let alive = true;
    getTitleFull(src, type, id)
      .then((f) => alive && setFull(f))
      .catch(() => alive && setFull({ title: null }));
    return () => {
      alive = false;
    };
  }, [open, src, type, id, full]);

  const t = full?.title || item;
  const entry = (given && [...index.values()].find((e) => e.id === given.id)) || (t ? lookup(t) : undefined) || index.get(`${src}:${type}:${id}`);
  const poster = t?.poster || entry?.poster_url;
  const name = t?.title || entry?.title || '';
  const byline = !screen ? itemByline(t?.meta ? t : { ...t, meta: entry?.meta, year: entry?.year }) : null;
  const facts = [
    byline || t?.year || entry?.year,
    CATEGORY_LABEL[entry?.category || t?.category],
    t?.mediaType === 'movie' ? (t?.runtime ? `${t.runtime} min` : null) : t?.totalSeasons ? `${t.totalSeasons} ${t.totalSeasons === 1 ? 'season' : 'seasons'}` : null,
    t?.rating ? `${Number(t.rating).toFixed(1)}${t.source === 'tmdb' ? ' on TMDB' : '/10'}` : null,
  ].filter(Boolean);
  const href = entry ? entryHref(entry) : t ? itemHref(t) : '#';
  const dub = useDub(t || (entry && { source: entry.source, mediaType: entry.media_type, sourceId: entry.source_id, title: entry.title, originalTitle: entry.original_title, year: entry.year, category: entry.category }));
  const how = entry && [entry.meta?.app, audioLabel(entry), entry.meta?.cinema ? 'Seen in a cinema' : null].filter(Boolean);

  return (
    <Sheet open={open} onClose={onClose} title={name} wide className="detail">
      {t?.backdrop && (
        <div className="detail-backdrop" aria-hidden="true">
          <img src={t.backdrop} alt="" />
        </div>
      )}
      <div className="detail-top">
        <Poster src={poster} title={name} icon={!screen ? kindInfo(t || entry).icon : null} />
        <div className="stack-sm">
          <h3 className="detail-title">{name}</h3>
          <p className="muted small">{facts.join('  ·  ')}</p>
          {t?.genres?.length > 0 && <p className="muted small">{t.genres.slice(0, 4).join(', ')}</p>}
          {dub !== undefined && (
            <p className="small dub-line">
              {dub ? <span className={`dub-chip ${dub}`}>{dub === 'dub' ? 'English dub available' : dub === 'partial' ? 'English dub: some episodes' : 'Sub only, no English dub'}</span> : <span className="muted">English dub: not known</span>}
              <span className="muted"> · from the MAL-Dubs list</span>
            </p>
          )}
          {how?.length > 0 && <p className="muted small">You: {how.join(' · ')}</p>}
          {screen ? (
            <Link href={href} className="link small" onClick={onClose}>
              Open full page
            </Link>
          ) : (
            <ItemLinks item={t?.meta ? t : { ...(t || {}), meta: entry?.meta || {}, title: name, mediaType: entry?.media_type }} />
          )}
        </div>
      </div>

      <Overview text={t?.overview} loading={!full && !t?.overview} />
      {screen && (t || entry) && <Fingerprint item={t || { source: entry.source, media_type: entry.media_type, source_id: entry.source_id }} />}

      {entry ? (
        <div className="panel" style={{ padding: 18 }}>
          <EntryEditor entry={entry} compact onRemoved={() => {}} />
        </div>
      ) : t ? (
        <AddOptions item={t} />
      ) : null}

      {t && t.sourceId && <ListsField title={t} />}

      {src === 'tmdb' && (
        <div className="stack">
          <h4 className="h-sub">Where to watch</h4>
          {full ? <WhereToWatch providers={full.providers} compact /> : <div className="skeleton" style={{ height: 52, aspectRatio: 'auto' }} />}
        </div>
      )}
      {full && <Credits full={full} onNavigate={onClose} />}
    </Sheet>
  );
}

function Overview({ text, loading }) {
  const [more, setMore] = useState(false);
  if (loading) return <div className="skeleton" style={{ height: 66, aspectRatio: 'auto' }} />;
  if (!text) return null;
  const long = text.length > 260;
  return (
    <div className="overview-wrap">
      <p className={`overview ${long && !more ? 'clamp' : ''}`}>{text}</p>
      {long && (
        <button className="as-text-link small" onClick={() => setMore(!more)}>
          {more ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  );
}

/** A catalogue title: tap for details, ✓ for "watched it". */
export function TitleTile({ item, size = 'md', showMeta = true }) {
  const { lookup } = useEntries();
  const entry = lookup(item);
  const [open, setOpen] = useState(false);
  const dub = useDub(item);

  async function quickAdd() {
    try {
      await addTitle(item, 'completed');
      toast(`${item.title}: ${statusLabel(item, 'completed').toLowerCase()}`);
    } catch {
      /* addTitle already showed the error */
    }
  }

  return (
    <div className="tile">
      <button className="tile-link as-button" onClick={() => setOpen(true)} aria-label={`${item.title}, details`} {...tilt}>
        <Poster src={item.poster} title={item.title} size={size} icon={!isScreen(item) ? kindInfo(item).icon : null}>
          {entry && <span className={`tile-badge st-${entry.status}`}>{statusLabel(entry)}</span>}
          {dub && <DubBadge dub={dub} />}
        </Poster>
      </button>
      <div className="tile-actions">
        <button className="tick ghost" onClick={() => setOpen(true)} aria-label={`More options for ${item.title}`}>
          <Icon.More width={16} height={16} />
        </button>
        {entry ? (
          <button className="tick on" onClick={() => setOpen(true)} aria-label={`Edit ${item.title} in your list`}>
            <Icon.Check width={16} height={16} />
          </button>
        ) : (
          <button className="tick" onClick={quickAdd} aria-label={`Mark ${item.title} as ${statusLabel(item, 'completed').toLowerCase()}`}>
            <Icon.Check width={16} height={16} />
          </button>
        )}
      </div>
      {showMeta && (
        <div className="tile-meta">
          <button className="tile-title as-text" onClick={() => setOpen(true)}>
            {item.title}
          </button>
          <span className="tile-sub">{isScreen(item) ? [item.year, item.meta?.app || CATEGORY_SHORT[item.category]].filter(Boolean).join(', ') : itemByline(item) || CATEGORY_SHORT[item.category]}</span>
        </div>
      )}
      {open && <DetailSheet item={item} open={open} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** One of your own titles: tap for details and editing, or select in bulk. */
export function EntryTile({ entry, selecting = false, selected = false, onToggle }) {
  const [open, setOpen] = useState(false);
  const pct = completionPct(entry);
  const body = (
    <Poster src={entry.poster_url} title={entry.title} icon={!isScreen(entry) ? kindInfo(entry).icon : null}>
      {entry.favourite && <span className="fav-badge" aria-label="Favourite">♥</span>}
      {entry.meta?.cinema && <span className="cinema-badge" title="Seen in a cinema" aria-label="Seen in a cinema">🍿</span>}
      {entry.category === 'shortdrama' && entry.meta?.app && <span className="dub-badge app">{entry.meta.app}</span>}
      {selecting && <span className={`select-dot ${selected ? 'on' : ''}`}>{selected && <Icon.Check width={14} height={14} />}</span>}
      {pct != null && pct > 0 && pct < 100 && (
        <span className="progress-line" aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </span>
      )}
    </Poster>
  );
  return (
    <div className={`tile ${selected ? 'selected' : ''}`}>
      {selecting ? (
        <button className="tile-link as-button" onClick={() => onToggle?.(entry.id)} aria-pressed={selected} aria-label={`Select ${entry.title}`}>
          {body}
        </button>
      ) : (
        <button className="tile-link as-button" onClick={() => setOpen(true)} aria-label={`${entry.title}, details`} {...tilt}>
          {body}
        </button>
      )}
      {!selecting && (
        <div className="tile-actions">
          <button className="tick ghost" onClick={() => setOpen(true)} aria-label={`Quick edit ${entry.title}`}>
            <Icon.More width={16} height={16} />
          </button>
        </div>
      )}
      <div className="tile-meta">
        <button className="tile-title as-text" onClick={() => (selecting ? onToggle?.(entry.id) : setOpen(true))}>
          {entry.title}
          {isScreen(entry) && (entry.year || entry.origin_country) && (
            <span className="tile-year">
              {' '}
              {[entry.year, flagOf(entry.origin_country)].filter(Boolean).join(' ')}
            </span>
          )}
        </button>
        <span className="tile-sub">
          <span className={`dot st-${entry.status}`} aria-hidden="true" />
          {!isScreen(entry)
            ? progressLabel(entry)
            : entry.status === 'completed'
              ? entry.media_type === 'movie'
                ? 'Watched'
                : progressLabel(entry)
              : entry.status === 'plan' || entry.status === 'clips'
                ? statusLabel(entry)
                : `${statusLabel(entry)}, ${progressLabel(entry).toLowerCase()}`}
        </span>
        {entry.rating != null && <span className="tile-rating">{Number(entry.rating)}/10</span>}
      </div>
      {open && <DetailSheet entry={entry} open={open} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** "KR" → 🇰🇷 */
export const flagOf = (cc) => (/^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '');

/** DUB / PART DUB / SUB in the poster corner, for anime. */
export function DubBadge({ dub }) {
  return (
    <span className={`dub-badge ${dub}`} title={DUB_LABEL[dub]} aria-label={DUB_LABEL[dub]}>
      {dub === 'dub' ? 'DUB' : dub === 'partial' ? 'PART DUB' : 'SUB'}
    </span>
  );
}

/** Kept for older callers: the editor in a sheet. */
export function QuickEdit({ entry, open, onClose }) {
  return open ? <DetailSheet entry={entry} open={open} onClose={onClose} /> : null;
}
