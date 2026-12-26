'use client';

import { useMemo } from 'react';
import type { ConfigSchema, GameCatalogEntry, RuleValues } from '@parlour/engine';
import { GAMES, getGame } from '@/lib/games/shelf';
import { FA_GAMES } from './fa';
import { localizeGame, localizeModeList, localizeSchema } from './localize';
import type { LocalizableMode } from './localize';

export type { GameCopy, GameCopyBook, HowToPlayCopy, ModeCopy, SectionCopy } from './types';
export {
  localizeGame,
  localizeHowToPlay,
  localizeModeList,
  localizeSchema,
  type LocalizableMode,
} from './localize';

function copyFor(id: string) {
  const copy = FA_GAMES[id];
  if (!copy) throw new Error(`Missing Persian game: ${id}`);
  return copy;
}

export function localizedGame(id: string): GameCatalogEntry {
  return localizeGame(getGame(id), copyFor(id));
}

const shelf = GAMES.map((entry) => localizeGame(entry, copyFor(entry.id)));

export function useLocalizedGames(): readonly GameCatalogEntry[] {
  return shelf;
}

export function useLocalizedGame(id: string): GameCatalogEntry {
  return useMemo(() => localizedGame(id), [id]);
}

export function useLocalizedModes<T extends LocalizableMode>(
  gameId: string,
  modes: readonly T[],
): readonly T[] {
  return useMemo(() => localizeModeList(modes, copyFor(gameId)), [gameId, modes]);
}

export function useLocalizedSchema<C extends RuleValues>(
  gameId: string,
  schema: ConfigSchema<C>,
): ConfigSchema<C> {
  return useMemo(() => localizeSchema(schema, copyFor(gameId)), [gameId, schema]);
}
