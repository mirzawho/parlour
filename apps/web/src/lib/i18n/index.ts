'use client';

import { fa, type MessageKey, type PluralKey } from './messages/fa';

export type { MessageKey, Messages, PluralKey } from './messages/fa';

export const PERSIAN_TAG = 'fa-IR';
const plurals = new Intl.PluralRules(PERSIAN_TAG);
const numbers = new Intl.NumberFormat(PERSIAN_TAG, { useGrouping: false });

export function formatNumber(value: number): string {
  return numbers.format(value);
}

const PLACEHOLDER = /\{(\w+)\}/g;

export type MessageValues = Readonly<Record<string, string | number>>;

/**
 * Substitutes `{name}` placeholders.
 *
 * An unmatched placeholder is left as written rather than blanked: a visible
 * `{count}` in a screenshot is a bug report, an empty gap is a mystery.
 */
export function interpolate(template: string, values?: MessageValues): string {
  if (!values) return template;
  return template.replace(PLACEHOLDER, (whole, name: string) => {
    const value = values[name];
    return value === undefined ? whole : String(value);
  });
}

/** Substitute React nodes without changing Persian word order. */
export function interpolateParts<T>(
  template: string,
  parts: Readonly<Record<string, T>>,
): (string | T)[] {
  const out: (string | T)[] = [];
  let cursor = 0;
  for (const match of template.matchAll(PLACEHOLDER)) {
    const name = match[1] as string;
    if (!(name in parts)) continue;
    if (match.index > cursor) out.push(template.slice(cursor, match.index));
    out.push(parts[name] as T);
    cursor = match.index + match[0].length;
  }
  if (cursor < template.length) out.push(template.slice(cursor));
  return out;
}

export interface Translator {
  (key: MessageKey, values?: MessageValues): string;
  /** Format the count and choose its Persian plural form. */
  count(key: PluralKey, count: number, values?: MessageValues): string;
}

export const translate: Translator = Object.assign(
  (key: MessageKey, values?: MessageValues) =>
    interpolate(
      fa[key],
      values &&
        Object.fromEntries(
          Object.entries(values).map(([name, value]) => [
            name,
            typeof value === 'number' ? formatNumber(value) : value,
          ]),
        ),
    ),
  {
    count(key: PluralKey, count: number, values?: MessageValues) {
      const form = plurals.select(count) === 'one' ? 'one' : 'other';
      return interpolate(fa[`${key}_${form}`], { ...values, count: formatNumber(count) });
    },
  },
);

/** Keep the typed call sites stable without a locale store or render subscription. */
export function useT(): Translator {
  return translate;
}
