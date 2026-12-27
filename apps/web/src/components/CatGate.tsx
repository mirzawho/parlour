'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { catRequired, readLaunch, requestAccount, type AccountFailure } from '@/lib/cat/account';
import { useT } from '@/lib/i18n';
import { useAccountStore } from '@/stores/account';
import { useMatchFlowStore } from '@/stores/matchFlow';

export function CatGate({ children }: { children: ReactNode }) {
  const t = useT();
  const account = useAccountStore((s) => s.account);
  const error = useAccountStore((s) => s.error);
  const [attempt, retry] = useState(0);
  const pending = useRef<string | null>(null);
  useEffect(() => {
    if (!catRequired) return;
    const controller = new AbortController();
    const { signal } = controller;
    const run = async () => {
      const previous = useAccountStore.getState().account;
      useAccountStore.setState({ account: null, error: null });
      try {
        const raw = readLaunch() ?? pending.current;
        pending.current = raw;
        const verified = await requestAccount(raw, signal);
        if (signal.aborted) return;
        if (raw || (previous && previous.user_id !== verified.user_id)) {
          const { clearActiveMultiplayerSession, getActiveMultiplayerSession } =
            await import('@/app/_multiplayer/roomSession');
          if (signal.aborted) return;
          getActiveMultiplayerSession()?.close();
          clearActiveMultiplayerSession();
          useMatchFlowStore.setState({ lastMatch: null, playAgain: null });
        }
        pending.current = null;
        useAccountStore.setState({ account: verified, error: null });
        // eslint-disable-next-line no-console -- no identifiers or launch data.
        console.info('Cat account ready');
      } catch (cause) {
        if (signal.aborted) return;
        const code = cause instanceof Error ? cause.message : '';
        const reason: AccountFailure =
          code === 'invalid' || code === 'expired' || code === 'launch' ? code : 'unavailable';
        if (reason === 'invalid' || reason === 'expired') pending.current = null;
        console.warn('Cat account unavailable', reason);
        useAccountStore.setState({ account: null, error: reason });
      }
    };
    void run();
    const refresh = () => {
      controller.abort();
      useAccountStore.setState({ account: null, error: null });
      retry((value) => value + 1);
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    const onHashChange = () => {
      if (new URLSearchParams(window.location.hash.slice(1)).has('tgWebAppData')) refresh();
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('pageshow', restore);
    return () => {
      controller.abort();
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('pageshow', restore);
    };
  }, [attempt]);

  if (!catRequired || account) return <>{children}</>;
  return (
    <main className="safe-page grid min-h-dvh place-items-center text-center">
      <div className="panel-soft max-w-sm p-6">
        <p role={error ? 'alert' : 'status'}>{t(error ? `cat.${error}` : 'cat.loading')}</p>
        {error && error !== 'invalid' && error !== 'expired' && (
          <button type="button" className="btn-fat mt-4" onClick={() => retry(attempt + 1)}>
            {t('cat.retry')}
          </button>
        )}
      </div>
    </main>
  );
}
