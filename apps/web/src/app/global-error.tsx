'use client';

import { useEffect, useState } from 'react';
import { LOCALE_META } from '@/lib/i18n';
import { useLocaleStore } from '@/stores/locale';
import { recoverPwa } from '@/lib/pwaRecovery';

/**
 * The last screen before a broken install. It may render while the catalogue
 * or the locale store is only half alive, so the copy is a tiny local fallback
 * rather than a new translation layer: Persian when the saved preference says
 * so, English otherwise.
 */
const COPY = {
  en: {
    eyebrow: 'Fresh cards needed',
    title: 'Parlour got stuck between versions.',
    body: 'Reload a clean copy of the app. Your invite link will stay in place.',
    refreshing: 'Refreshing…',
    reload: 'Reload clean copy',
  },
  fa: {
    eyebrow: 'کارت‌های تازه لازم است',
    title: 'پارلور بین دو نسخه گیر کرده.',
    body: 'نسخهٔ تازه‌ای از برنامه را بازخوانی کنید. پیوند دعوتتان همان‌جا می‌ماند.',
    refreshing: 'در حال بازخوانی…',
    reload: 'بازخوانی نسخهٔ تازه',
  },
} as const;

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const locale = useLocaleStore((state) => state.locale);
  const meta = LOCALE_META[locale] ?? LOCALE_META.en;
  const copy = COPY[locale === 'fa' ? 'fa' : 'en'];
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    console.error('[parlour] unrecoverable app error', error);
  }, [error]);

  const reloadClean = () => {
    if (recovering) return;
    setRecovering(true);
    void recoverPwa().catch(() => window.location.reload());
  };

  return (
    <html lang={meta.tag} dir={meta.dir}>
      <body
        style={{
          minHeight: '100dvh',
          margin: 0,
          display: 'grid',
          placeItems: 'center',
          padding: '24px',
          boxSizing: 'border-box',
          color: '#fff8e8',
          background: 'radial-gradient(circle at top, #315a62, #101b29 68%)',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <main style={{ maxWidth: 440, textAlign: 'center' }}>
          <p style={{ margin: '0 0 8px', color: '#ffd17c', fontWeight: 800 }}>{copy.eyebrow}</p>
          <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(28px, 8vw, 48px)' }}>{copy.title}</h1>
          <p style={{ margin: '0 0 24px', lineHeight: 1.5, color: '#d8e7e8' }}>{copy.body}</p>
          <button
            type="button"
            onClick={reloadClean}
            disabled={recovering}
            data-testid="pwa-clean-reload"
            style={{
              minHeight: 48,
              border: 0,
              borderRadius: 999,
              padding: '12px 22px',
              color: '#43200a',
              background: '#ffd17c',
              font: 'inherit',
              fontWeight: 800,
            }}
          >
            {recovering ? copy.refreshing : copy.reload}
          </button>
        </main>
      </body>
    </html>
  );
}
