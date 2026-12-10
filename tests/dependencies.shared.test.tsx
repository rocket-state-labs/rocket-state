import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { liftoff, pod, restorePods, satellite } from '../src';
import { POD_NODE } from '../src/handle';
import { Satellite, usePodValue, useSyncedPod } from '../src/react';
import { NO_DEPENDENCIES, type TrackableSource } from '../src/tracking';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * `NO_DEPENDENCIES` is one empty map, shared by every reaction that has read nothing
 * yet, every stopped satellite and every list row that has not rendered yet. A
 * write into it would make every one of them depend on that pod. An `onChange`
 * listener records into the map it has (its effect reads its one pod on every run),
 * and that must never be the shared one: `runWithTracking` gives it a map of its own
 * whenever it has the shared one. While these tests run, writing into the shared map
 * throws, and is noted in case something catches the error.
 */
const writesIntoSharedMap: string[] = [];

beforeEach(() => {
  writesIntoSharedMap.length = 0;
  for (const method of ['set', 'delete', 'clear'] as const) {
    Object.defineProperty(NO_DEPENDENCIES, method, {
      configurable: true,
      value: () => {
        writesIntoSharedMap.push(method);
        throw new Error(`Rocket State test: NO_DEPENDENCIES.${method}() was called`);
      },
    });
  }
});

afterEach(() => {
  cleanup();
  restorePods();
  for (const method of ['set', 'delete', 'clear'] as const) {
    delete (NO_DEPENDENCIES as unknown as Record<string, unknown>)[method];
  }
  expect(writesIntoSharedMap).toEqual([]);
  expect(NO_DEPENDENCIES.size).toBe(0);
});

/** The map a pod's one subscriber (a listener's satellite, here) records its reads into. */
function mapOfOnlySubscriber(pod$: object): Map<TrackableSource, number> {
  const subscriber = (pod$ as Record<symbol, { subscribers: unknown }>)[POD_NODE].subscribers;
  return (subscriber as { dependencies: Map<TrackableSource, number> }).dependencies;
}

describe('an onChange listener records into the map it has', () => {
  it('keeps one map from run to run', () => {
    const count$ = pod(0);
    const calls: number[] = [];
    const [stop] = count$.onChange((value) => calls.push(value));
    const mapOfFirstRun = mapOfOnlySubscriber(count$);
    count$.set(1);
    count$.set(2);
    expect(mapOfOnlySubscriber(count$)).toBe(mapOfFirstRun);
    expect(mapOfFirstRun.size).toBe(1);
    stop();
    expect(calls).toEqual([1, 2]);
  });

  it('is given a map of its own again when it is subscribed again after a stop', () => {
    const count$ = pod(0);
    const calls: number[] = [];
    const [stop, start] = count$.onChange((value) => calls.push(value));
    for (let round = 1; round <= 3; round += 1) {
      count$.set(round * 10);
      stop();
      count$.set(round * 10 + 1);
      start();
      count$.set(round * 10 + 2);
    }
    stop();
    expect(calls).toEqual([10, 12, 20, 22, 30, 32]);
  });

  it('that stops itself in its run, then is started again, keeps to a map of its own', () => {
    const count$ = pod(0);
    const calls: number[] = [];
    const controls = count$.onChange((value) => {
      calls.push(value);
      if (value % 2 === 1) {
        controls[0]();
      }
    });
    count$.set(1);
    count$.set(2);
    controls[1]();
    count$.set(3);
    controls[1]();
    count$.set(4);
    controls[0]();
    expect(calls).toEqual([1, 3, 4]);
  });

  it('that stops and starts itself in one call goes on with a map of its own', () => {
    const count$ = pod(0);
    const calls: number[] = [];
    const controls = count$.onChange((value) => {
      calls.push(value);
      controls[0]();
      controls[1]();
    });
    count$.set(1);
    count$.set(2);
    controls[0]();
    expect(calls).toEqual([1, 2]);
  });

  it('on a computed pod, stopped and started, follows it', () => {
    const source$ = pod(1);
    const doubled$ = pod(() => source$.get() * 2);
    const calls: number[] = [];
    const [stop, start] = doubled$.onChange((value) => calls.push(value));
    source$.set(2);
    stop();
    source$.set(3);
    start();
    source$.set(4);
    stop();
    expect(calls).toEqual([4, 8]);
  });
});

describe('the other reactions that hold the shared map', () => {
  it('a satellite stopped and started, by its caller and by itself', () => {
    const count$ = pod(0);
    const seen: number[] = [];
    const controls = satellite(() => {
      const value = count$.get();
      seen.push(value);
      if (value === 3) {
        controls[0]();
      }
      return () => {
        if (count$.peek() === 5) {
          controls[0]();
        }
      };
    });
    count$.set(1);
    controls[0]();
    count$.set(2);
    controls[1]();
    count$.set(3);
    count$.set(4);
    controls[1]();
    count$.set(5);
    count$.set(6);
    controls[1]();
    controls[0]();
    // (5 is not seen: the cleanup of that run stopped the satellite before its effect ran)
    expect(seen).toEqual([0, 1, 2, 3, 4, 6]);
  });

  it('a liftoff cancelled and landed again', () => {
    const ready$ = pod(false);
    let landings = 0;
    const [cancel, land] = liftoff(ready$, () => {
      landings += 1;
    });
    cancel();
    ready$.set(true);
    ready$.set(false);
    land();
    ready$.set(true);
    land();
    expect(landings).toBe(2);
  });

  it('list rows that read only their item, and rows that start and stop reading another pod', () => {
    const rows$ = pod([
      { id: 1, label: 'a' },
      { id: 2, label: 'b' },
    ]);
    const suffix$ = pod('');
    const showSuffix$ = pod(false);
    const { container } = render(
      <ul>
        <Satellite.Each pod={rows$}>
          {(row$) => {
            // (A row holds the shared map until it renders, and a map of its own after)
            const row = row$.get();
            return (
              <li>
                {row.label}
                {row.id === 2 && showSuffix$.get() ? suffix$.get() : ''}
              </li>
            );
          }}
        </Satellite.Each>
      </ul>,
    );
    const texts = () => Array.from(container.querySelectorAll('li')).map((li) => li.textContent);
    act(() => rows$[0].label.set('a2'));
    act(() => showSuffix$.set(true));
    act(() => suffix$.set('!'));
    act(() => showSuffix$.set(false));
    act(() => rows$[1].label.set('b2'));
    act(() => {
      rows$.push({ id: 3, label: 'c' });
    });
    expect(texts()).toEqual(['a2', 'b2', 'c']);
    act(() => showSuffix$.set(true));
    expect(texts()).toEqual(['a2', 'b2!', 'c']);
  });

  it('components that read pods, and a pod a component mirrors with a listener on it', () => {
    const count$ = pod(0);
    const heard: number[] = [];
    function Mirror({ value }: { value: number }) {
      const mirrored$ = useSyncedPod(value);
      React.useEffect(() => mirrored$.onChange((mirrored) => heard.push(mirrored))[0], [mirrored$]);
      return <i>{usePodValue(mirrored$)}</i>;
    }
    function Reader() {
      return <b>{usePodValue(count$)}</b>;
    }
    const { container } = render(
      <div>
        <Reader />
        <Satellite>{() => <span>{count$.get()}</span>}</Satellite>
        <Satellite>{() => <Mirror value={count$.get()} />}</Satellite>
      </div>,
    );
    act(() => count$.set(1));
    act(() => count$.set(2));
    expect(container.textContent).toBe('222');
    expect(heard).toEqual([1, 2]);
  });
});
