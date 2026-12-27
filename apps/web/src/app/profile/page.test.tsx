import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAccountStore } from '@/stores/account';
import { useProfileStore } from '@/stores/profile';
import { translate as t } from '@/lib/i18n';
import ProfilePage from './page';

let root: Root;
let container: HTMLDivElement;
const account = { user_id: '123', fullname: 'مریم Smith', avatar: '/api/v1/me/avatar' as const };

beforeEach(() => {
  container = document.createElement('div');
  root = createRoot(container);
  useProfileStore.setState({ name: 'Local profile' });
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  useAccountStore.setState({ account: null, error: null });
  useProfileStore.setState(useProfileStore.getInitialState());
  localStorage.removeItem('parlour.profile.v1');
});

describe('profile', () => {
  it('shows a read-only verified account and keeps local preferences', async () => {
    const request = vi
      .fn()
      .mockResolvedValue(new Response('fixture', { headers: { 'Content-Type': 'image/jpeg' } }));
    vi.stubGlobal('fetch', request);
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:fixture';
        static revokeObjectURL = vi.fn();
      },
    );
    useAccountStore.setState({ account });
    await act(async () => root.render(<ProfilePage />));
    expect(container.querySelector('h1 bdi')?.textContent).toBe(account.fullname);
    expect(request).toHaveBeenCalledWith(
      account.avatar,
      expect.objectContaining({ cache: 'no-store' }),
    );
    const image = container.querySelector<HTMLImageElement>('h1 img')!;
    expect(image.hidden).toBe(true);
    act(() => image.dispatchEvent(new Event('load')));
    expect(image.hidden).toBe(false);
    expect(container.querySelector('input[placeholder], [data-testid="reset-stats"]')).toBeNull();
    for (const key of [
      'profile.character',
      'profile.lifetime',
      'profile.regulars',
      'profile.clearHistory',
    ] as const) {
      expect(container.textContent).not.toContain(t(key));
    }
    expect(container.querySelectorAll('section')).toHaveLength(2);
    expect(container.querySelectorAll('input[type=range]')).toHaveLength(3);
    const motion = container.querySelector<HTMLButtonElement>('[role=switch]')!;
    act(() => motion.click());
    expect(motion.getAttribute('aria-checked')).toBe('true');
    await act(async () => useProfileStore.persist.rehydrate());
    expect(useProfileStore.getState().settings.reducedMotion).toBe(true);
    expect(useProfileStore.getState().name).toBe('Local profile');
    expect(localStorage.getItem('parlour.profile.v1')).not.toContain(account.fullname);
    act(() => container.querySelector('h1 img')!.dispatchEvent(new Event('error')));
    expect(container.querySelector('h1 svg')).not.toBeNull();
  });

  it('shows an illustrated badge without fetching a missing photo', () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    useAccountStore.setState({ account: { ...account, avatar: null } });
    act(() => root.render(<ProfilePage />));
    expect(container.querySelector('h1 svg')).not.toBeNull();
    expect(container.querySelector('h1 img')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it('keeps the standalone profile controls and history when no Cat account is active', () => {
    act(() => root.render(<ProfilePage />));
    expect(container.querySelector('input[placeholder]')).not.toBeNull();
    expect(container.textContent).toContain(t('profile.character'));
    expect(container.querySelector('[data-testid="reset-stats"]')).not.toBeNull();
    expect(container.textContent).toContain(t('profile.regulars'));
  });
});
