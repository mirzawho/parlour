import type {
  ConfigField,
  ConfigSchema,
  GameCatalogEntry,
  GameMode,
  HowToPlayDoc,
  HowToPlaySection,
  RuleValues,
} from '@parlour/engine';
import type { GameCopy, HowToPlayCopy, ModeCopy, SectionCopy } from './types';

function requireCopy<T>(value: T | undefined, field: string): T {
  if (value === undefined) throw new Error(`Missing Persian copy: ${field}`);
  return value;
}

function copyList<T>(values: readonly T[] | undefined, length: number): readonly T[] {
  if (!values || values.length !== length) throw new Error('Invalid Persian list length');
  return values;
}

function localizeSection(
  section: HowToPlaySection,
  copy: SectionCopy | undefined,
): HowToPlaySection {
  const translated = requireCopy(copy, 'section');
  const next: HowToPlaySection = { heading: translated.heading };
  if (section.body) next.body = copyList(translated.body, section.body.length);
  if (section.bullets) next.bullets = copyList(translated.bullets, section.bullets.length);
  return next;
}

export function localizeHowToPlay(doc: HowToPlayDoc, copy: HowToPlayCopy): HowToPlayDoc {
  return {
    summary: copy.summary,
    objective: copy.objective,
    sections: doc.sections.map((section, index) =>
      localizeSection(section, copy.sections?.[index]),
    ),
  };
}

function localizeMode(mode: GameMode, copy: ModeCopy | undefined): GameMode {
  if (!copy) throw new Error(`Missing Persian mode: ${mode.id}`);
  return {
    ...mode,
    name: copy.name,
    tagline: copy.tagline,
    description: copy.description,
    facts: copyList(copy.facts, mode.facts.length),
  };
}

function localizeField(field: ConfigField, copy: GameCopy['fields']): ConfigField {
  const fieldCopy = copy?.[field.key];
  if (!fieldCopy) throw new Error(`Missing Persian field: ${field.key}`);

  const base = {
    ...field,
    label: fieldCopy.label,
    help: fieldCopy.help,
    group: fieldCopy.group,
  };

  // Only enum fields carry options, and their `value` is the rule value the
  // engine stores — so options are keyed by value and never by label.
  if (base.kind === 'enum') {
    return {
      ...base,
      options: base.options.map((option) => ({
        ...option,
        label: requireCopy(fieldCopy.options?.[String(option.value)], field.key),
      })),
    };
  }
  return base;
}

/**
 * A config schema with translated labels and the original behaviour.
 *
 * `defaults` and `resolve` are carried through by reference: they decide what a
 * rule value *is*, which no translation may touch. Only `fields` and the preset
 * labels are rebuilt.
 */
function localizeConfigSchema<C extends RuleValues>(
  schema: ConfigSchema<C>,
  copy: GameCopy,
): ConfigSchema<C> {
  return {
    ...schema,
    fields: schema.fields.map((field) => localizeField(field, copy.fields)),
    presets: schema.presets.map((preset) => ({
      ...preset,
      label: requireCopy(copy.presets?.[preset.id], preset.id),
    })),
  };
}

/** The Persian shelf entry. */
export function localizeGame(entry: GameCatalogEntry, copy: GameCopy): GameCatalogEntry {
  if (!copy) throw new Error(`Missing Persian game: ${entry.id}`);
  return {
    ...entry,
    name: copy.name,
    subtitle: copy.subtitle,
    tagline: copy.tagline,
    description: copy.description,
    facts: copyList(copy.facts, entry.facts.length),
    howToPlay: localizeHowToPlay(entry.howToPlay, copy.howToPlay),
    modes: entry.modes.map((mode) => localizeMode(mode, copy.modes?.[mode.id])),
    configSchema: localizeConfigSchema(entry.configSchema, copy),
  };
}

/** The shape a mode tile needs, shared by the pack's `GameMode` and the app's own. */
export interface LocalizableMode {
  id: string;
  name: string;
  tagline: string;
  description: string;
  facts: readonly string[];
}

/**
 * Overlays mode copy onto any list keyed by mode id.
 *
 * Generic over the element type so it works on both the pack's `GameMode` and
 * the app's per-game `…ModeDef`, which carry the same words under the same ids
 * and differ only in the presentation fields this does not touch.
 */
export function localizeModeList<T extends LocalizableMode>(
  modes: readonly T[],
  copy: GameCopy,
): readonly T[] {
  return modes.map((mode) => {
    const modeCopy = copy.modes?.[mode.id];
    if (!modeCopy) throw new Error(`Missing Persian mode: ${mode.id}`);
    return {
      ...mode,
      name: modeCopy.name,
      tagline: modeCopy.tagline,
      description: modeCopy.description,
      facts: modeCopy.facts,
    };
  });
}

/** A config schema with translated labels; see {@link localizeGame}. */
export function localizeSchema<C extends RuleValues>(
  schema: ConfigSchema<C>,
  copy: GameCopy,
): ConfigSchema<C> {
  return localizeConfigSchema(schema, copy);
}
