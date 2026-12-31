// Track writes by catalogue identity, not temp database id. A refresh that began
// before an insert/edit/delete must not overwrite its result, even if the write
// finished by the time that refresh returned.
export function createEntryJournal(keyOf) {
  let revision = 0;
  const latest = new Map();
  const active = new Map();
  const touch = keys => {
    revision++;
    for (const key of keys) latest.set(key, revision);
  };
  function begin(keys) {
    const list = [...new Set(keys)];
    touch(list);
    for (const key of list) active.set(key, (active.get(key) || 0) + 1);
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      touch(list);
      for (const key of list) {
        const count = (active.get(key) || 1) - 1;
        if (count) active.set(key, count);
        else active.delete(key);
      }
    };
  }
  const startRefresh = () => ({revision, active: new Set(active.keys())});
  function reconcile(fresh, local, started) {
    const protectedKey = key => active.has(key) || started.active.has(key) || (latest.get(key) || 0) > started.revision;
    // The local copy wins for protected keys (including intentional removals).
    const result = new Map(fresh.filter(row => !protectedKey(keyOf(row))).map(row => [keyOf(row), row]));
    for (const row of local || []) {
      const key = keyOf(row);
      if (protectedKey(key)) result.set(key, row);
    }
    return [...result.values()].sort((a,b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
  }
  return { begin, touch, startRefresh, reconcile };
}
