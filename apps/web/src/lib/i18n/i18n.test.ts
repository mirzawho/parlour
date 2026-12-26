import { describe, expect, it } from 'vitest';
import { interpolate, interpolateParts, translate, PERSIAN_TAG } from './index';
import { fa, type MessageKey } from './messages/fa';
import { ALL_ROOM_GAMES } from '@/lib/rooms/gameRegistry';

describe('Persian catalogue', () => {
  it('keeps the complete message and placeholder contract', () => {
    const signatures = Object.entries(fa).map(([key, text]) => {
      const fields = [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
      return [key, ...fields].join(' ');
    });
    expect(signatures.sort().join('\n')).toMatchSnapshot();
  });

  it('contains no blank or untranslated player-facing strings', () => {
    const untranslated = Object.entries(fa).filter(
      ([, text]) => !text.trim() || /[a-z]{3,}/i.test(text.replace(/\{\w+\}/g, '')),
    );
    expect(untranslated).toEqual([]);
  });

  it('pairs each singular and plural form with the same placeholders', () => {
    const keys = Object.keys(fa) as MessageKey[];
    const forms = keys.filter((key) => /_(one|other)$/.test(key));
    expect(forms.length).toBeGreaterThan(0);
    for (const key of forms) {
      const other = key.replace(/_(one|other)$/, (_, form) =>
        form === 'one' ? '_other' : '_one',
      ) as MessageKey;
      expect(fa[other], key).toBeTruthy();
      const names = (value: string) => value.match(/\{\w+\}/g)?.sort();
      expect(names(fa[key]), key).toEqual(names(fa[other]));
    }
  });

  it('carries no refusal copy because every room supports Veil', () => {
    expect(Object.keys(fa).filter((key) => key.startsWith('security.refusal'))).toEqual([]);
    expect(ALL_ROOM_GAMES.every((game) => game.veilSupport() !== null)).toBe(true);
  });

  it('formats Persian numbers and uses the Persian plural rules', () => {
    expect(PERSIAN_TAG).toBe('fa-IR');
    expect(translate('home.play')).toBe('بازی');
    expect(translate.count('setup.seatCount', 0)).toBe('۰ صندلی');
    expect(translate.count('setup.seatCount', 1)).toBe('۱ صندلی');
    expect(translate.count('setup.seatCount', 4)).toBe('۴ صندلی');
    expect(translate('room.shareText', { code: 'A4BC' })).toBe('اتاق A4BC');
  });
});

describe('interpolate', () => {
  it('substitutes named placeholders', () => {
    expect(interpolate('Room code, {entered} of {total} entered', { entered: 2, total: 4 })).toBe(
      'Room code, 2 of 4 entered',
    );
  });

  it('leaves an unknown placeholder visible rather than blanking it', () => {
    expect(interpolate('Table {code}', {})).toBe('Table {code}');
  });

  it('returns the template untouched when there is nothing to fill', () => {
    expect(interpolate('Play')).toBe('Play');
  });
});

describe('interpolateParts', () => {
  it('splits a sentence around its placeholders in message order', () => {
    expect(interpolateParts('Tap {add} or {install}.', { add: 1, install: 2 })).toEqual([
      'Tap ',
      1,
      ' or ',
      2,
      '.',
    ]);
  });

  it('honours a translation that reorders the placeholders', () => {
    expect(interpolateParts('{install} o {add}.', { add: 1, install: 2 })).toEqual([
      2,
      ' o ',
      1,
      '.',
    ]);
  });
});
