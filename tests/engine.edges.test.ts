import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  launchPods,
  liftoff,
  origin,
  pod,
  restorePods,
  satellite,
  type InstrumentationEvent,
} from '../src';
import { getPodNode } from '../src/handle';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

describe('the edges of the engine', () => {
  afterEach(() => {
    restorePods();
    setInstrumentationListener(undefined);
  });

  describe('a satellite and its cleanup', () => {
    it('runs the cleanup of a run that an effect caused by writing a pod it read', () => {
      const channel$ = pod('');
      const openChannels = new Set<string>();
      const [stop] = satellite(() => {
        const channel = channel$.get();
        if (channel === '') {
          channel$.set('inbox');
          return undefined;
        }
        openChannels.add(channel);
        return () => openChannels.delete(channel);
      });
      expect([...openChannels]).toEqual(['inbox']);

      channel$.set('archive');
      expect([...openChannels]).toEqual(['archive']);

      stop();
      expect([...openChannels]).toEqual([]);
    });

    it('wakes the readers of a pod its first run wrote when that run has returned', () => {
      const count$ = pod(0);
      const order: string[] = [];
      satellite(() => {
        order.push(`reader sees ${count$.get()}`);
      });

      satellite(() => {
        count$.set(1);
        order.push('first run goes on');
      });

      expect(order).toEqual(['reader sees 0', 'first run goes on', 'reader sees 1']);
    });

    it('does not run again when its cleanup stopped it', () => {
      const channel$ = pod('inbox');
      const openChannels = new Set<string>();
      let mayStayOpen = true;
      const [stop] = satellite(() => {
        const channel = channel$.get();
        openChannels.add(channel);
        return () => {
          openChannels.delete(channel);
          if (!mayStayOpen) {
            stop();
          }
        };
      });
      mayStayOpen = false;

      channel$.set('archive');

      expect([...openChannels]).toEqual([]);
    });

    it('is released when a reaction to what its first run wrote throws', () => {
      const count$ = pod(0);
      const trigger$ = pod(0);
      satellite(() => {
        if (count$.get() === 1) {
          throw new Error('reader failed');
        }
      });
      const runs = vi.fn();

      expect(() =>
        satellite(() => {
          runs();
          trigger$.get();
          count$.set(1);
        }),
      ).toThrow('reader failed');

      // Nobody was handed the function that stops it, so it is not left running
      trigger$.set(1);
      expect(runs).toHaveBeenCalledTimes(1);
    });
  });

  describe('who a write is attributed to', () => {
    function collectStateEvents(): InstrumentationEvent[] {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => {
        if (event.source === 'pod') {
          events.push(event);
        }
      });
      return events;
    }

    it('is the launch the developer named, for a satellite that makes its first run inside it', () => {
      const events = collectStateEvents();
      const draft$ = pod('', { identify: 'Draft' });

      const [stop] = launchPods(
        () => satellite(() => draft$.set('Empty draft')),
        origin('Open workspace'),
      );
      stop();

      expect(events.map((event) => event.origin)).toEqual(['Open workspace']);
    });

    it('is the satellite itself when it has a label, also for its first run inside a named launch', () => {
      const events = collectStateEvents();
      const total$ = pod(0, { identify: 'Quote' });

      const [stop] = launchPods(
        () => satellite(() => total$.set(1), { identify: 'Estimate delivery' }),
        origin('Open quote'),
      );
      stop();

      expect(events.map((event) => event.origin)).toEqual(['satellite/Estimate delivery']);
    });

    it('is the labelled satellite itself when it runs again later', () => {
      const events = collectStateEvents();
      const source$ = pod(0);
      const copy$ = pod(0, { identify: 'Copy' });
      launchPods(
        () => satellite(() => copy$.set(source$.get()), { identify: 'Mirror' }),
        origin('Open workspace'),
      );
      events.length = 0;

      source$.set(1);

      expect(events.map((event) => event.origin)).toEqual(['satellite/Mirror']);
    });
  });

  describe('a satellite that stops itself inside its effect', () => {
    it('has the cleanup it returns from that run called, at once', () => {
      const report$ = pod({ status: 'open' });
      const listening: string[] = [];
      let stop: () => void = () => {};
      [stop] = satellite(() => {
        const status = report$.status.get();
        listening.push(status);
        if (status === 'closed') {
          stop();
        }
        return () => {
          listening.splice(listening.indexOf(status), 1);
        };
      });

      report$.status.set('closed');

      expect(listening).toEqual([]);
    });

    it('holds on to no pod it read after it stopped, and can be started again', () => {
      const first$ = pod(1);
      const second$ = pod(2);
      const seen: number[] = [];
      let stop: () => void = () => {};
      let isStopping = true;
      const [stopSatellite, start] = satellite(() => {
        seen.push(first$.get());
        if (isStopping) {
          stop();
          second$.get();
        }
      });
      stop = stopSatellite;
      // (The first run stopped nothing: `stop` was not known to it yet)
      first$.set(10);
      second$.set(20);
      expect(seen).toEqual([1, 10]);

      isStopping = false;
      start();
      first$.set(11);

      expect(seen).toEqual([1, 10, 10, 11]);
    });
  });

  describe('a pod below the root', () => {
    it('does not hold on to the value it had when it was first asked for', () => {
      const workspace$ = pod<{ document: { pages: number } | null }>({ document: null });
      workspace$.document.set({ pages: 400 });
      const documentNode = getPodNode(workspace$.document);

      workspace$.document.set(null);

      expect(documentNode.initialValue).toBeUndefined();
      expect(documentNode.currentValue).toBeNull();
    });

    it('is still reset to what its root was created with', () => {
      const workspace$ = pod({ document: { pages: 1 } });
      workspace$.document.pages.set(400);

      workspace$.document.pages.reset();

      expect(workspace$.document.pages.get()).toBe(1);
    });
  });

  describe('a launch that wakes many reactions', () => {
    it('lets a chain of listeners, each of which writes the next pod, run to its end', () => {
      const stageCount = 150;
      const stages = Array.from({ length: stageCount + 1 }, () => pod(0));
      const runs = new Array<number>(stageCount).fill(0);
      stages.slice(0, stageCount).forEach((stage$, index) => {
        stage$.onChange((revision) => {
          runs[index] += 1;
          stages[index + 1].set(revision);
        });
      });

      stages[0].set(1);

      expect(stages[stageCount].get()).toBe(1);
      expect(Math.max(...runs)).toBe(1);
    });

    it('stops only the satellite that loops: what another reaction of that launch wrote still reaches its listener', () => {
      const loop$ = pod(0);
      const settings$ = pod('draft');
      const saved: string[] = [];
      settings$.onChange((value) => saved.push(value));
      const [stop] = satellite(() => {
        const value = loop$.get();
        if (value === 0) {
          return;
        }
        loop$.set(value + 1);
        if (value === 50) {
          settings$.set('manual edit');
        }
      });

      expect(() => loop$.set(1)).toThrow('Rocket State: a satellite keeps updating a pod it reads');
      stop();

      expect(settings$.get()).toBe('manual edit');
      expect(saved).toEqual(['manual edit']);
    });

    it('still stops a satellite that keeps updating a pod it reads', () => {
      const count$ = pod(0);

      expect(() =>
        satellite(() => {
          count$.set(count$.get() + 1);
        }),
      ).toThrow('Rocket State: a satellite keeps updating a pod it reads');
    });

    it('tells the readers of a chain of several thousand computed pods without running out of stack', () => {
      const depth = 6000;
      const input$ = pod(0);
      let output$: { get(): number } = input$;
      for (let index = 0; index < depth; index += 1) {
        const previous$ = output$;
        const next$ = pod(() => previous$.get() + 1);
        satellite(() => {
          next$.get();
        });
        output$ = next$;
      }

      expect(() => input$.set(1)).not.toThrow();
      expect(() => input$.set(2)).not.toThrow();

      expect(output$.get()).toBe(depth + 2);
    });
  });

  describe('a computed pod whose comparator throws', () => {
    it('throws at every read until the comparator can answer, and never serves the value from before', () => {
      const price$ = pod(5);
      let areRulesLoaded = false;
      const discounted$ = pod(() => price$.get() * 0.8, {
        shouldUpdate(nextValue, previousValue) {
          if (!areRulesLoaded) {
            throw new Error('discount rules unavailable');
          }
          return nextValue !== previousValue;
        },
      });
      expect(discounted$.peek()).toBe(4);
      price$.set(10);

      expect(() => discounted$.get()).toThrow('discount rules unavailable');
      expect(() => discounted$.peek()).toThrow('discount rules unavailable');

      areRulesLoaded = true;
      expect(discounted$.get()).toBe(8);
    });
  });

  describe('onChange', () => {
    it('is called once for a launch that changed a pod and put it back: the pod was written', () => {
      const theme$ = pod('light');
      const listener = vi.fn();
      theme$.onChange(listener);

      launchPods(() => {
        theme$.set('dark');
        theme$.set('light');
      });

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith('light', 'light');
    });

    it('is called for a write the comparator accepted, also of the value the pod holds', () => {
      const refresh$ = pod('sample', { shouldUpdate: () => true });
      const listener = vi.fn();
      refresh$.onChange(listener);

      refresh$.set('sample');

      expect(listener).toHaveBeenCalledWith('sample', 'sample');
    });

    it('hears nothing of a stopped listener, and hears the next change after it starts again', () => {
      const store$ = pod<{ records: string[] } | null>(null);
      const listener = vi.fn();
      const [stop, start] = store$.onChange(listener);
      const first = { records: ['a'] };
      store$.set(first);

      stop();
      store$.set({ records: [] });
      start();
      const last = { records: ['b'] };
      store$.set(last);

      expect(listener).toHaveBeenCalledTimes(2);
      expect(listener).toHaveBeenLastCalledWith(last, { records: [] });
    });
  });

  describe('liftoff', () => {
    it('still says which pod it waited for after land() was called on one that still waits', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const session$ = pod(false, { identify: 'Session' });
      const [cancel, land] = liftoff(session$, () => {}, { identify: 'Load account' });

      land();
      session$.set(true);
      cancel();

      const report = events.find((event) => event.source === 'liftoff');
      expect(report?.triggeredBy).toEqual(['Session']);
    });
  });

  describe('values that are not ordinary objects of this realm', () => {
    it('reads and writes the fields of a plain object made in another realm', () => {
      const account = runInNewContext('({ displayName: "Ada", timeZone: "UTC" })') as {
        displayName: string;
        timeZone: string;
      };
      const state$ = pod(account);

      expect(state$.displayName.get()).toBe('Ada');
      state$.displayName.set('Grace');

      expect(state$.get().displayName).toBe('Grace');
      expect(account.displayName).toBe('Ada');
    });

    it('still treats a class instance and a Map of another realm as one value', () => {
      const foreign = runInNewContext('({ votes: new Map([["draft", 1]]) })') as {
        votes: Map<string, number>;
      };
      const state$ = pod(foreign);

      expect(() =>
        (state$.votes as unknown as { draft: { set(v: number): void } }).draft.set(2),
      ).toThrow('Rocket State: atomic values have no child pods');
    });

    it('keeps a dictionary without a prototype without one when a word in it is written', () => {
      const words = Object.assign(Object.create(null) as Record<string, number>, { rocket: 1 });
      const words$ = pod(words);

      words$.rocket.set(2);

      expect(words$.get().rocket).toBe(2);
      expect(Object.getPrototypeOf(words$.get())).toBeNull();
      expect(words$.get()['toString']).toBeUndefined();
    });
  });

  describe('snapshot()', () => {
    it('keeps an object that is in the value several times one object in the copy', () => {
      const item = { sku: 'RK-100' };
      const inventory$ = pod({
        selected: item,
        available: new Map([[item, 8]]),
        favorites: new Set([item]),
      });
      const savepoint = inventory$.snapshot();

      inventory$.selected.set({ sku: 'RK-200' });
      inventory$.restore(savepoint);

      const restored = inventory$.get();
      expect(restored.selected).not.toBe(item);
      expect(restored.available.get(restored.selected)).toBe(8);
      expect(restored.favorites.has(restored.selected)).toBe(true);
    });

    it('keeps a Date that is in the value twice one Date in the copy', () => {
      const day = new Date('2026-12-01T00:00:00.000Z');
      const schedule$ = pod({ day, events: new Map([[day, ['Planning']]]) });

      const copy = schedule$.snapshot();

      expect(copy.day).not.toBe(day);
      expect(copy.events.get(copy.day)).toEqual(['Planning']);
    });

    for (const name of ['Warehouse record', 'Object', 'Array', 'Set']) {
      it(`copies a Map that calls itself ${name} (Symbol.toStringTag)`, () => {
        const inventory = new Map([['bolts', 12]]);
        Object.defineProperty(inventory, Symbol.toStringTag, { value: name });
        const workspace$ = pod({ inventory });

        const copy = workspace$.snapshot();

        expect(copy.inventory).not.toBe(inventory);
        expect(copy.inventory).toBeInstanceOf(Map);
        expect(copy.inventory.get('bolts')).toBe(12);
      });
    }

    it('copies a Map, a Set and a Date that name themselves (Symbol.toStringTag)', () => {
      const inventory = new Map([['bolts', 12]]);
      const reserved = new Set(['nuts']);
      const updated = new Date(5);
      for (const value of [inventory, reserved, updated]) {
        Object.defineProperty(value, Symbol.toStringTag, { value: 'Warehouse record' });
      }
      const workspace$ = pod({ inventory, reserved, updated });

      const copy = workspace$.snapshot();

      expect(copy.inventory).not.toBe(inventory);
      expect(copy.inventory.get('bolts')).toBe(12);
      expect(copy.reserved).not.toBe(reserved);
      expect(copy.reserved.has('nuts')).toBe(true);
      expect(copy.updated).not.toBe(updated);
      expect(copy.updated.getTime()).toBe(5);
    });

    it('copies a plain object that calls itself a Map as the object it is', () => {
      const impostor = { [Symbol.toStringTag]: 'Map', label: 'not a map' };
      const state$ = pod({ impostor });

      const copy = state$.snapshot();

      expect(copy.impostor).not.toBe(impostor);
      expect(copy.impostor.label).toBe('not a map');
    });

    it('hands a class instance that calls itself a Date on as it is', () => {
      class Period {
        readonly [Symbol.toStringTag] = 'Date';
        constructor(readonly days: number) {}
      }
      const period = new Period(7);
      const state$ = pod({ period });

      expect(state$.snapshot().period).toBe(period);
    });

    it('makes its own Date, Map and Set of the ones that come from another realm', () => {
      const source = runInNewContext(
        '({ date: new Date(0), values: new Map([["a", { count: 1 }]]), pins: new Set([{ id: "a" }]) })',
      ) as { date: Date; values: Map<string, { count: number }>; pins: Set<{ id: string }> };
      const editor$ = pod(source);

      const copy = editor$.snapshot();

      expect(copy.date).not.toBe(source.date);
      expect(copy.date.getTime()).toBe(0);
      expect(copy.values).not.toBe(source.values);
      expect(copy.values.get('a')).toEqual({ count: 1 });
      expect(copy.values.get('a')).not.toBe(source.values.get('a'));
      expect(copy.pins).not.toBe(source.pins);
      expect(copy.pins.size).toBe(1);
    });

    it('keeps an instance of a subclass of Map in the copy, so a restore gives back its methods', () => {
      class WarehouseStock extends Map<string, number> {
        #packSize = 4;

        available(sku: string): number {
          return (this.get(sku) ?? 0) * this.#packSize;
        }
      }
      const shelf = new WarehouseStock([['bolts', 12]]);
      const stock$ = pod({ shelf });
      const savepoint = stock$.snapshot();

      stock$.shelf.set(new WarehouseStock([['bolts', 3]]));
      stock$.restore(savepoint);

      expect(savepoint.shelf).toBe(shelf);
      expect(stock$.shelf.get().available('bolts')).toBe(48);
    });

    it('keeps an instance of a subclass of Set, of Date and of a subclass of a subclass as it is', () => {
      class Tags extends Set<string> {}
      class NorthTags extends Tags {}
      class Deadline extends Date {}
      const state$ = pod({
        tags: new Tags(['a']),
        north: new NorthTags(['b']),
        due: new Deadline(5),
      });

      const copy = state$.snapshot();

      expect(copy.tags).toBe(state$.get().tags);
      expect(copy.north).toBe(state$.get().north);
      expect(copy.due).toBe(state$.get().due);
    });

    it('keeps an instance of a subclass of Map made in another realm as it is', () => {
      const ledger = runInNewContext('new (class Ledger extends Map {})([["rope", 7]])') as Map<
        string,
        number
      >;
      const state$ = pod({ ledger });

      expect(state$.snapshot().ledger).toBe(ledger);
    });

    it('copies a field named by a symbol, a Date, and the empty slots of a list', () => {
      const metadata = Symbol('metadata');
      const sparse: number[] = [];
      sparse[2] = 3;
      const state$ = pod({ [metadata]: { editable: true }, when: new Date(5), sparse });

      const copy = state$.snapshot();

      expect(copy[metadata]).toEqual({ editable: true });
      expect(copy[metadata]).not.toBe(state$.get()[metadata]);
      expect(copy.when).toEqual(new Date(5));
      expect(copy.when).not.toBe(state$.get().when);
      expect(copy.sparse).toHaveLength(3);
      expect(0 in copy.sparse).toBe(false);
    });
  });
});
