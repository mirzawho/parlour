export const catRequired = process.env.NEXT_PUBLIC_CAT_MODE === 'required';

export type Account = {
  user_id: string;
  fullname: string;
  avatar: '/api/v1/me/avatar' | null;
};

type Bridge = { initData?: string; ready?: () => void };
type LaunchWindow = Window & { Telegram?: { WebApp?: Bridge }; Cat?: { WebApp?: Bridge } };
export type AccountFailure = 'launch' | 'invalid' | 'expired' | 'unavailable';

/** Read the signed string, never the bridge's decoded identity object. */
export function readLaunch(): string | null {
  const host = window as LaunchWindow;
  const bridge = host.Telegram?.WebApp ?? host.Cat?.WebApp;
  const raw = bridge?.initData;
  const url = new URL(window.location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const parameters = [
    ...url.searchParams.getAll('tgWebAppData'),
    ...fragment.getAll('tgWebAppData'),
  ];
  if (parameters.length) {
    url.searchParams.delete('tgWebAppData');
    if (fragment.has('tgWebAppData')) {
      fragment.delete('tgWebAppData');
      url.hash = fragment.toString();
    }
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
  // eslint-disable-next-line no-console -- launch diagnostics contain only presence flags.
  console.info('Cat launch', {
    telegramBridge: Boolean(host.Telegram?.WebApp),
    catBridge: Boolean(host.Cat?.WebApp),
    signedData: Boolean(raw || parameters.length),
    parameter: parameters.length > 0,
  });
  if (
    parameters.length > 1 ||
    (parameters.length && (!parameters[0] || (raw && raw !== parameters[0])))
  ) {
    throw new Error('invalid');
  }
  try {
    bridge?.ready?.();
  } catch {
    // A missing native presentation hook must not affect signature validation.
    console.warn('Cat bridge ready signal unavailable');
  }
  return raw || parameters[0] || null;
}

export async function requestAccount(raw: string | null, signal?: AbortSignal): Promise<Account> {
  const response = await fetch(raw ? '/api/v1/auth/cat' : '/api/v1/me', {
    method: raw ? 'POST' : 'GET',
    ...(raw ? { body: raw, headers: { 'Content-Type': 'text/plain;charset=UTF-8' } } : {}),
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (response.status === 401) {
    if (!raw) throw new Error('launch');
    const data = await response.json();
    throw new Error(data?.error === 'expired_launch' ? 'expired' : 'invalid');
  }
  if (!response.ok) throw new Error('unavailable');
  const data = await response.json();
  if (
    typeof data?.user_id !== 'string' ||
    !/^[1-9][0-9]*$/.test(data.user_id) ||
    typeof data.fullname !== 'string' ||
    !data.fullname.trim() ||
    (data.avatar !== null && data.avatar !== '/api/v1/me/avatar')
  ) {
    throw new Error('unavailable');
  }
  return { user_id: data.user_id, fullname: data.fullname, avatar: data.avatar };
}
