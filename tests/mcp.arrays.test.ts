import { describe, it, expect } from 'vitest';
import { findChanges } from '../src/mcp/changes';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';

/** A sorted list of a hundred users, as an entity adapter or a query cache keeps it. */
function users(...ids: string[]) {
  return ids.map((id) => ({ id, name: `User ${id}` }));
}

const HUNDRED_IDS = Array.from({ length: 100 }, (_item, index) => `u${index + 10}`);

describe('a list whose items have an id', () => {
  it('reports one item inserted at the front, not every position after it', () => {
    const { changes, moreChanges } = findChanges(
      'Users',
      users(...HUNDRED_IDS),
      users('u05', ...HUNDRED_IDS),
    );

    expect(changes).toEqual([
      { path: 'Users[0]', after: { id: 'u05', name: 'User u05' }, inserted: true },
    ]);
    expect(moreChanges).toBe(0);
  });

  it('leaves room for the other changes of the same write', () => {
    const before = { list: users(...HUNDRED_IDS), selected: 'u10' };
    const after = { list: users('u05', ...HUNDRED_IDS), selected: 'u05' };

    expect(findChanges('Shop', before, after).changes).toEqual([
      { path: 'Shop.list[0]', after: { id: 'u05', name: 'User u05' }, inserted: true },
      { path: 'Shop.selected', before: 'u10', after: 'u05' },
    ]);
  });

  it('reports an item removed from the middle at the position it had', () => {
    const { changes } = findChanges('Users', users('a', 'b', 'c', 'd'), users('a', 'c', 'd'));

    expect(changes).toEqual([
      { path: 'Users[1]', before: { id: 'b', name: 'User b' }, removed: true },
    ]);
  });

  it('reports a new order as one change, with the ids in each order', () => {
    const { changes } = findChanges('Users', users('a', 'b', 'c'), users('c', 'a', 'b'));

    expect(changes).toEqual([
      { path: 'Users', before: ['a', 'b', 'c'], after: ['c', 'a', 'b'], reordered: true },
    ]);
  });

  it('reports what changed inside an item that moved, at the position it has now', () => {
    const before = users('a', 'b', 'c');
    const after = [
      { id: 'x', name: 'User x' },
      ...users('a'),
      { id: 'b', name: 'Bea' },
      ...users('c'),
    ];

    expect(findChanges('Users', before, after).changes).toEqual([
      { path: 'Users[0]', after: { id: 'x', name: 'User x' }, inserted: true },
      { path: 'Users[2].name', before: 'User b', after: 'Bea' },
    ]);
  });

  it('tells items apart by a key when they have no id', () => {
    const before = [{ key: 'tea' }, { key: 'milk' }];
    const after = [{ key: 'milk' }];

    expect(findChanges('Basket', before, after).changes).toEqual([
      { path: 'Basket[0]', before: { key: 'tea' }, removed: true },
    ]);
  });

  it('is compared by position while every item stays where it was', () => {
    const { changes } = findChanges('Users', users('a', 'b'), [
      { id: 'a', name: 'Ada' },
      ...users('b', 'c'),
    ]);

    expect(changes).toEqual([
      { path: 'Users[0].name', before: 'User a', after: 'Ada' },
      { path: 'Users[2]', after: { id: 'c', name: 'User c' } },
    ]);
  });

  it('is compared by position when two items share an id', () => {
    const before = [{ id: 1 }, { id: 1, extra: true }];
    const after = [{ id: 0 }, ...before];

    expect(findChanges('List', before, after).moreChanges).toBe(0);
    expect(findChanges('List', before, after).changes.map((change) => change.path)).toEqual([
      'List[0].id',
      'List[1].extra',
      'List[2]',
    ]);
  });
});

describe('a list of primitives', () => {
  it('reports a value inserted at the front by its value', () => {
    expect(findChanges('Tags', ['b', 'c', 'd'], ['a', 'b', 'c', 'd']).changes).toEqual([
      { path: 'Tags[0]', after: 'a', inserted: true },
    ]);
  });

  it('reports a value removed from the middle by its value', () => {
    expect(findChanges('Tags', [1, 2, 3, 4], [1, 3, 4]).changes).toEqual([
      { path: 'Tags[1]', before: 2, removed: true },
    ]);
  });

  it('reports a new order as one change', () => {
    expect(findChanges('Tags', ['a', 'b', 'c'], ['c', 'b', 'a']).changes).toEqual([
      { path: 'Tags', before: ['a', 'b', 'c'], after: ['c', 'b', 'a'], reordered: true },
    ]);
  });

  it('reports a value changed in place at its position', () => {
    expect(findChanges('Tags', ['a', 'b', 'c'], ['a', 'x', 'c']).changes).toEqual([
      { path: 'Tags[1]', before: 'b', after: 'x' },
    ]);
  });

  it('matches a value that is in the list twice copy by copy', () => {
    expect(findChanges('Tags', ['a', 'a', 'b'], ['x', 'a', 'a', 'b']).changes).toEqual([
      { path: 'Tags[0]', after: 'x', inserted: true },
    ]);
  });
});

describe('a list compared by its items, as an agent reads it', () => {
  function createStoreWithUsers(): EventStore {
    const store = new EventStore(0);
    const session = { id: 'session-1', name: 'Shop', startedAt: 0 };
    store.receive({
      session,
      first: 1,
      events: [
        { at: 1, source: 'redux', identify: 'Users', value: users('b', 'c') },
        { at: 2, source: 'redux', identify: 'Users', value: users('a', 'b', 'c') },
      ],
    });
    return store;
  }

  it('lists the inserted item by the path get_state reads it at', async () => {
    const store = createStoreWithUsers();

    const listed = await callTool(store, 'list_events', { detail: 'changes' });
    const [, insert] = listed.events as Array<{ changes: Array<{ path: string }> }>;
    const read = await callTool(store, 'get_state', { path: insert.changes[0].path });

    expect(insert.changes).toEqual([
      { path: 'Users[0]', after: { id: 'a', name: 'User a' }, inserted: true },
    ]);
    expect(read.state).toEqual({ id: 'a', name: 'User a' });
  });

  it('shows the marks in get_event', async () => {
    const event = await callTool(createStoreWithUsers(), 'get_event', { id: 2 });

    expect(event.changes).toEqual([
      { path: 'Users[0]', after: { id: 'a', name: 'User a' }, inserted: true },
    ]);
  });
});
