'use client';

import { useMemo, useState } from 'react';
import Sheet from './Sheet';
import Poster from './Poster';
import EntryEditor from './EntryEditor';
import { Icon } from './Icons';
import { CATEGORIES, STATUSES, statusLabel } from '@/lib/categories';
import { progressFor } from '@/lib/list';
import { updateMany, useEntries } from '@/lib/store';
import { removeWithUndo } from '@/lib/actions';
import { toast } from '@/lib/toast';

/** Apply one change to many titles. Status changes are worked out per title (Completed fills every episode). */
export async function applyBulk(list, action) {
  const ids = list.map((e) => e.id);
  if (action.kind === 'remove') return removeWithUndo(list);
  if (action.kind === 'status') {
    const groups = new Map();
    for (const e of list) {
      const p = action.value === 'completed' ? progressFor(e, { status: 'completed' }) : { status: action.value };
      const k = JSON.stringify(p);
      groups.set(k, [...(groups.get(k) || []), e.id]);
    }
    for (const [k, gids] of groups) await updateMany(gids, JSON.parse(k));
    return toast(`${ids.length} ${ids.length === 1 ? 'title' : 'titles'} marked ${STATUSES.find((s) => s.id === action.value)?.label.toLowerCase()}`);
  }
  if (action.kind === 'shelf') {
    await updateMany(ids, { category: action.value });
    return toast(`${ids.length} moved to ${CATEGORIES.find((c) => c.id === action.value)?.label}`);
  }
  if (action.kind === 'favourite') {
    await updateMany(ids, { favourite: action.value });
    return toast(action.value ? `${ids.length} added to favourites` : `${ids.length} taken out of favourites`);
  }
  if (action.kind === 'tag') {
    for (const e of list) await updateMany([e.id], { tags: [...new Set([...(e.tags || []), action.value])] });
    return toast(`${ids.length} tagged “${action.value}”`);
  }
}

/** The actions row, shared by the bottom bar and the step-by-step sheet. */
export function BulkActions({ count, onAction, compact = false }) {
  const [confirm, setConfirm] = useState(false);
  const [tagging, setTagging] = useState(false);
  const [tag, setTag] = useState('');
  if (!count) return null;
  return (
    <div className={`bulk-actions ${compact ? 'compact' : ''}`}>
      <select aria-label="Set status" value="" onChange={(e) => e.target.value && onAction({ kind: 'status', value: e.target.value })}>
        <option value="">Status…</option>
        {STATUSES.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
      <select aria-label="Move to shelf" value="" onChange={(e) => e.target.value && onAction({ kind: 'shelf', value: e.target.value })}>
        <option value="">Shelf…</option>
        {CATEGORIES.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
      <button className="btn sm" onClick={() => onAction({ kind: 'favourite', value: true })} title="Add to favourites">
        ♥
      </button>
      {tagging ? (
        <form
          className="bulk-tag"
          onSubmit={(e) => {
            e.preventDefault();
            const t = tag.trim().toLowerCase();
            if (t) onAction({ kind: 'tag', value: t });
            setTag('');
            setTagging(false);
          }}
        >
          <input autoFocus className="input" placeholder="Tag" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Tag to add" />
        </form>
      ) : (
        <button className="btn sm" onClick={() => setTagging(true)}>
          Tag
        </button>
      )}
      <button
        className={`btn sm ${confirm ? 'danger' : ''}`}
        onClick={() => {
          if (!confirm) return setConfirm(true);
          setConfirm(false);
          onAction({ kind: 'remove' });
        }}
        onBlur={() => setTimeout(() => setConfirm(false), 200)}
      >
        <Icon.Trash width={15} height={15} /> {confirm ? `Remove ${count}?` : 'Remove'}
      </button>
    </div>
  );
}

/**
 * Work through a selection in parts: tick some and act on them, they drop out of the list,
 * then tick the next few, and go one by one through whatever is left.
 */
export function BulkSheet({ ids, open, onClose, onDone }) {
  const { entries } = useEntries();
  const [left, setLeft] = useState(ids);
  const [ticked, setTicked] = useState(() => new Set());
  const [step, setStep] = useState(null); // { list: [ids], i }
  const byId = useMemo(() => new Map((entries || []).map((e) => [e.id, e])), [entries]);
  const list = left.map((id) => byId.get(id)).filter(Boolean);
  const pick = ticked.size ? list.filter((e) => ticked.has(e.id)) : [];

  async function act(action) {
    const targets = pick.length ? pick : list;
    try {
      await applyBulk(targets, action);
      const gone = new Set(targets.map((e) => e.id));
      const rest = left.filter((id) => !gone.has(id));
      setLeft(rest);
      setTicked(new Set());
      if (!rest.length) onDone?.();
    } catch (e) {
      toast(e.message, { kind: 'error' });
    }
  }

  if (step) {
    const cur = byId.get(step.list[step.i]);
    const last = step.i >= step.list.length - 1;
    return (
      <Sheet open={open} onClose={onClose} title={`One by one · ${step.i + 1} of ${step.list.length}`} wide>
        {cur ? (
          <div className="stack">
            <div className="step-head">
              <Poster src={cur.poster_url} title={cur.title} size="sm" />
              <div className="stack-sm">
                <b>{cur.title}</b>
                <span className="muted small">{[cur.year, statusLabel(cur)].filter(Boolean).join(' · ')}</span>
              </div>
            </div>
            <EntryEditor key={cur.id} entry={cur} compact onRemoved={() => (last ? setStep(null) : setStep({ ...step, list: step.list.filter((x) => x !== cur.id) }))} />
          </div>
        ) : (
          <p className="muted">That title was removed.</p>
        )}
        <div className="step-nav">
          <button className="btn" disabled={step.i === 0} onClick={() => setStep({ ...step, i: step.i - 1 })}>
            <Icon.Back width={16} height={16} /> Previous
          </button>
          <button className="btn ghost" onClick={() => setStep(null)}>
            Back to the list
          </button>
          {last ? (
            <button
              className="btn primary"
              onClick={() => {
                const done = new Set(step.list);
                const rest = left.filter((id) => !done.has(id));
                setLeft(rest);
                setStep(null);
                if (!rest.length) onDone?.();
              }}
            >
              Finish
            </button>
          ) : (
            <button className="btn primary" onClick={() => setStep({ ...step, i: step.i + 1 })}>
              Next <Icon.Back width={16} height={16} style={{ transform: 'rotate(180deg)' }} />
            </button>
          )}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title={`Edit ${list.length} ${list.length === 1 ? 'title' : 'titles'}`} wide>
      <p className="muted small">
        Tick some, then pick what to do with them: they leave this list and the rest stay. With nothing ticked, the action applies to all {list.length}.
      </p>
      <div className="bulk-sheet-bar">
        <button className="btn sm ghost" onClick={() => setTicked(ticked.size === list.length ? new Set() : new Set(list.map((e) => e.id)))}>
          {ticked.size === list.length ? 'Untick all' : 'Tick all'}
        </button>
        <span className="muted small">{ticked.size ? `${ticked.size} ticked` : `All ${list.length}`}</span>
        <BulkActions count={pick.length || list.length} onAction={act} compact />
        <button className="btn sm primary" onClick={() => setStep({ list: (pick.length ? pick : list).map((e) => e.id), i: 0 })}>
          One by one ({pick.length || list.length})
        </button>
      </div>
      <ul className="bulk-rows">
        {list.map((e) => (
          <li key={e.id}>
            <label className={`bulk-row ${ticked.has(e.id) ? 'on' : ''}`}>
              <input
                type="checkbox"
                checked={ticked.has(e.id)}
                onChange={() =>
                  setTicked((t) => {
                    const n = new Set(t);
                    n.has(e.id) ? n.delete(e.id) : n.add(e.id);
                    return n;
                  })
                }
              />
              <Poster src={e.poster_url} title={e.title} size="sm" />
              <span className="bulk-row-text">
                <b>{e.title}</b>
                <span className="muted small">{[e.year, statusLabel(e), e.episodes_watched ? `${e.episodes_watched} eps` : null].filter(Boolean).join(' · ')}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
