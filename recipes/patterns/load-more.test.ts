import { afterEach, describe, expect, it, vi } from 'vitest';
import { restorePods } from 'rocket-state';
import { createFeed, type Page } from './load-more';

/** Three pages of two numbers each. */
const loadNumbers = vi.fn(async (cursor: number | undefined): Promise<Page<number, number>> => {
  const start = cursor ?? 0;
  return { items: [start, start + 1], next: start + 2 < 6 ? start + 2 : undefined };
});

describe('an endless list', () => {
  afterEach(() => {
    loadNumbers.mockClear();
    restorePods();
  });

  it('adds each page to the ones before it, and knows when there is no more', async () => {
    const feed = createFeed(loadNumbers);

    await feed.loadMore();
    await feed.loadMore();
    expect(feed.state$.items.get()).toEqual([0, 1, 2, 3]);
    expect(feed.state$.hasMore.get()).toBe(true);

    await feed.loadMore();
    await feed.loadMore();
    expect(feed.state$.items.get()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(feed.state$.hasMore.get()).toBe(false);
    expect(loadNumbers).toHaveBeenCalledTimes(3);
  });

  it('loads a page once when asked twice in a row', async () => {
    const feed = createFeed(loadNumbers);

    await Promise.all([feed.loadMore(), feed.loadMore()]);

    expect(loadNumbers).toHaveBeenCalledTimes(1);
    expect(feed.state$.items.get()).toEqual([0, 1]);
  });

  it('keeps what it has when a page fails, and tries that page again', async () => {
    let shouldFail = true;
    const feed = createFeed(async (cursor: number | undefined) => {
      if (cursor === 2 && shouldFail) {
        throw new Error('offline');
      }
      return loadNumbers(cursor);
    });
    await feed.loadMore();

    await feed.loadMore();
    expect(feed.state$.get()).toMatchObject({ items: [0, 1], isLoading: false, hasMore: true });
    expect(feed.state$.error.get()).toEqual(new Error('offline'));

    shouldFail = false;
    await feed.loadMore();
    expect(feed.state$.items.get()).toEqual([0, 1, 2, 3]);
  });

  it('drops a page that arrives after a reset', async () => {
    let finish: (page: Page<number, number>) => void = () => {};
    const feed = createFeed(
      () => new Promise<Page<number, number>>((resolve) => (finish = resolve)),
    );
    const loading = feed.loadMore();

    feed.reset();
    finish({ items: [1, 2], next: undefined });
    await loading;

    expect(feed.state$.get()).toEqual({
      items: [],
      isLoading: false,
      hasMore: true,
      error: undefined,
    });
  });
});
