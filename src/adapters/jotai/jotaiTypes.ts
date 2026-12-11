/**
 * An atom, as far as this adapter needs one: something a store can read. Every atom
 * `atom()` makes has it, and so does every atom of `jotai/utils`.
 */
export interface JotaiAtom<Value> {
  read: (...readArguments: never[]) => Value;
  /** Jotai's name for the atom, which names a write of it where no label does. */
  debugLabel?: string | undefined;
}

/**
 * An atom that can be written: `atom(null, write)`, a primitive atom, a derived atom with
 * a write function, `atomWithReducer()`.
 */
export interface JotaiWritableAtom extends JotaiAtom<unknown> {
  write: (...writeArguments: never[]) => unknown;
}

/**
 * The part of a Jotai store this adapter uses: what `createStore()` and
 * `getDefaultStore()` return in Jotai 2.0.0 and later.
 */
export interface JotaiStore {
  get(atom: JotaiAtom<unknown>): unknown;
  /**
   * Wrapped while atoms of the store are reported, to name the write of each change. A
   * store without it is reported all the same, with no action.
   */
  set?(atom: never, ...writeArguments: never[]): unknown;
  sub(atom: JotaiAtom<unknown>, listener: () => void): () => void;
}

/** The value an atom holds, from its type. */
type ValueOfAtom<Atom> = Atom extends JotaiAtom<infer Value> ? Value : never;

/**
 * An atom that holds state. One whose value can only be `null` is what
 * `atom(null, write)` makes, a write-only atom, which holds none: it is refused.
 */
type AtomWithState<Atom> = [ValueOfAtom<Atom>] extends [null] ? never : Atom;

/** The atoms to report, under their labels: `{ Cart: cartAtom, User: userAtom }`. */
export type ReportedJotaiAtoms<Atoms> = { [Label in keyof Atoms]: AtomWithState<Atoms[Label]> };

export interface ReportJotaiAtomsOptions {
  /**
   * Atoms whose writes are actions, under the names the actions are given:
   * `{ AddToCart: addToCartAtom }`. A write-only atom (`atom(null, write)`) holds no state
   * and has no other place; any atom that can be written may be named here.
   */
  actions?: Record<string, JotaiWritableAtom> | undefined;
}

/** What a family tells its listeners: a member it made, or one it removed. */
export interface JotaiFamilyEvent<Param> {
  type: 'CREATE' | 'REMOVE';
  param: Param;
  atom: JotaiAtom<unknown>;
}

/**
 * A family of atoms that can list its members: what `atomFamily()` of `jotai/utils` makes
 * from Jotai 2.9.2 to 2.20.x, and `atomFamily()` of the `jotai-family` package (which
 * Jotai 3 points to). The `atomFamily()` of Jotai 2.0.0 to 2.9.1 has neither method.
 */
export interface JotaiFamily<Param> {
  (param: Param): JotaiAtom<unknown>;
  getParams(): Iterable<Param>;
  /** Marked by Jotai as able to change without notice. */
  unstable_listen(listener: (event: JotaiFamilyEvent<Param>) => void): () => void;
}

export interface ReportJotaiFamilyOptions<Param> {
  /** The name of the family: its member `3` is reported as `Todo:3` with `identify: 'Todo'`. */
  identify: string;
  /**
   * The text that names a member whose param is not a string or a number (those name it
   * as they are). By default it is the JSON of the param, with the properties of each
   * object in the order of their names.
   */
  identifyParam?: ((param: Param) => string) | undefined;
}
