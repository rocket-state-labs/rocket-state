import { describe, it, expect, afterEach } from 'vitest';
import { pod, persist, restorePods, satellite, type InstrumentationEvent } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

/** Collects every DevTools event emitted while the test runs. */
function recordEvents(): InstrumentationEvent[] {
  const events: InstrumentationEvent[] = [];
  listenForDevToolsEvents((event) => events.push(event));
  return events;
}

describe('pod options are independent: a comparator and a label can be given together', () => {
  afterEach(() => {
    restorePods();
    setInstrumentationListener(undefined);
  });

  it('applies shouldUpdate and identify together on a pod', () => {
    const events = recordEvents();
    const altitude$ = pod(0, {
      identify: 'Altitude',
      shouldUpdate: (nextAltitude, previousAltitude) => nextAltitude > previousAltitude,
    });

    altitude$.set(100);
    altitude$.set(50);

    expect(altitude$.get()).toBe(100);
    expect(events).toEqual([{ source: 'pod', identify: 'Altitude', value: 100 }]);
  });

  it('applies shouldUpdate and identify together on a computed pod', () => {
    const events = recordEvents();
    const temperature$ = pod(20.1);
    const roundedTemperature$ = pod(() => Math.round(temperature$.get()), {
      identify: 'Rounded temperature',
      shouldUpdate: (nextValue, previousValue) => Math.abs(nextValue - previousValue) >= 2,
    });
    const observedValues: number[] = [];
    satellite(() => {
      observedValues.push(roundedTemperature$.get());
    });

    temperature$.set(21.2);
    temperature$.set(25);

    expect(observedValues).toEqual([20, 25]);
    expect(events).toEqual([
      { source: 'computedPod', identify: 'Rounded temperature', value: 20, triggeredBy: [] },
      {
        source: 'computedPod',
        identify: 'Rounded temperature',
        value: 25,
        triggeredBy: ['(unlabelled pod)'],
      },
    ]);
  });

  it('applies shouldUpdate, identify and persist together', () => {
    const events = recordEvents();
    const storedEntries = new Map<string, string>();
    const storage = {
      getItem: (key: string): string | null => storedEntries.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        storedEntries.set(key, value);
      },
    };
    const volume$ = pod(5, {
      identify: 'Volume',
      shouldUpdate: (nextVolume) => nextVolume <= 10,
      persist: persist({ key: 'volume', storage }),
    });

    volume$.set(8);
    volume$.set(11);

    expect(volume$.get()).toBe(8);
    expect(storedEntries.get('volume')).toBe('8');
    expect(events).toEqual([{ source: 'pod', identify: 'Volume', value: 8 }]);
  });

  it('applies shouldUpdate, identify and restorable: false together', () => {
    const events = recordEvents();
    const draft$ = pod('', {
      identify: 'Draft',
      shouldUpdate: (nextDraft) => nextDraft.length <= 5,
      restorable: false,
    });

    draft$.set('hello');
    draft$.set('too long');
    restorePods();

    expect(draft$.get()).toBe('hello');
    expect(events).toEqual([{ source: 'pod', identify: 'Draft', value: 'hello' }]);
  });

  it('labels an onChange listener on a pod that has its own comparator and label', () => {
    const events = recordEvents();
    const altitude$ = pod(0, {
      identify: 'Altitude',
      shouldUpdate: (nextAltitude, previousAltitude) => nextAltitude > previousAltitude,
    });
    const receivedValues: number[] = [];
    altitude$.onChange((value) => receivedValues.push(value), { identify: 'Altitude logger' });

    altitude$.set(100);
    altitude$.set(50);

    expect(receivedValues).toEqual([100]);
    expect(events).toEqual([
      { source: 'pod', identify: 'Altitude', value: 100 },
      { source: 'onChange', identify: 'Altitude logger', value: 100, triggeredBy: ['Altitude'] },
    ]);
  });
});
