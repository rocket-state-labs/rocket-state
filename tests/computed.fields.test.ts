import { describe, it, expect, vi, afterEach, expectTypeOf } from 'vitest';
import {
  pod,
  satellite,
  launchPods,
  restorePods,
  type ComputedPod,
  type ReadonlyPod,
} from '../src';
import { getPodNode } from '../src/handle';

/** Number of subscribers currently attached to a pod (0 when none were ever attached). */
function countSubscribers(pod$: object): number {
  const subscribers = getPodNode(pod$).subscribers;
  if (subscribers === undefined) {
    return 0;
  }
  return subscribers instanceof Set ? subscribers.size : 1;
}

/** A cart and a summary worked out from it; `computeCount` says how often the summary was. */
function createCartSummary() {
  const cart$ = pod({ price: 10, quantity: 2, note: 'gift', coupon: 'NONE' });
  const counts = { summary: 0 };
  const summary$ = pod(() => {
    counts.summary += 1;
    return {
      total: cart$.price.get() * cart$.quantity.get(),
      note: cart$.note.get(),
      totals: { units: cart$.quantity.get(), label: `${cart$.quantity.get()} items` },
    };
  });
  return { cart$, summary$, counts };
}

describe('the fields of a computed pod: summary$.total', () => {
  afterEach(() => {
    restorePods();
  });

  describe('reading', () => {
    it('reads a field with .get()', () => {
      const { summary$ } = createCartSummary();
      expect(summary$.total.get()).toBe(20);
    });

    it('reads a field of a field', () => {
      const { summary$ } = createCartSummary();
      expect(summary$.totals.units.get()).toBe(2);
      expect(summary$.totals.label.peek()).toBe('2 items');
    });

    it('still reads the whole value from the computed pod itself', () => {
      const { summary$ } = createCartSummary();
      expect(summary$.get().total).toBe(20);
      expect(summary$.totals.get()).toEqual({ units: 2, label: '2 items' });
    });

    it('hands out the same pod every time a field is asked for', () => {
      const { summary$ } = createCartSummary();
      expect(summary$.total).toBe(summary$.total);
      expect(summary$.totals.units).toBe(summary$.totals.units);
    });

    it('follows the sources when read without a subscriber', () => {
      const { cart$, summary$ } = createCartSummary();
      expect(summary$.total.peek()).toBe(20);
      cart$.price.set(15);
      expect(summary$.total.peek()).toBe(30);
    });

    it('returns a deep copy of a field from .snapshot()', () => {
      const { summary$ } = createCartSummary();
      const snapshot = summary$.totals.snapshot();
      expect(snapshot).toEqual({ units: 2, label: '2 items' });
      expect(snapshot).not.toBe(summary$.totals.peek());
    });
  });

  describe('laziness', () => {
    it('does not run the compute function when a field is only asked for', () => {
      const { summary$, counts } = createCartSummary();
      void summary$.totals.units;
      expect(counts.summary).toBe(0);
    });

    it('runs the compute function once for any number of fields read', () => {
      const { summary$, counts } = createCartSummary();
      const [stop] = satellite(() => {
        summary$.total.get();
        summary$.note.get();
        summary$.totals.units.get();
      });
      expect(counts.summary).toBe(1);
      stop();
    });
  });

  describe('who is woken', () => {
    it('does not wake the reader of one field when another field changes', () => {
      const { cart$, summary$ } = createCartSummary();
      const readTotal = vi.fn(() => void summary$.total.get());
      const [stop] = satellite(readTotal);

      cart$.note.set('for Ada');
      expect(readTotal).toHaveBeenCalledTimes(1);

      cart$.price.set(11);
      expect(readTotal).toHaveBeenCalledTimes(2);
      stop();
    });

    it('does not wake the reader of a nested field when its parent is built anew with the same value', () => {
      const { cart$, summary$ } = createCartSummary();
      const readUnits = vi.fn(() => void summary$.totals.units.get());
      const [stop] = satellite(readUnits);

      // `totals` is another object after every run of the compute function
      const totalsBefore = summary$.totals.peek();
      cart$.price.set(11);
      expect(summary$.totals.peek()).not.toBe(totalsBefore);
      expect(readUnits).toHaveBeenCalledTimes(1);

      cart$.quantity.set(3);
      expect(readUnits).toHaveBeenCalledTimes(2);
      stop();
    });

    it('does not wake any field reader when the sources change in something the pod never read', () => {
      const { cart$, summary$, counts } = createCartSummary();
      const readTotal = vi.fn(() => void summary$.total.get());
      const [stop] = satellite(readTotal);

      cart$.coupon.set('SPRING');
      expect(counts.summary).toBe(1);
      expect(readTotal).toHaveBeenCalledTimes(1);
      stop();
    });

    it('does not recalculate a computed pod that read one field when another field changes', () => {
      const { cart$, summary$, counts } = createCartSummary();
      const computeDoubled = vi.fn(() => summary$.total.get() * 2);
      const doubledTotal$ = pod(computeDoubled);
      const [stop] = satellite(() => void doubledTotal$.get());

      cart$.note.set('for Ada');
      expect(counts.summary).toBe(2);
      expect(computeDoubled).toHaveBeenCalledTimes(1);

      cart$.price.set(11);
      expect(computeDoubled).toHaveBeenCalledTimes(2);
      expect(doubledTotal$.get()).toBe(44);
      stop();
    });

    it('runs a reader of two fields once for a launch that changes both', () => {
      const { cart$, summary$, counts } = createCartSummary();
      const seen: Array<[number, number]> = [];
      const [stop] = satellite(() => {
        seen.push([summary$.total.get(), summary$.totals.units.get()]);
      });

      launchPods(() => {
        cart$.price.set(5);
        cart$.quantity.set(4);
      });

      expect(seen).toEqual([
        [20, 2],
        [20, 4],
      ]);
      expect(counts.summary).toBe(2);
      stop();
    });

    it('calls an onChange listener of a field with the new and the previous value, and only for that field', () => {
      const { cart$, summary$ } = createCartSummary();
      const listener = vi.fn();
      const [stop] = summary$.total.onChange(listener);

      cart$.note.set('for Ada');
      expect(listener).not.toHaveBeenCalled();

      cart$.quantity.set(3);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(30, 20);
      stop();
    });
  });

  describe('subscriptions', () => {
    it('listens to the sources only while a field has a reader', () => {
      const { cart$, summary$ } = createCartSummary();
      expect(countSubscribers(cart$.price)).toBe(0);

      const [stop] = satellite(() => void summary$.totals.units.get());
      expect(countSubscribers(cart$.quantity)).toBe(1);
      expect(countSubscribers(summary$)).toBe(1);

      stop();
      expect(countSubscribers(cart$.quantity)).toBe(0);
      expect(countSubscribers(summary$)).toBe(0);
      expect(countSubscribers(summary$.totals)).toBe(0);
      expect(countSubscribers(summary$.totals.units)).toBe(0);
    });

    it('is right again when a reader comes back after the sources changed unobserved', () => {
      const { cart$, summary$ } = createCartSummary();
      const [stopFirst] = satellite(() => void summary$.total.get());
      stopFirst();
      cart$.price.set(50);

      const seen: number[] = [];
      const [stopSecond] = satellite(() => {
        seen.push(summary$.total.get());
      });
      expect(seen).toEqual([100]);
      stopSecond();
    });
  });

  describe('lists', () => {
    it('reads an item by position, and the length', () => {
      const names$ = pod(['Ada', 'Grace', 'Margaret']);
      const upperNames$ = pod(() => names$.get().map((name) => name.toUpperCase()));

      expect(upperNames$[1].get()).toBe('GRACE');
      expect(upperNames$.length.get()).toBe(3);
    });

    it('reads a field of an item', () => {
      const crew$ = pod([{ name: 'Ada', onBoard: true }]);
      const badges$ = pod(() => crew$.get().map((member) => ({ label: `${member.name}!` })));
      expect(badges$[0].label.get()).toBe('Ada!');
    });

    it('keeps an item pod at its position when the list changes', () => {
      const names$ = pod(['Ada', 'Grace']);
      const upperNames$ = pod(() => names$.get().map((name) => name.toUpperCase()));
      const first$ = upperNames$[0];
      const seen: Array<string | undefined> = [];
      const [stop] = satellite(() => {
        seen.push(first$.get());
      });

      names$.remove((name) => name === 'Ada');
      expect(seen).toEqual(['ADA', 'GRACE']);
      expect(upperNames$[1].get()).toBeUndefined();
      expect(upperNames$.length.get()).toBe(1);
      stop();
    });
  });

  describe('values without fields', () => {
    it('reads undefined from a field of null, and the value once there is one', () => {
      const user$ = pod<{ name: string } | null>(null);
      const profile$ = pod(() => user$.get());
      const seen: Array<string | undefined> = [];
      const [stop] = satellite(() => {
        seen.push(profile$.name.get());
      });

      user$.set({ name: 'Ada' });
      expect(seen).toEqual([undefined, 'Ada']);
      stop();
    });

    it('reads undefined from a field of a number or of an atomic value', () => {
      const count$ = pod(() => 3) as unknown as ComputedPod<{ digits: number }>;
      expect(count$.digits.get()).toBeUndefined();

      const when$ = pod(() => new Date(0)) as unknown as ComputedPod<{ getTime: unknown }>;
      expect(when$.getTime.get()).toBeUndefined();
    });
  });

  describe('names', () => {
    it('reads a field named like something the engine keeps on a node', () => {
      const engineNames$ = pod(() => ({
        version: 'v2',
        key: 'k',
        children: ['c'],
        parent: 'p',
        handle: 'h',
        compute: 'f',
        subscribers: 3,
        currentValue: 'now',
        dependencies: 'deps',
      }));

      expect(engineNames$.version.get()).toBe('v2');
      expect(engineNames$.key.get()).toBe('k');
      expect(engineNames$.children[0].get()).toBe('c');
      expect(engineNames$.parent.get()).toBe('p');
      expect(engineNames$.handle.get()).toBe('h');
      expect(engineNames$.compute.get()).toBe('f');
      expect(engineNames$.subscribers.get()).toBe(3);
      expect(engineNames$.currentValue.get()).toBe('now');
      expect(engineNames$.dependencies.get()).toBe('deps');
    });

    it('reads a field named like something every object has', () => {
      const objectNames$ = pod(() => ({ constructor: 'made', toString: 'text' }));
      expect(objectNames$.constructor.get()).toBe('made');
      expect(objectNames$.toString.get()).toBe('text');
    });

    it('keeps the read methods for itself: a field called get is not a pod', () => {
      const reserved$ = pod(() => ({ get: 'a field' }));
      expect(typeof reserved$.get).toBe('function');
      expect(reserved$.get()).toEqual({ get: 'a field' });
    });

    it('answers a symbol with undefined', () => {
      const { summary$ } = createCartSummary();
      expect((summary$ as unknown as Record<symbol, unknown>)[Symbol.iterator]).toBeUndefined();
      expect((summary$.total as unknown as Record<symbol, unknown>)[Symbol.toPrimitive]).toBe(
        undefined,
      );
    });
  });

  describe('read-only guarantees', () => {
    it('gives a field no write methods', () => {
      const { summary$ } = createCartSummary();
      const total$ = summary$.total as unknown as Record<string, unknown>;

      for (const method of ['set', 'restore', 'reset', 'hydrate', 'readonly']) {
        expect(total$[method], method).toBeUndefined();
      }
      expect(typeof total$.push).not.toBe('function');
      expect(typeof total$.remove).not.toBe('function');
    });

    it('refuses an assignment to a field', () => {
      const { summary$ } = createCartSummary();
      expect(() => {
        (summary$ as unknown as { total: number }).total = 5;
      }).toThrow('Rocket State: this pod is read-only');
      expect(summary$.total.get()).toBe(20);
    });
  });

  describe('a compute function that throws', () => {
    it('throws from a read of a field, and runs again on the next read', () => {
      const isBroken$ = pod(true);
      const report$ = pod(() => {
        if (isBroken$.get()) {
          throw new Error('no report yet');
        }
        return { pages: 4 };
      });

      expect(() => report$.pages.get()).toThrow('no report yet');
      isBroken$.set(false);
      expect(report$.pages.get()).toBe(4);
    });
  });

  describe('types', () => {
    it('gives each field the type of a computed pod of that field', () => {
      const { summary$ } = createCartSummary();
      expectTypeOf(summary$.total).toEqualTypeOf<ComputedPod<number>>();
      expectTypeOf(summary$.totals.label.get()).toEqualTypeOf<string>();
    });

    it('gives the fields of a value that may be null a value that may be undefined', () => {
      const user$ = pod<{ name: string } | null>(null);
      const profile$ = pod(() => user$.get());
      expectTypeOf(profile$.name.get()).toEqualTypeOf<string | undefined>();
    });

    it('can be passed where a read-only pod is expected', () => {
      const { summary$ } = createCartSummary();
      expectTypeOf(summary$.total).toMatchTypeOf<ReadonlyPod<number>>();
      expectTypeOf(summary$).toMatchTypeOf<ReadonlyPod<{ total: number; note: string }>>();
    });

    it('has no write methods', () => {
      const { summary$ } = createCartSummary();
      expectTypeOf(summary$.total).not.toHaveProperty('set');
      expectTypeOf(summary$).not.toHaveProperty('set');
    });
  });
});
