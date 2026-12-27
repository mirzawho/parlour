import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLaunch, requestAccount } from './account';

const raw = 'auth_date=1750000000&user=%7B%22id%22%3A1%7D&hash=a%2Bb';
const account = { user_id: '9007199254740993', fullname: 'علی Smith', avatar: null };

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('Cat launch', () => {
  it('reads only the original bridge payload and never trusts the unsafe object', () => {
    const ready = vi.fn();
    vi.stubGlobal('Telegram', {
      WebApp: { initData: raw, initDataUnsafe: { user: { id: 99 } }, ready },
    });
    expect(readLaunch()).toBe(raw);
    expect(ready).toHaveBeenCalledOnce();
  });

  it.each(['#', '?'])(
    'decodes the outer %s parameter once and removes it from the address',
    (prefix) => {
      window.history.replaceState(
        null,
        '',
        '/' + prefix + 'tgWebAppData=' + encodeURIComponent(raw) + '&other=ok',
      );
      expect(readLaunch()).toBe(raw);
      expect(location.href).not.toContain('tgWebAppData');
      expect(location.href).toContain('other=ok');
    },
  );

  it('does not silently restore an old session for an ambiguous launch', () => {
    window.history.replaceState(null, '', '/#tgWebAppData=a&tgWebAppData=b');
    expect(() => readLaunch()).toThrow('invalid');
    expect(location.hash).toBe('');
  });

  it('sends a raw launch with no URL credentials and restores only on a missing launch', async () => {
    const request = vi.fn().mockImplementation(() => Response.json(account));
    vi.stubGlobal('fetch', request);
    expect(await requestAccount(raw)).toEqual(account);
    expect(request).toHaveBeenCalledWith(
      '/api/v1/auth/cat',
      expect.objectContaining({
        body: raw,
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
      }),
    );
    await requestAccount(null);
    expect(request).toHaveBeenLastCalledWith(
      '/api/v1/me',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('fails closed without falling back to a previous account', async () => {
    const request = vi
      .fn()
      .mockResolvedValue(Response.json({ error: 'expired_launch' }, { status: 401 }));
    vi.stubGlobal('fetch', request);
    await expect(requestAccount(raw)).rejects.toThrow('expired');
    expect(request).toHaveBeenCalledOnce();
    await expect(requestAccount(null)).rejects.toThrow('launch');
  });

  it('rejects an untrusted avatar URL or numeric identity', async () => {
    for (const data of [
      { ...account, avatar: 'https://other.example/x' },
      { ...account, user_id: 1 },
    ]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data)));
      await expect(requestAccount(raw)).rejects.toThrow('unavailable');
    }
  });
});
