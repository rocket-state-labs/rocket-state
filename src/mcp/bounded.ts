import { isTag } from './changes';

/**
 * Keeps what a tool returns small. A store can hold a list of ten thousand rows, and a
 * model that asks for the state must not get all of them: deep levels, long lists, wide
 * objects and long strings are cut, and every cut says how much was left out, so the
 * model can ask again for the part it needs (`path`, `depth`).
 */

/** How many levels of a value are shown when the caller does not say. */
export const DEFAULT_DEPTH = 4;
const MOST_ITEMS_SHOWN = 20;
const MOST_KEYS_SHOWN = 40;
const LONGEST_TEXT_SHOWN = 300;

function describeContainer(value: object): string {
  if (Array.isArray(value)) {
    return `[list of ${value.length}]`;
  }
  return `{object with ${Object.keys(value).length} keys}`;
}

/** A copy of `value` that shows at most `depth` levels, and no more of any level than the limits above. */
export function boundValue(value: unknown, depth: number): unknown {
  if (typeof value === 'string') {
    if (value.length <= LONGEST_TEXT_SHOWN) {
      return value;
    }
    const cutCount = value.length - LONGEST_TEXT_SHOWN;
    return `${value.slice(0, LONGEST_TEXT_SHOWN)}… (+${cutCount} characters)`;
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (isTag(value)) {
    // A tag is one value: what it holds is cut, and it takes no level of its own
    return 'value' in value
      ? { __type: value.__type, value: boundValue(value.value, depth) }
      : value;
  }
  if (depth <= 0) {
    return describeContainer(value);
  }
  if (Array.isArray(value)) {
    const shown = value.slice(0, MOST_ITEMS_SHOWN).map((item) => boundValue(item, depth - 1));
    if (value.length > MOST_ITEMS_SHOWN) {
      shown.push(`… (+${value.length - MOST_ITEMS_SHOWN} more items)`);
    }
    return shown;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  const shown: Record<string, unknown> = {};
  for (const key of keys.slice(0, MOST_KEYS_SHOWN)) {
    shown[key] = boundValue(record[key], depth - 1);
  }
  if (keys.length > MOST_KEYS_SHOWN) {
    shown['…'] = `+${keys.length - MOST_KEYS_SHOWN} more keys`;
  }
  return shown;
}
