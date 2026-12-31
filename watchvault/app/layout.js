import './globals.css';
import './qol.css';
import { MotionInit } from '@/components/MotionSetting';
import AppShell from '@/components/AppShell';

export const metadata = {
  title: { default: 'R.S.', template: '%s · R.S.' },
  description: 'Everything you have watched: movies, series, anime and dramas from every country, tracked down to the episode.',
  appleWebApp: { capable: true, title: 'R.S.', statusBarStyle: 'black-translucent' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0b1310',
  colorScheme: 'dark',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="preconnect" href="https://image.tmdb.org" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Inter+Tight:wght@400;500;600;700&family=Manrope:wght@400;500;600;700&display=swap" />
      </head>
      <body>
        <MotionInit />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
