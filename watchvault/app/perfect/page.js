'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Perfect watch now lives in Story Fingerprint → Make your own. */
export default function PerfectRedirect() {
  const router = useRouter();
  useEffect(() => router.replace('/fingerprint?tab=make'), [router]);
  return null;
}
