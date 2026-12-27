/**
 * The web app overlays Persian copy on the independent game packs. Positional
 * rules and keyed settings are validated against the packs in gameContent.test.ts.
 */
export interface HowToPlayCopy {
  summary: string;
  objective: string;
  /**
   * Positional, matching `HowToPlayDoc.sections`. Sections have no ids to key
   * on, and inventing them would mean changing the engine's public doc type for
   * the app's convenience. The shape test is what makes the position safe.
   */
  sections: readonly SectionCopy[];
}

export interface SectionCopy {
  heading: string;
  body?: readonly string[];
  bullets?: readonly { label: string; text: string }[];
}

export interface ModeCopy {
  name: string;
  tagline: string;
  description: string;
  facts: readonly string[];
}

export interface FieldCopy {
  label: string;
  help?: string;
  group?: string;
  /** Keyed by the option's `value` as written in the pack's config schema. */
  options?: Readonly<Record<string, string>>;
}

/** One game's copy in one language. */
export interface GameCopy {
  name: string;
  subtitle: string;
  tagline: string;
  description: string;
  facts: readonly string[];
  howToPlay: HowToPlayCopy;
  /** Keyed by mode id. */
  modes?: Readonly<Record<string, ModeCopy>>;
  /** Keyed by config field key. */
  fields?: Readonly<Record<string, FieldCopy>>;
  /** Keyed by config preset id. */
  presets?: Readonly<Record<string, string>>;
}

/** Every game's copy in one language, keyed by shelf id. */
export type GameCopyBook = Readonly<Record<string, GameCopy>>;
