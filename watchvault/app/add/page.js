'use client';

import { ChapterHeading } from '@/components/EditorialWorkspace';

import { useEffect, useRef, useState } from 'react';
import { useEntries } from '@/lib/store';
import { searchEverything } from '@/lib/catalog';
import { applyUpdate, describeUpdate, parseSaid, resolveLink, resolveUpdates, shrinkImage, traceAnime } from '@/lib/quickAdd';
import { askGuide, useAiEnabled } from '@/components/Ask';
import { TitleTile } from '@/components/Tiles';
import Poster from '@/components/Poster';
import { Icon } from '@/components/Icons';
import { toast } from '@/lib/toast';

const MODES = [
  { id: 'say', label: 'Say it', icon: Icon.Mic },
  { id: 'what', label: 'What was that show?', icon: Icon.Camera },
  { id: 'link', label: 'From a link', icon: Icon.Link },
];

/** Add without searching: talk, paste a link (or share one to the app), or show a screenshot. */
export default function AddPage() {
  const [mode, setMode] = useState('say');
  const [shared, setShared] = useState(null);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const url = sp.get('url') || (sp.get('text') || '').match(/https?:\/\/\S+/)?.[0] || '';
    const title = sp.get('title') || (sp.get('text') || '').replace(/https?:\/\/\S+/g, '').trim();
    if (url || title) {
      setShared({ url, title });
      setMode('link');
    }
    if (sp.get('mode') && MODES.some((m) => m.id === sp.get('mode'))) setMode(sp.get('mode'));
  }, []);

  return (
    <>
      <ChapterHeading>
        <div className="head-text">
          <h1 className="h-page">Add</h1>
          <p className="muted">No searching: say what you watched, show a screenshot, or share a link straight to R.S..</p>
        </div>
      </ChapterHeading>
      <div className="tabs add-tabs" role="tablist">
        {MODES.map((m) => (
          <button key={m.id} role="tab" aria-selected={mode === m.id} className={`tab-btn ${mode === m.id ? 'on' : ''}`} onClick={() => setMode(m.id)}>
            <m.icon width={16} height={16} /> {m.label}
          </button>
        ))}
      </div>
      {mode === 'say' && <SayIt />}
      {mode === 'what' && <WhatWasThat />}
      {mode === 'link' && <FromLink shared={shared} />}
    </>
  );
}

/* ---------------- Say it ---------------- */

function useSpeech(onText) {
  const rec = useRef(null);
  const [listening, setListening] = useState(false);
  const supported = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  function start() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const r = new SR();
    r.lang = navigator.language || 'en-NZ';
    r.interimResults = true;
    r.continuous = true;
    let finalText = '';
    r.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalText += `${t} `;
        else interim += t;
      }
      onText((finalText + interim).trim());
    };
    r.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed') toast('Allow the microphone to talk to R.S.', { kind: 'error' });
    };
    r.onend = () => setListening(false);
    rec.current = r;
    r.start();
    setListening(true);
  }
  const stop = () => rec.current?.stop();
  return { supported, listening, start, stop };
}

function SayIt() {
  const [text, setText] = useState('');
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const ai = useAiEnabled();
  const speech = useSpeech(setText);

  async function read() {
    if (!text.trim()) return;
    setBusy(true);
    setRows(null);
    try {
      let updates = null;
      if (ai) updates = await askGuide({ mode: 'log', text }).then((d) => d.updates).catch(() => null);
      if (!updates?.length) updates = parseSaid(text);
      if (!updates.length) {
        toast('Try something like “finished season 2 of Dark, started Frieren”');
        return;
      }
      setRows((await resolveUpdates(updates)).map((r) => ({ ...r, on: true })));
    } finally {
      setBusy(false);
    }
  }

  async function saveAll() {
    setBusy(true);
    let ok = 0;
    for (const r of rows.filter((x) => x.on && (x.entry || x.pick))) {
      try {
        await applyUpdate(r);
        ok++;
      } catch (e) {
        toast(e.message, { kind: 'error' });
      }
    }
    setBusy(false);
    toast(`${ok} ${ok === 1 ? 'title' : 'titles'} updated`);
    setRows(null);
    setText('');
  }

  return (
    <section className="panel stack" style={{ padding: 20 }}>
      <div className="say-box">
        <textarea
          id="say-text"
          className="input say-text"
          rows={3}
          placeholder="e.g. Finished season 2 of Dark, watched 3 episodes of One Piece, started Frieren and want to watch Dune"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && read()}
        />
        {speech.supported && (
          <button className={`mic-btn ${speech.listening ? 'on' : ''}`} onClick={() => (speech.listening ? speech.stop() : speech.start())} aria-label={speech.listening ? 'Stop listening' : 'Talk'}>
            <Icon.Mic width={26} height={26} />
          </button>
        )}
      </div>
      <div className="row">
        <button className="btn primary" disabled={busy || !text.trim()} onClick={read}>
          {busy && !rows ? 'Reading…' : 'Check what I said'}
        </button>
        <span className="muted small">{speech.listening ? 'Listening… tap the mic when you’re done.' : speech.supported ? 'Tap the mic and talk, or type.' : 'Type it here (talking needs Chrome, Edge or Safari).'} Nothing saves until you confirm.</span>
      </div>

      {rows && (
        <div className="stack-sm">
          <h2 className="h-sub">Here&apos;s what I understood</h2>
          {rows.map((r, i) => {
            const d = describeUpdate(r);
            return (
              <div key={i} className={`say-row ${r.on ? '' : 'off'}`}>
                <input type="checkbox" checked={r.on} onChange={() => setRows(rows.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} aria-label={`Include ${d.name}`} />
                <Poster src={r.entry?.poster_url || r.pick?.poster} title={d.name} size="sm" />
                <span className="stack-sm" style={{ minWidth: 0 }}>
                  <b>{d.name}</b>
                  <span className="small">
                    {d.what}
                    {d.isNew ? <span className="muted"> · new to your vault</span> : <span className="muted"> · in your vault</span>}
                  </span>
                  {!r.entry && r.choices.length > 1 && (
                    <select className="select inline" value={r.choices.indexOf(r.pick)} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, pick: x.choices[Number(e.target.value)] } : x)))} aria-label="Which title">
                      {r.choices.map((c, k) => (
                        <option key={k} value={k}>
                          {c.title} {c.year ? `(${c.year})` : ''} · {c.mediaType === 'movie' ? 'film' : c.mediaType === 'anime' || c.category === 'anime' ? 'anime' : 'series'}
                        </option>
                      ))}
                    </select>
                  )}
                  {!r.entry && !r.choices.length && <span className="muted small">Couldn&apos;t find “{r.title}”. Untick it or say it differently.</span>}
                </span>
              </div>
            );
          })}
          <div className="row">
            <button className="btn primary" disabled={busy || !rows.some((r) => r.on && (r.entry || r.pick))} onClick={saveAll}>
              {busy ? 'Saving…' : `Save ${rows.filter((r) => r.on && (r.entry || r.pick)).length}`}
            </button>
            <button className="btn ghost" onClick={() => setRows(null)}>
              Start over
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- What was that show? ---------------- */

function WhatWasThat() {
  const ai = useAiEnabled();
  const [desc, setDesc] = useState('');
  const [image, setImage] = useState(null); // { dataUrl, blob }
  const [anime, setAnime] = useState(null);
  const [guesses, setGuesses] = useState(null);
  const [busy, setBusy] = useState(false);

  async function pickFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) return toast('Pick a picture (a screenshot works best)', { kind: 'error' });
    const img = await shrinkImage(file);
    setImage(img);
    setAnime(null);
    setGuesses(null);
  }
  useEffect(() => {
    const paste = (e) => {
      const f = [...(e.clipboardData?.files || [])].find((x) => /^image\//.test(x.type));
      if (f) pickFile(f);
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, []);

  async function find() {
    setBusy(true);
    setAnime(null);
    setGuesses(null);
    try {
      const jobs = [];
      if (image) jobs.push(traceAnime(image.blob).then(setAnime, (e) => (setAnime([]), toast(e.message, { kind: 'error' }))));
      if (ai && (desc.trim() || image))
        jobs.push(
          askGuide({ mode: 'identify', text: desc, image: image?.dataUrl })
            .then(async (d) => {
              const found = await Promise.all((d.guesses || []).map(async (g) => ({ ...g, item: (await searchEverything(g.title, { type: g.kind === 'movie' ? 'movie' : 'all' }).catch(() => ({ items: [] }))).items.find((i) => !g.year || Math.abs((i.year || g.year) - g.year) <= 1) })));
              setGuesses(found.filter((g) => g.item));
            })
            .catch(() => setGuesses([]))
        );
      else if (desc.trim()) jobs.push(searchEverything(desc.trim()).then((r) => setGuesses(r.items.slice(0, 6).map((item) => ({ item, why: '' })))).catch(() => setGuesses([])));
      await Promise.all(jobs);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel stack" style={{ padding: 20 }}>
      <label className={`drop ${image ? 'has' : ''}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), pickFile(e.dataTransfer.files?.[0]))}>
        <input type="file" accept="image/*" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
        {image ? <img src={image.dataUrl} alt="Your screenshot" className="drop-img" /> : <Icon.Camera width={30} height={30} />}
        <span className="small">{image ? 'Tap to use a different picture' : 'Add a screenshot: tap, drop it here, or paste it'}</span>
      </label>
      <textarea id="what-desc" className="input" rows={3} placeholder="…or describe it: “Korean show where a prosecutor goes back in time to get revenge on the chaebol family”, “anime with a girl who's a centuries-old elf mage”" value={desc} onChange={(e) => setDesc(e.target.value)} />
      <div className="row">
        <button className="btn primary" disabled={busy || (!image && !desc.trim())} onClick={find}>
          {busy ? 'Looking…' : 'Find it'}
        </button>
        <span className="muted small">{ai ? 'Anime screenshots are matched to the exact episode; anything else is identified by the AI guide.' : 'Anime screenshots are matched to the exact episode. For live-action screenshots and plot descriptions, turn on the free AI guide (see README).'}</span>
      </div>

      {anime && (
        <div className="stack-sm">
          <h2 className="h-sub">{anime.length ? 'From the screenshot' : 'No anime match for that screenshot'}</h2>
          <div className="grid-posters">
            {anime.map((a) => (
              <div key={a.item.sourceId} className="perfect-item">
                <TitleTile item={a.item} />
                <span className="perfect-why small">
                  {a.episode ? `Episode ${a.episode} at ${a.at}` : `At ${a.at}`} · {Math.round(a.similarity * 100)}% match
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {guesses && (
        <div className="stack-sm">
          <h2 className="h-sub">{guesses.length ? 'Probably one of these' : 'Nothing found. Add a detail or two and try again.'}</h2>
          <div className="grid-posters">
            {guesses.map((g, i) => (
              <div key={i} className="perfect-item">
                <TitleTile item={g.item} />
                {g.why && <span className="perfect-why small">{g.why}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- From a link ---------------- */

function FromLink({ shared }) {
  const { lookup } = useEntries();
  const [url, setUrl] = useState(shared?.url || '');
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);

  async function go(u = url, title = shared?.title) {
    if (!u.trim() && !title) return;
    setBusy(true);
    setItems(null);
    try {
      const r = await resolveLink(u, title);
      if (r.item) setItems([r.item]);
      else if (r.query) setItems((await searchEverything(r.query)).items.slice(0, 8));
      else setItems([]);
    } catch (e) {
      toast(e.message, { kind: 'error' });
      setItems([]);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (shared) go(shared.url, shared.title);
  }, [shared]); // eslint-disable-line react-hooks/exhaustive-deps

  const bookmarklet = `javascript:location.href='${origin}/add?url='+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title)`;
  return (
    <section className="panel stack" style={{ padding: 20 }}>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <input id="link-url" className="input" style={{ flex: '1 1 260px', width: 'auto' }} placeholder="Paste a link from IMDb, TMDB, Letterboxd, MyAnimeList, AniList, Netflix, YouTube…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="btn primary" disabled={busy || !url.trim()}>
          {busy ? 'Finding…' : 'Find it'}
        </button>
      </form>
      {shared?.title && <p className="muted small">Shared: “{shared.title}”</p>}
      {items && (
        <div className="stack-sm">
          <h2 className="h-sub">{items.length === 1 ? (lookup(items[0]) ? 'Already in your vault' : 'Found it') : items.length ? 'Which one?' : 'Couldn’t tell from that link. Try the title instead.'}</h2>
          <div className="grid-posters">
            {items.map((i) => (
              <TitleTile key={`${i.mediaType}${i.sourceId}`} item={i} />
            ))}
          </div>
        </div>
      )}
      <div className="group">
        <div className="group-row" style={{ display: 'block' }}>
          <b>On your phone</b>
          <p className="muted small">Install R.S. (Share → Add to Home Screen, or Install app), then tap Share on any page in Netflix, YouTube, IMDb or your browser and pick R.S.. It lands here with the title found. Sharing to apps works on Android; on iPhone, copy the link and paste it above.</p>
        </div>
        <div className="group-row" style={{ display: 'block' }}>
          <b>On your computer</b>
          <p className="muted small">
            Drag this button to your bookmarks bar. On any film, show or anime page, click it and the title opens here, ready to add:{' '}
            {origin && (
              // React won't render a javascript: link, so the bookmarklet's address is set directly
              <a className="btn sm" ref={(el) => el && el.setAttribute('href', bookmarklet)} onClick={(e) => (e.preventDefault(), toast('Drag it to your bookmarks bar instead of clicking'))}>
                ＋ Save to R.S.
              </a>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}

