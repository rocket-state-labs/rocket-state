import { describe, it, expect, vi, afterEach } from 'vitest';
import { liftoff, origin, pod, satellite, restorePods } from '../src';
import { reducerPod } from '../src/reducer';
import { asyncPod } from '../src/async';
import { rocketStateReduxDevTools } from '../src/devtools';
import { emitInstrumentationEvent, labelFromHook } from '../src/instrumentation';

/** A stand-in for `window.__REDUX_DEVTOOLS_EXTENSION__` that records every call. */
function createFakeExtension(options: { hasDisconnect: boolean } = { hasDisconnect: true }) {
  const connection = {
    init: vi.fn(),
    send: vi.fn(),
  };
  const extension = {
    connect: vi.fn(() => connection),
    disconnect: options.hasDisconnect ? vi.fn() : undefined,
  };
  return { extension, connection };
}

function installFakeExtension(options?: { hasDisconnect: boolean }) {
  const fake = createFakeExtension(options);
  vi.stubGlobal('__REDUX_DEVTOOLS_EXTENSION__', fake.extension);
  return fake;
}

describe('rocketStateReduxDevTools', () => {
  afterEach(() => {
    restorePods();
    rocketStateReduxDevTools.disable();
    vi.unstubAllGlobals();
  });

  describe('enable()', () => {
    it('is a silent no-op when the extension is not installed', () => {
      expect(() => rocketStateReduxDevTools.enable()).not.toThrow();

      expect(rocketStateReduxDevTools.isEnabled()).toBe(false);
    });

    it('connects with the default name and initialises the connection', () => {
      const { extension, connection } = installFakeExtension();

      rocketStateReduxDevTools.enable();

      expect(extension.connect).toHaveBeenCalledWith({ name: 'Rocket State' });
      expect(connection.init).toHaveBeenCalledWith({});
      expect(rocketStateReduxDevTools.isEnabled()).toBe(true);
    });

    it('connects with a custom name', () => {
      const { extension } = installFakeExtension();

      rocketStateReduxDevTools.enable({ name: 'Launch Control' });

      expect(extension.connect).toHaveBeenCalledWith({ name: 'Launch Control' });
    });

    it('connects only once when called twice', () => {
      const { extension } = installFakeExtension();

      rocketStateReduxDevTools.enable();
      rocketStateReduxDevTools.enable();

      expect(extension.connect).toHaveBeenCalledTimes(1);
    });
  });

  describe('reporting', () => {
    it('sends a labelled pod change and adds it to the state tree', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const count$ = pod(0, { identify: 'Count' });

      count$.set(1);

      expect(connection.send).toHaveBeenCalledWith({ type: 'pod/Count' }, { Count: 1 });
    });

    it('shows the origin of a write after the name, in the action line', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const cart$ = pod({ items: ['rocket'] }, { identify: 'Cart' });

      cart$.items.push('fuel', origin('CheckoutButton'));

      expect(connection.send).toHaveBeenCalledWith(
        { type: 'pod/Cart [origin] CheckoutButton' },
        { Cart: { items: ['rocket', 'fuel'] } },
      );
    });

    it('shows the origin of a dispatch and keeps the action as the payload', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const counter$ = reducerPod(
        (count: number, action: { type: 'INCREMENT' }) =>
          action.type === 'INCREMENT' ? count + 1 : count,
        0,
        { identify: 'Counter' },
      );

      counter$.dispatch((type) => ({ type: type.INCREMENT }), origin('Toolbar'));

      expect(connection.send).toHaveBeenCalledWith(
        { type: 'reducerPod/Counter [origin] Toolbar', payload: { type: 'INCREMENT' } },
        { Counter: 1 },
      );
    });

    it('shows the labelled satellite that made a write as its origin', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const count$ = pod(2, { identify: 'Count' });
      const total$ = pod(0, { identify: 'Total' });

      satellite(() => total$.set(count$.get() * 10), { identify: 'Recalculate total' });

      expect(connection.send).toHaveBeenCalledWith(
        { type: 'pod/Total [origin] satellite/Recalculate total' },
        { Total: 20 },
      );
    });

    it('keeps the latest value of every labelled pod in the state tree', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const count$ = pod(0, { identify: 'Count' });
      const theme$ = pod('dark', { identify: 'Theme' });

      count$.set(1);
      theme$.set('light');

      expect(connection.send).toHaveBeenLastCalledWith(
        { type: 'pod/Theme' },
        { Count: 1, Theme: 'light' },
      );
    });

    it('builds a new state tree object for every change', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const count$ = pod(0, { identify: 'Count' });

      count$.set(1);
      count$.set(2);

      const [firstTree, secondTree] = connection.send.mock.calls.map((call) => call[1]);
      expect(firstTree).toEqual({ Count: 1 });
      expect(secondTree).toEqual({ Count: 2 });
      expect(firstTree).not.toBe(secondTree);
    });

    it('sends nothing for an unlabelled pod', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const count$ = pod(0);

      count$.set(1);

      expect(connection.send).not.toHaveBeenCalled();
    });

    it('sends satellite runs without changing the state tree', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();

      satellite(() => {}, { identify: 'Logger' });

      expect(connection.send).toHaveBeenCalledWith(
        { type: 'satellite/Logger', payload: { triggeredBy: [] } },
        {},
      );
    });

    it('sends onChange calls with the value and its trigger, without changing the state tree', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const count$ = pod(0, { identify: 'Count' });
      count$.onChange(() => {}, { identify: 'Count listener' });

      count$.set(5);

      expect(connection.send).toHaveBeenLastCalledWith(
        { type: 'onChange/Count listener', payload: { value: 5, triggeredBy: ['Count'] } },
        { Count: 5 },
      );
    });

    it('sends usePodValue updates with the selected value and an empty trigger list on a first report', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();

      emitInstrumentationEvent('usePodValue', 'Header', new Map(), 'Hello');

      expect(connection.send).toHaveBeenCalledWith(
        { type: 'usePodValue/Header', payload: { value: 'Hello', triggeredBy: [] } },
        {},
      );
    });

    it('sends a computed pod as computedPod/<label>, with its trigger, and adds it to the state tree', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const price$ = pod(10, { identify: 'Price' });
      const doubledPrice$ = pod(() => price$.get() * 2, { identify: 'Doubled price' });
      satellite(() => void doubledPrice$.get());

      price$.set(20);

      expect(connection.send).toHaveBeenLastCalledWith(
        { type: 'computedPod/Doubled price', payload: { triggeredBy: ['Price'] } },
        { Price: 20, 'Doubled price': 40 },
      );
    });

    it('sends a liftoff once it fires, with its value and trigger', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const fuel$ = pod(0, { identify: 'Fuel' });
      liftoff(
        () => fuel$.get() >= 100,
        () => {},
        { identify: 'Tanks full' },
      );
      connection.send.mockClear();

      fuel$.set(100);

      expect(connection.send).toHaveBeenLastCalledWith(
        { type: 'liftoff/Tanks full', payload: { value: true, triggeredBy: ['Fuel'] } },
        { Fuel: 100 },
      );
    });

    it('sends nothing for a liftoff whose options hold no label', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const ready$ = pod(false);
      liftoff(ready$, () => {}, {});

      ready$.set(true);

      expect(connection.send).not.toHaveBeenCalled();
    });

    it('names the hook that created a pod or satellite', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();

      emitInstrumentationEvent('pod', labelFromHook('usePod', 'Draft')!, undefined, 'hello');
      emitInstrumentationEvent('pod', labelFromHook('useSyncedPod', 'Flag')!, undefined, true);
      emitInstrumentationEvent('satellite', labelFromHook('useSatellite', 'Saver')!, new Map());
      emitInstrumentationEvent('Satellite', 'Header', new Map(), 'Hi');

      expect(connection.send.mock.calls).toEqual([
        [{ type: 'usePod/Draft' }, { Draft: 'hello' }],
        [{ type: 'useSyncedPod/Flag' }, { Draft: 'hello', Flag: true }],
        [
          { type: 'useSatellite/Saver', payload: { triggeredBy: [] } },
          { Draft: 'hello', Flag: true },
        ],
        [
          { type: 'Satellite/Header', payload: { value: 'Hi', triggeredBy: [] } },
          { Draft: 'hello', Flag: true },
        ],
      ]);
    });

    it('sends a reducerPod dispatch with the action as payload and updates the state tree', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const counter$ = reducerPod(
        (state: { count: number }, action: { type: 'increment' }) =>
          action.type === 'increment' ? { count: state.count + 1 } : state,
        { count: 0 },
        { identify: 'Counter' },
      );

      counter$.dispatch((type) => ({ type: type.increment }));

      expect(connection.send).toHaveBeenCalledTimes(1);
      expect(connection.send).toHaveBeenCalledWith(
        { type: 'reducerPod/Counter', payload: { type: 'increment' } },
        { Counter: { count: 1 } },
      );
    });

    it('sends asyncPod commits with the status and arguments, and updates the state tree', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const userPod$ = asyncPod((_userId: string) => new Promise<string>(() => {}), {
        identify: 'User',
      });

      void userPod$.fetch('user-1');

      expect(connection.send).toHaveBeenCalledWith(
        { type: 'asyncPod/User', payload: { status: 'loading', args: ['user-1'] } },
        { User: { data: undefined, error: undefined, isLoading: true, isReady: false } },
      );
    });
  });

  describe('disable()', () => {
    it('stops sending events', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      const count$ = pod(0, { identify: 'Count' });

      rocketStateReduxDevTools.disable();
      count$.set(1);

      expect(connection.send).not.toHaveBeenCalled();
      expect(rocketStateReduxDevTools.isEnabled()).toBe(false);
    });

    it('calls the extension disconnect() when it exists', () => {
      const { extension } = installFakeExtension();
      rocketStateReduxDevTools.enable();

      rocketStateReduxDevTools.disable();

      expect(extension.disconnect).toHaveBeenCalledTimes(1);
    });

    it('tolerates an extension without disconnect()', () => {
      installFakeExtension({ hasDisconnect: false });
      rocketStateReduxDevTools.enable();

      expect(() => rocketStateReduxDevTools.disable()).not.toThrow();
      expect(rocketStateReduxDevTools.isEnabled()).toBe(false);
    });

    it('is a no-op when the bridge was never enabled', () => {
      const { extension } = installFakeExtension();

      rocketStateReduxDevTools.disable();

      expect(extension.disconnect).not.toHaveBeenCalled();
    });

    it('starts from an empty state tree when enabled again', () => {
      const { connection } = installFakeExtension();
      rocketStateReduxDevTools.enable();
      pod(0, { identify: 'Count' }).set(1);
      rocketStateReduxDevTools.disable();

      rocketStateReduxDevTools.enable();
      pod('dark', { identify: 'Theme' }).set('light');

      expect(connection.send).toHaveBeenLastCalledWith({ type: 'pod/Theme' }, { Theme: 'light' });
    });
  });
});
