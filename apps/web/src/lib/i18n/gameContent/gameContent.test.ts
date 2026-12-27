import { describe, expect, it } from 'vitest';
import type { GameCatalogEntry } from '@parlour/engine';
import { GAMES } from '@/lib/games/shelf';
import { FA_GAMES } from './fa';
import { localizeGame } from './localize';
import type { GameCopy } from './types';

const book = FA_GAMES;

function expectTranslated(where: string, english: string, translated: string | undefined): void {
  expect(translated?.trim(), `${where} is missing a translation`).toBeTruthy();
  expect(translated, `${where} was left in English`).not.toBe(english);
}

function expectSameLength(
  where: string,
  english: readonly unknown[],
  translated: readonly unknown[] | undefined,
): void {
  expect(translated, `${where} is missing a translation`).toBeDefined();
  expect(
    translated?.length,
    `${where} has ${translated?.length} entries but English has ${english.length}`,
  ).toBe(english.length);
}

function checkGame(locale: string, entry: GameCatalogEntry, copy: GameCopy | undefined): void {
  const at = (part: string) => `${locale}/${entry.id}.${part}`;
  expect(copy, `${locale} has no copy for "${entry.id}"`).toBeDefined();
  if (!copy) return;

  expectTranslated(at('name'), entry.name, copy.name);
  expectTranslated(at('subtitle'), entry.subtitle, copy.subtitle);
  expectTranslated(at('tagline'), entry.tagline, copy.tagline);
  expectTranslated(at('description'), entry.description, copy.description);
  expectSameLength(at('facts'), entry.facts, copy.facts);

  // --- how to play ---------------------------------------------------------
  const doc = entry.howToPlay;
  const docCopy = copy.howToPlay;
  expect(docCopy, `${at('howToPlay')} is missing`).toBeDefined();
  if (docCopy) {
    expectTranslated(at('howToPlay.summary'), doc.summary, docCopy.summary);
    expectTranslated(at('howToPlay.objective'), doc.objective, docCopy.objective);
    expectSameLength(at('howToPlay.sections'), doc.sections, docCopy.sections);

    doc.sections.forEach((section, index) => {
      const sectionCopy = docCopy.sections?.[index];
      const where = at(`howToPlay.sections[${index}]`);
      expect(sectionCopy, `${where} is missing`).toBeDefined();
      if (!sectionCopy) return;
      expectTranslated(`${where}.heading`, section.heading, sectionCopy.heading);
      if (section.body) {
        expectSameLength(`${where}.body`, section.body, sectionCopy.body);
        section.body.forEach((line, i) =>
          expectTranslated(`${where}.body[${i}]`, line, sectionCopy.body?.[i]),
        );
      }
      if (section.bullets) {
        expectSameLength(`${where}.bullets`, section.bullets, sectionCopy.bullets);
        section.bullets.forEach((bullet, i) => {
          expectTranslated(
            `${where}.bullets[${i}].label`,
            bullet.label,
            sectionCopy.bullets?.[i]?.label,
          );
          expectTranslated(
            `${where}.bullets[${i}].text`,
            bullet.text,
            sectionCopy.bullets?.[i]?.text,
          );
        });
      }
    });
  }

  // --- modes ---------------------------------------------------------------
  for (const mode of entry.modes) {
    const where = at(`modes.${mode.id}`);
    const modeCopy = copy.modes?.[mode.id];
    expect(modeCopy, `${where} is missing`).toBeDefined();
    if (!modeCopy) continue;
    expectTranslated(`${where}.name`, mode.name, modeCopy.name);
    expectTranslated(`${where}.tagline`, mode.tagline, modeCopy.tagline);
    expectTranslated(`${where}.description`, mode.description, modeCopy.description);
    expectSameLength(`${where}.facts`, mode.facts, modeCopy.facts);
  }

  // --- rule settings -------------------------------------------------------
  for (const field of entry.configSchema.fields) {
    const where = at(`fields.${field.key}`);
    const fieldCopy = copy.fields?.[field.key];
    expect(fieldCopy, `${where} is missing`).toBeDefined();
    if (!fieldCopy) continue;
    expectTranslated(`${where}.label`, field.label, fieldCopy.label);
    if (field.group) expectTranslated(`${where}.group`, field.group, fieldCopy.group);
    if (field.help) expectTranslated(`${where}.help`, field.help, fieldCopy.help);
    if (field.kind === 'enum') {
      for (const option of field.options) {
        const key = String(option.value);
        expectTranslated(`${where}.options.${key}`, option.label, fieldCopy.options?.[key]);
      }
    }
  }

  for (const preset of entry.configSchema.presets) {
    expectTranslated(at(`presets.${preset.id}`), preset.label, copy.presets?.[preset.id]);
  }
}

describe('Persian game copy', () => {
  it('covers every game on the shelf', () => {
    expect(GAMES).toHaveLength(23);
    const missing = GAMES.filter((entry) => !book[entry.id]).map((entry) => entry.id);
    expect(missing).toEqual([]);
  });

  it('has no copy for a game the shelf does not carry', () => {
    const shelved = new Set(GAMES.map((entry) => entry.id));
    const orphans = Object.keys(book).filter((key) => !shelved.has(key));
    expect(orphans).toEqual([]);
  });

  it.each(GAMES.map((entry) => [entry.id, entry] as const))(
    'translates every string %s shows a player',
    (_id, entry) => {
      checkGame('fa', entry, book[entry.id]);
    },
  );
});

describe('localizeGame', () => {
  const spades = GAMES.find((entry) => entry.id === 'spades')!;
  const copy = book.spades!;
  it('rejects a missing game or a mismatched facts list', () => {
    expect(() => localizeGame(spades, undefined as never)).toThrow();
    expect(() => localizeGame(spades, { ...copy, facts: ['یک مورد'] })).toThrow();
  });

  it('preserves gameplay and applies each enum option by value', () => {
    const localized = localizeGame(spades, copy);
    expect(localized.configSchema.defaults()).toEqual(spades.configSchema.defaults());
    expect(localized.configSchema.resolve).toBe(spades.configSchema.resolve);
    const field = localized.configSchema.fields.find((f) => f.key === 'targetScore');
    expect(field?.kind).toBe('enum');
    if (field?.kind !== 'enum') return;
    for (const option of field.options) {
      expect(option.label).toBe(copy.fields?.targetScore?.options?.[String(option.value)]);
    }
  });
});
