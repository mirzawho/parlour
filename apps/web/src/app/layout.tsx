import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { ComfortSync } from '@/components/ComfortSync';
import { ColorModeSync } from '@/components/ColorModeSync';
import { AudioDirector } from '@/components/AudioDirector';
import { SceneStage } from '@/components/backgrounds/SceneStage';
import { SplashScreen } from '@/components/SplashScreen';
import { MenuShell } from '@/components/menu/MenuShell';
import { WipeOverlay } from '@/components/transitions/WipeOverlay';
import { PwaRegister } from '@/components/PwaRegister';
import { Analytics } from '@vercel/analytics/next';
import { CatGate } from '@/components/CatGate';
import { catRequired } from '@/lib/cat/account';
import './globals.css';

export const metadata: Metadata = {
  referrer: catRequired ? 'no-referrer' : undefined,
  title: {
    default: 'پارلور',
    template: '%s · پارلور',
  },
  applicationName: 'پارلور',
  description: 'بازی‌های ورق را با دوستان یا آفلاین با بات‌ها بازی کنید.',
  keywords: ['بازی ورق', 'چندنفره', 'بازی آفلاین'],
  category: 'games',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: [{ url: '/icon-192.png', type: 'image/png', sizes: '192x192' }],
    shortcut: '/icon-192.png',
  },
  appleWebApp: { capable: true, title: 'پارلور', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
  other: { 'mobile-web-app-capable': 'yes' },
};

/**
 * The table is an app surface, not a page: it is laid out to the viewport, it
 * drags cards, and a pinch that rescales it mid-hand breaks the thing rather
 * than revealing more of it. So the scale is pinned deliberately, and the cost
 * is stated rather than hidden — this is a WCAG 1.4.4 trade, made on the
 * grounds that a fixed-canvas game is not the reflowable content that rule is
 * written for. Type size and contrast carry the legibility burden instead.
 *
 * Because the lock also suppresses iOS Safari's focus auto-zoom, no input needs
 * to reach 16px to avoid it. Keep the lock and the input sizes together: if one
 * ever goes, the other has to be revisited in the same change.
 */
export const viewport: Viewport = {
  themeColor: '#152833',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  colorScheme: 'dark',
};

const developmentPwaReset = `
(() => {
  const marker = 'parlour-pwa-dev-reset';

  const reset = async () => {
    if (!('serviceWorker' in navigator)) return;

    const registrations = await navigator.serviceWorker.getRegistrations();
    const parlourRegistrations = registrations.filter((registration) => {
      const worker = registration.active ?? registration.waiting ?? registration.installing;
      return worker && new URL(worker.scriptURL).pathname === '/sw.js';
    });

    await Promise.all(parlourRegistrations.map((registration) => registration.unregister()));

    const cacheKeys = 'caches' in window ? await caches.keys() : [];
    const parlourCacheKeys = cacheKeys.filter((key) => key.startsWith('parlour-'));
    await Promise.all(parlourCacheKeys.map((key) => caches.delete(key)));

    const foundPwaState = parlourRegistrations.length > 0 || parlourCacheKeys.length > 0;
    const resetAttempts = Number(sessionStorage.getItem(marker) ?? 0);

    if (foundPwaState && resetAttempts < 2) {
      sessionStorage.setItem(marker, String(resetAttempts + 1));
      window.location.reload();
      return;
    }

    sessionStorage.removeItem(marker);
  };

  void reset().catch(() => undefined);
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa-IR" dir="rtl" data-color-mode="richer">
      <body className="min-h-dvh antialiased">
        {process.env.NODE_ENV === 'development' ? (
          <Script
            id="parlour-pwa-development-reset"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: developmentPwaReset }}
          />
        ) : null}
        <CatGate>
          <SceneStage />
          <MenuShell>{children}</MenuShell>
          <WipeOverlay />
          <SplashScreen />
          <ComfortSync />
          <ColorModeSync />
          <AudioDirector />
          {!catRequired && <PwaRegister />}
          {!catRequired && <Analytics />}
        </CatGate>
      </body>
    </html>
  );
}
