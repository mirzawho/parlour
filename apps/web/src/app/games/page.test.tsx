import { act } from 'react';
import { GAMES } from '@/lib/games';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetMenuNavForTests } from '@/stores/menuNav';
import GameSelectPage from './page';

// Read from the registry rather than a literal: shipping a game should not
// mean editing a count in a test that is not about counting.
const SHELF_SIZE = GAMES.length;

const router = vi.hoisted(() => ({ push: vi.fn(), prefetch: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

let container: HTMLDivElement;
let root: Root;

function gameTiles(): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button[data-testid^="game-"]'));
}

function searchFor(value: string) {
  const input = container.querySelector<HTMLInputElement>('#game-search');
  if (!input) throw new Error('game search input missing');
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (!setValue) throw new Error('input value setter missing');

  act(() => {
    setValue.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  resetMenuNavForTests();
  router.push.mockReset();
  router.prefetch.mockReset();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<GameSelectPage />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('game library', () => {
  it('accepts search input only once the static shelf can apply the query', () => {
    act(() => root.unmount());
    container.innerHTML = renderToString(<GameSelectPage />);
    const input = container.querySelector<HTMLInputElement>('#game-search')!;
    expect(input.disabled).toBe(true);
    act(() => {
      root = hydrateRoot(container, <GameSelectPage />);
    });
    expect(input.disabled).toBe(false);
    searchFor('hearts');
    expect(container.querySelector('[data-testid="game-spades"]')).toBeNull();
    expect(container.querySelector('[aria-label="پاک کردن جستجوی بازی"]')).not.toBeNull();
  });

  it('starts with every game and an accessible catalog search', () => {
    const input = container.querySelector<HTMLInputElement>('#game-search');

    expect(input?.type).toBe('search');
    expect(container.querySelector('label[for="game-search"]')?.textContent).toBe('جستجوی بازی‌ها');
    expect(gameTiles()).toHaveLength(SHELF_SIZE);
    expect(container.textContent).toContain(
      `${SHELF_SIZE.toLocaleString('fa-IR')} بازی آمادهٔ بازی`,
    );
  });

  it('filters instantly across catalog metadata and keeps selection working', () => {
    searchFor('gin');

    expect(gameTiles().map((tile) => tile.dataset.testid)).toEqual(['game-gin']);
    expect(container.textContent).toContain('۱ بازی پیدا شد');

    act(() => gameTiles()[0]!.click());
    expect(router.push).toHaveBeenCalledWith('/gin');
  });

  it('clears a query and restores the complete shelf', () => {
    searchFor('wild');
    expect(gameTiles().map((tile) => tile.dataset.testid)).toEqual(['game-wild']);

    const clear = container.querySelector<HTMLButtonElement>('[aria-label="پاک کردن جستجوی بازی"]');
    act(() => clear?.click());

    expect(gameTiles()).toHaveLength(SHELF_SIZE);
    expect(container.textContent).toContain(
      `${SHELF_SIZE.toLocaleString('fa-IR')} بازی آمادهٔ بازی`,
    );
  });

  it('offers a friendly recovery when no game matches', () => {
    searchFor('bridge');

    expect(gameTiles()).toHaveLength(0);
    expect(container.querySelector('[data-testid="game-search-empty"]')?.getAttribute('role')).toBe(
      'status',
    );
    expect(container.textContent).toContain('هیچ بازی‌ای در قفسه با «bridge» جور نیست');
  });
});
