'use client';

import { DEFAULT_HIDDEN, DEFAULT_PINNED, PAGES } from './AppShell';
import { prefsOf, savePrefs } from '@/lib/prefs';
import { useProfile } from '@/lib/store';
import { toast } from '@/lib/toast';
import { Icon } from './Icons';

/** My WatchVault: choose which pages lead the menu (and the phone's tab bar), in what order, and hide the rest. */
export default function MenuSettings() {
  const profile = useProfile();
  const m = prefsOf(profile).menu || {};
  const pinned = (m.pinned || DEFAULT_PINNED).filter((h) => h !== '/');
  const hidden = new Set(m.hidden || DEFAULT_HIDDEN);
  const save = (menu, msg) => savePrefs(profile, { menu: { pinned, hidden: [...hidden], ...menu } }).then(() => msg && toast(msg), (e) => toast(e.message, { kind: 'error' }));
  const move = (h, by) => {
    const i = pinned.indexOf(h), j = i + by;
    if (j < 0 || j >= pinned.length) return;
    const next = [...pinned];
    [next[i], next[j]] = [next[j], next[i]];
    save({ pinned: next });
  };
  const pages = PAGES.filter((p) => p.href !== '/');
  const order = [...pinned.map((h) => pages.find((p) => p.href === h)).filter(Boolean), ...pages.filter((p) => !pinned.includes(p.href))];

  return (
    <section>
      <h2 className="group-title">Your menu</h2>
      <div className="group menu-settings">
      <div className="group-row">
        <p className="muted small" style={{ margin: 0 }}>Pin what you use most: pinned pages lead the menu, and the first three sit in your phone&apos;s tab bar next to Home. Hide anything you never open.</p>
      </div>
      {order.map((p) => {
        const isPinned = pinned.includes(p.href);
        const isHidden = hidden.has(p.href);
        const i = pinned.indexOf(p.href);
        return (
          <div key={p.href} className={`group-row menu-row ${isHidden ? 'off' : ''}`}>
            <span className="row">
              <p.icon />
              <b>{p.label}</b>
              {isPinned && i < 3 && <span className="pill">Tab bar</span>}
            </span>
            <span className="row" style={{ gap: 6 }}>
              {isPinned && (
                <>
                  <button className="icon-btn" disabled={i === 0} onClick={() => move(p.href, -1)} aria-label={`Move ${p.label} up`}>
                    <Icon.Up width={15} height={15} />
                  </button>
                  <button className="icon-btn" disabled={i === pinned.length - 1} onClick={() => move(p.href, 1)} aria-label={`Move ${p.label} down`}>
                    <Icon.Down width={15} height={15} />
                  </button>
                </>
              )}
              {!isHidden && (
                <button className={`btn sm ${isPinned ? 'primary' : ''}`} onClick={() => save({ pinned: isPinned ? pinned.filter((h) => h !== p.href) : [...pinned, p.href] })}>
                  {isPinned ? 'Pinned' : 'Pin'}
                </button>
              )}
              {!p.fixed && (
                <button
                  className="btn sm ghost"
                  onClick={() => {
                    const h = new Set(hidden);
                    isHidden ? h.delete(p.href) : h.add(p.href);
                    save({ hidden: [...h], pinned: pinned.filter((x) => x !== p.href) }, isHidden ? `${p.label} is back in your menu` : `${p.label} hidden from your menu`);
                  }}
                >
                  {isHidden ? 'Show' : 'Hide'}
                </button>
              )}
            </span>
          </div>
        );
      })}
      <div className="group-row">
        <span className="muted small">Hidden pages still open from links and Quick find.</span>
        <button className="btn sm ghost" onClick={() => savePrefs(profile, { menu: {} }).then(() => toast('Menu reset'))}>
          Reset
        </button>
      </div>
      </div>
    </section>
  );
}
