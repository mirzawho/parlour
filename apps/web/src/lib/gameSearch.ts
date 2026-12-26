import type { GameCatalogEntry } from '@parlour/engine';

type SearchableGame = Pick<
  GameCatalogEntry,
  'name' | 'subtitle' | 'tagline' | 'description' | 'facts'
> & {
  /**
   * Other names the game is known by — most importantly the English shelf name
   * while the player reads a translated one. Search matches these too, so a
   * Persian reader can type `spades` and still find «پیک (اسپیدز)».
   */
  searchAliases?: readonly string[];
};

const ARABIC_INDIC = /[\u0660-\u0669]/g;
const EXTENDED_ARABIC_INDIC = /[\u06f0-\u06f9]/g;
const ARABIC_DIACRITICS = /[\u064b-\u065f\u0670]/g;
const JOINERS = /[\u0640\u200c\u200d\u200e\u200f]/g;

/**
 * Folds text to a searchable form without dropping non-Latin scripts.
 *
 * The old version kept only `[a-z0-9]`, which made a Persian query match
 * nothing. This one:
 *
 * - strips Latin accents through NFKD, so `café` still matches `cafe`;
 * - removes Arabic/Persian diacritics and ZWNJ, so «تک‌نفره» and «تکنفره» match;
 * - folds the Arabic/Persian letter variants ي/ی and ك/ک to the Persian forms;
 * - folds Persian and Arabic-Indic digits to ASCII so a typed number matches;
 * - keeps every Unicode letter and number and treats everything else as a
 *   word boundary.
 *
 * It does not transliterate: a Latin query does not match a Persian word it
 * merely sounds like. Aliases are how the English shelf name stays reachable.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(ARABIC_DIACRITICS, '')
    .replace(JOINERS, '')
    .replace(ARABIC_INDIC, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(EXTENDED_ARABIC_INDIC, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u064a\u0649]/g, '\u06cc')
    .replace(/\u0643/g, '\u06a9')
    .replace(/[\u0622\u0623\u0625]/g, '\u0627')
    .replace(/\u0629/g, '\u0647')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function filterGames<T extends SearchableGame>(
  games: readonly T[],
  query: string,
): readonly T[] {
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return games;

  return games.filter((game) => {
    const searchText = normalizeSearchText(
      [
        game.name,
        game.subtitle,
        game.tagline,
        game.description,
        ...game.facts,
        ...(game.searchAliases ?? []),
      ].join(' '),
    );
    return terms.every((term) => searchText.includes(term));
  });
}
