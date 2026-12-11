import { isPlainObject } from './heldAtoms';

/** For a JSON text that does not depend on the order an object's properties were written in. */
const sortProperties = (_key: string, value: unknown) =>
  isPlainObject(value)
    ? Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, value[key]]),
      )
    : value;

/** The text that names the member of `param`, after the name of the family and `:`. */
export function describeParam<Param>(
  param: Param,
  identifyParam?: (param: Param) => string,
): string {
  if (typeof param === 'string' || typeof param === 'number') {
    return String(param);
  }
  try {
    return identifyParam
      ? identifyParam(param)
      : (JSON.stringify(param, sortProperties) ?? String(param));
  } catch {
    // (A param JSON cannot hold, a `bigint` or an object that holds itself, or an
    // `identifyParam` that threw: it is named by its kind, `[object Object]`)
    return Object.prototype.toString.call(param);
  }
}
