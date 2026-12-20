import { describe, expect, it } from 'vitest';
import { filterGames } from './gameSearch';

const GAMES = [
  {
    id: 'wild',
    name: 'Wild',
    subtitle: 'the shedding game',
    tagline: 'Shed every card',
    description: 'Race through colours and action cards.',
    facts: ['2–4 players', 'solo or friends'],
  },
  {
    id: 'euchre',
    name: 'Euchre',
    subtitle: 'the partner game',
    tagline: 'Take tricks for your team',
    description: 'Call trump and work with your partner.',
    facts: ['4 players · 2v2', 'trick-taking'],
  },
  {
    id: 'gin',
    name: 'Gin',
    subtitle: 'the rummy classic',
    tagline: 'Meld, knock, win the night',
    description: 'Build clean runs and sets before you knock.',
    facts: ['2 players', 'solo or friends'],
  },
  {
    id: 'poker',
    name: 'پوکر',
    subtitle: 'بازی شرط‌بندی',
    tagline: 'ژتون‌ها را جمع کن',
    description: 'با پنج کارت بهترین دست را بساز.',
    facts: ['۲ تا ۶ بازیکن', 'شرط‌بندی'],
  },
  {
    id: 'spades',
    name: 'پیک (اسپیدز)',
    subtitle: 'بازی دونفرهٔ تیمی',
    tagline: 'دست‌ها را اعلام کن',
    description: 'با هم‌تیمی‌تان حکم پیک را ببرید.',
    facts: ['۴ بازیکن · ۲ در ۲', 'حکم‌گیری'],
    searchAliases: ['Spades'],
  },
  {
    id: 'solitaire',
    name: 'تک‌نفره',
    subtitle: 'بازی ۳۱',
    tagline: 'تنها بازی کن',
    description: 'کارت‌ها را جفت کن و به سی‌ویک برس.',
    facts: ['۱ بازیکن', 'آفلاین'],
  },
  {
    id: 'cafe',
    name: 'Café Solitaire',
    subtitle: 'coffee-break patience',
    tagline: 'A quick table',
    description: 'A tiny card puzzle.',
    facts: ['1 player'],
  },
  {
    id: 'mahjong',
    name: '麻将',
    subtitle: 'the tile classic',
    tagline: 'Build four sets',
    description: 'A tile game in the same shelf.',
    facts: ['4 players'],
  },
] as const;

describe('game search', () => {
  it('returns the complete shelf for an empty query', () => {
    expect(filterGames(GAMES, '   ')).toBe(GAMES);
  });

  it('matches names, game types, descriptions, and fact chips without case sensitivity', () => {
    expect(filterGames(GAMES, 'WILD').map((game) => game.id)).toEqual(['wild']);
    expect(filterGames(GAMES, 'shedding').map((game) => game.id)).toEqual(['wild']);
    expect(filterGames(GAMES, 'TRICK taking').map((game) => game.id)).toEqual(['euchre']);
    expect(filterGames(GAMES, 'clean runs').map((game) => game.id)).toEqual(['gin']);
  });

  it('requires every search term to match the same game', () => {
    expect(filterGames(GAMES, 'partner trump').map((game) => game.id)).toEqual(['euchre']);
    expect(filterGames(GAMES, 'partner shedding')).toEqual([]);
  });

  it('matches Persian names and words', () => {
    expect(filterGames(GAMES, 'پوکر').map((game) => game.id)).toEqual(['poker']);
    expect(filterGames(GAMES, 'شرط‌بندی').map((game) => game.id)).toEqual(['poker']);
    expect(filterGames(GAMES, 'تک نفره').map((game) => game.id)).toEqual(['solitaire']);
  });

  it('folds the ZWNJ, Persian/Arabic letter variants and digits', () => {
    expect(filterGames(GAMES, 'تک‌نفره').map((game) => game.id)).toEqual(['solitaire']);
    expect(filterGames(GAMES, 'تكنفره').map((game) => game.id)).toEqual(['solitaire']);
    expect(filterGames(GAMES, 'پيك').map((game) => game.id)).toEqual(['spades']);
    expect(filterGames(GAMES, '31').map((game) => game.id)).toEqual(['solitaire']);
    expect(filterGames(GAMES, '۳۱').map((game) => game.id)).toEqual(['solitaire']);
  });

  it('keeps original English names searchable next to a localized shelf', () => {
    expect(filterGames(GAMES, 'spades').map((game) => game.id)).toEqual(['spades']);
  });

  it('keeps Latin accent folding, and finds Chinese text without matching everything', () => {
    expect(filterGames(GAMES, 'cafe').map((game) => game.id)).toEqual(['cafe']);
    expect(filterGames(GAMES, 'café').map((game) => game.id)).toEqual(['cafe']);
    expect(filterGames(GAMES, '麻将').map((game) => game.id)).toEqual(['mahjong']);
    expect(filterGames(GAMES, 'شطرنج')).toEqual([]);
  });
});
