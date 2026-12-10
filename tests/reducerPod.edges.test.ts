import { describe, it, expect, vi, afterEach } from 'vitest';
import { restorePods, satellite, type InstrumentationEvent } from '../src';
import { reducerPod } from '../src/reducer';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

type CounterAction = { type: 'increment' } | { type: 'set'; value: number };

interface CounterState {
  count: number;
  log: string[];
}

const initialState: CounterState = { count: 0, log: [] };

function counterReducer(state: CounterState, action: CounterAction): CounterState {
  if (action.type === 'increment') {
    return { count: state.count + 1, log: [...state.log, 'increment'] };
  }
  return { count: action.value, log: [...state.log, 'set'] };
}

describe('reducerPod(): the edges of dispatching', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    restorePods();
  });

  describe('a reducer that dispatches', () => {
    it('throws, and leaves the state as it was', () => {
      const counter$ = reducerPod((state: CounterState, action: CounterAction): CounterState => {
        if (action.type === 'set') {
          counter$.dispatch((type) => ({ type: type.increment }));
        }
        return counterReducer(state, action);
      }, initialState);

      expect(() => counter$.dispatch((type) => ({ type: type.set, value: 5 }))).toThrow(
        'Rocket State: a reducer may not dispatch',
      );

      expect(counter$.get()).toEqual(initialState);
    });

    it('can dispatch again afterwards', () => {
      let shouldDispatch = true;
      const counter$ = reducerPod((state: CounterState, action: CounterAction): CounterState => {
        if (shouldDispatch) {
          counter$.dispatch((type) => ({ type: type.increment }));
        }
        return counterReducer(state, action);
      }, initialState);
      expect(() => counter$.dispatch((type) => ({ type: type.increment }))).toThrow();

      shouldDispatch = false;
      counter$.dispatch((type) => ({ type: type.increment }));

      expect(counter$.count.get()).toBe(1);
    });

    it('can dispatch again after a reducer that threw', () => {
      let shouldThrow = true;
      const counter$ = reducerPod((state: CounterState, action: CounterAction): CounterState => {
        if (shouldThrow) {
          throw new Error('bad action');
        }
        return counterReducer(state, action);
      }, initialState);
      expect(() => counter$.dispatch((type) => ({ type: type.increment }))).toThrow('bad action');

      shouldThrow = false;
      counter$.dispatch((type) => ({ type: type.increment }));

      expect(counter$.count.get()).toBe(1);
    });
  });

  describe('middleware', () => {
    it('may dispatch: the state then holds both actions, in order', () => {
      const counter$ = reducerPod(counterReducer, initialState, {
        middleware: [
          (action) => {
            if (action.type === 'increment') {
              counter$.dispatch((type) => ({ type: type.set, value: 10 }));
            }
          },
        ],
      });

      counter$.dispatch((type) => ({ type: type.increment }));

      expect(counter$.get()).toEqual({ count: 10, log: ['increment', 'set'] });
    });

    it('is all called when one of them throws, and the first error is thrown', () => {
      const second = vi.fn();
      const counter$ = reducerPod(counterReducer, initialState, {
        middleware: [
          () => {
            throw new Error('logger failed');
          },
          second,
          () => {
            throw new Error('a later failure');
          },
        ],
      });

      expect(() => counter$.dispatch((type) => ({ type: type.increment }))).toThrow(
        'logger failed',
      );

      expect(second).toHaveBeenCalledTimes(1);
      expect(counter$.count.get()).toBe(1);
    });

    it('refuses a middleware of Redux shape, which would do nothing', () => {
      const reduxLogger = () => () => () => undefined;
      const counter$ = reducerPod(counterReducer, initialState, {
        middleware: [reduxLogger],
      });

      expect(() => counter$.dispatch((type) => ({ type: type.increment }))).toThrow(
        'Rocket State: middleware is called with (action, previousState, nextState)',
      );
    });
  });

  describe('in DevTools', () => {
    it('reports a dispatch even when a middleware throws', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const counter$ = reducerPod(counterReducer, initialState, {
        identify: 'Counter',
        middleware: [
          () => {
            throw new Error('logger failed');
          },
        ],
      });

      expect(() => counter$.dispatch((type) => ({ type: type.increment }))).toThrow();

      expect(events.filter((event) => event.source === 'reducerPod')).toHaveLength(1);
    });

    it('reports a dispatch before the one its middleware makes', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const counter$ = reducerPod(counterReducer, initialState, {
        identify: 'Counter',
        middleware: [
          (action) => {
            if (action.type === 'increment') {
              counter$.dispatch((type) => ({ type: type.set, value: 10 }));
            }
          },
        ],
      });

      counter$.dispatch((type) => ({ type: type.increment }));

      expect(
        events
          .filter((event) => event.source === 'reducerPod')
          .map((event) => (event.action as CounterAction).type),
      ).toEqual(['increment', 'set']);
    });

    it('names a labelled reducer pod as what woke a reaction', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const counter$ = reducerPod(counterReducer, initialState, { identify: 'Counter' });
      satellite(() => void counter$.count.get(), { identify: 'Badge' });

      counter$.dispatch((type) => ({ type: type.increment }));

      const runs = events.filter((event) => event.identify === 'Badge');
      expect(runs.map((event) => event.triggeredBy)).toEqual([[], ['Counter.count']]);
    });

    it('leaves a reducer pod with devtools: false unnamed', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const counter$ = reducerPod(counterReducer, initialState, {
        identify: 'Counter',
        devtools: false,
      });
      satellite(() => void counter$.count.get(), { identify: 'Badge' });

      counter$.dispatch((type) => ({ type: type.increment }));

      const runs = events.filter((event) => event.identify === 'Badge');
      expect(runs.map((event) => event.triggeredBy)).toEqual([[], ['(unlabelled pod)']]);
    });
  });
});
