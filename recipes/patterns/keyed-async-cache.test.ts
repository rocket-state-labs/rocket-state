import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restorePods } from 'rocket-state';
import { createAsyncCache } from './keyed-async-cache';

interface User {
  id: string;
  name: string;
}

describe('a cache of requests by key', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    restorePods();
  });

  function createUsers(freshFor = 1000) {
    const fetcher = vi.fn(async (id: string, _signal: AbortSignal): Promise<User> => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { id, name: `User ${id}` };
    });
    return { fetcher, users: createAsyncCache({ fetcher, freshFor, identify: 'User' }) };
  }

  it('loads each key once, however many ask for it', async () => {
    const { fetcher, users } = createUsers();

    const first$ = users.get('1');
    const again$ = users.get('1');
    await vi.advanceTimersByTimeAsync(10);

    expect(again$).toBe(first$);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(first$.data.get()).toEqual({ id: '1', name: 'User 1' });
  });

  it('keeps one result per key', async () => {
    const { users } = createUsers();

    const ada$ = users.get('1');
    const grace$ = users.get('2');
    await vi.advanceTimersByTimeAsync(10);

    expect(ada$.data.name.get()).toBe('User 1');
    expect(grace$.data.name.get()).toBe('User 2');
  });

  it('serves a fresh result without asking again, and asks again once it is stale', async () => {
    const { fetcher, users } = createUsers(1000);
    users.get('1');
    await vi.advanceTimersByTimeAsync(10);

    users.get('1');
    expect(fetcher).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000);
    const user$ = users.get('1');
    expect(fetcher).toHaveBeenCalledTimes(2);
    // The old result stays on screen while the new one loads
    expect(user$.data.get()).toEqual({ id: '1', name: 'User 1' });
    expect(user$.isLoading.get()).toBe(true);
  });

  it('asks again for the keys an invalidation names', async () => {
    const { fetcher, users } = createUsers();
    users.get('1');
    users.get('2');
    await vi.advanceTimersByTimeAsync(10);

    users.invalidate((id) => id === '2');
    await vi.advanceTimersByTimeAsync(10);

    expect(fetcher.mock.calls.map(([id]) => id)).toEqual(['1', '2', '2']);
  });

  it('aborts the request of a key that is removed', async () => {
    const { fetcher, users } = createUsers();
    users.get('1');
    const signal = fetcher.mock.calls[0][1];

    users.remove('1');

    expect(signal.aborted).toBe(true);
    expect(users.peek('1')).toBeUndefined();
  });

  it('caches by the whole key when the key is an object', async () => {
    const fetcher = vi.fn(async (query: { page: number; size: number }) => [query.page]);
    const pages = createAsyncCache({ fetcher, freshFor: 1000 });

    const first$ = pages.get({ page: 1, size: 20 });
    expect(pages.get({ page: 1, size: 20 })).toBe(first$);
    expect(pages.get({ page: 2, size: 20 })).not.toBe(first$);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
