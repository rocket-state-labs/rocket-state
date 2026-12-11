import { afterEach, describe, expect, it, vi } from 'vitest';
import { MutationObserver, QueryClient, QueryObserver } from '@tanstack/query-core';
import { rocketStateMcp } from '../src/adapters';
import { reportQueryClient } from '../src/adapters/tanstack-query';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireBatch } from '../src/mcp/wire';
import { StageReader } from '../docs/.vitepress/theme/hub/stage/stageReader';
import { untilSent } from './helpers/mcpRequests';

/**
 * TanStack Query's live stage shows what an agent reads of its session, worked out in the
 * browser by `StageReader`. Its events have what Redux's have not (an origin, an action with
 * no change, a label that ends as the cache removes a query): this sends one such session to
 * the real server's store and to the reader, and expects the same events from both.
 */

const STARTING_NUMBER = 5151;
const stops: Array<() => void> = [];
const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe("TanStack Query's live stage reader", () => {
  it("holds the events the server holds, each as the server's list shows it", async () => {
    const server = new EventStore(STARTING_NUMBER);
    const reader = new StageReader(STARTING_NUMBER);
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      const batch = JSON.parse(init.body) as WireBatch;
      const wantsState = server.receive(batch);
      reader.receive(batch);
      return { ok: !wantsState, status: wantsState ? 409 : 204 };
    });
    rocketStateMcp.enable({ name: 'Stage' });
    const queryClient = new QueryClient();
    stops.push(reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true }));

    const observer = new QueryObserver(queryClient, {
      queryKey: ['orders'],
      queryFn: async () => {
        await wait(5);
        return ['Fuel cell'];
      },
      gcTime: 10,
    });
    const unmount = observer.subscribe(() => {});
    await wait(20);
    await new MutationObserver(queryClient, {
      mutationKey: ['login'],
      mutationFn: async (credentials: { password: string }) => credentials.password.length,
    }).mutate({ password: 'hunter2' });
    await queryClient.invalidateQueries({ queryKey: ['Orders'] });
    queryClient.setQueryData(['orders'], ['Antenna']);
    unmount();
    await wait(40);
    await untilSent();

    const listed = await callTool(server, 'list_events', { detail: 'changes', limit: 100 });
    expect(reader.readEvents()).toEqual(listed.events);
    // (So that the comparison is of something: every kind of event is there)
    const text = JSON.stringify(listed.events);
    expect(text).toContain('"origin":"setQueryData"');
    expect(text).toContain('"matched":0');
    expect(text).toContain('"ended":true');
    expect(text).toContain('"__type":"Redacted"');
  });
});
