'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';

export default function NotFound() {
  const t = useT();
  return (
    <main className="grid min-h-screen place-content-center gap-6 text-center">
      <h1 className="font-display text-2xl font-bold">{t('common.notFound')}</h1>
      <Link href="/" className="btn-fat">
        {t('common.goHome')}
      </Link>
    </main>
  );
}
