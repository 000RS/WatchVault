'use client';

// One shared, instantly available copy of your list and profile.
// It is kept on the device so pages open immediately, then refreshed in the background.
// Every change updates the screen first and saves to the database right after.

import { useMemo, useSyncExternalStore } from 'react';
import { deleteRows, fetchList, insertMany, insertOrUpdate, keyOfEntry, patchRow, patchRows } from './list';
import { getSupabase } from './supabase';
import { createEntryJournal } from './entryJournal.mjs';

const adding = new Map();
const state = {
  userId: null,
  entries: null,
  profile: null,
  refreshing: false,
  error: null,
  version: 0,
};
const listeners = new Set();
let snapshot = { ...state };
let epoch=0;
let journal = createEntryJournal(keyOfEntry);
const same=(owner,generation)=>state.userId===owner&&epoch===generation;
const clearCache=owner=>{if(owner)try{localStorage.removeItem(cacheKey(owner))}catch{}};

function emit() {
  state.version++;
  snapshot = { ...state };
  listeners.forEach((l) => l());
}
function subscribe(l) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const cacheKey = (uid) => `wv:v2:${uid}`;
function persist() {
  if (!state.userId) return;
  try {
    localStorage.setItem(cacheKey(state.userId), JSON.stringify({ entries: state.entries?.filter(e => !String(e.id).startsWith('tmp-')) ?? null, profile: state.profile, at: Date.now() }));
  } catch {
    /* storage full or blocked: the app still works, it just won't open instantly next time */
  }
}

/** The current list, for code outside React components. */
export const getStoreEntries = () => state.entries || [];

export function initStore(userId) {
  if (state.userId === userId) return;
  cancelPending();journal = createEntryJournal(keyOfEntry);clearCache(state.userId);epoch++;state.error=null;state.refreshing=false;
  state.userId = userId;
  state.entries = null;
  state.profile = null;
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey(userId)) || 'null');
    if (cached) {
      state.entries = cached.entries || null;
      state.profile = cached.profile || null;
    }
  } catch {
    /* ignore a broken cache */
  }
  emit();
  refresh();
  loadProfile();
}

export function clearStore() {
  cancelPending();journal = createEntryJournal(keyOfEntry);clearCache(state.userId);epoch++;state.error=null;state.refreshing=false;
  state.userId = null;
  state.entries = null;
  state.profile = null;
  emit();
}

let refreshing = null;
export function refresh() {
  if (!state.userId) return Promise.resolve();
  const owner=state.userId,generation=epoch;
  if(refreshing?.generation===generation)return refreshing.promise;
  const job={generation,promise:null};
  job.promise=doRefresh(owner,generation).finally(()=>{if(refreshing===job)refreshing=null});
  refreshing=job;return job.promise;
}
async function doRefresh(owner,generation) {
  const currentJournal = journal;
  const started = currentJournal.startRefresh();
  state.refreshing=true;emit();
  try{
    const fresh=await fetchList(owner);
    if(!same(owner,generation))return;
    state.entries = currentJournal.reconcile(fresh, state.entries, started);
    state.error=null;persist();
  }catch(e){if(same(owner,generation))state.error=e.message}
  finally{if(same(owner,generation)){state.refreshing=false;emit()}}
}

/* ---------------- Profile ---------------- */

export async function loadProfile() {
  const sb=getSupabase(),owner=state.userId,generation=epoch;
  if(!sb||!owner)return;
  const {data,error}=await sb.from('profiles').select('*').eq('id',owner).maybeSingle();
  if(!same(owner,generation))return;
  if (error) return; // v2 tables not created yet; the app runs without a profile
  if (!data) {
    const { data: created } = await sb.from('profiles').upsert({id:owner}).select().maybeSingle();
    if(!same(owner,generation))return;
    state.profile = created || null;
  } else state.profile = data;
  persist();
  emit();
}

export async function saveProfile(patch) {
  const sb=getSupabase(),owner=state.userId,generation=epoch;
  if(!sb||!owner)throw new Error('Sign in to save profile.');
  const before=state.profile;
  state.profile = { ...(state.profile || {}), ...patch };
  emit();
  const { data, error } = await sb.from('profiles').upsert({ ...patch,id:owner }).select().single();
  if(!same(owner,generation))return data;
  if (error) {
    state.profile = before;
    emit();
    if (/duplicate key|unique/i.test(error.message)) throw new Error('That username is taken. Try another.');
    if (/check constraint/i.test(error.message)) throw new Error('Usernames use 3–24 lowercase letters, numbers or underscores.');
    throw new Error(error.message);
  }
  state.profile = data;
  persist();
  emit();
  return data;
}

/* ---------------- Entries ---------------- */

function replaceLocal(rows) {
  const byId = new Map((state.entries || []).map((e) => [e.id, e]));
  for (const r of rows) {
    // Drop any optimistic placeholder for the same title
    for (const [id, e] of byId) if (String(id).startsWith('tmp-') && keyOfEntry(e) === keyOfEntry(r)) byId.delete(id);
    byId.set(r.id, r);
  }
  state.entries = [...byId.values()].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
}

/** Add or replace one title. Shows instantly, saves in the background. */
export async function saveEntry(row) {
  const owner=state.userId,generation=epoch;
  if(!owner)throw new Error('Sign in to save.');
  const key=keyOfEntry(row);
  if(adding.has(key))return adding.get(key);
  const existing=(state.entries||[]).find(e=>keyOfEntry(e)===key);
  if(existing&&!String(existing.id).startsWith('tmp-'))return updateEntry(existing.id,row,{delay:0});
  const done=journal.begin([key]);
  const now=new Date().toISOString();
  const optimistic={id:`tmp-${Math.random().toString(36).slice(2)}`,created_at:now,...row,updated_at:now};
  replaceLocal([optimistic]);emit();
  const run=Promise.resolve().then(()=>insertOrUpdate(row,owner)).then(saved=>{
    if(same(owner,generation)){replaceLocal([saved]);persist();emit()}
    return saved;
  },error=>{
    if(same(owner,generation)){
      state.entries=(state.entries||[]).filter(e=>e.id!==optimistic.id);
      emit();
    }
    throw error;
  }).finally(()=>{
    done();
    if(adding.get(key)===run)adding.delete(key);
  });
  adding.set(key,run);
  return run;
}

export async function saveEntries(rows) {
  const owner=state.userId,generation=epoch;if(!owner)throw new Error('Sign in to save.');
  const done = journal.begin(rows.map(keyOfEntry));
  try {
    const saved = await insertMany(rows,owner);
    if(!same(owner,generation))return saved;
    replaceLocal(saved);
    persist();
    emit();
    return saved;
  } finally { done(); }
}

// Quick edits are batched per title so tapping +1 five times sends one save.
const pending = new Map(), inFlight = new Map();
function cancelPending() {
  for (const p of pending.values()) {
    clearTimeout(p.timer);
    p.finish.forEach(done => done());
    p.resolvers.forEach(r => r.reject(new Error('Your account changed. Changes not yet saved were cancelled.')));
  }
  pending.clear();
  inFlight.clear();
  adding.clear();
  viewMemory.clear();
}
export function updateEntry(id, patch, { delay = 450 } = {}) {
  const before = (state.entries || []).find(e => e.id === id);
  if (!before || !state.userId) return Promise.reject(new Error('This entry is no longer available. Reopen it and try again.'));
  // The UI waits for the real database ID before offering progress controls.
  if (String(id).startsWith('tmp-')) return Promise.reject(new Error('This title is still being added. Try again in a moment.'));
  const owner = state.userId, generation = epoch;
  const next = { ...before, ...patch, updated_at: new Date().toISOString() };
  const p = pending.get(id) || { patch: {}, timer: null, resolvers: [], original: before, finish: [] };
  p.finish.push(journal.begin([keyOfEntry(before), keyOfEntry(next)]));
  Object.assign(p.patch, patch);
  clearTimeout(p.timer);
  pending.set(id, p);
  replaceLocal([next]);
  emit();

  return new Promise((resolve, reject) => {
    p.resolvers.push({resolve, reject});
    p.timer = setTimeout(() => {
      if (pending.get(id) !== p) return;
      pending.delete(id);
      const earlier = inFlight.get(id);
      const run = Promise.resolve(earlier).catch(() => {}).then(() => {
        if (!same(owner,generation)) throw new Error('Your account changed.');
        return patchRow(id,p.patch,owner);
      });
      inFlight.set(id, run);
      run.then(saved => {
        if (same(owner,generation)) {
          // A response from an old edit may not replace the user's newer inputs.
          const later = pending.get(id);
          if (inFlight.get(id) === run) replaceLocal([{...saved, ...(later?.patch || {})}]);
          persist();
          emit();
        }
        p.resolvers.forEach(r => r.resolve(saved));
      }, error => {
        if (same(owner,generation) && inFlight.get(id) === run && !pending.has(id)) {
          replaceLocal([p.original]);
          emit();
        }
        p.resolvers.forEach(r => r.reject(error));
      }).finally(() => {
        p.finish.forEach(done => done());
        if (inFlight.get(id) === run) inFlight.delete(id);
        // Failed writes are reconciled by the next refresh, rather than pretending they saved.
      });
    },delay);
  });
}
export async function updateMany(ids, patch) {
  // Use the per-entry queue if a title already has edits waiting; bulk updates
  // must never race a held status or episode write.
  if (ids.some(id => pending.has(id) || inFlight.has(id))) return Promise.all(ids.map(id => updateEntry(id,patch,{delay:0})));
  const owner=state.userId,generation=epoch;if(!owner)throw new Error('Sign in to save.');
  const before = (state.entries || []).filter(e => ids.includes(e.id));
  const changed=before.map(e => ({...e,...patch,updated_at:new Date().toISOString()}));
  const done=journal.begin([...before,...changed].map(keyOfEntry));
  const run=Promise.resolve().then(()=>patchRows(ids,patch,owner));
  for(const id of ids)inFlight.set(id,run);
  replaceLocal(changed);emit();
  try {
    const saved=await run;
    if(!same(owner,generation))return saved;
    replaceLocal(saved.filter(e=>inFlight.get(e.id)===run).map(e=>({...e,...(pending.get(e.id)?.patch||{})})));
    persist();emit();return saved;
  } catch(e) {
    if(same(owner,generation)){replaceLocal(before.filter(e=>inFlight.get(e.id)===run&&!pending.has(e.id)));emit()}
    throw e;
  } finally {
    done();
    for(const id of ids)if(inFlight.get(id)===run)inFlight.delete(id);
  }
}
export async function removeEntries(ids) {
  const owner=state.userId,generation=epoch;if(!owner)throw new Error('Sign in to remove.');
  // Cancel unsent edits; let already-started writes settle before deleting.
  const jobs=[];
  for(const id of ids){
    const queued=pending.get(id);
    if(queued){clearTimeout(queued.timer);pending.delete(id);queued.finish.forEach(done=>done());queued.resolvers.forEach(r=>r.reject(new Error('This title was removed before the edit saved.')))}
    if(inFlight.has(id))jobs.push(inFlight.get(id).catch(()=>{}));
  }
  if(jobs.length)await Promise.all(jobs);
  if(!same(owner,generation))throw new Error('Your account changed.');
  const before=(state.entries||[]).filter(e=>ids.includes(e.id));
  const done=journal.begin(before.map(keyOfEntry));
  state.entries=(state.entries||[]).filter(e=>!ids.includes(e.id));emit();
  try{
    await deleteRows(ids.filter(id=>!String(id).startsWith('tmp-')),owner);
    if(same(owner,generation))persist();
  }catch(e){if(same(owner,generation)){replaceLocal(before);emit()}throw e}
  finally{done()}
}

/* ---------------- Hooks ---------------- */

const serverSnapshot = { ...state };
export function useStore() {
  return useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
}

const squashTitle = (n) => String(n || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');

/** Keys a saved title can be recognised by: its full names, and the part before any subtitle. */
export function titleKeys(...names) {
  const out = new Set();
  for (const n of names) {
    if (!n) continue;
    const full = squashTitle(n);
    if (full.length >= 2) out.add(full);
    const main = squashTitle(String(n).split(/\s*[:：]\s*|\s[-–—]\s/)[0]);
    if (main.length >= 4) out.add(main);
  }
  return [...out];
}

/** Full names only, for the title being looked up (so a spin-off doesn't match the main show). */
const fullKeys = (...names) => names.filter(Boolean).map(squashTitle).filter((k) => k.length >= 2);

/** Find an anime saved from AniList that is the same show as a TMDB title. */
export function findAnimeTwin(entries, t) {
  if (!t || t.source !== 'tmdb' || t.category !== 'anime') return undefined;
  const keys = fullKeys(t.title, t.originalTitle);
  return (entries || []).find((e) => e.source === 'anilist' && titleKeys(e.title, e.original_title).some((k) => keys.includes(k)));
}

/** Your list plus fast lookup by title. */
export function useEntries() {
  const s = useStore();
  const { index, aniByName } = useMemo(() => {
    const m = new Map();
    const a = new Map();
    for (const e of s.entries || []) {
      m.set(keyOfEntry(e), e);
      if (e.source === 'anilist') for (const k of titleKeys(e.title, e.original_title)) if (!a.has(k)) a.set(k, e);
    }
    return { index: m, aniByName: a };
  }, [s.entries]);
  return {
    entries: s.entries,
    loading: !s.entries && !s.error,
    refreshing: s.refreshing,
    error: s.error,
    index,
    // Exact match first; a TMDB anime also counts as "in your list" if you saved it from AniList.
    lookup: (t) => {
      if (!t) return undefined;
      const exact = index.get(`${t.source}:${t.mediaType}:${t.sourceId}`);
      if (exact || t.source !== 'tmdb' || t.category !== 'anime' || !aniByName.size) return exact;
      for (const k of fullKeys(t.title, t.originalTitle)) if (aniByName.has(k)) return aniByName.get(k);
      return undefined;
    },
    profile: s.profile,
  };
}

export function useProfile() {
  return useStore().profile;
}

export const hiddenCategories = (profile) => new Set(profile?.hidden_categories || []);

/* Remember list filters and scroll position while moving around the app. */
export const viewMemory = new Map();

/** Put the page back where it was, a few times while it settles, unless you start scrolling. */
export function restoreScroll(y) {
  if (!y || typeof window === 'undefined') return undefined;
  try {
    history.scrollRestoration = 'manual';
  } catch {
    /* older browsers */
  }
  let cancelled = false;
  const stop = () => (cancelled = true);
  window.addEventListener('wheel', stop, { once: true, passive: true });
  window.addEventListener('touchstart', stop, { once: true, passive: true });
  const go = () => !cancelled && window.scrollTo(0, y);
  requestAnimationFrame(go);
  const timers = [setTimeout(go, 120), setTimeout(go, 400)];
  return () => {
    timers.forEach(clearTimeout);
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
  };
}

/* ---------------- Auto sync ----------------
   Changes made on another device show up here by themselves: when you come back to the tab,
   when the connection returns, and every couple of minutes while the page is open. */
let autoSyncOn = false;
export function startAutoSync() {
  if (autoSyncOn || typeof window === 'undefined') return;
  autoSyncOn = true;
  let last = Date.now();
  const sync = (force) => {
    if (!state.userId || document.visibilityState !== 'visible') return;
    if (!force && Date.now() - last < 20000) return;
    last = Date.now();
    refresh();
    loadProfile();
  };
  document.addEventListener('visibilitychange', () => sync(false));
  window.addEventListener('focus', () => sync(false));
  window.addEventListener('online', () => sync(true));
  setInterval(() => sync(true), 120000);
}
