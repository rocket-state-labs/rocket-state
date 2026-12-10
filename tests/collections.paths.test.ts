import { describe, it, expect, afterEach, vi } from 'vitest';
import { launchPods, pod, restorePods, satellite, type InstrumentationEvent } from '../src';
import { enableMapsAndSets } from '../src/collections';
import { rocketStateReduxDevTools } from '../src/devtools';
import { setInstrumentationListener } from '../src/instrumentation';
import { readPath, splitPath } from '../src/mcp/paths';
import { findChanges } from '../src/mcp/changes';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import { entryStep } from '../src/mcp/wire';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

enableMapsAndSets();

/** What triggered the last run of the satellite labelled `identify`, while `write` runs. */
function triggersOf(identify: string, read: () => void, write: () => void): string[] {
  const events: InstrumentationEvent[] = [];
  listenForDevToolsEvents((event) => events.push(event));
  satellite(read, { identify });
  write();
  const runs = events.filter((event) => event.identify === identify);
  return [...(runs[runs.length - 1]?.triggeredBy ?? [])];
}

describe('the path of the pod of an entry, in DevTools and the MCP server (enableMapsAndSets)', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    rocketStateReduxDevTools.disable();
    vi.unstubAllGlobals();
    restorePods();
  });

  describe('as the DevTools bridge names a trigger', () => {
    it('writes a string key as code writes it: Users.get("u1").name', () => {
      const users$ = pod(new Map([['u1', { name: 'Ada' }]]), { identify: 'Users' });

      const triggers = triggersOf(
        'Reader',
        () => void users$.get('u1').name.get(),
        () => users$.get('u1').name.set('Grace'),
      );

      expect(triggers).toEqual(['Users.get("u1").name']);
    });

    it('writes a number, a boolean and a key with a dot in JSON spelling', () => {
      const scores$ = pod(
        new Map<unknown, number>([
          [42, 1],
          [true, 2],
          ['eu.west', 3],
          ['42', 4],
        ]),
        { identify: 'Scores' },
      );

      const triggers = triggersOf(
        'Reader',
        () => {
          for (const key of [42, true, 'eu.west', '42']) {
            scores$.get(key).get();
          }
        },
        () =>
          launchPods(() => {
            for (const key of [42, true, 'eu.west', '42']) {
              scores$.set(key, 9);
            }
          }),
      );

      expect(triggers).toEqual([
        'Scores.get(42)',
        'Scores.get(true)',
        'Scores.get("eu.west")',
        'Scores.get("42")',
      ]);
    });

    it('stops at the Map for a key no text names, and says nothing below it', () => {
      const owner = { id: 'owner' };
      const unnamed = [owner, Symbol('key'), undefined, null, 10n, Number.NaN];
      const things$ = pod(new Map<unknown, { count: number }>(), { identify: 'Things' });
      for (const key of unnamed) {
        things$.set(key, { count: 0 });
      }

      const triggers = triggersOf(
        'Reader',
        () => {
          for (const key of unnamed) {
            things$.get(key).count.get();
          }
        },
        () =>
          launchPods(() => {
            for (const key of unnamed) {
              things$.get(key).count.set(1);
            }
          }),
      );

      expect(triggers).toEqual(['Things']);
    });

    it('names the size of a Map and its has(key) as they are read', () => {
      const users$ = pod(new Map([['u1', 1]]), { identify: 'Users' });

      const triggers = triggersOf(
        'Reader',
        () => {
          void users$.size;
          void users$.has('u2');
        },
        () => users$.set('u2', 2),
      );

      expect(triggers).toEqual(['Users.size', 'Users.has("u2")']);
    });

    it('names the size of a Set and its has(item)', () => {
      const tags$ = pod(new Set(['red']), { identify: 'Tags' });

      const triggers = triggersOf(
        'Reader',
        () => {
          void tags$.size;
          void tags$.has('blue');
        },
        () => tags$.add('blue'),
      );

      expect(triggers).toEqual(['Tags.size', 'Tags.has("blue")']);
    });

    it('stops at a Set for a pod below it that is no size or has (a field from before it)', () => {
      const things$ = pod<{ a: number } | Set<string>>({ a: 1 }, { identify: 'Things' });
      const field$ = (things$ as unknown as { a: { get(): unknown } }).a;

      const triggers = triggersOf(
        'Reader',
        () => void field$.get(),
        () => things$.set(new Set(['b'])),
      );

      expect(triggers).toEqual(['Things']);
    });

    it('names a Map that is a field, and a pod of a field below an entry', () => {
      const store$ = pod({ crew: new Map([['ada', { name: 'Ada' }]]) }, { identify: 'Store' });

      const triggers = triggersOf(
        'Reader',
        () => void store$.crew.get('ada').name.get(),
        () => store$.crew.get('ada').name.set('A'),
      );

      expect(triggers).toEqual(['Store.crew.get("ada").name']);
    });

    it('names an entry of a computed Map', () => {
      const stock$ = pod(new Map([['bolts', 1]]), { identify: 'Stock' });
      const doubled$ = pod(
        () => new Map([...stock$.get()].map(([key, count]) => [key, count * 2] as const)),
        { identify: 'Doubled' },
      );

      const triggers = triggersOf(
        'Reader',
        () => void doubled$.get('bolts').get(),
        () => stock$.set('bolts', 2),
      );

      expect(triggers).toEqual(['Doubled.get("bolts")']);
    });

    it('writes the step of an entry with the function the server writes a change with', () => {
      expect(entryStep('get', 'u1')).toBe('.get("u1")');
      expect(entryStep('has', 42)).toBe('.has(42)');
      expect(entryStep('get', false)).toBe('.get(false)');
      expect(entryStep('get', null)).toBeUndefined();
      expect(entryStep('get', Number.POSITIVE_INFINITY)).toBeUndefined();
      expect(entryStep('get', { id: 1 })).toBeUndefined();
    });
  });

  describe('as the MCP server reads a path back and writes a change', () => {
    it('splits a step into an entry into the member and the key', () => {
      expect(splitPath('Users.get("u1").name')).toEqual([
        'Users',
        { member: 'get', key: 'u1' },
        'name',
      ]);
      expect(splitPath('Scores.get(-4.5e2).has(true)')).toEqual([
        'Scores',
        { member: 'get', key: -450 },
        { member: 'has', key: true },
      ]);
    });

    it('reads get, has and size of a Map and a Set as the app sends them', () => {
      const state = {
        users: {
          __type: 'Map',
          value: [
            ['u1', { name: 'Ada' }],
            [42, 'answer'],
          ],
        },
        tags: { __type: 'Set', value: ['red'] },
      };

      expect(readPath(state, '.users.get("u1").name')).toEqual({ wasFound: true, value: 'Ada' });
      expect(readPath(state, '.users.get(42)')).toEqual({ wasFound: true, value: 'answer' });
      expect(readPath(state, '.users.get("42")').wasFound).toBe(false);
      expect(readPath(state, '.users.has("u1")')).toEqual({ wasFound: true, value: true });
      expect(readPath(state, '.users.size')).toEqual({ wasFound: true, value: 2 });
      expect(readPath(state, '.tags.has("red")')).toEqual({ wasFound: true, value: true });
      expect(readPath(state, '.tags.has("blue")')).toEqual({ wasFound: true, value: false });
      expect(readPath(state, '.tags.get("red")').wasFound).toBe(false);
      expect(readPath(state, '.tags.__type')).toEqual({ wasFound: true, value: 'Set' });
      expect(readPath({ plain: { size: 3 } }, '.plain.size')).toEqual({ wasFound: true, value: 3 });
      expect(readPath({ plain: {} }, '.plain.get("a")').wasFound).toBe(false);
    });

    it('reads back every trigger the bridge names, through the bridge and the server together', async () => {
      const store = new EventStore(0);
      vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
        store.receive(JSON.parse(init.body));
        return { ok: true };
      });
      rocketStateReduxDevTools.enable({ mcp: {} });
      const users$ = pod(
        new Map<unknown, { name: string }>([
          ['u1', { name: 'Ada' }],
          [42, { name: 'Grace' }],
        ]),
        { identify: 'Users' },
      );
      satellite(
        () => {
          users$.get('u1').name.get();
          users$.get(42).name.get();
          void users$.has('u3');
          void users$.size;
        },
        { identify: 'Watcher' },
      );

      launchPods(() => {
        users$.get('u1').name.set('A');
        users$.get(42).name.set('G');
        users$.set('u3', { name: 'Linus' });
      });
      await new Promise((resolve) => setTimeout(resolve, 0));

      const watcher = store.events.filter((event) => event.identify === 'Watcher');
      const triggers = watcher[watcher.length - 1].triggeredBy as string[];
      expect(triggers).toEqual([
        'Users.get("u1").name',
        'Users.get(42).name',
        'Users.has("u3")',
        'Users.size',
      ]);
      const values = await Promise.all(
        triggers.map(async (path) => (await callTool(store, 'get_state', { path })).state),
      );
      expect(values).toEqual(['A', 'G', true, 3]);
    });

    it('names a change of an entry as the bridge names its pod', () => {
      const before = {
        __type: 'Map',
        value: [
          ['u1', { name: 'Ada' }],
          [42, 1],
        ],
      };
      const after = {
        __type: 'Map',
        value: [
          ['u1', { name: 'Grace' }],
          [42, 1],
          ['u2', { name: 'Linus' }],
        ],
      };

      expect(findChanges('Users', before, after).changes).toEqual([
        { path: 'Users.get("u1").name', before: 'Ada', after: 'Grace' },
        { path: 'Users.get("u2")', after: { name: 'Linus' } },
      ]);
    });

    it('writes what is no list of pairs under the tag Map as one change', () => {
      const before = { __type: 'Map', value: ['not a pair'] };
      const after = { __type: 'Map', value: [] };

      expect(findChanges('Odd', before, after).changes).toEqual([{ path: 'Odd', before, after }]);
    });

    it('writes a Map whose key is null as one change: the wire cannot tell it from undefined', () => {
      const before = { __type: 'Map', value: [[null, 1]] };
      const after = { __type: 'Map', value: [[null, 2]] };

      expect(findChanges('Odd', before, after).changes).toEqual([{ path: 'Odd', before, after }]);
    });
  });
});
