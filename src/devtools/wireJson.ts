import { kindOf } from '../values';

/**
 * Turns what the bridge reports into JSON for the MCP server. A pod may hold what JSON
 * cannot: a `Map`, a `Set`, a `Date`, a `BigInt`, a function, an `Error`, a promise, a
 * value that contains itself. Each is written as `{ __type, value }`, the form `persist` uses for
 * the first three, so that nothing is lost silently and nothing can make this throw.
 * An object of the app's own with a `__type` field is written under the tag `Object`,
 * as `persist` writes it: on the wire, an object with a `__type` is a tag.
 */

/** A tag. One with no `value` is written as its type alone: `{ "__type": "Circular" }`. */
function tagValue(typeName: string, value?: unknown): { __type: string; value: unknown } {
  return { __type: typeName, value };
}

export function toWireJson(message: unknown): string {
  // The objects the walk is inside of right now, outermost first. A value that is
  // met again among them contains itself, and would be walked without end.
  const ancestors: unknown[] = [];

  return JSON.stringify(message, function (this: unknown, key: string, value: unknown) {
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
    if (typeof value !== 'object' || value === null) {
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
    let tagged: object | undefined;
    if (kind === 'Map' || kind === 'Set') {
      tagged = tagValue(kind, Array.from(value as Iterable<unknown>));
    } else if (kind === 'Promise') {
      // Written as an object it would be `{}`, which reads as an empty value. (Fields
      // something wrote on the promise, as React's `use()` does, are not shown: telling
      // such a promise from a bare one is bytes of the bridge that it does not have)
      tagged = tagValue(kind);
    } else if (!Array.isArray(value) && '__type' in value) {
      // The app's own object, which would be taken for a tag: written as `persist`
      // writes it, under the tag `Object`, so that an object on the wire that has a
      // `__type` is always a tag (`{ __type: 'Undefined' }` is a pod that holds nothing)
      const { __type: appType, ...otherFields } = value as Record<string, unknown>;
      tagged = tagValue('Object', [appType, otherFields]);
    }
    if (tagged !== undefined) {
      // The walk goes on inside the tagged object, which therefore is an ancestor too
      ancestors.push(value, tagged);
      return tagged;
    }
    ancestors.push(value);
    return value;
  });
}
