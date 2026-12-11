import { describe, it, expect } from 'vitest';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';

/** An app whose users are in Redux, whose session is in Zustand, and whose tags are a `Set`. */
function createStore(): EventStore {
  const store = new EventStore(0);
  store.receive({
    session: { id: 'session-1', name: 'Shop', startedAt: 0 },
    first: 1,
    events: [],
    state: {
      Users: {
        list: [
          { id: 'u1', email: 'ada@example.com', note: `${'x'.repeat(200)}` },
          { id: 'u2', email: 'bob@example.com', note: '' },
        ],
      },
      Session: { userId: 'u1', since: { __type: 'Date', value: '2026-12-11T09:00:00Z' } },
      Tags: { __type: 'Set', value: ['sale', 'new'] },
      Owners: { __type: 'Map', value: [['ada@example.com', { since: 2020 }]] },
      'Catalog.preview': { title: 'Ada' },
    },
  });
  return store;
}

async function find(toolArguments: Record<string, unknown>) {
  return callTool(createStore(), 'find_in_state', toolArguments);
}

describe('find_in_state', () => {
  it('finds a value in every label, in any case, with the path to read it at', async () => {
    const result = await find({ text: 'ADA@example' });

    expect(result.matches).toEqual([
      { path: 'Users.list[0].email', on: 'value', value: 'ada@example.com' },
      { path: 'Owners.get("ada@example.com")', on: 'key', value: '{object with 1 keys}' },
    ]);
  });

  it('finds a key, and sums up the value under it', async () => {
    const result = await find({ text: 'userid', in: 'keys' });

    expect(result.matches).toEqual([{ path: 'Session.userId', on: 'key', value: 'u1' }]);
  });

  it('finds a label by its name, quoted as the other tools quote it', async () => {
    const result = await find({ text: 'catalog', in: 'keys' });

    expect(result.matches).toEqual([
      { path: '["Catalog.preview"]', on: 'key', value: '{object with 1 keys}' },
    ]);
  });

  it('matches values only, when asked to', async () => {
    const result = await find({ text: 'ada', in: 'values' });

    expect((result.matches as Array<{ path: string }>).map((match) => match.path)).toEqual([
      'Users.list[0].email',
      '["Catalog.preview"].title',
    ]);
  });

  it('finds a member of a Set, and the text a Date holds', async () => {
    expect((await find({ text: 'sale' })).matches).toEqual([
      { path: 'Tags.has("sale")', on: 'value', value: 'sale' },
    ]);
    expect((await find({ text: '2026-12' })).matches).toEqual([
      { path: 'Session.since', on: 'value', value: '2026-12-11T09:00:00Z' },
    ]);
  });

  it('passes over a member of a Set that no path can name', async () => {
    const store = new EventStore(0);
    store.receive({
      session: { id: 'session-1', name: 'Shop', startedAt: 0 },
      first: 1,
      events: [],
      state: { Tags: { __type: 'Set', value: [{ name: 'sale' }, 'sale'] } },
    });

    const result = await callTool(store, 'find_in_state', { text: 'sale' });

    expect(result.matches).toEqual([{ path: 'Tags.has("sale")', on: 'value', value: 'sale' }]);
  });

  it('passes over a tag that holds neither text nor entries', async () => {
    const store = new EventStore(0);
    store.receive({
      session: { id: 'session-1', name: 'Shop', startedAt: 0 },
      first: 1,
      events: [],
      state: {
        Bytes: { __type: 'Uint8Array', value: ['sale'] },
        Error: { __type: 'Error', value: { message: 'sale' } },
      },
    });

    expect((await callTool(store, 'find_in_state', { text: 'sale' })).matches).toEqual([]);
  });

  it('takes a regular expression', async () => {
    const result = await find({ pattern: '^u\\d$', in: 'values' });

    expect((result.matches as Array<{ path: string }>).map((match) => match.path)).toEqual([
      'Users.list[0].id',
      'Users.list[1].id',
      'Session.userId',
    ]);
  });

  it('searches inside one path only, when given one', async () => {
    const result = await find({ text: 'u1', path: 'Session' });

    expect(result.matches).toEqual([{ path: 'Session.userId', on: 'value', value: 'u1' }]);
  });

  it('says that nothing is at a path it is given that names nothing', async () => {
    await expect(find({ text: 'u1', path: 'Basket' })).rejects.toThrow('Nothing at "Basket"');
  });

  it('cuts a long value it shows', async () => {
    const [match] = (await find({ text: 'xxxx' })).matches as Array<{ value: string }>;

    expect(match.value).toBe(`${'x'.repeat(120)}… (+80 characters)`);
  });

  it('returns at most "maxResults" matches, and counts the rest', async () => {
    const result = await find({ text: 'u', in: 'values', maxResults: 1 });

    expect(result.matches).toHaveLength(1);
    expect(result.moreMatches).toBe(
      '2 more: raise "maxResults", or give "path" to search one part',
    );
  });

  it('refuses a regular expression that does not compile, and says why', async () => {
    await expect(find({ pattern: '(unclosed' })).rejects.toThrow(
      /^"pattern" is no regular expression: Invalid regular expression/,
    );
  });

  it('refuses a regular expression longer than two hundred characters', async () => {
    await expect(find({ pattern: 'a'.repeat(201) })).rejects.toThrow(
      '"pattern" may be at most 200 characters long',
    );
  });

  it('needs a text or a pattern, and not both', async () => {
    const message =
      'Give "text" (a part of a key or value) or "pattern" (a regular expression), one of them';
    await expect(find({})).rejects.toThrow(message);
    await expect(find({ text: 'a', pattern: 'a' })).rejects.toThrow(message);
  });

  it('refuses a place to search it does not know', async () => {
    await expect(find({ text: 'a', in: 'everywhere' })).rejects.toThrow(
      '"in" must be one of: keys, values, both',
    );
  });

  it('stops after two hundred thousand values, and says so', async () => {
    const store = new EventStore(0);
    store.receive({
      session: { id: 'session-1', name: 'Shop', startedAt: 0 },
      first: 1,
      events: [],
      state: { Big: Array.from({ length: 200_001 }, (_item, index) => index) },
    });

    const result = await callTool(store, 'find_in_state', { text: 'nowhere' });

    expect(result.searchStopped).toBe(
      'Stopped after 200000 values: give "path" to search one part',
    );
  });

  it('says that no app has reported, when none has', async () => {
    expect((await callTool(new EventStore(0), 'find_in_state', { text: 'a' })).connected).toBe(
      false,
    );
  });
});
