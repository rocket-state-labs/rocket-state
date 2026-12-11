import { describe, it, expect, afterEach, vi } from 'vitest';
import * as legendStateV2 from '@legendapp/state';
import * as legendStateV3 from '@legendapp/state-v3';
import { persistObservable } from '@legendapp/state/persist';
import { version as legendStateV2Version } from '@legendapp/state/package.json';
import { version as legendStateV3Version } from '@legendapp/state-v3/package.json';
import { synced } from '@legendapp/state-v3/sync';
import { rocketStateMcp } from '../src/adapters';
import { reportLegendObservable, type LegendObservable } from '../src/adapters/legend-state';
import { retryWhereSaveErrorsNeedIt } from './adapters.legend-state.saveErrors';
import { labelsAndEndings } from './helpers/labelEndings';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * Where a local-first app is stuck: the sync state of an observable, reported beside it
 * with Legend-State's pending list.
 */

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.restoreAllMocks();
});

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * Waits until the check passes. A fixed wait loses on a busy machine: a remote's timer starts
 * only when Legend-State asks the remote, several turns after the test's own timer started.
 */
const until = (check: () => void): Promise<void> =>
  vi.waitFor(check, { interval: 2, timeout: 5000 });

/** Waits until the observable holds what its remote loads, and its flags have flipped. */
async function untilLoaded(todos$: { items: { peek(): string[] } }, item: string): Promise<void> {
  await until(() => expect(todos$.items.peek()).toContain(item));
  await wait(10);
}

/** A save that is in flight for as long as the test runs. */
const neverSettles = (): Promise<never> => new Promise(() => {});

/** What was reported under the label `Todos sync`, in order. */
function syncReports(requests: ReturnType<typeof captureRequests>): Array<Record<string, unknown>> {
  return sentEvents(requests)
    .filter((event) => event.identify === 'Todos sync')
    .map((event) => event.value as Record<string, unknown>);
}

function lastSyncReport(requests: ReturnType<typeof captureRequests>): Record<string, unknown> {
  const reports = syncReports(requests);
  return reports[reports.length - 1];
}

/**
 * A synced observable of a list whose remote loads `['tea']` and refuses every save.
 * (Asking for no retry where a failed save sets `error` only with `retry`, as the
 * 3.0.0-alpha releases and 3.0.0-beta.0 do: `adapters.legend-state.saveErrors.ts`)
 */
function createTodos(
  saveOptions: { debounceSet?: number; withoutSave?: boolean; holdsSaves?: boolean } = {},
) {
  const save = async (): Promise<void> => {
    if (saveOptions.holdsSaves === true) {
      await neverSettles();
    }
    await wait(5);
    throw new Error('offline');
  };
  return legendStateV3.observable(
    synced({
      initial: { items: [] as string[] },
      get: async () => {
        await wait(5);
        return { items: ['tea'] };
      },
      ...(saveOptions.withoutSave === true ? {} : { set: save }),
      ...(saveOptions.debounceSet === undefined ? {} : { debounceSet: saveOptions.debounceSet }),
      ...retryWhereSaveErrorsNeedIt,
    }),
  );
}

/** Reports the observable with its sync state, as an app would. */
function reportWithSyncState(todos$: ReturnType<typeof createTodos>): void {
  stops.push(
    reportLegendObservable(todos$, {
      identify: 'Todos',
      syncState: legendStateV3.syncState(todos$),
    }),
  );
}

describe(`the sync state of a Legend-State ${legendStateV3Version} observable`, () => {
  it('is reported beside the observable, under its label followed by `sync`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    reportWithSyncState(createTodos());
    await untilSent();

    // (The first two: on a busy machine the remote has loaded by now, and both report again)
    const firstLabels = sentEvents(requests)
      .slice(0, 2)
      .map((event) => event.identify);
    expect(firstLabels).toEqual(['Todos', 'Todos sync']);
  });

  it('shows its flags and the pending list, and neither its functions nor its load counters', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const todos$ = createTodos();
    reportWithSyncState(todos$);
    await untilLoaded(todos$, 'tea');

    const report = lastSyncReport(requests);
    expect(report).toMatchObject({
      isPersistLoaded: true,
      isLoaded: true,
      isPersistEnabled: true,
      isSyncEnabled: true,
      isGetting: false,
      isSetting: false,
      numPendingGets: 0,
      numPendingSets: 0,
      pendingChanges: {},
    });
    for (const field of ['getPendingChanges', 'sync', 'reset', 'numPendingRemoteLoads']) {
      expect(field in report).toBe(false);
    }
  });

  it('is reported again as each flag flips', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const todos$ = createTodos();
    reportWithSyncState(todos$);
    await untilLoaded(todos$, 'tea');

    const reports = syncReports(requests);
    expect(reports[0]).toMatchObject({ isLoaded: false });
    expect(reports.some((report) => report.isGetting === true)).toBe(true);
    expect(reports[reports.length - 1]).toMatchObject({ isLoaded: true, isGetting: false });
  });

  it('shows a change in the pending list while its save is in flight', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const todos$ = createTodos({ holdsSaves: true });
    reportWithSyncState(todos$);
    await untilLoaded(todos$, 'tea');
    todos$.items.push('cake');

    await until(() =>
      expect(lastSyncReport(requests)).toMatchObject({
        isSetting: true,
        pendingChanges: { 'items/1': { previous: null, value: 'cake' } },
      }),
    );
  });

  it('shows a change in the pending list while its save waits out `debounceSet`, though no flag flipped', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const todos$ = createTodos({ debounceSet: 1000 });
    reportWithSyncState(todos$);
    await untilLoaded(todos$, 'tea');
    todos$.items.push('cake');

    await until(() =>
      expect(lastSyncReport(requests)).toMatchObject({
        numPendingSets: 0,
        isSetting: false,
        pendingChanges: { 'items/1': { previous: null, value: 'cake' } },
      }),
    );
  });

  it('shows the error of a failed save, as Legend-State gives it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const todos$ = createTodos();
    reportWithSyncState(todos$);
    await untilLoaded(todos$, 'tea');
    todos$.items.push('cake');

    await until(() =>
      expect(lastSyncReport(requests)).toMatchObject({
        error: { __type: 'Error', value: 'Error: offline' },
      }),
    );
  });

  it('is not reported again after a change that left the pending list as it was', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const todos$ = createTodos({ withoutSave: true });
    reportWithSyncState(todos$);
    await untilLoaded(todos$, 'tea');
    const reportsBefore = syncReports(requests).length;
    todos$.items.push('cake');
    await wait(10);

    expect(syncReports(requests)).toHaveLength(reportsBefore);
  });

  it('reads the pending list without changing the sync state or the observable', async () => {
    const todos$ = createTodos();
    const syncState$ = legendStateV3.syncState(todos$);
    stops.push(todos$.onChange(() => {}));
    await untilLoaded(todos$, 'tea');
    todos$.items.push('cake');
    await wait(30);
    const pendingBefore = syncState$.peek().getPendingChanges();
    let changesHeard = 0;
    stops.push(syncState$.onChange(() => (changesHeard += 1)));
    stops.push(todos$.onChange(() => (changesHeard += 1)));

    rocketStateMcp.enable();
    stops.push(reportLegendObservable(todos$, { identify: 'Todos', syncState: syncState$ }));
    rocketStateMcp.disable();
    rocketStateMcp.enable();

    expect(changesHeard).toBe(0);
    expect(syncState$.peek().getPendingChanges()).toBe(pendingBefore);
    expect(todos$.items.peek()).toEqual(['tea', 'cake']);
  });

  it('stops looking at the pending list and the flags when reporting stops', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const todos$ = createTodos();
    const stop = reportLegendObservable(todos$, {
      identify: 'Todos',
      syncState: legendStateV3.syncState(todos$),
    });
    await untilLoaded(todos$, 'tea');
    /** What was sent under the label `Todos sync`, endings included. */
    const syncLabels = () =>
      labelsAndEndings(requests).filter((label) => label.startsWith('Todos sync'));
    const labelsBefore = syncLabels();
    todos$.items.push('cake');
    stop();
    stop();
    await wait(30);

    expect(syncLabels()).toEqual([...labelsBefore, 'Todos sync ended']);
  });
});

describe('the sync state of any observable', () => {
  /** An observable of another kind, whose listener hears what `announce` is called for. */
  function createAnnouncingObservable(readValue: () => unknown) {
    let listen: () => void = () => {};
    const observable: LegendObservable = {
      peek: readValue,
      onChange(listener) {
        listen = () => listener({ value: undefined });
        return () => {};
      },
    };
    return { observable, announce: () => listen() };
  }

  it('looks at no pending list after a change while no session is on', () => {
    const scheduled = vi.spyOn(globalThis, 'setTimeout');
    const data = createAnnouncingObservable(() => 1);
    const syncState = createAnnouncingObservable(() => ({ isLoaded: true }));
    stops.push(
      reportLegendObservable(data.observable, {
        identify: 'Todos',
        syncState: syncState.observable,
      }),
    );
    data.announce();

    expect(scheduled).not.toHaveBeenCalled();
  });

  it('looks once after several changes in one task', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let pendingList: Record<string, { p: unknown; v: unknown }> = {};
    const data = createAnnouncingObservable(() => 1);
    const syncState = createAnnouncingObservable(() => ({ getPendingChanges: () => pendingList }));
    stops.push(
      reportLegendObservable(data.observable, {
        identify: 'Todos',
        syncState: syncState.observable,
      }),
    );
    pendingList = { a: { p: 1, v: 2 } };
    data.announce();
    data.announce();
    await wait(5);

    expect(syncReports(requests)).toEqual([
      { pendingChanges: {} },
      { pendingChanges: { a: { previous: 1, value: 2 } } },
    ]);
  });

  /**
   * Reports an observable whose sync state's pending list holds `{ a: { p: null, v } }`,
   * then changes the data once and counts the reports of the sync state that follow.
   */
  async function countReportsAfterChange(value: unknown, changeValue: () => void): Promise<number> {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const pendingList = { a: { p: null, v: value } };
    const data = createAnnouncingObservable(() => 1);
    const syncState = createAnnouncingObservable(() => ({ getPendingChanges: () => pendingList }));
    stops.push(
      reportLegendObservable(data.observable, {
        identify: 'Todos',
        syncState: syncState.observable,
      }),
    );
    await untilSent();
    const reportsBefore = syncReports(requests).length;
    changeValue();
    data.announce();
    await wait(5);
    return syncReports(requests).length - reportsBefore;
  }

  it('tells a pending list from the one before by what a `Map` in it holds', async () => {
    const prices = new Map([['tea', 2]]);
    expect(await countReportsAfterChange(prices, () => prices.set('tea', 3))).toBe(1);
  });

  it('tells a pending list from the one before by what a `Set` in it holds', async () => {
    const tags = new Set(['new']);
    expect(await countReportsAfterChange(tags, () => tags.add('sale'))).toBe(1);
  });

  it('tells a pending list that holds a `BigInt` it did not change for the same', async () => {
    expect(await countReportsAfterChange(10n, () => {})).toBe(0);
  });

  it('reports again a pending list that contains itself, which cannot be compared', async () => {
    const looped: Record<string, unknown> = {};
    looped.self = looped;
    expect(await countReportsAfterChange(looped, () => {})).toBe(1);
  });

  it('shows an empty pending list for a sync state that has no `getPendingChanges`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const data = createAnnouncingObservable(() => 1);
    const syncState = createAnnouncingObservable(() => ({ isLoaded: true }));
    stops.push(
      reportLegendObservable(data.observable, {
        identify: 'Todos',
        syncState: syncState.observable,
      }),
    );
    await untilSent();

    expect(syncReports(requests)).toEqual([{ isLoaded: true, pendingChanges: {} }]);
  });

  it('throws nothing into the app when the pending list cannot be read', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let isReadable = true;
    const data = createAnnouncingObservable(() => 1);
    const syncState = createAnnouncingObservable(() => {
      if (!isReadable) {
        throw new Error('not readable now');
      }
      return { isLoaded: true };
    });
    stops.push(
      reportLegendObservable(data.observable, {
        identify: 'Todos',
        syncState: syncState.observable,
      }),
    );
    isReadable = false;
    data.announce();
    await wait(5);

    expect(syncReports(requests)).toHaveLength(1);
  });
});

/**
 * Versions 1 and 2 keep a sync state for what `persistObservable()` persists: version 1
 * returns it, version 2 returns the observable, whose `state` it is.
 */
const [legendStateMajorVersion, legendStateMinorVersion] = legendStateV2Version
  .split('.')
  .map(Number);
const hasLoadingState = legendStateMajorVersion >= 2 || legendStateMinorVersion >= 10;

/**
 * A device's storage, kept in memory: it holds `{ items: ['saved'] }` for `todos`, and
 * loads a moment after it is asked, as one that reads a device's storage does.
 */
class MemoryPersistence {
  loadTable(): Promise<void> {
    return wait(5);
  }
  getTable(): unknown {
    return { items: ['saved'] };
  }
  getMetadata(): undefined {
    return undefined;
  }
  set(): void {}
  setMetadata(): void {}
  updateMetadata(): void {}
  deleteTable(): void {}
  deleteMetadata(): void {}
}

interface RemoteLoad {
  onLoad?: () => void;
  onGet?: () => void;
  onChange: (load: { value: unknown; path: string[]; mode: string }) => void;
}

/** Loads `{ items: ['remote'] }` a moment after it is asked. */
function loadSlowly(onChange: RemoteLoad['onChange'], onLoaded: (() => void) | undefined): void {
  setTimeout(() => {
    onChange({ value: { items: ['remote'] }, path: [], mode: 'set' });
    onLoaded?.();
  }, 15);
}

/**
 * A server that loads `{ items: ['remote'] }` a moment after it is asked, and saves after
 * a moment: `listen` and `save` for version 1, `get` and `set` for version 2. Its methods
 * do not use `this`: Legend-State 2.0.3 to 2.1.2 call `get` apart from the plugin
 * (`const get = localState.persistenceRemote.get` in `persist.mjs`; bound from 2.1.3).
 */
class SlowRemote {
  listen({ onLoad, onChange }: RemoteLoad): void {
    loadSlowly(onChange, onLoad);
  }
  get({ onGet, onChange }: RemoteLoad): void {
    loadSlowly(onChange, onGet);
  }
  async save(): Promise<object> {
    await wait(20);
    return {};
  }
  async set(): Promise<object> {
    await wait(20);
    return {};
  }
}

/** The same server, whose saves stay in flight for as long as the test runs. */
class HeldRemote extends SlowRemote {
  override save(): Promise<object> {
    return neverSettles();
  }
  override set(): Promise<object> {
    return neverSettles();
  }
}

function persistTodos(
  todos$: ReturnType<typeof legendStateV2.observable<{ items: string[] }>>,
  Remote: typeof SlowRemote = SlowRemote,
) {
  const options = {
    local: 'todos',
    remote: {},
    persistLocal: MemoryPersistence,
    persistRemote: Remote,
    pluginLocal: MemoryPersistence,
    pluginRemote: Remote,
  };
  // (Typed as version 2's: version 1 takes `persistLocal` and `persistRemote` instead)
  const persisted$: unknown = persistObservable(todos$, options as never);
  if (legendStateMajorVersion === 1) {
    return persisted$ as LegendObservable;
  }
  // (2.0.0 returns the pair `[observable, syncState]`; 2.0.1 the observable, with its
  // sync state as `state`)
  return Array.isArray(persisted$)
    ? (persisted$[1] as LegendObservable)
    : (persisted$ as { state: LegendObservable }).state;
}

describe(`the persistence state of a Legend-State ${legendStateV2Version} observable`, () => {
  it('is reported with its flags, and again as the local data loads', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const todos$ = legendStateV2.observable({ items: [] as string[] });
    stops.push(
      reportLegendObservable(todos$, { identify: 'Todos', syncState: persistTodos(todos$) }),
    );
    await untilLoaded(todos$, 'remote');

    const reports = syncReports(requests);
    expect(reports[0]).toMatchObject({ isLoadedLocal: false, isEnabledRemote: true });
    expect(reports[reports.length - 1]).toMatchObject({ isLoadedLocal: true });
    expect('getPendingChanges' in reports[0]).toBe(false);
  });

  it('shows a change in the pending list a moment after it is made', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const todos$ = legendStateV2.observable({ items: [] as string[] });
    stops.push(
      reportLegendObservable(todos$, {
        identify: 'Todos',
        syncState: persistTodos(todos$, HeldRemote),
      }),
    );
    await untilLoaded(todos$, 'remote');
    todos$.items.push('cake');

    await until(() =>
      expect(lastSyncReport(requests)).toMatchObject({
        pendingChanges: { items: { previous: ['remote'], value: ['remote', 'cake'] } },
      }),
    );
  });

  // (`internal.globalState` has the two flags from 1.10.0 on)
  it.skipIf(!hasLoadingState)(
    'names `persist` and `sync` as the origin of loaded data when handed `internal.globalState`',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const todos$ = legendStateV2.observable({ items: [] as string[] });
      persistTodos(todos$);
      stops.push(
        reportLegendObservable(todos$, {
          identify: 'Todos',
          loadingState: legendStateV2.internal.globalState,
        }),
      );
      await untilLoaded(todos$, 'remote');
      todos$.items.push('cake');
      await untilSent();

      expect(sentEvents(requests).map((event) => [event.value, event.origin])).toEqual([
        [{ items: [] }, undefined],
        [{ items: ['saved'] }, 'persist'],
        [{ items: ['remote'] }, 'sync'],
        [{ items: ['remote', 'cake'] }, undefined],
      ]);
    },
  );
});
