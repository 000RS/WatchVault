'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getSupabase, supabaseUrl } from '@/lib/supabase';
import { clearStore, initStore, useProfile, startAutoSync } from '@/lib/store';
import { Icon } from './Icons';
import QuickJump from './QuickJump';
import { prefsOf } from '@/lib/prefs';
import Toaster from './Toaster';
import { ThemePicker, useStoryTheme } from './Storybook';

const AuthContext = createContext({ session: null, user: null });

function Ambient() {
  return (
    <>
      <div className="ambient" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="grain" aria-hidden="true" />
    </>
  );
}

export function BrandMark() {
  // R.S. bookplate: a serif monogram inside a brass double ring
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#13201a" stroke="#c9a96e" strokeWidth="1" />
      <circle cx="16" cy="16" r="12.6" fill="none" stroke="#c9a96e" strokeWidth="0.5" opacity="0.6" />
      <text x="16" y="20.4" textAnchor="middle" fontFamily="'Cormorant Garamond', Georgia, serif" fontWeight="600" fontSize="12.5" fill="#e6cc96">
        RS
      </text>
    </svg>
  );
}
export const useAuth = () => useContext(AuthContext);

// Every page that can sit in the menu. Pinned ones lead the sidebar and fill the phone's tab bar;
// the rest follow (or sit under You on a phone). People choose and order them in Settings → Your menu.
export const PAGES = [
  { href: '/', label: 'Home', icon: Icon.Home, fixed: true },
  { href: '/list', label: 'My Vault', icon: Icon.List },
  { href: '/explore', label: 'Explore', icon: Icon.Compass },
  { href: '/fingerprint', label: 'Fingerprint', icon: Icon.Fingerprint },
  { href: '/add', label: 'Add', icon: Icon.Plus },
  { href: '/swipe', label: 'Swipe', icon: Icon.Flame },
  { href: '/tonight', label: 'Tonight', icon: Icon.Moon },
  { href: '/stats', label: 'Stats', icon: Icon.Chart },
  { href: '/taste', label: 'Taste', icon: Icon.Dna },
  { href: '/together', label: 'Together', icon: Icon.Blend },
  { href: '/wrapped', label: 'Wrapped', icon: Icon.Spark },
  { href: '/diary', label: 'Diary', icon: Icon.Book },
  { href: '/calendar', label: 'Release radar', icon: Icon.Radar },
  { href: '/services', label: 'My services', icon: Icon.Tv },
  { href: '/lists', label: 'Lists', icon: Icon.Stack },
  { href: '/top', label: 'Top lists', icon: Icon.Trophy },
  { href: '/friends', label: 'Friends', icon: Icon.Users },
  { href: '/activity', label: 'History', icon: Icon.Clock },
  { href: '/doctor', label: 'Vault Doctor', icon: Icon.Doctor },
  { href: '/chronicle', label: 'Chronicle', icon: Icon.Book },
  { href: '/import', label: 'Import & export', icon: Icon.Upload },
  { href: '/settings', label: 'Settings', icon: Icon.Settings, fixed: true },
  { href: '/feedback', label: 'Feedback', icon: Icon.Message, fixed: true },
];
export const DEFAULT_PINNED = ['/', '/list', '/explore', '/add', '/calendar', '/diary', '/chronicle'];
// Out of the menu unless you bring them back (Settings → Your menu)
export const DEFAULT_HIDDEN = ['/tonight', '/together'];
const ADMIN = { href: '/admin/feedback', label: 'Feedback inbox', icon: Icon.Inbox };

/** { pinned, others } for this person's menu. */
export function menuFor(profile) {
  const m = prefsOf(profile).menu || {};
  const byHref = new Map(PAGES.map((p) => [p.href, p]));
  const hidden = new Set((m.hidden || DEFAULT_HIDDEN).filter((h) => !byHref.get(h)?.fixed));
  const pinnedHrefs = ['/', ...(m.pinned || DEFAULT_PINNED).filter((h) => h !== '/' && byHref.has(h) && !hidden.has(h))];
  const pinned = pinnedHrefs.map((h) => byHref.get(h));
  const others = PAGES.filter((p) => !pinnedHrefs.includes(p.href) && !hidden.has(p.href));
  if (profile?.is_admin) others.push(ADMIN);
  return { pinned, others };
}
export const secondaryFor = (profile) => {
  const { pinned, others } = menuFor(profile);
  return [...pinned.slice(4), ...others];
};

export default function AppShell({ children }) {
  const sb = getSupabase();
  const path = usePathname();
  const isPublic = path.startsWith('/u/');
  const isPreview = path === '/preview';
  const [session, setSession] = useState(undefined);
  // Arrived from a "reset your password" email: ask for the new password before anything else.
  const [recovery, setRecovery] = useState(() => typeof window !== 'undefined' && /type=recovery|[?&]reset=1/.test(window.location.hash + window.location.search));

  useEffect(() => {
    if (!sb || isPreview) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((e, s) => {
      if (e === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, [sb, isPreview]);

  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  useEffect(() => {
    if (isPreview) return;
    if (session?.user?.id) {
      initStore(session.user.id);
      startAutoSync();
    }
    if (session === null) clearStore();
  }, [session, isPreview]);

  if (isPreview) return children;

  if (!sb)
    return (
      <>
        <Ambient />
        <SetupNeeded />
      </>
    );

  if (isPublic) {
    return (
      <AuthContext.Provider value={{ session: session || null, user: session?.user || null }}>
        <Ambient />
        {session ? (
          <Frame>{children}</Frame>
        ) : (
          <>
            <header className="public-bar">
              <Link href="/" className="brand">
                <BrandMark />
                R.S.
              </Link>
              <Link href="/" className="btn sm">
                Sign in
              </Link>
            </header>
            <main className="main">
              <div className="page-enter">{children}</div>
            </main>
          </>
        )}
        <Toaster />
      </AuthContext.Provider>
    );
  }

  if (session === undefined) return <div className="boot" aria-label="Loading" />;
  if (session && recovery)
    return (
      <>
        <Ambient />
        <NewPassword sb={sb} onDone={() => (setRecovery(false), window.history.replaceState(null, '', '/'))} />
        <Toaster />
      </>
    );
  if (!session)
    return (
      <>
        <Ambient />
        <SignIn sb={sb} />
      </>
    );

  return (
    <AuthContext.Provider value={{ session, user: session.user }}>
      <Ambient />
      <Frame>{children}</Frame>
      <Toaster />
    </AuthContext.Provider>
  );
}

// Route-specific visual chapters share one navigation and component system.
function chapterFor(path) {
  const segment = path.split('/')[1];
  if (!segment) return 'home';
  const chapters = {
    list: 'vault', lists: 'vault', top: 'vault', doctor: 'vault', import: 'vault',
    explore: 'explore', search: 'explore', perfect: 'explore', person: 'explore', studio: 'explore',
    diary: 'diary', activity: 'diary', calendar: 'radar', services: 'radar',
    chronicle: 'portrait', stats: 'portrait', fingerprint: 'portrait', taste: 'portrait', wrapped: 'portrait', u: 'portrait',
    title: 'title', collection: 'title', friends: 'social', together: 'social', blends: 'social', swipe: 'social',
    tonight: 'explore', add: 'vault',
  };
  return chapters[segment] || 'utility';
}

function Frame({ children }) {
  const path = usePathname();
  const profile = useProfile();
  const { user } = useAuth();
  const [theme, setTheme] = useStoryTheme(user?.id || 'guest');
  const active = (href) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));
  const { pinned, others } = menuFor(profile);
  const tabs = pinned.slice(0, 4);
  const links = secondaryFor(profile);
  const moreActive = links.some((l) => active(l.href)) || path === '/more';

  return (
    <div className="frame" data-chapter={chapterFor(path)} data-rs-theme={theme}>
      <aside className="sidebar" aria-label="Main">
        <Link href="/" className="rs-brand" aria-label="R.S. home">R<span>/</span>S<span className="rs-brand-dot">.</span></Link>
        <button className="side-search" onClick={() => window.dispatchEvent(new Event('wv:quickjump'))}>
          <Icon.Search width={16} height={16} />
          <span>Quick find</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav className="side-nav">
          {pinned.map((l) => (
            <Link key={l.href} href={l.href} className={`side-link ${active(l.href) ? 'on' : ''}`} aria-current={active(l.href) ? 'page' : undefined}>
              <l.icon />
              <span>{l.label}</span>
            </Link>
          ))}
          <div className="side-gap" />
          {others.map((l) => (
            <Link key={l.href} href={l.href} className={`side-link ${active(l.href) ? 'on' : ''}`} aria-current={active(l.href) ? 'page' : undefined}>
              <l.icon />
              <span>{l.label}</span>
            </Link>
          ))}
        </nav>
        <ThemePicker value={theme} onChange={setTheme} />
        {profile?.username && (
          <Link href={`/u/${profile.username}`} className="side-profile">
            <span className="avatar sm">{(profile.display_name || profile.username)[0].toUpperCase()}</span>
            <span className="side-profile-name">{profile.display_name || `@${profile.username}`}</span>
          </Link>
        )}
      </aside>

      <main className="main">
        <header className="rs-topline"><Link href="/" className="rs-brand rs-mobile-brand" aria-label="R.S. home">R<span>/</span>S<span className="rs-brand-dot">.</span></Link><div className="row"><button className="btn sm" onClick={() => window.dispatchEvent(new Event("wv:quickjump"))}><Icon.Search width={16} height={16}/> Quick find</button><ThemePicker value={theme} onChange={setTheme}/></div></header>
        <div className="page-enter" key={path}>
          {children}
        </div>
      </main>

      <QuickJump pages={[...pinned, ...others]} />
      <nav className="tabbar" aria-label="Main">
        {tabs.map((l) => (
          <Link key={l.href} href={l.href} className={`tab ${active(l.href) ? 'on' : ''}`} aria-current={active(l.href) ? 'page' : undefined}>
            <l.icon />
            <span>{l.label}</span>
          </Link>
        ))}
        <Link href="/more" className={`tab ${moreActive ? 'on' : ''}`} aria-current={moreActive ? 'page' : undefined}>
          <Icon.User />
          <span>You</span>
        </Link>
      </nav>
    </div>
  );
}


function SignIn({ sb }) {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    if (mode === 'reset') {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/?reset=1` });
      setBusy(false);
      if (error) return setMessage({ kind: 'error', text: error.message });
      setMessage({ kind: 'ok', text: 'If that email has an account, a reset link is on its way. Open it on this device and choose a new password.' });
      return;
    }
    const fn = mode === 'signin' ? sb.auth.signInWithPassword : sb.auth.signUp;
    const { data, error } = await fn.call(sb.auth, { email: email.trim(), password });
    setBusy(false);
    if (error) return setMessage({ kind: 'error', text: error.message });
    if (mode === 'signup' && !data.session) {
      setMessage({ kind: 'ok', text: 'Account created. Open the confirmation email, then sign in here.' });
      setMode('signin');
    }
  }

  return (
    <div className="auth">
      <div className="auth-art" aria-hidden="true">
        <div className="auth-art-inner">
          <p className="auth-kicker">
            <BrandMark /> R.S.
          </p>
          <p className="auth-line">Your stories.<br/><em>Your world.</em></p>
        </div>
      </div>
      <form className="auth-card" onSubmit={submit}>
        <h1 className="h-page">{mode === 'signin' ? 'Sign in' : mode === 'reset' ? 'Reset your password' : 'Create your vault'}</h1>
        <p className="muted">{mode === 'reset' ? 'Enter your email and we’ll send you a link to choose a new password.' : 'Movies, series, anime and dramas from every country, tracked down to the episode.'}</p>
        <label className="field">
          <span>Email</span>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'reset' && (
          <label className="field">
            <span>Password</span>
            <input id="password" className="input" type="password" minLength={6} required autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {mode === 'signin' && (
          <button type="button" className="as-text-link small" style={{ justifySelf: 'start' }} onClick={() => (setMode('reset'), setMessage(null))}>
            Forgot your password?
          </button>
        )}
        {message && <div className={`notice ${message.kind}`}>{message.text}</div>}
        {message?.kind === 'error' && /path|fetch|network/i.test(message.text) && (
          <p className="hint">Database address in use: {supabaseUrl()}. It should look like https://xxxx.supabase.co with nothing after it.</p>
        )}
        <button className="btn primary full" disabled={busy}>
          {busy ? 'One moment…' : mode === 'signin' ? 'Sign in' : mode === 'reset' ? 'Send reset link' : 'Create account'}
        </button>
        <Link className="btn full" href="/preview">Explore the interactive sample</Link>
        <button type="button" className="btn ghost full" onClick={() => (setMode(mode === 'signin' ? 'signup' : 'signin'), setMessage(null))}>
          {mode === 'signin' ? 'New here? Create an account' : 'Back to sign in'}
        </button>
      </form>
    </div>
  );
}

/** After the reset link: pick the new password, then carry on into the app. */
export function NewPassword({ sb, onDone, inline = false }) {
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  async function submit(e) {
    e.preventDefault();
    if (pw !== again) return setMessage({ kind: 'error', text: 'The two passwords don’t match.' });
    setBusy(true);
    const { error } = await sb.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMessage({ kind: 'error', text: error.message });
    setPw('');
    setAgain('');
    setMessage({ kind: 'ok', text: 'Password changed.' });
    onDone?.();
  }
  const form = (
    <form className={inline ? 'stack' : 'auth-card'} onSubmit={submit}>
      {!inline && <h1 className="h-page">Choose a new password</h1>}
      <label className="field">
        <span>New password</span>
        <input id="new-password" className="input" type="password" minLength={6} required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      </label>
      <label className="field">
        <span>Type it again</span>
        <input id="new-password-2" className="input" type="password" minLength={6} required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </label>
      {message && <div className={`notice ${message.kind}`}>{message.text}</div>}
      <button className={`btn primary ${inline ? '' : 'full'}`} disabled={busy} style={inline ? { justifySelf: 'start' } : undefined}>
        {busy ? 'Saving…' : 'Save new password'}
      </button>
    </form>
  );
  return inline ? form : <div className="auth single">{form}</div>;
}

function SetupNeeded() {
  return (
    <div className="center-page">
      <div className="card narrow">
        <h1 className="h-page">Almost there</h1>
        <p>
          The database isn&apos;t connected yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to your environment variables, then redeploy.
        </p>
      </div>
    </div>
  );
}
