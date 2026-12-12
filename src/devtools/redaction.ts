/**
 * What the MCP sender never writes: the value under a key whose name says it is a secret.
 * The sender asks as it writes a value down, so a value it redacted never leaves the app,
 * in a report, in an action, in a `broadcast()` payload or in the whole state sent again.
 */

/**
 * The keys whose values the MCP server is never sent, unless `redact` says otherwise.
 * Kept small, so that it hides no ordinary state: `session`, `user`, `key`, `id` and
 * `auth` hold ordinary state in most apps, and are not on it; `/token$/` catches
 * `accessToken`, `refresh_token` and `x-auth-token`, and leaves `maxTokens`, `tokenCount`
 * and a design system's `tokens` alone; cookies are the header and its list, so that
 * `cookieConsent` is still shown. A payment card is kept by its number and its security
 * code (`card_number` takes `cardNumber` and `creditCardNumber`; `cvc` and `cvv` take
 * `cardCvc` and `cvv2`), which no ordinary word holds: `card`, `cards`, `cardholder`,
 * its brand, its last four digits and its expiry are still shown. `pan` is not on it: it
 * is also how far a map or a canvas was moved.
 */
export const defaultRedactedKeys: ReadonlyArray<string | RegExp> = [
  'password',
  'passwd',
  'pwd',
  'secret',
  'credential',
  'authorization',
  'api_key',
  'private_key',
  'jwt',
  'card_number',
  'cvc',
  'cvv',
  /token$/,
  /^(set-)?cookies?$/,
];

/**
 * One expression for the whole list, asked of every key written, or `undefined` when
 * nothing is redacted. A string is found anywhere in a key, and a `_` or `-` in it
 * matches either one or none (`api_key` finds `apiKey` and `x-api-key`); a `RegExp` is
 * taken by its source alone, so that no flag of its own (`g`, which makes `test` remember
 * where it stopped) changes the answer. Case never counts.
 */
export function toRedactedKeyTest(
  redact: false | ReadonlyArray<string | RegExp> | undefined,
): RegExp | undefined {
  const patterns = redact === false ? [] : (redact ?? defaultRedactedKeys);
  if (patterns.length === 0) {
    return undefined;
  }
  // (In a string, every character but a letter, a digit, `_` and `-` is escaped: a `.`
  // is a dot)
  const sources = patterns.map((pattern) =>
    typeof pattern === 'string'
      ? pattern.replace(/[^\w-]/g, '\\$&').replace(/[-_]/g, '[-_]?')
      : `(?:${pattern.source})`,
  );
  return new RegExp(sources.join('|'), 'i');
}
