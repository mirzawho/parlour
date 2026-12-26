import { translate as t, type MessageKey, type Translator } from './index';

export type SolitaireNarrationGame =
  'klondike' | 'freecell' | 'spider' | 'pyramid' | 'golf' | 'tripeaks';

const SUIT_KEYS: Readonly<Record<string, MessageKey>> = {
  S: 'solitaire.suit.spades',
  H: 'solitaire.suit.hearts',
  D: 'solitaire.suit.diamonds',
  C: 'solitaire.suit.clubs',
};

const SUIT_IDS: Readonly<Record<string, string>> = {
  spades: 'S',
  hearts: 'H',
  diamonds: 'D',
  clubs: 'C',
};

const RANK_KEYS: Readonly<Record<number, MessageKey>> = {
  1: 'solitaire.rank.ace',
  11: 'solitaire.rank.jack',
  12: 'solitaire.rank.queen',
  13: 'solitaire.rank.king',
};

export function cardName(card: string, t: Translator): string {
  const match = /^([SHDC])(\d{1,2})[a-z]?$/.exec(card);
  if (!match) return t('narration.card');
  const rank = Number(match[2]);
  const suitKey = SUIT_KEYS[match[1]!];
  if (!suitKey || rank < 1 || rank > 13) return t('narration.card');
  return t('solitaire.card', {
    rank: RANK_KEYS[rank] ? t(RANK_KEYS[rank]) : rank,
    suit: t(suitKey),
  });
}

export function zoneName(game: SolitaireNarrationGame, zone: string, t: Translator): string {
  if (zone === 'stock') return t('solitaire.zone.stock');
  if (zone === 'waste') {
    return t(game === 'golf' ? 'solitaire.zone.hole' : 'solitaire.zone.waste');
  }
  if (zone === 'hole') return t('solitaire.zone.hole');

  const tableau = /^tableau:(\d+)$/.exec(zone);
  if (tableau) return t('solitaire.zone.tableau', { column: Number(tableau[1]) + 1 });

  const foundation = /^foundation:(.+)$/.exec(zone);
  if (foundation) {
    const suit = foundation[1];
    const suitKey = suit ? SUIT_KEYS[SUIT_IDS[suit] ?? ''] : undefined;
    return suitKey
      ? t('solitaire.zone.suitFoundation', { suit: t(suitKey) })
      : t('solitaire.zone.foundation', { foundation: Number(suit) + 1 });
  }

  const cell = /^cell:(\d+)$/.exec(zone);
  if (cell) return t('solitaire.zone.cell', { cell: Number(cell[1]) + 1 });

  const pyramid = /^pyramid:(\d+):(\d+)$/.exec(zone);
  if (pyramid) {
    return t('solitaire.zone.pyramid', {
      row: Number(pyramid[1]) + 1,
      card: Number(pyramid[2]) + 1,
    });
  }
  return t('solitaire.zone.table');
}

/** Build the hint from public move data without parsing the pack's English reason. */
export function moveHint(
  game: SolitaireNarrationGame,
  card: string | null,
  from: string | null,
  to: string | null,
  reveals = false,
): string {
  return t(reveals ? 'solitaire.moveRevealHint' : 'solitaire.moveHint', {
    card: card ? cardName(card, t) : t('narration.card'),
    from: zoneName(game, from ?? '', t),
    to: zoneName(game, to ?? '', t),
  });
}
