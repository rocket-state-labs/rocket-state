import { describe, it, expect, vi, afterEach } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';
import { rocketStateReduxDevTools } from '../src/devtools';
import type { WireBatch } from '../src/mcp/wire';

/** Stands in for `fetch`: remembers the body of every request. */
function captureBatches(): WireBatch[] {
  const batches: WireBatch[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    batches.push(JSON.parse(init.body) as WireBatch);
    return { ok: true };
  });
  return batches;
}

const untilSent = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Reporting is for looking at an app. Nothing about it may break the app, or itself. */
describe('reporting that cannot be broken', () => {
  afterEach(() => {
    rocketStateReduxDevTools.disable();
    vi.unstubAllGlobals();
    delete (globalThis as Record<string, unknown>).__REDUX_DEVTOOLS_EXTENSION__;
    restorePods();
  });

  describe('a value that cannot be written down', () => {
    const unreadable: Array<[string, () => unknown]> = [
      [
        'an object with a getter that throws',
        () =>
          Object.defineProperty({}, 'secret', {
            enumerable: true,
            get() {
              throw new Error('no access');
            },
          }),
      ],
      [
        'a Proxy that was revoked',
        () => {
          const { proxy, revoke } = Proxy.revocable({}, {});
          revoke();
          return proxy;
        },
      ],
      [
        'an object whose toJSON throws',
        () => ({
          toJSON() {
            throw new Error('cannot serialise');
          },
        }),
      ],
    ];

    it.each(unreadable)(
      'is reported as a tag, and nothing else is lost: %s',
      async (_name, make) => {
        const batches = captureBatches();
        rocketStateReduxDevTools.enable({ mcp: {} });
        const draft$ = pod<{ held: unknown }>({ held: null }, { identify: 'Draft' });
        const count$ = pod(0, { identify: 'Count' });

        // (Held in a field: a pod holding the value itself would hand it to the engine,
        // which reads it as any value)
        draft$.set({ held: make() });
        count$.set(1);
        await untilSent();
        count$.set(2);
        await untilSent();

        expect(batches).toHaveLength(2);
        expect(batches[0].events.map((event) => event.identify)).toEqual(['Draft', 'Count']);
        expect(batches[0].events[0].value).toEqual({ __type: 'Unserializable' });
        expect(batches[0].state).toEqual({ Draft: { __type: 'Unserializable' }, Count: 1 });
        expect(batches[1].events.map((event) => event.value)).toEqual([2]);
      },
    );
  });

  describe('a session that is over', () => {
    it('sends nothing more, not even what it had waiting', async () => {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp: {}, name: 'First' });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      count$.set(2);

      rocketStateReduxDevTools.disable();
      rocketStateReduxDevTools.enable({ mcp: {}, name: 'Second' });
      count$.set(3);
      await untilSent();

      expect(batches.map((batch) => batch.session.name)).toEqual(['Second']);
      expect(batches[0].first).toBe(1);
      expect(batches[0].events.map((event) => event.value)).toEqual([3]);
    });
  });

  describe('a session that has reported nothing yet', () => {
    it('tells the server that it began, so that what an earlier one left is not shown as now', async () => {
      const batches = captureBatches();

      rocketStateReduxDevTools.enable({ mcp: {}, name: 'Reloaded' });
      await untilSent();

      expect(batches).toHaveLength(1);
      expect(batches[0]).toMatchObject({
        session: { name: 'Reloaded' },
        first: 1,
        events: [],
        state: {},
      });
    });

    it('says it once', async () => {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp: {} });
      await untilSent();
      const count$ = pod(0, { identify: 'Count' });

      count$.set(1);
      await untilSent();

      expect(batches).toHaveLength(2);
      expect(batches[1].first).toBe(1);
      expect(batches[1].state).toBeUndefined();
    });
  });

  describe('a server that had let go of this session', () => {
    it('is sent the whole state at once when it asks for it', async () => {
      const batches: WireBatch[] = [];
      // 409 to the second request: another session had the server's attention in between
      vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
        batches.push(JSON.parse(init.body) as WireBatch);
        return batches.length === 2 ? { ok: false, status: 409 } : { ok: true, status: 204 };
      });
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      const theme$ = pod('light', { identify: 'Theme' });
      launchPods(() => {
        count$.set(1);
        theme$.set('dark');
      });
      await untilSent();

      count$.set(2);
      await untilSent();

      expect(batches).toHaveLength(3);
      expect(batches[1].state).toBeUndefined();
      expect(batches[2]).toMatchObject({
        first: 4,
        events: [],
        state: { Count: 2, Theme: 'dark' },
      });
    });
  });

  describe('what only and except leave out', () => {
    it('is not named as what woke a reaction either', async () => {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp: { except: ['Secret', 'Vault'] } });
      const secret$ = pod({ token: 'a' }, { identify: 'Secret' });
      const vault$ = pod(['x'], { identify: 'Vault' });
      const secretary$ = pod(0, { identify: 'Secretary' });
      satellite(
        () => {
          secret$.token.get();
          vault$[0].get();
          secretary$.get();
        },
        { identify: 'Reader' },
      );
      await untilSent();

      secret$.token.set('b');
      vault$[0].set('y');
      secretary$.set(1);
      await untilSent();

      const runs = batches
        .flatMap((batch) => batch.events)
        .filter((event) => event.identify === 'Reader');
      expect(runs.map((event) => event.triggeredBy)).toEqual([
        [],
        ['(not reported)'],
        ['(not reported)'],
        // A label that only begins like one that is left out is another pod
        ['Secretary'],
      ]);
      // (The session itself says which labels it leaves out; no event names them)
      const allEvents = JSON.stringify(batches.map((batch) => batch.events));
      expect(allEvents).not.toContain('Secret.');
      expect(allEvents).not.toContain('Vault');
    });

    it('names only what `only` lists', async () => {
      const batches = captureBatches();
      rocketStateReduxDevTools.enable({ mcp: { only: ['Reader', 'Cart'] } });
      const cart$ = pod({ items: 0 }, { identify: 'Cart' });
      const user$ = pod({ name: 'Ada' }, { identify: 'User' });
      satellite(() => void [cart$.items.get(), user$.name.get()], { identify: 'Reader' });
      await untilSent();

      cart$.items.set(1);
      user$.name.set('Grace');
      await untilSent();

      const runs = batches
        .flatMap((batch) => batch.events)
        .filter((event) => event.identify === 'Reader');
      expect(runs.map((event) => event.triggeredBy)).toEqual([
        [],
        ['Cart.items'],
        ['(not reported)'],
      ]);
    });
  });

  describe('an extension that throws', () => {
    function installExtension(parts: { connect?: () => never; send?: () => never }) {
      (globalThis as Record<string, unknown>).__REDUX_DEVTOOLS_EXTENSION__ = {
        connect:
          parts.connect ??
          (() => ({
            init: () => {},
            send: parts.send ?? (() => {}),
          })),
        disconnect: () => {
          throw new Error('disconnect failed');
        },
      };
    }

    it('does not fail the write that is reported', () => {
      installExtension({
        send: () => {
          throw new Error('send failed');
        },
      });
      rocketStateReduxDevTools.enable();
      const count$ = pod(0, { identify: 'Count' });
      const seen: number[] = [];
      satellite(() => {
        seen.push(count$.get());
      });

      expect(() => count$.set(1)).not.toThrow();

      expect(seen).toEqual([0, 1]);
    });

    it('closes a connection that was opened and then could not be used', () => {
      let openConnections = 0;
      (globalThis as Record<string, unknown>).__REDUX_DEVTOOLS_EXTENSION__ = {
        connect() {
          openConnections += 1;
          return {
            init() {
              throw new Error('Inspector became unavailable during initialization');
            },
            send() {},
          };
        },
        disconnect() {
          openConnections -= 1;
        },
      };

      rocketStateReduxDevTools.enable();
      expect(rocketStateReduxDevTools.isEnabled()).toBe(false);
      rocketStateReduxDevTools.enable();
      rocketStateReduxDevTools.disable();

      expect(openConnections).toBe(0);
    });

    it('does not fail enable() when it cannot connect, and stays off', () => {
      installExtension({
        connect: () => {
          throw new Error('connect failed');
        },
      });

      expect(() => rocketStateReduxDevTools.enable()).not.toThrow();

      expect(rocketStateReduxDevTools.isEnabled()).toBe(false);
    });

    it('still reports to the MCP server when it cannot connect', async () => {
      const batches = captureBatches();
      installExtension({
        connect: () => {
          throw new Error('connect failed');
        },
      });
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });

      count$.set(1);
      await untilSent();

      expect(rocketStateReduxDevTools.isEnabled()).toBe(true);
      expect(batches[0].events.map((event) => event.value)).toEqual([1]);
    });

    it('does not fail disable()', () => {
      installExtension({});
      rocketStateReduxDevTools.enable();

      expect(() => rocketStateReduxDevTools.disable()).not.toThrow();

      expect(rocketStateReduxDevTools.isEnabled()).toBe(false);
    });
  });
});
