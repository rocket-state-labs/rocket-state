/**
 * What `toWireJson` writes in place of an object that JSON would write wrongly: as `{}`
 * (a `FormData`, a `URLSearchParams`, a `File`, a DOM node, a promise), or as far too much
 * (a React element, whose `_owner` is the component tree in development). Each is
 * recognised by what it says it is or by the fields it has, never with `instanceof` or a
 * global: React Native and Node have no DOM, and a value may come from another realm.
 */

/** A tag. One with no `value` is written as its type alone: `{ "__type": "Circular" }`. */
export function tagValue(typeName: string, value?: unknown): { __type: string; value: unknown } {
  return { __type: typeName, value };
}

/** What stands in for the value under a key `redact` matches, whatever that value is. */
export const REDACTED = { __type: 'Redacted' };

/** `true` when `key` is text that `redactedKeys` matches: a `Map` entry's key may be anything. */
export function isRedactedKey(key: unknown, redactedKeys: RegExp | undefined): boolean {
  return typeof key === 'string' && redactedKeys !== undefined && redactedKeys.test(key);
}

/** What is read of the objects below: each is asked only for what names it. */
interface ObjectFields {
  $$typeof?: unknown;
  type?: { displayName?: unknown; name?: unknown; description?: unknown } | string;
  key?: unknown;
  _parts?: unknown;
  getParts?: unknown;
  forEach(visit: (fieldValue: unknown, name: string) => void): void;
  status?: unknown;
  value?: unknown;
  reason?: unknown;
  name?: unknown;
  size?: unknown;
  nodeType?: unknown;
  nodeName?: unknown;
  id?: unknown;
}

/**
 * An object of the app's own that has a `__type` field, which would be taken for a tag:
 * written as `persist` writes it, under the tag `Object`, so that an object on the wire
 * that has a `__type` is always a tag (`{ __type: 'Undefined' }` is a pod that holds nothing).
 */
export function writeOwnObject(value: object): unknown {
  if (!('__type' in value)) {
    return value;
  }
  const { __type: appType, ...otherFields } = value as Record<string, unknown>;
  return tagValue('Object', [appType, otherFields]);
}

/**
 * The fields of a form, by name: `{ email: 'ada@example.com', tags: ['tea', 'milk'] }`, a
 * name sent more than once with the list of its values in order. A file is written by
 * the walk, as a file is anywhere (its content is not read), and a field whose name
 * `redact` matches is redacted by it, as any key is. React's own fields, which say which
 * Server Function a form rendered on the server posts to (`$ACTION_ID_...`,
 * `$ACTION_REF_...`, `$ACTION_KEY`), are no field of the app's and are left out.
 */
function writeFormFields(
  visitFields: (addField: (fieldValue: unknown, name: string) => void) => void,
): unknown {
  // (No prototype: a field named `__proto__` is a field like any other)
  const fields: Record<string, unknown> = Object.create(null);
  visitFields((fieldValue, name) => {
    if (name.startsWith('$ACTION_')) {
      return;
    }
    const earlier = fields[name];
    if (earlier === undefined) {
      fields[name] = fieldValue;
    } else if (Array.isArray(earlier)) {
      earlier.push(fieldValue);
    } else {
      fields[name] = [earlier, fieldValue];
    }
  });
  return writeOwnObject(fields);
}

/**
 * A React element, by what names it: `<li key="3" />`, `<Row />`. Its props are never
 * read (they are the app's data, and its children more elements), nor its `_owner`.
 */
function writeElement(element: ObjectFields): unknown {
  const { type, key } = element;
  const typeName =
    typeof type === 'string'
      ? type
      : type?.displayName || type?.name || type?.description || 'Anonymous';
  return tagValue(
    'ReactElement',
    `<${typeName}${key == null ? '' : ` key=${JSON.stringify(key)}`} />`,
  );
}

/**
 * What is written in place of an object that is no list, of the kind `kindOf` names. The
 * object itself when nothing is: a plain object of the app's pays for two reads here.
 */
export function writeObject(
  value: object,
  kind: string,
  redactedKeys: RegExp | undefined,
): unknown {
  const fields = value as ObjectFields;
  if (kind === 'Object') {
    // An element is marked by a symbol (`react.transitional.element` from React 19 on,
    // `react.element` before) and has props; a component made by `memo()` or
    // `forwardRef()` is marked and has none
    if (typeof fields.$$typeof === 'symbol' && 'props' in fields) {
      return writeElement(fields);
    }
    // React Native's `FormData`, which names itself no `FormData` and keeps `[name, value]` pairs
    if (Array.isArray(fields._parts) && typeof fields.getParts === 'function') {
      const parts = fields._parts as Array<[string, unknown]>;
      return writeFormFields((addField) => parts.forEach(([name, part]) => addField(part, name)));
    }
    return writeOwnObject(value);
  }
  if (kind === 'Map') {
    // (An entry is redacted by its key, as a field is by its name)
    const entries = Array.from(value as Map<unknown, unknown>, ([entryKey, entryValue]) => [
      entryKey,
      isRedactedKey(entryKey, redactedKeys) ? REDACTED : entryValue,
    ]);
    return tagValue(kind, entries);
  }
  if (kind === 'Set') {
    return tagValue(kind, Array.from(value as Set<unknown>));
  }
  if (kind === 'Promise') {
    // The fields React's `use()` and Valtio 1 write on a promise they have watched
    const { status } = fields;
    return tagValue(
      kind,
      ['pending', 'fulfilled', 'rejected'].includes(status as string)
        ? { status, value: fields.value, reason: fields.reason }
        : undefined,
    );
  }
  if (kind === 'FormData') {
    return writeFormFields((addField) => fields.forEach(addField));
  }
  if (kind === 'URLSearchParams') {
    return tagValue(kind, String(value));
  }
  if (kind === 'Blob' || kind === 'File') {
    return tagValue(kind, { name: fields.name, size: fields.size, type: fields.type });
  }
  const { nodeName, id } = fields;
  if (typeof fields.nodeType === 'number' && typeof nodeName === 'string') {
    return tagValue(
      'DOMNode',
      typeof id === 'string' && id !== '' ? `${nodeName}#${id}` : nodeName,
    );
  }
  return writeOwnObject(value);
}
