import { isTag } from './changes';

/**
 * Reads a path back to the value it names, in the state the app sent: the paths the
 * DevTools bridge names a pod with (`pathStep`, `entryStep` in `wire.ts`), which
 * `get_state` is given.
 */

/**
 * One step of a path as `pathStep` writes it: `.name`, `[0]` or `["eu.west"]`, and as
 * `entryStep` writes it: `.get("u1")`, `.has(42)`, with a key in JSON's spelling. A
 * name after a dot runs to the next `.` or `[`, so a path written before names were
 * quoted (`Cart.items.2.qty`, `Profile.first name`) reads as it did.
 */
const PATH_STEP =
  /\.(get|has)\(("(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false)\)|\.([^.[]*)|\[(\d+)\]|\[("(?:[^"\\]|\\.)*")\]/y;

/**
 * A step into a `Map` (`get`) or to whether a `Map` or a `Set` has a key (`has`), with
 * the key as JSON reads it: the step code writes as `.get("u1")`.
 */
export interface EntryStep {
  member: 'get' | 'has';
  key: unknown;
}

/** A step of a path: a name or a position (as text), or a step into a `Map` or a `Set`. */
export type PathStep = string | EntryStep;

/** The name in `["eu.west"]`, or `undefined` for quoting JSON would not write (`"\\q"`). */
export function readQuotedName(quotedName: string): string | undefined {
  try {
    return JSON.parse(quotedName) as string;
  } catch {
    return undefined;
  }
}

/**
 * `Cart.items[2].qty` and `Cart.items.2.qty` are the same path, `['Cart', 'items', '2',
 * 'qty']`, `Rollout["eu.west"]` is `['Rollout', 'eu.west']`, and `Users.get("u1")` is
 * `['Users', { member: 'get', key: 'u1' }]`. `undefined` for what is no path
 * (`Rollout["eu`).
 */
export function splitPath(path: string): PathStep[] | undefined {
  const steps: PathStep[] = [];
  // (The first name has no dot before it)
  const text = /^[.[]/.test(path) ? path : `.${path}`;
  PATH_STEP.lastIndex = 0;
  while (PATH_STEP.lastIndex < text.length) {
    const step = PATH_STEP.exec(text);
    if (step === null) {
      return undefined;
    }
    const [, member, keyText, name, position, quotedName] = step;
    if (member !== undefined) {
      steps.push({ member: member as EntryStep['member'], key: JSON.parse(keyText as string) });
    } else if (position !== undefined) {
      steps.push(position);
    } else if (quotedName !== undefined) {
      const quotedStep = readQuotedName(quotedName);
      if (quotedStep === undefined) {
        return undefined;
      }
      steps.push(quotedStep);
    } else if (name !== '') {
      // (`Cart..items` is `Cart.items`, as it always was)
      steps.push(name);
    }
  }
  return steps;
}

export interface PathRead {
  wasFound: boolean;
  value: unknown;
}

/**
 * A step taken in a `Map` or a `Set` as the app sends it (`{ __type: 'Map', value:
 * [[key, value], ...] }`, `{ __type: 'Set', value: [...] }`): `.get(key)`, `.has(key)`
 * and `.size`, the steps the DevTools bridge names the pods of an entry, of `has(key)`
 * and of the `size` with. `undefined` for any other step, or for a value that is no
 * `Map` or `Set`. (A key is found by `===`: the keys text names are strings, numbers
 * and booleans.)
 */
function readCollectionStep(value: unknown, step: PathStep): PathRead | undefined {
  if (
    !isTag(value) ||
    (value.__type !== 'Map' && value.__type !== 'Set') ||
    !Array.isArray(value.value)
  ) {
    return undefined;
  }
  const members = value.value as unknown[];
  if (typeof step === 'string') {
    return step === 'size' ? { wasFound: true, value: members.length } : undefined;
  }
  const isMap = value.__type === 'Map';
  const keyOf = (member: unknown): unknown => (isMap ? (member as unknown[])[0] : member);
  if (step.member === 'has') {
    return { wasFound: true, value: members.some((member) => keyOf(member) === step.key) };
  }
  const pair = isMap ? members.find((member) => keyOf(member) === step.key) : undefined;
  return pair === undefined
    ? { wasFound: false, value: undefined }
    : { wasFound: true, value: (pair as unknown[])[1] };
}

/** The value at `path` inside `root`, and whether every step of the path exists. */
export function readPath(root: unknown, path: string): PathRead {
  const steps = splitPath(path);
  if (steps === undefined) {
    return { wasFound: false, value: undefined };
  }
  let value = root;
  for (const segment of steps) {
    const collectionRead = readCollectionStep(value, segment);
    if (collectionRead !== undefined) {
      if (!collectionRead.wasFound) {
        return collectionRead;
      }
      value = collectionRead.value;
      continue;
    }
    if (typeof segment !== 'string') {
      // `.get(key)` of what is no `Map`
      return { wasFound: false, value: undefined };
    }
    const canStepInside =
      typeof value === 'object' &&
      value !== null &&
      Object.prototype.hasOwnProperty.call(value, segment);
    if (!canStepInside) {
      return { wasFound: false, value: undefined };
    }
    value = (value as Record<string, unknown>)[segment];
  }
  return { wasFound: true, value };
}
