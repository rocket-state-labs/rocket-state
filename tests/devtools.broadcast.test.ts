import { describe, it, expect, vi, afterEach } from 'vitest';
import { launchPods, liftoff, origin, pod, restorePods, satellite } from '../src';
import { asyncPod } from '../src/async';
import { broadcast, rocketStateReduxDevTools } from '../src/devtools';
import { reducerPod } from '../src/reducer';

interface SentAction {
  type: string;
  payload?: unknown;
}

/** A stand-in for `window.__REDUX_DEVTOOLS_EXTENSION__` that records what it is sent. */
function installExtension(send: (action: SentAction, state: unknown) => void = () => {}) {
  const sent: Array<{ action: SentAction; state: unknown }> = [];
  vi.stubGlobal('__REDUX_DEVTOOLS_EXTENSION__', {
    connect: () => ({
      init: () => {},
      send: (action: SentAction, state: unknown) => {
        sent.push({ action, state });
        send(action, state);
      },
    }),
  });
  return sent;
}

/** The actions sent so far, without the state each was sent with. */
function actionsOf(sent: Array<{ action: SentAction }>): SentAction[] {
  return sent.map((entry) => entry.action);
}

/** What the extension does with what it is sent: it turns it into text. */
function serializeLikeTheExtension(action: SentAction): void {
  JSON.stringify(action);
}

describe('broadcast()', () => {
  afterEach(() => {
    rocketStateReduxDevTools.disable();
    vi.unstubAllGlobals();
    restorePods();
  });

  describe('what Redux DevTools is sent', () => {
    it('sends one action named broadcast/<name>, without a payload when none is given', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      broadcast('checkout started');

      expect(actionsOf(sent)).toEqual([{ type: 'broadcast/checkout started' }]);
    });

    it('sends the payload it is given as the action payload', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      broadcast('checkout started', { cartId: 'c1' });

      expect(actionsOf(sent)).toEqual([
        { type: 'broadcast/checkout started', payload: { cartId: 'c1' } },
      ]);
    });

    it('sends the very object it was given, not a copy', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      const payload = { cartId: 'c1' };

      broadcast('checkout started', payload);

      expect(sent[0].action.payload).toBe(payload);
    });

    it('shows the origin it is given after the name, as a write does', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      broadcast('checkout started', { cartId: 'c1' }, origin('CheckoutButton'));

      expect(actionsOf(sent)).toEqual([
        {
          type: 'broadcast/checkout started [origin] CheckoutButton',
          payload: { cartId: 'c1' },
        },
      ]);
    });

    it('takes an origin given in place of the payload for the origin, and sends no payload', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      broadcast('saved', origin('Editor'));

      expect(actionsOf(sent)).toEqual([{ type: 'broadcast/saved [origin] Editor' }]);
    });

    it('sends an origin given as the payload as the payload, when an origin follows it', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      broadcast('handed over', origin('Editor'), origin('Toolbar'));

      expect(actionsOf(sent)).toEqual([
        { type: 'broadcast/handed over [origin] Toolbar', payload: origin('Editor') },
      ]);
    });

    it('sends the state tree as it is: a broadcast changes no state', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      const cart$ = pod({ items: 1 }, { identify: 'Cart' });
      cart$.items.set(2);
      const stateBefore = sent[0].state;

      broadcast('checkout started');

      expect(sent[1].state).toBe(stateBefore);
      expect(sent[1].state).toEqual({ Cart: { items: 2 } });
    });

    it('sends null as a payload', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      broadcast('cleared', null);

      expect(actionsOf(sent)).toEqual([{ type: 'broadcast/cleared', payload: null }]);
    });

    it('sends no payload when undefined is given, as when nothing is', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      broadcast('cleared', undefined);
      broadcast('cleared', undefined, origin('Toolbar'));

      expect(actionsOf(sent)).toEqual([
        { type: 'broadcast/cleared' },
        { type: 'broadcast/cleared [origin] Toolbar' },
      ]);
    });

    it('sends a Map, a function and a value that contains itself as they are', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      const stock = new Map([['fuel', 3]]);
      const onDone = () => {};
      const loop: { self?: unknown } = {};
      loop.self = loop;

      broadcast('stock', stock);
      broadcast('callback', onDone);
      broadcast('loop', loop);

      expect(sent.map((entry) => entry.action.payload)).toEqual([stock, onDone, loop]);
    });
  });

  describe('where it comes from, when no origin is given', () => {
    it('has no origin when nothing is running', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      broadcast('clicked');

      expect(actionsOf(sent)).toEqual([{ type: 'broadcast/clicked' }]);
    });

    it('is named after the launchPods() origin it is called in', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      launchPods(() => broadcast('opened'), origin('OpenButton'));

      expect(actionsOf(sent)).toEqual([{ type: 'broadcast/opened [origin] OpenButton' }]);
    });

    it('is named after the origin given to it rather than the launch it is called in', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      launchPods(() => broadcast('opened', undefined, origin('Shortcut')), origin('OpenButton'));

      expect(actionsOf(sent)).toEqual([{ type: 'broadcast/opened [origin] Shortcut' }]);
    });

    it('is named after the labelled satellite whose effect calls it', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      const cart$ = pod({ items: 0 });

      const [stop] = satellite(() => broadcast('cart read', { items: cart$.items.get() }), {
        identify: 'Cart watcher',
      });
      cart$.items.set(4);
      stop();

      expect(actionsOf(sent).filter((action) => action.type.startsWith('broadcast'))).toEqual([
        { type: 'broadcast/cart read [origin] satellite/Cart watcher', payload: { items: 0 } },
        { type: 'broadcast/cart read [origin] satellite/Cart watcher', payload: { items: 4 } },
      ]);
    });

    it('has no origin in a satellite without a label', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();

      const [stop] = satellite(() => broadcast('ran'));
      stop();

      expect(actionsOf(sent)).toEqual([{ type: 'broadcast/ran' }]);
    });

    it('is named after the launch an unlabelled satellite makes its first run in', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      let stop = () => {};

      launchPods(() => {
        [stop] = satellite(() => broadcast('ran'));
      }, origin('OpenButton'));
      stop();

      expect(actionsOf(sent)).toEqual([{ type: 'broadcast/ran [origin] OpenButton' }]);
    });

    it('is named after the labelled onChange listener it is called in', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      const count$ = pod(0);
      const [unsubscribe] = count$.onChange((count) => broadcast('counted', count), {
        identify: 'Count listener',
      });

      count$.set(1);
      unsubscribe();

      expect(actionsOf(sent).filter((action) => action.type.startsWith('broadcast'))).toEqual([
        { type: 'broadcast/counted [origin] onChange/Count listener', payload: 1 },
      ]);
    });

    it('is named after the labelled liftoff whose callback calls it', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      const fuel$ = pod(0);
      liftoff(
        () => fuel$.get() >= 100,
        () => broadcast('tanks full'),
        { identify: 'Tanks full' },
      );

      fuel$.set(100);

      expect(actionsOf(sent).filter((action) => action.type.startsWith('broadcast'))).toEqual([
        { type: 'broadcast/tanks full [origin] liftoff/Tanks full' },
      ]);
    });

    it('is named after the dispatch whose middleware calls it', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      const counter$ = reducerPod(
        (count: number, action: { type: 'ADD' }) => (action.type === 'ADD' ? count + 1 : count),
        0,
        { middleware: [(action) => broadcast('dispatched', action)] },
      );

      counter$.dispatch((type) => ({ type: type.ADD }), origin('AddButton'));
      counter$.dispatch((type) => ({ type: type.ADD }));

      expect(actionsOf(sent)).toEqual([
        { type: 'broadcast/dispatched [origin] AddButton', payload: { type: 'ADD' } },
        { type: 'broadcast/dispatched', payload: { type: 'ADD' } },
      ]);
    });

    it('is named in an async fetcher as a write made there is: after the launch fetch() is called in', async () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      const note$ = pod('', { identify: 'Note' });
      const user$ = asyncPod(async (userId: string) => {
        broadcast('fetching user', { userId });
        note$.set(userId);
        return { userId };
      });

      // (The origin given to fetch() names the async pod's own reports, and no write of the fetcher)
      await user$.fetch('u1', origin('ProfileLink'));
      launchPods(() => void user$.fetch('u2'), origin('OpenProfile'));
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(actionsOf(sent).map((action) => action.type)).toEqual([
        'broadcast/fetching user',
        'pod/Note',
        'broadcast/fetching user [origin] OpenProfile',
        'pod/Note [origin] OpenProfile',
      ]);
    });
  });

  describe('while the bridge is off', () => {
    it('sends nothing, and keeps nothing for later, before enable()', () => {
      const sent = installExtension();

      broadcast('too early', { at: 1 });
      rocketStateReduxDevTools.enable();

      expect(sent).toEqual([]);
    });

    it('sends nothing after disable()', () => {
      const sent = installExtension();
      rocketStateReduxDevTools.enable();
      broadcast('on');

      rocketStateReduxDevTools.disable();
      broadcast('off');

      expect(actionsOf(sent)).toEqual([{ type: 'broadcast/on' }]);
    });

    it('reads nothing of its payload', () => {
      const payload = {
        get cartId(): string {
          throw new Error('read while the bridge was off');
        },
      };

      expect(() => broadcast('checkout started', payload)).not.toThrow();
    });
  });

  describe('never failing the code that calls it', () => {
    it('does not throw when the extension throws while it is sent', () => {
      installExtension(() => {
        throw new Error('extension failed');
      });
      rocketStateReduxDevTools.enable();

      expect(() => broadcast('checkout started', { cartId: 'c1' })).not.toThrow();
    });

    it('does not throw when the extension cannot serialise a payload whose getter throws', () => {
      const sent = installExtension(serializeLikeTheExtension);
      rocketStateReduxDevTools.enable();
      const payload = {
        get cartId(): string {
          throw new Error('cannot be read');
        },
      };

      expect(() => broadcast('checkout started', payload)).not.toThrow();
      expect(sent).toHaveLength(1);
    });

    it('does not throw when the extension cannot serialise a payload that contains itself', () => {
      installExtension(serializeLikeTheExtension);
      rocketStateReduxDevTools.enable();
      const loop: { self?: unknown } = {};
      loop.self = loop;

      expect(() => broadcast('loop', loop)).not.toThrow();
    });

    for (const [description, name] of [
      ['a number', 42],
      ['null', null],
      ['undefined', undefined],
      ['an object', { identify: 'Looks like a label' }],
      ['an object that cannot be turned into text', Object.create(null)],
      ['a symbol', Symbol('saved')],
      ['a bigint', 10n],
    ] as const) {
      it(`reports nothing, and throws nothing, for a name that is ${description}`, () => {
        const sent = installExtension();
        rocketStateReduxDevTools.enable();

        expect(() => broadcast(name as unknown as string, { cartId: 'c1' })).not.toThrow();
        expect(sent).toEqual([]);
      });
    }
  });

  describe('never seen by the code that calls it', () => {
    it('adds no dependency to the satellite it is called in', () => {
      installExtension();
      rocketStateReduxDevTools.enable();
      const shown$ = pod('a');
      const seenByPayload$ = pod(0);
      const payload = {
        toJSON() {
          return seenByPayload$.get();
        },
      };
      const runs = vi.fn();
      // (The extension serialises what it is sent: a `toJSON()` that reads a pod runs then)
      vi.stubGlobal('__REDUX_DEVTOOLS_EXTENSION__', {
        connect: () => ({ init: () => {}, send: serializeLikeTheExtension }),
      });
      rocketStateReduxDevTools.disable();
      rocketStateReduxDevTools.enable();
      const [stop] = satellite(() => {
        runs(shown$.get());
        broadcast('shown', payload);
      });

      seenByPayload$.set(1);
      shown$.set('b');
      stop();

      expect(runs.mock.calls).toEqual([['a'], ['b']]);
    });

    it('adds no dependency to the computed pod it is called in', () => {
      vi.stubGlobal('__REDUX_DEVTOOLS_EXTENSION__', {
        connect: () => ({ init: () => {}, send: serializeLikeTheExtension }),
      });
      rocketStateReduxDevTools.enable();
      const price$ = pod(2);
      const seenByPayload$ = pod(0);
      const computeRuns = vi.fn();
      const total$ = pod(() => {
        computeRuns();
        broadcast('total worked out', {
          toJSON: () => seenByPayload$.get(),
        });
        return price$.get() * 10;
      });
      const [stop] = satellite(() => void total$.get());

      seenByPayload$.set(1);
      stop();

      expect(computeRuns).toHaveBeenCalledTimes(1);
    });

    it('writes nothing and wakes nobody', () => {
      installExtension();
      rocketStateReduxDevTools.enable();
      const count$ = pod(0, { identify: 'Count' });
      const runs = vi.fn();
      const [stop] = satellite(() => runs(count$.get()));

      broadcast('nothing changed', count$.peek());
      stop();

      expect(runs).toHaveBeenCalledTimes(1);
    });
  });
});
