'use client';

import { useEffect, useRef } from 'react';

/** Loads the next page by itself as you scroll near the bottom, so lists just keep going. */
export default function AutoMore({ onMore, active = true, busy = false }) {
  const ref = useRef(null);
  const cb = useRef(onMore);
  cb.current = onMore;
  useEffect(() => {
    if (!active || busy || !ref.current) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && cb.current(), { rootMargin: '900px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [active, busy]);
  if (!active) return null;
  return <div ref={ref} className="auto-more" aria-hidden="true">{busy && <span className="auto-more-dots"><i /><i /><i /></span>}</div>;
}
