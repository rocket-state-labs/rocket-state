import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restorePods } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import { poll, withRetry } from './polling-and-retry';

describe('polling and retrying', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    restorePods();
  });

  it('tries again after a failure and reports only the success', async () => {
    let calls = 0;
    const flaky = async (_signal: AbortSignal): Promise<string> => {
      calls += 1;
      if (calls < 3) {
        throw new Error('503');
      }
      return 'weather: clear';
    };
    const weather$ = asyncPod(withRetry(flaky, { delay: () => 100 }));

    void weather$.fetch();
    await vi.advanceTimersByTimeAsync(200);

    expect(calls).toBe(3);
    expect(weather$.data.get()).toBe('weather: clear');
    expect(weather$.error.get()).toBeUndefined();
  });

  it('gives up after the last retry, and then the error is reported', async () => {
    const failing = vi.fn(async (_signal: AbortSignal): Promise<string> => {
      throw new Error('503');
    });
    const weather$ = asyncPod(withRetry(failing, { retries: 2, delay: () => 100 }));

    void weather$.fetch();
    await vi.advanceTimersByTimeAsync(200);

    expect(failing).toHaveBeenCalledTimes(3);
    expect(weather$.error.get()).toEqual(new Error('503'));
  });

  it('does not retry an error it is told is final', async () => {
    const missing = vi.fn(async (_signal: AbortSignal): Promise<string> => {
      throw new Error('404');
    });
    const page$ = asyncPod(
      withRetry(missing, { shouldRetry: (error) => (error as Error).message !== '404' }),
    );

    void page$.fetch();
    await vi.advanceTimersByTimeAsync(0);

    expect(missing).toHaveBeenCalledTimes(1);
  });

  it('stops retrying when the request is cancelled', async () => {
    const failing = vi.fn(async (_signal: AbortSignal): Promise<string> => {
      throw new Error('503');
    });
    const weather$ = asyncPod(withRetry(failing, { delay: () => 100 }));

    void weather$.fetch();
    await vi.advanceTimersByTimeAsync(0);
    weather$.cancel();
    await vi.advanceTimersByTimeAsync(1000);

    expect(failing).toHaveBeenCalledTimes(1);
  });

  it('passes the arguments of fetch() on to the fetcher', async () => {
    const load = vi.fn(async (site: string, _signal: AbortSignal) => `weather at ${site}`);
    const weather$ = asyncPod(withRetry(load));

    await weather$.fetch('Kourou');

    expect(weather$.data.get()).toBe('weather at Kourou');
  });

  it('polls until it is stopped', async () => {
    let reading = 0;
    const telemetry$ = asyncPod(async () => (reading += 1), { initialArgs: [] });
    await vi.advanceTimersByTimeAsync(0);

    const stop = poll(telemetry$, 1000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(telemetry$.data.get()).toBe(4);

    stop();
    await vi.advanceTimersByTimeAsync(3000);
    expect(telemetry$.data.get()).toBe(4);
  });
});
