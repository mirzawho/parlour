'use client';

import { useEffect, useMemo } from 'react';
import type { FxEvent } from '@parlour/engine';
import { useT, type Translator } from '@/lib/i18n';
import { useTableAnnouncer } from './TableShell';

import { cardName, zoneName, type SolitaireNarrationGame } from '@/lib/i18n/solitaire';
export type { SolitaireNarrationGame } from '@/lib/i18n/solitaire';

/** Summarises one solitaire action instead of reading every card flight. */
export function useSolitaireNarration(
  game: SolitaireNarrationGame,
  fx: readonly FxEvent[],
  fxKey: string | number,
): void {
  const t = useT();
  const announce = useTableAnnouncer();
  const narration = useMemo(() => narrateSolitaireFx(game, fx, t), [fx, game, t]);

  useEffect(() => announce(narration), [announce, fxKey, narration]);
}

export function narrateSolitaireFx(
  game: SolitaireNarrationGame,
  fx: readonly FxEvent[],
  t: Translator,
): string {
  const actions: string[] = [];
  const reveals: string[] = [];

  for (const event of fx) {
    const payload = record(event.payload);
    if (!payload) continue;

    if (event.kind.endsWith('.cards-move')) {
      const cards = stringArray(payload.cards);
      const from = stringField(payload, 'from');
      const to = stringField(payload, 'to');
      if (cards.length > 0 && from && to) {
        actions.push(movedCards(game, cards, from, to, t));
      }
      continue;
    }

    if (event.kind === 'tripeaks.play') {
      const cards = stringArray(payload.cards);
      const from = stringField(payload, 'from');
      const to = stringField(payload, 'to');
      if (cards.length > 0 && from && to) {
        actions.push(movedCards(game, cards, from, to, t));
      }
      continue;
    }

    if (event.kind === 'tripeaks.stock-flip') {
      const card = stringField(payload, 'card');
      const from = stringField(payload, 'from');
      const to = stringField(payload, 'to');
      if (card && from && to) actions.push(movedCards(game, [card], from, to, t));
      continue;
    }

    if (event.kind.endsWith('.stock-draw')) {
      const cards = stringArray(payload.cards);
      const card = stringField(payload, 'card');
      const drawn = cards.length > 0 ? cards : card ? [card] : [];
      if (drawn.length > 0) actions.push(movedCards(game, drawn, 'stock', 'waste', t));
      continue;
    }

    if (event.kind === 'card.flip') {
      const card = stringField(payload, 'card');
      const zone = stringField(payload, 'to') ?? stringField(payload, 'from');
      if (card && zone) {
        reveals.push(
          t('solitaire.narration.revealed', {
            card: cardName(card, t),
            zone: zoneName(game, zone, t),
          }),
        );
      }
      continue;
    }

    if (event.kind === 'pyramid.pair') {
      const cards = stringArray(payload.cards);
      if (cards.length >= 2) {
        actions.push(
          t('solitaire.narration.pairRemoved', {
            first: cardName(cards[0]!, t),
            second: cardName(cards[1]!, t),
          }),
        );
      }
      continue;
    }

    if (event.kind === 'pyramid.remove') {
      const card = stringField(payload, 'card');
      if (card) actions.push(t('solitaire.narration.removed', { card: cardName(card, t) }));
      continue;
    }

    if (event.kind === 'spider.stock-deal' && typeof payload.count === 'number') {
      actions.push(t('solitaire.narration.stockDeal', { count: payload.count }));
      continue;
    }

    if (event.kind.endsWith('.stock-recycle')) {
      actions.push(t('solitaire.narration.recycled'));
    }
  }

  // Automatic flips carry more information than a fourth transfer. Keep one
  // reveal even when Spider clears a run in the same settled action.
  const actionLimit = reveals.length > 0 ? 2 : 3;
  return [...actions.slice(0, actionLimit), ...reveals.slice(-1)].join(' ');
}

function movedCards(
  game: SolitaireNarrationGame,
  cards: readonly string[],
  from: string,
  to: string,
  t: Translator,
): string {
  const zones = { from: zoneName(game, from, t), to: zoneName(game, to, t) };
  return cards.length === 1
    ? t('solitaire.narration.moved', { card: cardName(cards[0]!, t), ...zones })
    : t('solitaire.narration.movedRun', { count: cards.length, ...zones });
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringField(payload: Record<string, unknown>, key: string): string | null {
  return typeof payload[key] === 'string' ? payload[key] : null;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}
