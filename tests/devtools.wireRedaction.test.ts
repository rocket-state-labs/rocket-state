import { describe, it, expect } from 'vitest';
import { defaultRedactedKeys as fromAdapters } from '../src/adapters';
import { defaultRedactedKeys } from '../src/devtools';
import { toRedactedKeyTest } from '../src/devtools/redaction';
import { toWireJson } from '../src/devtools/wireJson';

/** What the server is sent for `value` under the default list, or under `redact`. */
function written(value: unknown, redact?: false | ReadonlyArray<string | RegExp>): unknown {
  return JSON.parse(toWireJson(value, toRedactedKeyTest(redact)));
}

const REDACTED = { __type: 'Redacted' };

/** `true` when the default list hides the value of a field named `key`. */
function isRedactedByDefault(key: string): boolean {
  return JSON.stringify(written({ [key]: 'value' })) === JSON.stringify({ [key]: REDACTED });
}

describe('the default list of redacted keys', () => {
  it.each([
    ['password', ['password', 'Password', 'newPassword', 'password_confirmation', 'passwordHash']],
    ['passwd', ['passwd', 'PASSWD']],
    ['pwd', ['pwd', 'userPwd']],
    ['secret', ['secret', 'clientSecret', 'client_secret', 'secretAccessKey', 'secrets']],
    ['credential', ['credential', 'credentials', 'userCredential']],
    ['authorization', ['authorization', 'Authorization', 'Proxy-Authorization']],
    ['api_key', ['apiKey', 'api_key', 'API_KEY', 'x-api-key', 'apikey', 'stripeApiKey']],
    ['private_key', ['privateKey', 'private_key', 'PRIVATE-KEY']],
    ['jwt', ['jwt', 'idJwt']],
    [
      'card_number',
      ['cardNumber', 'card_number', 'card-number', 'cardnumber', 'CARD_NUMBER', 'creditCardNumber'],
    ],
    ['cvc', ['cvc', 'CVC', 'cardCvc', 'card_cvc', 'cvc2']],
    ['cvv', ['cvv', 'CVV', 'cardCvv', 'cvv2']],
    [
      '/token$/',
      ['token', 'accessToken', 'refresh_token', 'id_token', 'x-auth-token', 'csrfToken'],
    ],
    ['/^(set-)?cookies?$/', ['cookie', 'Cookie', 'cookies', 'set-cookie', 'Set-Cookie']],
  ])('hides what %s names', (_entry, keys) => {
    expect(keys.filter((key) => !isRedactedByDefault(key))).toEqual([]);
  });

  it('leaves the ordinary state of most apps alone', () => {
    const ordinaryKeys = ['session', 'sessionId', 'user', 'key', 'id', 'auth', 'author'];

    expect(ordinaryKeys.filter(isRedactedByDefault)).toEqual([]);
  });

  it('leaves counts of tokens and a design system’s tokens alone', () => {
    const tokenCounts = ['maxTokens', 'totalTokens', 'tokenCount', 'tokens', 'tokenizer'];

    expect(tokenCounts.filter(isRedactedByDefault)).toEqual([]);
  });

  it('leaves the rest of a payment card, and words that only sound like one, alone', () => {
    const cardKeys = ['card', 'cards', 'cardholder', 'cardBrand', 'cardLast4', 'cardExpiry'];
    const ordinaryWords = ['number', 'company', 'expand', 'pan', 'panel', 'discount', 'cv'];

    expect([...cardKeys, ...ordinaryWords].filter(isRedactedByDefault)).toEqual([]);
  });

  it('leaves what a cookie banner holds alone', () => {
    expect(['cookieConsent', 'cookiesAccepted'].filter(isRedactedByDefault)).toEqual([]);
  });

  it('is the same list from rocket-state/devtools and from rocket-state/adapters', () => {
    expect(fromAdapters).toBe(defaultRedactedKeys);
  });
});

describe('a redacted value', () => {
  it('is a tag, whatever it holds', () => {
    expect(
      written({
        password: 'hunter2',
        secret: { nested: 'deep' },
        apiKey: ['a', 'b'],
        token: 42,
        cookie: null,
      }),
    ).toEqual({
      password: REDACTED,
      secret: REDACTED,
      apiKey: REDACTED,
      token: REDACTED,
      cookie: REDACTED,
    });
  });

  it('is not walked: a getter inside it is never called', () => {
    let reads = 0;
    const credentials = {
      get accessKeyId() {
        reads += 1;
        return 'AKIA';
      },
    };

    expect(written({ credentials })).toEqual({ credentials: REDACTED });
    expect(reads).toBe(0);
  });

  it('is found at any depth, inside lists too', () => {
    expect(written({ users: [{ name: 'Ada', auth: { accessToken: 'eyJ' } }] })).toEqual({
      users: [{ name: 'Ada', auth: { accessToken: REDACTED } }],
    });
  });

  it('is the value of a Map entry whose key is text that matches', () => {
    const headers = new Map<unknown, unknown>([
      ['Authorization', 'Bearer abc'],
      ['Accept', 'application/json'],
    ]);

    expect(written({ headers })).toEqual({
      headers: {
        __type: 'Map',
        value: [
          ['Authorization', REDACTED],
          ['Accept', 'application/json'],
        ],
      },
    });
  });

  it('is never a Map entry whose key is no text, whatever that key would read as', () => {
    const tokenKey = { toString: () => 'token' };
    const entries = new Map<unknown, unknown>([[tokenKey, 'kept']]);

    expect(written(entries)).toEqual({
      __type: 'Map',
      value: [[{ toString: { __type: 'Function', value: 'toString' } }, 'kept']],
    });
  });

  it('is not a position in a list: a list’s items are asked by their own keys', () => {
    expect(written({ rows: ['a', 'b'] }, [/^\d+$/])).toEqual({ rows: ['a', 'b'] });
  });

  it('leaves the key itself where it was, so the path to it still reads', () => {
    expect(Object.keys(written({ user: 'ada', password: 'x' }) as object)).toEqual([
      'user',
      'password',
    ]);
  });

  it('is told from an object of the app’s own that says it is redacted', () => {
    expect(written({ note: { __type: 'Redacted' } })).toEqual({
      note: { __type: 'Object', value: ['Redacted', {}] },
    });
  });
});

describe('the redact option', () => {
  it('redacts nothing when it is false', () => {
    expect(written({ password: 'hunter2', token: 't' }, false)).toEqual({
      password: 'hunter2',
      token: 't',
    });
  });

  it('redacts nothing when it is an empty list', () => {
    expect(written({ password: 'hunter2' }, [])).toEqual({ password: 'hunter2' });
  });

  it('replaces the default list with the one it is given', () => {
    expect(written({ password: 'hunter2', iban: 'DE00' }, ['iban'])).toEqual({
      password: 'hunter2',
      iban: REDACTED,
    });
  });

  it('adds to the default list when the list is spread into it', () => {
    expect(
      written({ password: 'hunter2', iban: 'DE00' }, [...defaultRedactedKeys, 'iban']),
    ).toEqual({ password: REDACTED, iban: REDACTED });
  });

  it('leaves out one key of the default list when that entry is taken out', () => {
    const withoutCookies = defaultRedactedKeys.filter(
      (entry) => String(entry) !== '/^(set-)?cookies?$/',
    );

    expect(written({ cookie: 'theme=dark', password: 'x' }, withoutCookies)).toEqual({
      cookie: 'theme=dark',
      password: REDACTED,
    });
  });

  it('matches a string in any case, as a part of a key', () => {
    expect(written({ userSSN: '1', ssn: '2', SSN_LAST4: '3', lesson: 4 }, ['ssn'])).toEqual({
      userSSN: REDACTED,
      ssn: REDACTED,
      SSN_LAST4: REDACTED,
      lesson: 4,
    });
  });

  it('matches a "_" or "-" of a string with either one or with none', () => {
    expect(
      written({ cardNumber: 1, card_number: 2, 'card-number': 3, card: 4 }, ['card_number']),
    ).toEqual({ cardNumber: REDACTED, card_number: REDACTED, 'card-number': REDACTED, card: 4 });
  });

  it('matches what a string says, not a pattern it would make', () => {
    expect(written({ 'connect.sid': 'a', connectXsid: 'b' }, ['connect.sid'])).toEqual({
      'connect.sid': REDACTED,
      connectXsid: 'b',
    });
  });

  it('tests a RegExp against the whole key, in any case', () => {
    expect(written({ pin: 1, PIN: 2, pinned: true, spin: 3 }, [/^pin$/])).toEqual({
      pin: REDACTED,
      PIN: REDACTED,
      pinned: true,
      spin: 3,
    });
  });

  it('gives the same answer every time for a RegExp that has the g flag', () => {
    expect(written([{ pin: 1 }, { pin: 2 }, { pin: 3 }], [/pin/g])).toEqual([
      { pin: REDACTED },
      { pin: REDACTED },
      { pin: REDACTED },
    ]);
  });

  it('never takes a tag’s own __type for a key, even when an entry matches it', () => {
    expect(written({ contentType: 'png', when: new Date(0) }, ['type'])).toEqual({
      contentType: REDACTED,
      when: { __type: 'Date', value: '1970-01-01T00:00:00.000Z' },
    });
  });

  it('takes the entries of a list together, each with its own alternatives', () => {
    expect(written({ a: 1, b: 2, c: 3 }, [/^a$|^x$/, 'b'])).toEqual({
      a: REDACTED,
      b: REDACTED,
      c: 3,
    });
  });
});
