import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, satellite, restorePods, type InstrumentationEvent } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

/** Installs a listener that records every emitted event. */
function recordInstrumentationEvents(): InstrumentationEvent[] {
  const recordedEvents: InstrumentationEvent[] = [];
  listenForDevToolsEvents((event) => {
    recordedEvents.push(event);
  });
  return recordedEvents;
}

describe('DevTools instrumentation', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    restorePods();
  });

  describe('without a listener', () => {
    it('emits nothing and does not throw', () => {
      const listener = vi.fn();
      setInstrumentationListener(listener);
      setInstrumentationListener(undefined);
      const rocket$ = pod({ fuel: 100 }, { identify: 'Rocket' });

      expect(() => {
        satellite(
          () => {
            rocket$.fuel.get();
          },
          { identify: 'Fuel Gauge' },
        );
        rocket$.onChange(() => {}, { identify: 'Rocket Listener' });
        rocket$.fuel.set(50);
      }).not.toThrow();
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('pods', () => {
    it('emits a pod event with the new value when a labelled pod is set', () => {
      const recordedEvents = recordInstrumentationEvents();
      const count$ = pod(0, { identify: 'Counter' });

      count$.set(1);
      count$.set(2);

      expect(recordedEvents).toEqual([
        { source: 'pod', identify: 'Counter', value: 1 },
        { source: 'pod', identify: 'Counter', value: 2 },
      ]);
    });

    it('emits the new root value when a child of a labelled pod is set', () => {
      const recordedEvents = recordInstrumentationEvents();
      const rocket$ = pod({ fuel: 100, crew: 3 }, { identify: 'Rocket' });

      rocket$.fuel.set(80);

      expect(recordedEvents).toEqual([
        { source: 'pod', identify: 'Rocket', value: { fuel: 80, crew: 3 } },
      ]);
    });

    it('emits nothing for an unlabelled pod', () => {
      const recordedEvents = recordInstrumentationEvents();
      const rocket$ = pod({ fuel: 100 });

      rocket$.set({ fuel: 90 });
      rocket$.fuel.set(80);

      expect(recordedEvents).toEqual([]);
    });
  });

  describe('computed pods', () => {
    it('emits a computedPod event with the result of the first computation', () => {
      const recordedEvents = recordInstrumentationEvents();
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2, { identify: 'Doubled Price' });

      doubledPrice$.get();

      expect(recordedEvents).toEqual([
        { source: 'computedPod', identify: 'Doubled Price', value: 20, triggeredBy: [] },
      ]);
    });

    it('emits nothing before a labelled computed pod is first read', () => {
      const recordedEvents = recordInstrumentationEvents();
      const price$ = pod(10);
      pod(() => price$.get() * 2, { identify: 'Doubled Price' });

      price$.set(11);

      expect(recordedEvents).toEqual([]);
    });

    it('emits a computedPod event each time a recompute stores a new value', () => {
      const recordedEvents = recordInstrumentationEvents();
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2, { identify: 'Doubled Price' });
      satellite(() => {
        doubledPrice$.get();
      });

      price$.set(15);
      price$.set(20);

      expect(recordedEvents).toEqual([
        { source: 'computedPod', identify: 'Doubled Price', value: 20, triggeredBy: [] },
        {
          source: 'computedPod',
          identify: 'Doubled Price',
          value: 30,
          triggeredBy: ['(unlabelled pod)'],
        },
        {
          source: 'computedPod',
          identify: 'Doubled Price',
          value: 40,
          triggeredBy: ['(unlabelled pod)'],
        },
      ]);
    });

    it('emits nothing when a recompute yields an equal value', () => {
      const counter$ = pod(1);
      const parity$ = pod(() => counter$.get() % 2, { identify: 'Parity' });
      satellite(() => {
        parity$.get();
      });
      const recordedEvents = recordInstrumentationEvents();

      counter$.set(3);

      expect(recordedEvents).toEqual([]);
    });

    it('emits nothing when its shouldUpdate comparator rejects the result', () => {
      const temperature$ = pod(20);
      const steppedTemperature$ = pod(() => temperature$.get(), {
        identify: 'Stepped Temperature',
        shouldUpdate: (nextTemperature, previousTemperature) =>
          Math.abs(nextTemperature - previousTemperature) >= 5,
      });
      satellite(() => {
        steppedTemperature$.get();
      });
      const recordedEvents = recordInstrumentationEvents();

      temperature$.set(22);
      temperature$.set(30);

      expect(recordedEvents).toEqual([
        {
          source: 'computedPod',
          identify: 'Stepped Temperature',
          value: 30,
          triggeredBy: ['(unlabelled pod)'],
        },
      ]);
    });

    it('emits nothing for an unlabelled computed pod', () => {
      const recordedEvents = recordInstrumentationEvents();
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      satellite(() => {
        doubledPrice$.get();
      });

      price$.set(15);

      expect(recordedEvents).toEqual([]);
    });
  });

  describe('satellites', () => {
    it('emits a satellite event on every run of a labelled satellite', () => {
      const recordedEvents = recordInstrumentationEvents();
      const count$ = pod(0);

      satellite(
        () => {
          count$.get();
        },
        { identify: 'Count Logger' },
      );
      count$.set(1);

      expect(recordedEvents).toEqual([
        { source: 'satellite', identify: 'Count Logger', triggeredBy: [] },
        { source: 'satellite', identify: 'Count Logger', triggeredBy: ['(unlabelled pod)'] },
      ]);
    });

    it('emits nothing for an unlabelled satellite', () => {
      const recordedEvents = recordInstrumentationEvents();
      const count$ = pod(0);

      satellite(() => {
        count$.get();
      });
      count$.set(1);

      expect(recordedEvents).toEqual([]);
    });
  });

  describe('onChange listeners', () => {
    it('emits an onChange event with the new value when a labelled listener fires', () => {
      const recordedEvents = recordInstrumentationEvents();
      const count$ = pod(0);
      count$.onChange(() => {}, { identify: 'Count Listener' });

      count$.set(7);

      expect(recordedEvents).toEqual([
        {
          source: 'onChange',
          identify: 'Count Listener',
          value: 7,
          triggeredBy: ['(unlabelled pod)'],
        },
      ]);
    });

    it('emits nothing for an unlabelled listener', () => {
      const recordedEvents = recordInstrumentationEvents();
      const count$ = pod(0);
      const listener = vi.fn();
      count$.onChange(listener);

      count$.set(7);

      expect(listener).toHaveBeenCalledWith(7, 0);
      expect(recordedEvents).toEqual([]);
    });
  });

  describe('removing the listener', () => {
    it('stops emission once the listener is set back to undefined', () => {
      const recordedEvents = recordInstrumentationEvents();
      const count$ = pod(0, { identify: 'Counter' });
      count$.set(1);

      setInstrumentationListener(undefined);
      count$.set(2);

      expect(recordedEvents).toEqual([{ source: 'pod', identify: 'Counter', value: 1 }]);
    });
  });
});
