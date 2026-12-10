import { afterEach, describe, expect, it, vi } from 'vitest';
import { launchPods, pod, restorePods, satellite } from 'rocket-state';
import { linked } from './two-way-computed';

describe('a derived value you can also write', () => {
  afterEach(() => {
    restorePods();
  });

  it('reads through to its source and writes back to it', () => {
    const celsius$ = pod(100);
    const fahrenheit$ = linked(
      () => (celsius$.get() * 9) / 5 + 32,
      (fahrenheit) => celsius$.set(((fahrenheit - 32) * 5) / 9),
    );

    expect(fahrenheit$.get()).toBe(212);
    fahrenheit$.set(32);
    expect(celsius$.get()).toBe(0);
    fahrenheit$.set((previous) => previous + 18);
    expect(celsius$.get()).toBe(10);
  });

  it('is followed by a satellite like any pod, once for a write to two sources', () => {
    const name$ = pod({ first: 'Ada', last: 'Lovelace' });
    const fullName$ = linked(
      () => `${name$.first.get()} ${name$.last.get()}`,
      (fullName) => {
        const [first, ...rest] = fullName.split(' ');
        launchPods(() => {
          name$.first.set(first);
          name$.last.set(rest.join(' '));
        });
      },
    );
    const seen: string[] = [];
    const reads = vi.fn(() => void seen.push(fullName$.get()));
    const [stop] = satellite(reads);

    fullName$.set('Grace Hopper');

    expect(seen).toEqual(['Ada Lovelace', 'Grace Hopper']);
    expect(name$.get()).toEqual({ first: 'Grace', last: 'Hopper' });
    stop();
  });
});
