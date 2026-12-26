import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FxEvent } from '@parlour/engine';
import { translate } from '@/lib/i18n';

import { TableScreenFrame } from './TableScreenFrame';
import {
  narrateSolitaireFx,
  useSolitaireNarration,
  type SolitaireNarrationGame,
} from './useSolitaireNarration';

function NarrationProbe({
  game,
  fx,
  fxKey,
}: {
  game: SolitaireNarrationGame;
  fx: readonly FxEvent[];
  fxKey: string;
}) {
  useSolitaireNarration(game, fx, fxKey);
  return null;
}

describe('solitaire narration', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('publishes one moved run and its reveal through the shell live region', () => {
    const fx: FxEvent[] = [
      {
        kind: 'klondike.cards-move',
        payload: { cards: ['S1'], from: 'tableau:0', to: 'foundation:spades' },
      },
      {
        kind: 'card.fly',
        payload: { card: 'S1', from: 'tableau:0', to: 'foundation:spades' },
      },
      {
        kind: 'card.flip',
        payload: { card: 'H13', from: 'tableau:0', to: 'tableau:0' },
      },
    ];

    act(() =>
      root.render(
        <TableScreenFrame
          rootRef={{ current: null }}
          hud={null}
          menu={{ isOpen: false, open: vi.fn(), close: vi.fn(), quit: vi.fn() }}
        >
          <NarrationProbe game="klondike" fx={fx} fxKey="move-1" />
        </TableScreenFrame>,
      ),
    );

    expect(container.querySelector('[data-table-announcer]')?.textContent).toBe(
      'آس پیک از ستون ۱ میز به پایهٔ پیک رفت. شاه دل در ستون ۱ میز رو شد.',
    );
  });

  it('summarises the distinct stock and removal actions without reading their flights', () => {
    const t = translate;
    expect(
      narrateSolitaireFx(
        'golf',
        [{ kind: 'golf.stock-draw', payload: { card: 'D7', count: 1 } }],
        t,
      ),
    ).toBe('۷ خشت از دستهٔ اصلی به چاله رفت.');
    expect(
      narrateSolitaireFx(
        'spider',
        [{ kind: 'spider.stock-deal', payload: { cards: [], count: 10 } }],
        t,
      ),
    ).toBe('۱۰ کارت روی میز پخش شد.');
    expect(
      narrateSolitaireFx(
        'pyramid',
        [{ kind: 'pyramid.pair', payload: { cards: ['C5', 'H8'] } }],
        t,
      ),
    ).toBe('۵ گشنیز و ۸ دل برداشته شدند.');
  });
});
