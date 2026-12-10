/**
 * Where a write came from, as the developer names it at the call site:
 * `cart$.items.push(item, origin('CheckoutButton'))`. Redux DevTools shows it
 * next to the pod that changed.
 *
 * It is an instance of a class, never a plain object, so a method that takes any
 * number of arguments (`push`, `fetch`) can tell it apart from an item or an
 * argument that merely looks like one.
 */
export class Origin {
  /**
   * Tells the type apart from an object that only has a `name`. It exists in the
   * types alone, and is public there on purpose: a private member would make the
   * `Origin` of the ES module types and the `Origin` of the CommonJS types two
   * types, and an origin made in one file could not be handed to the other.
   */
  declare readonly isOrigin: true;
  readonly name: string;

  constructor(name: string) {
    this.name = name;
  }
}

/** Names the place a write is made from. Pass the result as the last argument of the write. */
export function origin(name: string): Origin {
  return new Origin(name);
}

/** Removes a trailing `origin(...)` from an argument list and returns it, if there is one. */
export function takeOrigin(lastArguments: unknown[]): Origin | undefined {
  const lastArgument = lastArguments[lastArguments.length - 1];
  return lastArgument instanceof Origin ? (lastArguments.pop() as Origin) : undefined;
}
