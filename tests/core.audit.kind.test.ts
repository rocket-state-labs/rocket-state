import { describe, it, expect } from 'vitest';
import { pod, persist } from '../src';
import { kindOf } from '../src/values';

/** Gives `target` a `Symbol.toStringTag` getter that throws. */
function withThrowingTag<Target extends object>(target: Target): Target {
  return Object.defineProperty(target, Symbol.toStringTag, {
    get: () => {
      throw new Error('the label loads later');
    },
  });
}

describe('kindOf() of a value whose display name throws', () => {
  it('tells a Map by what it does', () => {
    expect(kindOf(withThrowingTag(new Map()))).toBe('Map');
  });

  it('tells a Set and a Date by what they do', () => {
    expect(kindOf(withThrowingTag(new Set()))).toBe('Set');
    expect(kindOf(withThrowingTag(new Date(0)))).toBe('Date');
  });

  it('calls anything else an Object', () => {
    class Shelf {}
    expect(kindOf(withThrowingTag(new Shelf()))).toBe('Object');
  });

  it('lets .snapshot() copy such a Map without throwing', () => {
    const record = { name: 'Rope' };
    const stock$ = pod({ stock: withThrowingTag(new Map([[record, 7]])) });

    const copy = stock$.snapshot();

    expect(copy.stock).not.toBe(stock$.stock.peek());
    expect([...copy.stock.values()]).toEqual([7]);
  });
});

describe('persist of a Map whose display name throws', () => {
  it('stores it as a Map, by its entries', async () => {
    const written: string[] = [];
    const stock$ = pod(
      { stock: new Map<string, number>() },
      {
        persist: persist({
          key: 'stock',
          storage: {
            getItem: () => null,
            setItem: (_key: string, text: string) => void written.push(text),
            removeItem: () => undefined,
          },
        }),
      },
    );

    stock$.stock.set(withThrowingTag(new Map([['rope', 7]])));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(JSON.parse(written[written.length - 1]!)).toEqual({
      stock: { __type: 'Map', value: [['rope', 7]] },
    });
  });
});
