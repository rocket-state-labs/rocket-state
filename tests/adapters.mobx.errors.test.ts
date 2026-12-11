import { describe, it, expect, afterEach, vi } from 'vitest';
import { _getGlobalState, autorun, observable, reaction, runInAction, when } from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable } from '../src/adapters/mobx';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/** What every test connected or started, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** How many listeners of the errors of reactions MobX holds. */
const reactionErrorListeners = () => _getGlobalState().globalReactionErrorHandlers.length;

/** A cart that is reported for a session, and MobX's printing of reaction errors silenced. */
function connectCart() {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const cart = observable({ items: 0 });
  stops.push(reportMobxObservable(cart, { identify: 'Cart' }));
  return cart;
}

/** The errors the requests carried, each with its kind and its action. */
function sentErrors(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests)
    .filter((event) => event.source === 'error')
    .map(({ identify, action, error }) => ({ identify, action, error }));
}

describe('reportMobxObservable and the errors of reactions, which MobX only prints', () => {
  it('reports an error a `reaction` throws, with the name of the reaction', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = connectCart();
    stops.push(
      reaction(
        () => cart.items,
        () => {
          throw new TypeError('The label cannot be written');
        },
        { name: 'updateLabel' },
      ),
    );
    runInAction(() => {
      cart.items = 1;
    });
    await untilSent();

    expect(sentErrors(requests)).toEqual([
      {
        identify: 'mobx reaction',
        action: { reaction: 'updateLabel' },
        error: 'TypeError: The label cannot be written',
      },
    ]);
  });

  it('names an `autorun` by the function it was given', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = connectCart();
    stops.push(
      autorun(function saveCart() {
        if (cart.items > 0) {
          throw new Error('Saving failed');
        }
      }),
    );
    runInAction(() => {
      cart.items = 1;
    });
    await untilSent();

    expect(sentErrors(requests)).toEqual([
      {
        identify: 'mobx reaction',
        action: { reaction: 'saveCart' },
        error: 'Error: Saving failed',
      },
    ]);
  });

  it('reports an error the predicate of a `when` throws', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = connectCart();
    stops.push(
      when(
        () => {
          if (cart.items > 0) {
            throw new Error('Cannot tell');
          }
          return false;
        },
        () => {},
      ),
    );
    runInAction(() => {
      cart.items = 1;
    });
    await untilSent();

    expect(sentErrors(requests)).toEqual([
      {
        identify: 'mobx reaction',
        action: { reaction: expect.stringMatching(/^When@\d+$/) },
        error: 'Error: Cannot tell',
      },
    ]);
  });

  it('reports nothing of a reaction that handles its errors with `onError`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = connectCart();
    const handled: unknown[] = [];
    stops.push(
      autorun(
        () => {
          if (cart.items > 0) {
            throw new Error('Handled by the app');
          }
        },
        { onError: (error) => handled.push(error) },
      ),
    );
    runInAction(() => {
      cart.items = 1;
    });
    await untilSent();

    expect(handled).toHaveLength(1);
    expect(sentErrors(requests)).toEqual([]);
  });

  it('names a derivation that is no reaction as it writes itself', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connectCart();
    const handlers = _getGlobalState().globalReactionErrorHandlers;
    handlers[handlers.length - 1](new Error('From elsewhere'), {
      toString: () => 'ComputedValue@3',
    } as never);
    await untilSent();

    expect(sentErrors(requests)).toEqual([
      {
        identify: 'mobx reaction',
        action: { reaction: 'ComputedValue@3' },
        error: 'Error: From elsewhere',
      },
    ]);
  });

  it('listens to no error of a reaction while no observable is watched for a session', () => {
    const listenersBefore = reactionErrorListeners();
    connectCart();

    expect(reactionErrorListeners()).toBe(listenersBefore);
  });

  it('listens once while observables are watched, and stops as the last report stops', () => {
    const listenersBefore = reactionErrorListeners();
    rocketStateMcp.enable();
    connectCart();
    const stopShelf = reportMobxObservable(observable({ books: 0 }), { identify: 'Shelf' });
    expect(reactionErrorListeners()).toBe(listenersBefore + 1);

    stops.splice(0).forEach((stop) => stop());
    expect(reactionErrorListeners()).toBe(listenersBefore + 1);
    stopShelf();
    expect(reactionErrorListeners()).toBe(listenersBefore);
  });

  it('sends nothing for an error after the session ended, before the watching stops', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = connectCart();
    stops.push(
      autorun(() => {
        if (cart.items === 2) {
          throw new Error('Too late to tell');
        }
      }),
    );
    await untilSent();
    rocketStateMcp.disable();
    runInAction(() => {
      cart.items = 2;
    });
    await untilSent();

    expect(sentErrors(requests)).toEqual([]);
  });
});
