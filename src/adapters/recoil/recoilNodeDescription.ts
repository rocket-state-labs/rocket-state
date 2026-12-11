/**
 * What `identify` is told of an atom or a selector besides its key: which of the two it
 * is, and, for a member of an `atomFamily` or a `selectorFamily`, the family's key and the
 * parameter the member was made with.
 */
export interface RecoilNodeDescription {
  type: 'atom' | 'selector';
  /** `undefined` for an atom or a selector that is no member of a family. */
  family: RecoilFamilyMember | undefined;
}

/**
 * A member of a family, read back from its key: Recoil names a member of an `atomFamily`
 * `todo__{"id":3}` and one of a `selectorFamily` `todoView__selectorFamily/{"id":3}/0`, the
 * family's key, then its parameter as Recoil serializes it.
 */
export interface RecoilFamilyMember {
  /** The `key` the family was made with: `todo`. */
  key: string;
  /**
   * The parameter, as JSON reads it back from the key (`{ id: 3 }`): a `Date` is its ISO
   * string, a `Map` an object, a `Set` an array. For a parameter of a `selectorFamily`
   * that is not JSON (a function), the text Recoil wrote for it.
   */
  parameter: unknown;
}

/** Reads a parameter back from a key: Recoil writes an `undefined` one as nothing. Throws if it is not JSON. */
function readParameter(text: string): unknown {
  return text === '' ? undefined : JSON.parse(text);
}

/**
 * Reads the family of a node from its key. The key is all Recoil says of it: a member
 * knows nothing of its family. A selector's key is a member's if it has Recoil's infix
 * and ends in the number Recoil appends; an atom's if, after a `__`, the rest is JSON (the
 * first such `__`, as a parameter that is a string is written in quotes). So an atom of
 * its own whose key ends in `__` and JSON (`retry__2`) is read as a member too.
 */
export function describeRecoilNode(key: string, type: 'atom' | 'selector'): RecoilNodeDescription {
  let family: RecoilFamilyMember | undefined;
  const selectorMember = /^(.+?)__selectorFamily\/(.*)\/\d+$/s.exec(key);
  if (type === 'selector' && selectorMember !== null) {
    family = { key: selectorMember[1], parameter: selectorMember[2] };
    try {
      family.parameter = readParameter(selectorMember[2]);
    } catch {
      // (Not JSON: a function, which Recoil writes as `__FUNCTION(name)__`)
    }
  }
  for (
    let separatorAt = key.indexOf('__', 1);
    type === 'atom' && family === undefined && separatorAt !== -1;
    separatorAt = key.indexOf('__', separatorAt + 1)
  ) {
    try {
      family = {
        key: key.slice(0, separatorAt),
        parameter: readParameter(key.slice(separatorAt + 2)),
      };
    } catch {
      // (Not JSON: this `__` is part of the family's key, or of an atom's own key)
    }
  }
  return { type, family };
}
