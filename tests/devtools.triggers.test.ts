import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  launchPods,
  liftoff,
  pod,
  restorePods,
  satellite,
  type InstrumentationEvent,
} from '../src';
import { resolveInstrumentationEvent } from '../src/devtools/resolveEvent';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

function recordEvents(): InstrumentationEvent[] {
  const events: InstrumentationEvent[] = [];
  listenForDevToolsEvents((event) => events.push(event));
  return events;
}

function eventsFrom(events: InstrumentationEvent[], identify: string): InstrumentationEvent[] {
  return events.filter((event) => event.identify === identify);
}

describe('DevTools: what triggered a reaction', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    restorePods();
  });

  describe('naming the pod that changed', () => {
    it('names a root pod by its label', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });
      satellite(() => void count$.get(), { identify: 'Logger' });

      count$.set(1);

      expect(eventsFrom(events, 'Logger')[1].triggeredBy).toEqual(['Count']);
    });

    it('names a child pod by the label of its root and the path to it', () => {
      const events = recordEvents();
      const cart$ = pod({ items: ['rocket'], owner: { name: 'Ada' } }, { identify: 'Cart' });
      satellite(() => void cart$.items.get(), { identify: 'Items logger' });
      satellite(() => void cart$.owner.name.get(), { identify: 'Owner logger' });

      cart$.items.push('fuel');

      expect(eventsFrom(events, 'Items logger')[1].triggeredBy).toEqual(['Cart.items']);
      expect(eventsFrom(events, 'Owner logger')).toHaveLength(1);
    });

    it('names a list item by its index', () => {
      const events = recordEvents();
      const cart$ = pod({ items: [{ name: 'rocket' }] }, { identify: 'Cart' });
      satellite(() => void cart$.items[0].name.get(), { identify: 'First item' });

      cart$.items[0].name.set('shuttle');

      expect(eventsFrom(events, 'First item')[1].triggeredBy).toEqual(['Cart.items[0].name']);
    });

    it('names the length of a list by its name, not as a position', () => {
      const events = recordEvents();
      const cart$ = pod({ items: [{ name: 'rocket' }] }, { identify: 'Cart' });
      satellite(() => void cart$.items.length.get(), { identify: 'Item count' });

      cart$.items.push({ name: 'shuttle' });

      expect(eventsFrom(events, 'Item count')[1].triggeredBy).toEqual(['Cart.items.length']);
    });

    it('names a position in a computed list the same way', () => {
      const events = recordEvents();
      const cart$ = pod({ items: [{ name: 'rocket' }] }, { identify: 'Cart' });
      const names$ = pod(() => cart$.items.get().map((item) => item.name), { identify: 'Names' });
      satellite(() => void names$[0].get(), { identify: 'First name' });

      cart$.items[0].name.set('shuttle');

      expect(eventsFrom(events, 'First name')[1].triggeredBy).toEqual(['Names[0]']);
    });

    it('names a computed pod by its own label', () => {
      const events = recordEvents();
      const price$ = pod(10, { identify: 'Price' });
      const doubledPrice$ = pod(() => price$.get() * 2, { identify: 'Doubled price' });
      satellite(() => void doubledPrice$.get(), { identify: 'Price logger' });

      price$.set(20);

      expect(eventsFrom(events, 'Price logger')[1].triggeredBy).toEqual(['Doubled price']);
      expect(eventsFrom(events, 'Doubled price')[1].triggeredBy).toEqual(['Price']);
    });

    it("names a field of a computed pod by the pod's label and the path to the field", () => {
      const events = recordEvents();
      const cart$ = pod({ price: 10, quantity: 2 }, { identify: 'Cart' });
      const summary$ = pod(
        () => ({ totals: { amount: cart$.price.get() * cart$.quantity.get() } }),
        { identify: 'Summary' },
      );
      satellite(() => void summary$.totals.amount.get(), { identify: 'Total logger' });

      cart$.price.set(20);

      expect(eventsFrom(events, 'Total logger')[1].triggeredBy).toEqual(['Summary.totals.amount']);
    });

    it('writes a pod without a label as (unlabelled pod)', () => {
      const events = recordEvents();
      const hidden$ = pod({ depth: { value: 1 } });
      satellite(() => void hidden$.depth.value.get(), { identify: 'Depth logger' });

      hidden$.depth.value.set(2);

      expect(eventsFrom(events, 'Depth logger')[1].triggeredBy).toEqual(['(unlabelled pod)']);
    });

    it('lists (unlabelled pod) once however many unlabelled pods changed', () => {
      const events = recordEvents();
      const first$ = pod(1);
      const second$ = pod(2);
      satellite(() => void (first$.get() + second$.get()), { identify: 'Sum logger' });

      launchPods(() => {
        first$.set(10);
        second$.set(20);
      });

      expect(eventsFrom(events, 'Sum logger')[1].triggeredBy).toEqual(['(unlabelled pod)']);
    });
  });

  describe('which pods are listed', () => {
    it('lists nothing on a first run', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });

      satellite(() => void count$.get(), { identify: 'Logger' });

      expect(eventsFrom(events, 'Logger')).toEqual([
        { source: 'satellite', identify: 'Logger', triggeredBy: [] },
      ]);
    });

    it('lists every pod that changed inside one launch', () => {
      const events = recordEvents();
      const firstName$ = pod('Ada', { identify: 'First name' });
      const lastName$ = pod('Lovelace', { identify: 'Last name' });
      satellite(() => void `${firstName$.get()} ${lastName$.get()}`, { identify: 'Greeter' });

      launchPods(() => {
        firstName$.set('Grace');
        lastName$.set('Hopper');
      });

      expect(eventsFrom(events, 'Greeter')[1].triggeredBy).toEqual(['First name', 'Last name']);
    });

    it('leaves out a pod the reaction read that did not change', () => {
      const events = recordEvents();
      const firstName$ = pod('Ada', { identify: 'First name' });
      const lastName$ = pod('Lovelace', { identify: 'Last name' });
      satellite(() => void `${firstName$.get()} ${lastName$.get()}`, { identify: 'Greeter' });

      lastName$.set('Hopper');

      expect(eventsFrom(events, 'Greeter')[1].triggeredBy).toEqual(['Last name']);
    });

    it('lists both a pod and the child of it that the reaction read', () => {
      const events = recordEvents();
      const user$ = pod({ name: 'Ada' }, { identify: 'User' });
      satellite(
        () => {
          user$.get();
          user$.name.get();
        },
        { identify: 'User logger' },
      );

      user$.name.set('Grace');

      expect(eventsFrom(events, 'User logger')[1].triggeredBy).toEqual(['User', 'User.name']);
    });

    it('names the pod an onChange listener is attached to', () => {
      const events = recordEvents();
      const cart$ = pod({ items: ['rocket'] }, { identify: 'Cart' });
      cart$.items.onChange(() => {}, { identify: 'Items listener' });

      cart$.items.push('fuel');

      expect(eventsFrom(events, 'Items listener')).toEqual([
        {
          source: 'onChange',
          identify: 'Items listener',
          value: ['rocket', 'fuel'],
          triggeredBy: ['Cart.items'],
        },
      ]);
    });

    it('survives a computed pod that throws while it is brought up to date', () => {
      const events = recordEvents();
      const divisor$ = pod(1, { identify: 'Divisor' });
      const quotient$ = pod(() => {
        if (divisor$.get() === 0) {
          throw new Error('division by zero');
        }
        return 10 / divisor$.get();
      });
      const ready$ = pod(false, { identify: 'Ready' });
      satellite(
        () => {
          // `ready$` is read first, so it is the dependency that wakes the satellite
          if (!ready$.get()) {
            quotient$.get();
          }
        },
        { identify: 'Divider' },
      );

      launchPods(() => {
        divisor$.set(0);
        ready$.set(true);
      });

      expect(eventsFrom(events, 'Divider')[1].triggeredBy).toEqual(['Ready']);
    });
  });

  describe('liftoff()', () => {
    it('reports once, when it fires, with the value and what changed (callback form)', () => {
      const events = recordEvents();
      const fuel$ = pod(0, { identify: 'Fuel' });
      const onReady = vi.fn();
      liftoff(() => fuel$.get() >= 100, onReady, { identify: 'Tanks full' });
      expect(events.filter((event) => event.source === 'liftoff')).toEqual([]);

      fuel$.set(50);
      fuel$.set(100);
      fuel$.set(150);

      expect(onReady).toHaveBeenCalledTimes(1);
      expect(events.filter((event) => event.source === 'liftoff')).toEqual([
        { source: 'liftoff', identify: 'Tanks full', value: true, triggeredBy: ['Fuel'] },
      ]);
    });

    it('reports the promise form the same way', async () => {
      const events = recordEvents();
      const session$ = pod<{ token: string | null }>({ token: null }, { identify: 'Session' });
      const ready = liftoff(session$.token, { identify: 'Signed in' });

      session$.token.set('abc');

      await expect(ready).resolves.toBe('abc');
      expect(eventsFrom(events, 'Signed in')).toEqual([
        { source: 'liftoff', identify: 'Signed in', value: 'abc', triggeredBy: ['Session.token'] },
      ]);
    });

    it('lists nothing when the source is already truthy', () => {
      const events = recordEvents();
      const ready$ = pod(true, { identify: 'Ready' });

      liftoff(ready$, () => {}, { identify: 'Go' });

      expect(eventsFrom(events, 'Go')).toEqual([
        { source: 'liftoff', identify: 'Go', value: true, triggeredBy: [] },
      ]);
    });

    it('reports nothing without a label', () => {
      const events = recordEvents();
      const ready$ = pod(false);
      liftoff(ready$, () => {});
      liftoff(ready$, () => {}, {});

      ready$.set(true);

      expect(events).toEqual([]);
    });
  });

  describe('while the bridge is disabled', () => {
    it('does no work on behalf of DevTools', () => {
      const compute = vi.fn(() => 1);
      const price$ = pod(10, { identify: 'Price' });
      const constant$ = pod(compute, { identify: 'Constant' });
      satellite(
        () => {
          price$.get();
          constant$.get();
        },
        { identify: 'Logger' },
      );
      compute.mockClear();

      price$.set(20);

      // The satellite re-reads the computed pod, which is still up to date: no recompute
      expect(compute).not.toHaveBeenCalled();
    });
  });

  describe('resolveInstrumentationEvent()', () => {
    it('ignores a label holder that holds no label', () => {
      expect(resolveInstrumentationEvent('liftoff', {}, undefined, true, undefined)).toBe(
        undefined,
      );
    });

    it('prefers the hook named by the label over the primitive that emitted', () => {
      const event = resolveInstrumentationEvent(
        'pod',
        { source: 'usePod', identify: 'Draft' },
        undefined,
        'hello',
        undefined,
      );

      expect(event).toEqual({ source: 'usePod', identify: 'Draft', value: 'hello' });
    });
  });
});
