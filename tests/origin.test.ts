import { describe, it, expect, afterEach, expectTypeOf } from 'vitest';
import {
  launchPods,
  liftoff,
  origin,
  pod,
  restorePods,
  satellite,
  type InstrumentationEvent,
  type Origin,
} from '../src';
import { reducerPod } from '../src/reducer';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

function recordEvents(): InstrumentationEvent[] {
  const events: InstrumentationEvent[] = [];
  listenForDevToolsEvents((event) => events.push(event));
  return events;
}

/** `source/identify` and the origin of every report of a write, in order. */
function writesOf(events: InstrumentationEvent[]): Array<[string, string | undefined]> {
  return events
    .filter((event) => event.source === 'pod' || event.source === 'reducerPod')
    .map((event) => [`${event.source}/${event.identify}`, event.origin]);
}

describe('origin(): where a write came from', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    restorePods();
  });

  describe('as the last argument of a write', () => {
    it('is reported with .set()', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });

      count$.set(1, origin('PlusButton'));

      expect(writesOf(events)).toEqual([['pod/Count', 'PlusButton']]);
    });

    it('is reported with .set() on a child pod, under the labelled root', () => {
      const events = recordEvents();
      const cart$ = pod({ owner: { name: 'Ada' } }, { identify: 'Cart' });

      cart$.owner.name.set('Grace', origin('ProfileForm'));

      expect(writesOf(events)).toEqual([['pod/Cart', 'ProfileForm']]);
    });

    it('is reported with .push() and is not appended to the list', () => {
      const events = recordEvents();
      const cart$ = pod({ items: ['rocket'] }, { identify: 'Cart' });

      const length = cart$.items.push('fuel', 'helmet', origin('CheckoutButton'));

      expect(cart$.items.get()).toEqual(['rocket', 'fuel', 'helmet']);
      expect(length).toBe(3);
      expect(writesOf(events)).toEqual([['pod/Cart', 'CheckoutButton']]);
    });

    it('is reported with .remove()', () => {
      const events = recordEvents();
      const items$ = pod(['rocket', 'fuel'], { identify: 'Items' });

      items$.remove((item) => item === 'fuel', origin('RemoveButton'));

      expect(writesOf(events)).toEqual([['pod/Items', 'RemoveButton']]);
    });

    it('is reported with .restore(), .reset() and .hydrate()', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });
      count$.set(5);
      const savepoint = count$.snapshot();

      count$.hydrate(9, origin('ServerPayload'));
      count$.restore(savepoint, origin('UndoButton'));
      count$.reset(origin('ClearButton'));

      expect(writesOf(events).slice(1)).toEqual([
        ['pod/Count', 'ServerPayload'],
        ['pod/Count', 'UndoButton'],
        ['pod/Count', 'ClearButton'],
      ]);
    });

    it('is reported with .dispatch()', () => {
      const events = recordEvents();
      const counter$ = reducerPod(
        (count: number, action: { type: 'INCREMENT' }) => {
          return action.type === 'INCREMENT' ? count + 1 : count;
        },
        0,
        { identify: 'Counter' },
      );

      counter$.dispatch((type) => ({ type: type.INCREMENT }), origin('Toolbar'));

      expect(writesOf(events)).toEqual([['reducerPod/Counter', 'Toolbar']]);
    });

    it('is reported with restorePods(), with or without options', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });
      const theme$ = pod('dark', { identify: 'Theme' });
      count$.set(1);
      theme$.set('light');

      restorePods({ only: [count$] }, origin('ResetCount'));
      restorePods(origin('Logout'));

      expect(writesOf(events).slice(2)).toEqual([
        ['pod/Count', 'ResetCount'],
        ['pod/Theme', 'Logout'],
      ]);
    });

    it('leaves a write without one unmarked', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });

      count$.set(1);

      expect(writesOf(events)).toEqual([['pod/Count', undefined]]);
    });

    it('does not stay behind when the write it was given to changes nothing', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });
      const other$ = pod(0, { identify: 'Other' });

      count$.set(0, origin('NoChange'));
      other$.set(1);

      expect(writesOf(events)).toEqual([['pod/Other', undefined]]);
    });

    it('is ignored for a pod that has no label', () => {
      const events = recordEvents();
      const count$ = pod(0);

      count$.set(1, origin('PlusButton'));

      expect(events).toEqual([]);
      expect(count$.get()).toBe(1);
    });

    it('ignores a last argument that is not an origin', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });
      const setWithAnything = count$.set.bind(count$) as (value: number, extra: unknown) => void;

      setWithAnything(1, { name: 'Imitation' });

      expect(writesOf(events)).toEqual([['pod/Count', undefined]]);
    });
  });

  describe('launchPods(work, origin)', () => {
    it('marks every write made inside it', () => {
      const events = recordEvents();
      const cart$ = pod({ items: ['rocket'] }, { identify: 'Cart' });
      const total$ = pod(0, { identify: 'Total' });

      launchPods(() => {
        cart$.items.push('fuel');
        total$.set(2);
      }, origin('Checkout'));

      expect(writesOf(events)).toEqual([
        ['pod/Cart', 'Checkout'],
        ['pod/Total', 'Checkout'],
      ]);
    });

    it('lets a write inside keep an origin of its own', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });
      const total$ = pod(0, { identify: 'Total' });

      launchPods(() => {
        count$.set(1, origin('Inner'));
        total$.set(1);
      }, origin('Outer'));

      expect(writesOf(events)).toEqual([
        ['pod/Count', 'Inner'],
        ['pod/Total', 'Outer'],
      ]);
    });

    it('ends with the launch: a later write is unmarked', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });

      launchPods(() => count$.set(1), origin('Checkout'));
      count$.set(2);

      expect(writesOf(events)[1]).toEqual(['pod/Count', undefined]);
    });

    it('ends with the launch even when the work throws', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });

      expect(() =>
        launchPods(() => {
          throw new Error('work failed');
        }, origin('Checkout')),
      ).toThrow('work failed');
      count$.set(1);

      expect(writesOf(events)).toEqual([['pod/Count', undefined]]);
    });

    it('still returns what the work returns', () => {
      expect(launchPods(() => 42, origin('Checkout'))).toBe(42);
    });

    it('does not pass its origin to a reaction it wakes', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });
      const double$ = pod(0, { identify: 'Double' });
      satellite(() => double$.set(count$.get() * 2));

      launchPods(() => count$.set(2), origin('Checkout'));

      expect(writesOf(events)).toEqual([
        ['pod/Count', 'Checkout'],
        ['pod/Double', undefined],
      ]);
    });
  });

  describe('automatic origin: the labelled reaction that made the write', () => {
    it('names the satellite a write was made in', () => {
      const events = recordEvents();
      const count$ = pod(1, { identify: 'Count' });
      const double$ = pod(0, { identify: 'Double' });
      satellite(() => double$.set(count$.get() * 2), { identify: 'Recalculate double' });

      count$.set(2);

      expect(writesOf(events)).toEqual([
        ['pod/Double', 'satellite/Recalculate double'],
        ['pod/Count', undefined],
        ['pod/Double', 'satellite/Recalculate double'],
      ]);
    });

    it('prefers an origin passed inside the satellite', () => {
      const events = recordEvents();
      const count$ = pod(1, { identify: 'Count' });
      const double$ = pod(0, { identify: 'Double' });
      satellite(() => double$.set(count$.get() * 2, origin('Explicit')), {
        identify: 'Recalculate double',
      });

      expect(writesOf(events)).toEqual([['pod/Double', 'Explicit']]);
    });

    it('names nothing for a satellite without a label', () => {
      const events = recordEvents();
      const count$ = pod(1, { identify: 'Count' });
      const double$ = pod(0, { identify: 'Double' });
      satellite(() => double$.set(count$.get() * 2));

      expect(writesOf(events)).toEqual([['pod/Double', undefined]]);
    });

    it('names the onChange listener a write was made in', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });
      const history$ = pod<number[]>([], { identify: 'History' });
      count$.onChange((count) => history$.push(count), { identify: 'Record history' });

      count$.set(1);

      expect(writesOf(events)).toEqual([
        ['pod/Count', undefined],
        ['pod/History', 'onChange/Record history'],
      ]);
    });

    it('names the liftoff callback a write was made in', () => {
      const events = recordEvents();
      const isReady$ = pod(false, { identify: 'Ready' });
      const status$ = pod('waiting', { identify: 'Status' });
      liftoff(isReady$, () => status$.set('launched'), { identify: 'Launch when ready' });

      isReady$.set(true);

      expect(writesOf(events)).toEqual([
        ['pod/Ready', undefined],
        ['pod/Status', 'liftoff/Launch when ready'],
      ]);
    });

    it('names the satellite a dispatch was made in', () => {
      const events = recordEvents();
      const trigger$ = pod(0, { identify: 'Trigger' });
      const counter$ = reducerPod(
        (count: number, action: { type: 'INCREMENT' }) => {
          return action.type === 'INCREMENT' ? count + 1 : count;
        },
        0,
        { identify: 'Counter' },
      );
      satellite(
        () => {
          trigger$.get();
          counter$.dispatch((type) => ({ type: type.INCREMENT }));
        },
        { identify: 'Count triggers' },
      );

      expect(writesOf(events)).toEqual([['reducerPod/Counter', 'satellite/Count triggers']]);
    });

    it('is not shown on reports that are not writes', () => {
      const events = recordEvents();
      const count$ = pod(0, { identify: 'Count' });
      launchPods(() => {
        satellite(() => void count$.get(), { identify: 'Logger' });
      }, origin('Setup'));

      expect(events.find((event) => event.identify === 'Logger')?.origin).toBeUndefined();
    });
  });

  describe('types', () => {
    it('is not satisfied by an object that merely has a name', () => {
      expectTypeOf<{ name: string }>().not.toMatchTypeOf<Origin>();
    });

    it('is accepted after the items of .push()', () => {
      const tags$ = pod<string[]>([]);

      expectTypeOf(tags$.push).toBeCallableWith('a', 'b', origin('Tags'));
      expectTypeOf(tags$.push).toBeCallableWith(origin('Tags'));
    });
  });
});
