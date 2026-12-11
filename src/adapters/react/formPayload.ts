/** What a `FormData` holds under a name: a string, or a file (a `File`, which is a `Blob`). */
type FormEntryValue = string | { name: string; size: number; type: string };

/** The part of a `FormData` read here. */
interface FormDataEntries {
  forEach(visit: (value: FormEntryValue, name: string) => void): void;
}

/**
 * An action's payload as a report shows it. A `FormData` (what a `<form action>` hands
 * its action) has no fields JSON can write, and would be written `{}`: it is written as
 * its entries instead, `{ email: 'ada@example.com', tags: ['tea', 'milk'] }`, a name sent
 * more than once with the list of its values in order, and a file as its `name`, `size`
 * and `type` (its content is not read). React's own `$ACTION_` fields are left out. Every
 * other payload is shown as it is.
 */
export function writePayload(payload: unknown): unknown {
  if (!isFormData(payload)) {
    return payload;
  }
  // (No prototype: a field named `__proto__` is an entry like any other)
  const entries: Record<string, unknown> = Object.create(null);
  (payload as FormDataEntries).forEach((value, name) => {
    // (React's own fields, which say which Server Function a form posted before hydration
    // goes to: `$ACTION_ID_...`, `$ACTION_REF_...`, `$ACTION_KEY`)
    if (name.startsWith('$ACTION_')) {
      return;
    }
    const written =
      typeof value === 'string' ? value : { name: value.name, size: value.size, type: value.type };
    const earlier = entries[name];
    if (earlier === undefined) {
      entries[name] = written;
    } else if (Array.isArray(earlier)) {
      earlier.push(written);
    } else {
      entries[name] = [earlier, written];
    }
  });
  return entries;
}

/**
 * Asks the value what it is, so that no global `FormData` is read: a server may have
 * none, or another realm's. (React Native's says it is an object, and is shown as it is,
 * with its entries in its field `_parts`)
 */
function isFormData(payload: unknown): boolean {
  try {
    return {}.toString.call(payload) === '[object FormData]';
  } catch {
    // A `Symbol.toStringTag` that throws: not a `FormData`, and nothing is thrown to the app
    return false;
  }
}
