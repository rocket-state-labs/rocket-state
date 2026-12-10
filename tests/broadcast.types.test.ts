import { describe, it, expect, expectTypeOf } from 'vitest';
import { origin, type Origin } from '../src';
import { broadcast } from '../src/devtools';

describe('the types of broadcast()', () => {
  it('takes a name, an optional payload of any kind and an optional origin', () => {
    expectTypeOf(broadcast).toBeCallableWith('checkout started');
    expectTypeOf(broadcast).toBeCallableWith('checkout started', { cartId: 'c1' });
    expectTypeOf(broadcast).toBeCallableWith(
      'checkout started',
      { cartId: 'c1' },
      origin('CheckoutButton'),
    );
    expectTypeOf(broadcast).toBeCallableWith('saved', origin('Editor'));

    expect(broadcast('checkout started')).toBeUndefined();
  });

  it('takes a string as the name, and nothing else', () => {
    expectTypeOf(broadcast).parameter(0).toEqualTypeOf<string>();
    expectTypeOf<number>().not.toMatchTypeOf<Parameters<typeof broadcast>[0]>();
    expectTypeOf<{ name: string }>().not.toMatchTypeOf<Parameters<typeof broadcast>[0]>();
  });

  it('takes any value as the payload', () => {
    expectTypeOf(broadcast).parameter(1).toEqualTypeOf<unknown>();
  });

  it('takes an origin made by origin() in the last place, and no plain object', () => {
    expectTypeOf(broadcast).parameter(2).toEqualTypeOf<Origin | undefined>();
    expectTypeOf<{ name: string }>().not.toMatchTypeOf<Parameters<typeof broadcast>[2]>();
  });

  it('returns nothing', () => {
    expectTypeOf(broadcast).returns.toEqualTypeOf<void>();
  });
});
