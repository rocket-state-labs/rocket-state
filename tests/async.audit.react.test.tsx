import React, { type ComponentType, type ReactNode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { restorePods, type AsyncPod } from '../src';
import { onCancel } from '../src/async';
import { useAsyncPod } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/** React's `<Activity>`, which exists from React 19.2 on. */
const Activity = (
  React as unknown as {
    Activity?: ComponentType<{ mode: 'hidden' | 'visible'; children: ReactNode }>;
  }
).Activity;

type DeliveryPod = AsyncPod<string, [address?: string]>;

/**
 * A delivery pane without `initialArgs` (or with them), whose requests never
 * settle, inside an `<Activity>` the test hides and shows.
 */
function renderDeliveryPane(options: {
  initialArgs?: [address: string];
  resetOnUnmount?: boolean;
}) {
  const requested: Array<string | undefined> = [];
  let delivery$: DeliveryPod | undefined;
  function Delivery() {
    const owned$: DeliveryPod = useAsyncPod(
      (address?: string) => {
        requested.push(address);
        onCancel((reason) => {
          if (options.resetOnUnmount === true && reason.unmounted) {
            restorePods({ only: [owned$.state] });
          }
        });
        return new Promise<string>(() => {});
      },
      options.initialArgs === undefined ? undefined : { initialArgs: options.initialArgs },
    );
    delivery$ = owned$;
    return null;
  }
  const ActivityBoundary = Activity!;
  const paneIn = (mode: 'hidden' | 'visible') => (
    <ActivityBoundary mode={mode}>
      <Delivery />
    </ActivityBoundary>
  );
  const screen = render(paneIn('visible'));
  const show = (mode: 'hidden' | 'visible') => screen.rerender(paneIn(mode));
  return { requested, show, readPod: () => delivery$! };
}

describe.skipIf(Activity === undefined)(
  'useAsyncPod(): a pane that <Activity> hides and shows',
  () => {
    afterEach(() => {
      cleanup();
      restorePods();
    });

    it('starts nothing on reveal when it was reset while hidden', () => {
      const pane = renderDeliveryPane({});
      act(() => void pane.readPod().fetch('ops@example.test'));
      pane.show('hidden');

      act(() => restorePods({ only: [pane.readPod().state] }));
      pane.show('visible');

      expect(pane.requested).toEqual(['ops@example.test']);
      expect(pane.readPod().isLoading.get()).toBe(false);
    });

    it('starts nothing on reveal when its cancel function reset it as it was hidden', () => {
      const pane = renderDeliveryPane({ resetOnUnmount: true });
      act(() => void pane.readPod().fetch('ops@example.test'));
      pane.show('hidden');

      expect(pane.readPod().isLoading.get()).toBe(false);
      pane.show('visible');

      expect(pane.requested).toEqual(['ops@example.test']);
      expect(pane.readPod().isLoading.get()).toBe(false);
    });

    it('starts nothing on reveal when it has initialArgs and was reset while hidden', () => {
      const pane = renderDeliveryPane({ initialArgs: ['seed@example.test'] });
      act(() => void pane.readPod().fetch('ops@example.test'));
      pane.show('hidden');

      act(() => restorePods({ only: [pane.readPod().state] }));
      pane.show('visible');

      expect(pane.requested).toEqual(['seed@example.test', 'ops@example.test']);
      expect(pane.readPod().isLoading.get()).toBe(false);
    });

    it('repeats the remembered arguments on reveal when it was not reset', () => {
      const pane = renderDeliveryPane({});
      act(() => void pane.readPod().fetch('ops@example.test'));
      pane.show('hidden');
      pane.show('visible');

      expect(pane.requested).toEqual(['ops@example.test', 'ops@example.test']);
      expect(pane.readPod().isLoading.get()).toBe(true);
    });
  },
);
