import { resultSize } from './budget';
import { isTag } from './changes';
import type { EventStore } from './eventStore';

/**
 * The outline of a state too large to show: for each label, where it comes from, what
 * kind of value it holds, how large that is, and its first keys. Enough to choose a path.
 */

/** The keys an outline names of each label's value. */
const MOST_KEYS_OUTLINED = 20;

/** A value's kind and size, as an outline names them: `object` of 12 keys, `list` of 300 items. */
function describeKind(value: unknown): Record<string, unknown> {
  if (Array.isArray(value)) {
    return { kind: 'list', size: value.length };
  }
  if (isTag(value)) {
    const members = value.value;
    return Array.isArray(members)
      ? { kind: String(value.__type), size: members.length }
      : { kind: String(value.__type) };
  }
  if (typeof value === 'object' && value !== null) {
    const keys = Object.keys(value);
    return { kind: 'object', size: keys.length, keys: keys.slice(0, MOST_KEYS_OUTLINED) };
  }
  if (typeof value === 'string') {
    return { kind: 'string', size: value.length };
  }
  return { kind: value === null ? 'null' : typeof value };
}

/** The outline of every label, as many as fit `mostCharacters`, and how many were left out. */
export function outlineState(store: EventStore, mostCharacters: number): Record<string, unknown> {
  const outline: Record<string, unknown> = {};
  // (Half the size for the outline itself: the rest of the result says how to read on)
  const room = mostCharacters / 2;
  let usedSize = 0;
  let leftOutCount = 0;
  for (const [label, value] of store.state) {
    const source = store.labels.get(label)?.source;
    const entry = source === undefined ? describeKind(value) : { source, ...describeKind(value) };
    const entrySize = resultSize({ [label]: entry });
    if (usedSize + entrySize > room) {
      leftOutCount += 1;
      continue;
    }
    usedSize += entrySize;
    outline[label] = entry;
  }
  return leftOutCount === 0 ? { outline } : { outline, moreLabels: leftOutCount };
}
