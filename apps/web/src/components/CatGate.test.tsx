import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProfilePage from '@/app/profile/page';
import { useAccountStore, usePlayerIdentity } from '@/stores/account';
import { useProfileStore } from '@/stores/profile';
import { CatGate } from './CatGate';
import { AvatarBadge } from './AvatarBadge';

vi.mock('@/lib/cat/account', async (original) => ({
  ...(await original<typeof import('@/lib/cat/account')>()),
  catRequired: true,
}));
vi.mock('@/app/_multiplayer/roomSession', () => ({
  getActiveMultiplayerSession: () => null,
  clearActiveMultiplayerSession: vi.fn(),
}));

const verified = { user_id: '123', fullname: 'علی Smith', avatar: '/api/v1/me/avatar' };
let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  root = createRoot(container);
  useAccountStore.setState({ account: null, error: null });
  useProfileStore.setState({ name: 'Old Guest' });
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  useAccountStore.setState({ account: null, error: null });
  useProfileStore.setState(useProfileStore.getInitialState());
  localStorage.clear();
});

function Player() {
  const { name, avatarId } = usePlayerIdentity();
  return (
    <div data-player>
      <bdi>{name}</bdi>
      <AvatarBadge local avatarId={avatarId} />
      <AvatarBadge avatarId={avatarId} />
    </div>
  );
}

describe('Cat account gate', () => {
  it('blocks the old profile until authentication and displays only the verified account', async () => {
    const request = vi.fn().mockResolvedValue(Response.json(verified));
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('Telegram', {
      WebApp: { initData: 'signed', initDataUnsafe: { user: { first_name: 'Unsafe' } } },
    });
    act(() =>
      root.render(
        <CatGate>
          <Player />
          <ProfilePage />
        </CatGate>,
      ),
    );
    expect(container.querySelector('[role="status"]')?.textContent).toContain('بررسی حساب');
    expect(container.querySelector('[data-player]')).toBeNull();
    await act(async () => {});
    expect(container.querySelector('h1 bdi')?.textContent).toBe(verified.fullname);
    expect(container.querySelector('[data-player] bdi')?.textContent).toBe(verified.fullname);
    expect(container.querySelectorAll('[data-player] img')).toHaveLength(1);
    expect(container.querySelector('h1 img')?.getAttribute('src')).toBe(verified.avatar);
    expect(container.querySelector('input[type=text]')).toBeNull();
    expect(container.textContent).not.toContain('Old Guest');
    expect(localStorage.getItem('parlour.profile.v1')).not.toContain(verified.fullname);
    act(() => container.querySelector('h1 img')!.dispatchEvent(new Event('error')));
    expect(container.querySelector('h1 svg')).not.toBeNull();
  });

  it('restores a session and replaces the account on a fresh launch', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json(verified))
      .mockResolvedValueOnce(Response.json({ user_id: '88', fullname: 'مریم', avatar: null }));
    vi.stubGlobal('fetch', request);
    await act(async () =>
      root.render(
        <CatGate>
          <Player />
        </CatGate>,
      ),
    );
    expect(request).toHaveBeenCalledWith('/api/v1/me', expect.anything());
    expect(container.textContent).toContain(verified.fullname);
    window.history.replaceState(null, '', '/#tgWebAppData=new');
    await act(async () => window.dispatchEvent(new Event('hashchange')));
    expect(request).toHaveBeenLastCalledWith(
      '/api/v1/auth/cat',
      expect.objectContaining({ body: 'new' }),
    );
    expect(container.textContent).toBe('مریم');
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows an actionable Persian error outside Cat and retries without creating a guest', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json({}, { status: 401 }))
      .mockResolvedValueOnce(Response.json(verified));
    vi.stubGlobal('fetch', request);
    await act(async () =>
      root.render(
        <CatGate>
          <Player />
        </CatGate>,
      ),
    );
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('از داخل کت');
    expect(container.querySelector('[data-player]')).toBeNull();
    await act(async () => container.querySelector('button')!.click());
    expect(container.textContent).toContain(verified.fullname);
  });
});
