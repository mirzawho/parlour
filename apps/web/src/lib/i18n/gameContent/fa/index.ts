import type { GameCopyBook } from '../types';
import { blitzFa } from './blitz';
import { cribbageFa } from './cribbage';
import { durakFa } from './durak';
import { eightsFa } from './eights';
import { euchreFa } from './euchre';
import { freecellFa } from './freecell';
import { ginFa } from './gin';
import { golfFa } from './golf';
import { heartsFa } from './hearts';
import { klondikeFa } from './klondike';
import { ohhellFa } from './ohhell';
import { palaceFa } from './palace';
import { pinochleFa } from './pinochle';
import { pokerFa } from './poker';
import { presidentFa } from './president';
import { pyramidFa } from './pyramid';
import { ratscrewFa } from './ratscrew';
import { scopaFa } from './scopa';
import { spadesFa } from './spades';
import { spiderFa } from './spider';
import { spiteFa } from './spite';
import { tripeaksFa } from './tripeaks';
import { wildFa } from './wild';

/**
 * Persian game copy, one file per shelf entry.
 *
 * Written from each pack's English copy (not from another translation) and
 * kept positional so `gameContent.test.ts` can prove it still matches the
 * current shape of every pack.
 */
export const FA_GAMES: GameCopyBook = {
  blitz: blitzFa,
  cribbage: cribbageFa,
  wild: wildFa,
  ratscrew: ratscrewFa,
  euchre: euchreFa,
  hearts: heartsFa,
  gin: ginFa,
  president: presidentFa,
  spades: spadesFa,
  poker: pokerFa,
  ohhell: ohhellFa,
  scopa: scopaFa,
  spite: spiteFa,
  klondike: klondikeFa,
  golf: golfFa,
  freecell: freecellFa,
  spider: spiderFa,
  pyramid: pyramidFa,
  eights: eightsFa,
  durak: durakFa,
  palace: palaceFa,
  pinochle: pinochleFa,
  tripeaks: tripeaksFa,
};
