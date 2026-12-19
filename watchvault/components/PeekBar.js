'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icons';

/**
 * A slim bar that slides in at the top as soon as you scroll back up a long page,
 * so search, Select and the rest are never a long scroll away. Hidden near the top
 * (the page's own header is there) and while you scroll down.
 */
export default function PeekBar({ title, children, force = false }) {
  const [mounted, setMounted] = useState(false);
  const [show, setShow] = useState(false);
  useEffect(() => {
    setMounted(true);
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      if (y < 220) setShow(false);
      else if (y < last - 6) setShow(true);
      else if (y > last + 6) setShow(false);
      last = y;
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  if (!mounted) return null;
  const on = show || (force && window.scrollY > 220);
  return createPortal(
    <div className={`peekbar ${on ? 'on' : ''}`} aria-hidden={!on} inert={!on}>
      <button className="peekbar-title as-button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} title="Back to the top">
        <Icon.Up width={16} height={16} />
        <b>{title}</b>
      </button>
      <div className="peekbar-actions">{children}</div>
    </div>,
    document.body
  );
}
