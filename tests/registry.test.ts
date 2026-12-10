import { describe, it, expect, vi, afterEach } from 'vitest';
import { restorePods } from '../src';

/**
 * The registry keeps module-level state (the set of modified pods and the lazily
 * created FinalizationRegistry). Each test stubs the globals it needs, then loads
 * a fresh copy of the whole library so that state starts empty.
 */
async function importFreshRocketState() {
  vi.resetModules();
  return import('../src');
}

/** Stands in for FinalizationRegistry so a test can play the garbage collector. */
function createFakeFinalizationRegistry() {
  const capturedCleanups: Array<(heldValue: unknown) => void> = [];
  const registeredHeldValues: unknown[] = [];
  class FakeFinalizationRegistry {
    constructor(cleanup: (heldValue: unknown) => void) {
      capturedCleanups.push(cleanup);
    }

    register(_target: object, heldValue: unknown): void {
      registeredHeldValues.push(heldValue);
    }
  }
  return { FakeFinalizationRegistry, capturedCleanups, registeredHeldValues };
}

describe('pod registry', () => {
  afterEach(() => {
    restorePods();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  describe('without WeakRef', () => {
    it('falls back to strong references and still restores modified pods', async () => {
      vi.stubGlobal('WeakRef', undefined);
      const rocketState = await importFreshRocketState();
      const count$ = rocketState.pod(0);
      count$.set(5);

      rocketState.restorePods();

      expect(count$.get()).toBe(0);
    });
  });

  describe('without FinalizationRegistry', () => {
    it('still registers and restores modified pods', async () => {
      vi.stubGlobal('FinalizationRegistry', undefined);
      const rocketState = await importFreshRocketState();
      const state$ = rocketState.pod({ count: 0 });
      state$.count.set(5);

      rocketState.restorePods();

      expect(state$.count.get()).toBe(0);
    });
  });

  describe('garbage collection cleanup', () => {
    it('creates one FinalizationRegistry and registers every modified pod with it', async () => {
      const { FakeFinalizationRegistry, capturedCleanups, registeredHeldValues } =
        createFakeFinalizationRegistry();
      vi.stubGlobal('FinalizationRegistry', FakeFinalizationRegistry);
      const rocketState = await importFreshRocketState();

      rocketState.pod(0).set(1);
      rocketState.pod('a').set('b');

      expect(capturedCleanups).toHaveLength(1);
      expect(registeredHeldValues).toHaveLength(2);
    });

    it('drops the registry entry of a pod once it has been garbage collected', async () => {
      const { FakeFinalizationRegistry, capturedCleanups, registeredHeldValues } =
        createFakeFinalizationRegistry();
      vi.stubGlobal('FinalizationRegistry', FakeFinalizationRegistry);
      const rocketState = await importFreshRocketState();
      const count$ = rocketState.pod(0);
      count$.set(5);

      // Simulate the engine reporting that the pod was collected
      const [finalizationCleanup] = capturedCleanups;
      finalizationCleanup(registeredHeldValues[0]);
      rocketState.restorePods();

      // The entry is gone, so restorePods() no longer reaches this pod
      expect(count$.get()).toBe(5);
    });
  });

  describe('dead weak references', () => {
    it('prunes a reference whose pod has been collected', async () => {
      const deref = vi.fn(() => undefined);
      class DeadWeakRef {
        deref = deref;
      }
      vi.stubGlobal('WeakRef', DeadWeakRef);
      const rocketState = await importFreshRocketState();
      const count$ = rocketState.pod(0);
      count$.set(5);

      rocketState.restorePods();
      rocketState.restorePods();

      // The first call found the reference dead and removed it; the second never saw it
      expect(deref).toHaveBeenCalledTimes(1);
      expect(count$.get()).toBe(5);
    });
  });
});
