import { kindOf } from '../values';
import { isRedactedKey, REDACTED, tagValue, writeObject } from './wireObjects';

/**
 * Turns what the bridge reports into JSON for the MCP server. A pod may hold what JSON
 * cannot: a `Map`, a `Set`, a `Date`, a `BigInt`, a function, an `Error`, a promise, a
 * value that contains itself. Each is written as `{ __type, value }`, the form `persist` uses for
 * the first three, so that nothing is lost silently and nothing can make this throw.
 * An object of the app's own with a `__type` field is written under the tag `Object`,
 * as `persist` writes it: on the wire, an object with a `__type` is a tag. Objects JSON
 * would write as `{}` or as far too much are written by `writeObject` (`wireObjects.ts`).
 *
 * The value under a key `redactedKeys` matches is written `{ "__type": "Redacted" }`,
 * whatever it is, and is not walked (`redaction.ts`).
 */
export function toWireJson(message: unknown, redactedKeys?: RegExp): string {
  // The objects the walk is inside of right now, outermost first. A value that is
  // met again among them contains itself, and would be walked without end.
  const ancestors: unknown[] = [];

  return JSON.stringify(message, function (this: unknown, key: string, value: unknown) {
    // (A position in a list names nothing, and is not asked. Nor is `__type`, which only a
    // tag has here: the app's own field of that name is in the tag `Object` by now)
    if (key !== '__type' && !Array.isArray(this) && isRedactedKey(key, redactedKeys)) {
      return REDACTED;
    }
    // `JSON.stringify` has already turned a `Date` into a string in `value`, so the
    // value as its holder has it is looked at (`this` is the holder)
    const heldValue = (this as Record<string, unknown>)[key];
    // (`kindOf`, not `instanceof`: a pod may hold a value another realm made, an
    // iframe's or a `vm` context's, whose `Map` is not this realm's `Map`)
    if (typeof heldValue === 'object' && kindOf(heldValue) === 'Date') {
      return tagValue('Date', value);
    }
    if (typeof value === 'bigint') {
      return tagValue('BigInt', String(value));
    }
    if (typeof value === 'function') {
      return tagValue('Function', value.name);
    }
    if (typeof value === 'symbol') {
      return tagValue('Symbol', value.description);
    }
    if (typeof value === 'number' && !Number.isFinite(value)) {
      return tagValue('Number', String(value));
    }
    // (The tag of a redacted entry of a `Map` is met again as the walk goes through the entries)
    if (typeof value !== 'object' || value === null || value === REDACTED) {
      return value;
    }
    // The walk has left every object after the holder of this key
    while (ancestors.length > 0 && ancestors[ancestors.length - 1] !== this) {
      ancestors.pop();
    }
    if (ancestors.includes(value)) {
      return tagValue('Circular');
    }
    const kind = kindOf(value);
    if (value instanceof Error || kind === 'Error') {
      const error = value as Error;
      return tagValue('Error', `${error.name}: ${error.message}`);
    }
    const written = kind === 'Array' ? value : writeObject(value, kind, redactedKeys);
    // The walk goes on inside what is written in its place, which therefore is an ancestor too
    ancestors.push(value);
    if (written !== value) {
      ancestors.push(written);
    }
    return written;
  });
}
