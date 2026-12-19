export default function manifest() {
  return {
    name: 'R.S.',
    short_name: 'R.S.',
    description: 'Everything you watch, in one place, with a fingerprint of your taste.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0b1310',
    theme_color: '#0b1310',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    // Share a page from Netflix, YouTube, IMDb or a browser to R.S. (Android) and it opens in Add.
    share_target: { action: '/add', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
    shortcuts: [
      { name: 'Add', url: '/add' },
      { name: 'Up next', url: '/' },
      { name: 'Explore', url: '/explore' },
      { name: 'Diary', url: '/diary' },
    ],
  };
}
