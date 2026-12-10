import { pod } from 'rocket-state';

// Written sixty times a second by a timer (see App.tsx).
export const remainingMs$ = pod(120_000, { identify: 'Countdown (ms)' });

// What the screen shows. A computed pod that comes out equal wakes nobody, so the
// readers of this one run once a second however often `remainingMs$` is written.
export const secondsLeft$ = pod(() => Math.ceil(remainingMs$.get() / 1000));

// `shouldUpdate` decides whether a write is APPLIED (not merely whether readers are
// told). Here a sensor value ignores jitter: a reading within 5 of the stored one is
// dropped, so the pod keeps its value and nothing reacts.
export const altitude$ = pod(0, {
  identify: 'Altitude',
  shouldUpdate: (next, previous) => Math.abs(next - previous) >= 5,
});
