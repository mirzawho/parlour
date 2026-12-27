import { translate as t } from '@/lib/i18n';
import { localizedGame } from '@/lib/i18n/gameContent';
import { applyPreset, type RuleValues } from '@parlour/engine';
import { euchreConfig } from '@parlour/game-euchre';
import { ohhellConfig } from '@parlour/game-ohhell';
import { pokerConfig } from '@parlour/game-poker';
import { scopaConfig } from '@parlour/game-scopa';
import { spadesConfig } from '@parlour/game-spades';
import { spiteConfig } from '@parlour/game-spite';
import type { ReactNode } from 'react';
import { scopaPresetFor } from '@/lib/scopa/modes';
import { useSetupStore } from '@/stores/setup';
import { cribbageRulesFor, useCribbageSetupStore } from '@/stores/cribbageSetup';
import { eightsRulesFor, useEightsSetupStore } from '@/stores/eightsSetup';
import { useEuchreSetupStore } from '@/stores/euchreSetup';
import { ginRulesFor, useGinSetupStore } from '@/stores/ginSetup';
import { heartsRulesFor, useHeartsSetupStore } from '@/stores/heartsSetup';
import { useOhHellSetupStore } from '@/stores/ohhellSetup';
import { usePokerSetupStore } from '@/stores/pokerSetup';
import { presidentRulesFor, usePresidentSetupStore } from '@/stores/presidentSetup';
import { ratscrewRulesFor, useRatscrewSetupStore } from '@/stores/ratscrewSetup';
import { useScopaSetupStore } from '@/stores/scopaSetup';
import { useSpadesSetupStore } from '@/stores/spadesSetup';
import { useSpiteSetupStore } from '@/stores/spiteSetup';
import { useWildSetupStore, wildRulesFor } from '@/stores/wildSetup';
import { durakRulesFor, useDurakSetupStore } from '@/stores/durakSetup';
import { palaceRulesFor, usePalaceSetupStore } from '@/stores/palaceSetup';
import { pinochleConfig } from '@parlour/game-pinochle';
import { usePinochleSetupStore } from '@/stores/pinochleSetup';
import type { PersistApi } from '@/stores/usePersistHydrated';
import { type MultiplayerGameId } from './gameIds';

/**
 * Everything one game's create screen does differently, and nothing it does the
 * same.
 *
 * There used to be fourteen create pages. They were 84% identical — the session
 * ref, the open-on-mount effect, the error branch, the seat mapping, the lobby,
 * the leave link — and what genuinely varied was this: a route back, a glyph,
 * two strings, and how the game turns its setup store into room settings. Every
 * one of those fourteen files also carried its copy in English only, because
 * copy repeated fourteen times is copy the catalogues never reached.
 *
 * So this is the whole per-game surface now, and it is a total `Record`: adding
 * a game to {@link MULTIPLAYER_GAME_IDS} without describing its create screen is
 * a compile error, and describing one is all a new game has to do. There is no
 * page to write — `app/[game]/create/page.tsx` builds the route from this table.
 */
export type CreateScreen = {
  /** Where Leave, and the error branch's button, go back to. */
  backHref: string;
  /** The error branch's button label. Not the same as Leave. */
  backLabel: string;
  /** Shown while the room is being opened. */
  loading: string;
  /** Seat-plate glyph for a house bot, and for a person. */
  botGlyph: string;
  humanGlyph: string;
  /**
   * The persisted setup store this screen must wait for, or null to open the
   * room on the first paint.
   *
   * Null is not an oversight, and it is not free either — see
   * {@link usePersistHydrated}, which exists because a room opened before the
   * store rehydrated announced the shipped defaults rather than the table the
   * host was looking at. The five games that pass null all have a FIXED seat
   * count, so the visible half of that bug cannot reach them; their mode can
   * still be stale. Kept exactly as each screen shipped, because making them all
   * wait would add a loading frame to five screens that do not have one today.
   */
  hydrate: PersistApi | null;
  /**
   * The room this game's setup store is asking for, read once when it opens.
   *
   * Deliberately not a hook. Every one of the old pages read these values
   * through a selector and then used them exactly once, inside an effect
   * guarded so it could never run twice — so the subscription bought nothing
   * and cost a re-render on every keystroke of a setup screen left mounted.
   */
  room(): { seats: number; config: RuleValues };
  /** Optional Persian copy below the lobby. */
  blurb: ((capacity: number) => ReactNode) | null;
};

export const CREATE_SCREENS: Readonly<Record<MultiplayerGameId, CreateScreen>> = {
  blitz: {
    backHref: '/play',
    backLabel: t('room.backToGame', { game: localizedGame('blitz').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: '♠',
    humanGlyph: '♣',
    hydrate: useSetupStore,
    room: () => ({ seats: useSetupStore.getState().seats, config: {} }),
    blurb: (capacity) => t('room.fullTable', { capacity }),
  },
  cribbage: {
    backHref: '/cribbage',
    backLabel: t('room.backToGame', { game: localizedGame('cribbage').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: 'P',
    humanGlyph: '◆',
    hydrate: null,
    room: () => {
      const { mode, overrides } = useCribbageSetupStore.getState();
      // A friend board is one game, never a best-of — the room clamps it too,
      // so a forged announcement cannot imply a match.
      return { seats: 2, config: { ...cribbageRulesFor(mode, overrides), gamesToWin: 1 } };
    },
    blurb: () => t('room.cribbage'),
  },
  eights: {
    backHref: '/eights',
    backLabel: t('room.backToGame', { game: localizedGame('eights').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: '8',
    humanGlyph: '◆',
    hydrate: useEightsSetupStore,
    room: () => {
      const { mode, seats, overrides } = useEightsSetupStore.getState();
      return { seats, config: eightsRulesFor(mode, overrides) };
    },
    blurb: (capacity) => t('room.invite', { capacity, friends: capacity - 1, max: 6 }),
  },
  euchre: {
    backHref: '/euchre',
    backLabel: t('room.backToGame', { game: localizedGame('euchre').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: 'W',
    humanGlyph: '◆',
    hydrate: null,
    room: () => ({
      seats: 4,
      config: applyPreset(euchreConfig, useEuchreSetupStore.getState().mode),
    }),
    blurb: () => t('room.euchre'),
  },
  gin: {
    backHref: '/gin',
    backLabel: t('room.backToGame', { game: localizedGame('gin').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: '♣',
    humanGlyph: '◆',
    hydrate: null,
    room: () => {
      const { mode, overrides } = useGinSetupStore.getState();
      return { seats: 2, config: ginRulesFor(mode, overrides) };
    },
    blurb: () => t('room.gin'),
  },
  hearts: {
    backHref: '/hearts',
    backLabel: t('room.backToGame', { game: localizedGame('hearts').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: '♥',
    humanGlyph: '◆',
    hydrate: null,
    room: () => {
      const { mode, overrides } = useHeartsSetupStore.getState();
      return { seats: 4, config: heartsRulesFor(mode, overrides) };
    },
    blurb: () => t('room.hearts'),
  },
  ohhell: {
    backHref: '/ohhell',
    backLabel: t('room.backToGame', { game: localizedGame('ohhell').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: 'W',
    humanGlyph: '◆',
    hydrate: useOhHellSetupStore,
    room: () => {
      const { mode, seats } = useOhHellSetupStore.getState();
      return { seats, config: applyPreset(ohhellConfig, mode) };
    },
    blurb: () => t('room.ohhell'),
  },
  poker: {
    backHref: '/poker',
    backLabel: t('room.backToGame', { game: localizedGame('poker').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: 'W',
    humanGlyph: '◆',
    hydrate: usePokerSetupStore,
    room: () => {
      const { mode, seats } = usePokerSetupStore.getState();
      return { seats, config: applyPreset(pokerConfig, mode) };
    },
    blurb: null,
  },
  president: {
    backHref: '/president',
    backLabel: t('room.backToGame', { game: localizedGame('president').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: '♛',
    humanGlyph: '◆',
    hydrate: usePresidentSetupStore,
    room: () => {
      const { mode, seats, overrides } = usePresidentSetupStore.getState();
      return { seats, config: presidentRulesFor(mode, overrides) };
    },
    blurb: (capacity) => t('room.invite', { capacity, friends: capacity - 1, max: 8 }),
  },
  ratscrew: {
    backHref: '/ratscrew',
    backLabel: t('room.backToGame', { game: localizedGame('ratscrew').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: 'W',
    humanGlyph: '◆',
    hydrate: useRatscrewSetupStore,
    room: () => {
      const { mode, seats, overrides } = useRatscrewSetupStore.getState();
      return { seats, config: ratscrewRulesFor(mode, overrides) };
    },
    blurb: (capacity) => t('room.ratscrew', { capacity }),
  },
  scopa: {
    backHref: '/scopa',
    backLabel: t('room.backToGame', { game: localizedGame('scopa').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: '●',
    humanGlyph: '◆',
    hydrate: useScopaSetupStore,
    room: () => {
      const { mode, seats } = useScopaSetupStore.getState();
      return { seats, config: applyPreset(scopaConfig, scopaPresetFor(mode)) };
    },
    blurb: (capacity) =>
      t(capacity === 4 || capacity === 6 ? 'room.scopa' : 'room.fullTable', { capacity }),
  },
  spades: {
    backHref: '/spades',
    backLabel: t('room.backToGame', { game: localizedGame('spades').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: 'W',
    humanGlyph: '◆',
    hydrate: null,
    room: () => ({
      seats: 4,
      config: applyPreset(spadesConfig, useSpadesSetupStore.getState().mode),
    }),
    blurb: () => t('room.spades'),
  },
  spite: {
    backHref: '/spite',
    backLabel: t('room.backToGame', { game: localizedGame('spite').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: '★',
    humanGlyph: '◆',
    hydrate: useSpiteSetupStore,
    room: () => {
      const { mode, seats } = useSpiteSetupStore.getState();
      return { seats, config: applyPreset(spiteConfig, mode) };
    },
    blurb: (capacity) => t('room.fullTable', { capacity }),
  },
  durak: {
    backHref: '/durak',
    backLabel: t('room.backToGame', { game: localizedGame('durak').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: 'D',
    humanGlyph: '◆',
    hydrate: useDurakSetupStore,
    room: () => {
      const { mode, seats, overrides } = useDurakSetupStore.getState();
      return { seats, config: durakRulesFor(mode, overrides) };
    },
    blurb: (capacity) => t('room.invite', { capacity, friends: capacity - 1, max: 6 }),
  },
  palace: {
    backHref: '/palace',
    backLabel: t('room.backToGame', { game: localizedGame('palace').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: '2',
    humanGlyph: '◆',
    hydrate: usePalaceSetupStore,
    room: () => {
      const { mode, seats, overrides } = usePalaceSetupStore.getState();
      return { seats, config: palaceRulesFor(mode, overrides) };
    },
    blurb: (capacity) => t('room.invite', { capacity, friends: capacity - 1, max: 6 }),
  },
  pinochle: {
    backHref: '/pinochle',
    backLabel: t('room.backToGame', { game: localizedGame('pinochle').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: 'W',
    humanGlyph: '◆',
    hydrate: null,
    room: () => ({
      seats: 4,
      config: applyPreset(pinochleConfig, usePinochleSetupStore.getState().mode),
    }),
    blurb: () => t('room.pinochle'),
  },
  wildpile: {
    backHref: '/wild',
    backLabel: t('room.backToGame', { game: localizedGame('wild').name }),
    loading: t('setup.busy.settingTable'),
    botGlyph: 'W',
    humanGlyph: '◆',
    hydrate: useWildSetupStore,
    room: () => {
      const { mode, seats, overrides } = useWildSetupStore.getState();
      return { seats, config: wildRulesFor(mode, overrides) };
    },
    blurb: (capacity) => t('room.fullTable', { capacity }),
  },
};

export function createScreenFor(gameId: MultiplayerGameId): CreateScreen {
  return CREATE_SCREENS[gameId];
}

export { CREATE_ROUTE_SEGMENTS } from './tableRoute';
