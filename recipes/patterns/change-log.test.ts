import { afterEach, describe, expect, it } from 'vitest';
import { origin, pod, restorePods, satellite } from 'rocket-state';
import { reducerPod } from 'rocket-state/reducer';
import { recordChanges } from './change-log';

describe('one log of every change', () => {
  let stopRecording = (): void => {};
  afterEach(() => {
    stopRecording();
    restorePods();
  });

  it('records each labelled write with its origin and the state after it', () => {
    const { log, stop } = recordChanges();
    stopRecording = stop;
    const cart$ = pod({ items: 0 }, { identify: 'Cart' });

    cart$.items.set(1, origin('AddToCartButton'));
    cart$.items.set(2);

    expect(log.map((record) => [record.type, record.origin, record.state.Cart])).toEqual([
      ['pod/Cart', 'AddToCartButton', { items: 1 }],
      ['pod/Cart', undefined, { items: 2 }],
    ]);
  });

  it('records reducer actions and the reactions a change woke', () => {
    const { log, stop } = recordChanges();
    stopRecording = stop;
    type Action = { type: 'increment' };
    const counter$ = reducerPod(
      (state: { count: number }, _action: Action) => ({ count: state.count + 1 }),
      { count: 0 },
      { identify: 'Counter' },
    );
    const [disconnect] = satellite(() => void counter$.count.get(), { identify: 'Count logger' });

    counter$.dispatch((type) => ({ type: type.increment }), origin('PlusButton'));

    expect(log.map((record) => record.type)).toEqual([
      'satellite/Count logger',
      'reducerPod/Counter',
      'satellite/Count logger',
    ]);
    expect(log[1].payload).toEqual({ type: 'increment' });
    expect(log[1].origin).toBe('PlusButton');
    // (What woke the reaction is named by the pod's label)
    expect((log[2].payload as { triggeredBy: string[] }).triggeredBy).toHaveLength(1);
    disconnect();
  });

  it('tells a listener as it happens, and stops when told', () => {
    const seen: string[] = [];
    const { stop } = recordChanges((record) => seen.push(record.type));
    const flag$ = pod(false, { identify: 'Flag' });
    flag$.set(true);

    stop();
    flag$.set(false);

    expect(seen).toEqual(['pod/Flag']);
  });
});
