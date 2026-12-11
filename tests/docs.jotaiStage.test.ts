import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireBatch } from '../src/mcp/wire';
import { StageReader } from '../docs/.vitepress/theme/hub/stage/stageReader';
import type { StageApp } from '../docs/.vitepress/theme/hub/stage/runStage';
import {
  COUPON_CHECK_MILLISECONDS,
  createJotaiStageApp,
} from '../docs/.vitepress/theme/libraries/jotai/jotaiStageApp';
import { untilSent } from './helpers/mcpRequests';

// (The stage's app imports the adapter as an app does; here it is the source, as on the site)
vi.mock('rocket-state/adapters/jotai', () => import('../src/adapters/jotai'));

/**
 * Jotai's live stage (`theme/libraries/jotai/`) runs a Jotai store and the real adapter in the
 * page, and the setup page tells the reader what each of its buttons reports. These tests press
 * every button, send what the session sent to the real server's store and to the stage's
 * reader, and check both: the stage shows what the server would, and what the page says.
 */

const STARTING_NUMBER = 5216;

/** The events of the start: one per atom, and the async Discount once more as it resolves. */
const FIRST_EVENTS = 7;

let app: StageApp | undefined;

afterEach(() => {
  app?.stop();
  app = undefined;
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Starts the stage's app in a session whose requests reach the server's store and the reader. */
async function startStage() {
  const server = new EventStore(STARTING_NUMBER);
  const reader = new StageReader(STARTING_NUMBER);
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const batch = JSON.parse(init.body) as WireBatch;
    const wantsState = server.receive(batch);
    reader.receive(batch);
    return { ok: !wantsState, status: wantsState ? 409 : 204 };
  });
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  const views: string[] = [];
  app = createJotaiStageApp(() => {
    views.push(JSON.stringify(app?.readView()));
  });
  await untilSent();
  await untilSent();
  const listed = async () =>
    (await callTool(server, 'list_events', { detail: 'changes', limit: 100 })).events as Array<
      Record<string, unknown>
    >;
  return { app, reader, listed, views };
}

describe("Jotai's live stage", () => {
  it('reports every atom as it starts, one label each', async () => {
    const { reader, listed } = await startStage();

    const events = await listed();
    expect(events.map((event) => event.type)).toEqual([
      'jotai/Cart',
      'jotai/Total',
      'jotai/Coupon',
      'jotai/Discount',
      'jotai/Session',
      'jotai/Checklist',
      'jotai/Discount',
    ]);
    // (An async atom is first its promise, then what it resolved to: no coupon, no discount)
    expect(events[6]).toMatchObject({
      changes: [{ path: 'Discount', before: { __type: 'Promise' }, after: 0 }],
    });
    expect(reader.readEvents()).toEqual(events);
  });

  it('names the write of AddToCart on Cart and on Total, which is derived from it', async () => {
    const { app: stage, reader, listed } = await startStage();
    stage.act('fuel');
    await untilSent();

    const events = (await listed()).slice(FIRST_EVENTS);
    expect(events).toMatchObject([
      {
        type: 'jotai/Cart',
        action: { type: 'AddToCart', args: ['fuel-cell'] },
        changes: [{ path: 'Cart[0]', after: 'fuel-cell' }],
      },
      {
        type: 'jotai/Total',
        action: { type: 'AddToCart', args: ['fuel-cell'] },
        changes: [{ path: 'Total', before: 0, after: 40 }],
      },
    ]);
    expect(reader.readEvents()).toEqual(await listed());
  });

  it('shows the async Discount as a promise with the write, then its value with none', async () => {
    const { app: stage, reader, listed } = await startStage();
    stage.act('coupon');
    await untilSent();
    expect((await listed()).slice(FIRST_EVENTS)).toMatchObject([
      {
        type: 'jotai/Coupon',
        action: { type: 'Coupon' },
        changes: [{ path: 'Coupon', after: 'ORBIT10' }],
      },
      {
        type: 'jotai/Discount',
        action: { type: 'Coupon' },
        changes: [{ path: 'Discount', before: 0, after: { __type: 'Promise' } }],
      },
    ]);

    await new Promise((resolve) => setTimeout(resolve, COUPON_CHECK_MILLISECONDS + 50));
    await untilSent();
    const settled = (await listed()).slice(FIRST_EVENTS + 2);
    expect(settled).toEqual([
      expect.objectContaining({
        type: 'jotai/Discount',
        changes: [{ path: 'Discount', before: { __type: 'Promise' }, after: 10 }],
      }),
    ]);
    expect(settled[0]).not.toHaveProperty('action');
    expect(stage.readView()).toContainEqual({ name: 'Discount', value: '10% off' });
    expect(reader.readEvents()).toEqual(await listed());
  });

  it('redacts the token, in the arguments of SignIn and in Session', async () => {
    const { app: stage, reader, listed } = await startStage();
    stage.act('signIn');
    await untilSent();

    expect((await listed()).slice(FIRST_EVENTS)).toEqual([
      expect.objectContaining({
        type: 'jotai/Session',
        action: { type: 'SignIn', args: [{ user: 'ada', accessToken: { __type: 'Redacted' } }] },
        changes: [{ path: 'Session.user', before: null, after: 'ada' }],
      }),
    ]);
    expect(reader.readEvents()).toEqual(await listed());
  });

  it('reads the steps of splitAtom through, and names the write of TickStep', async () => {
    const { app: stage, reader, listed } = await startStage();
    stage.act('tick');
    await untilSent();

    expect((await listed()).slice(FIRST_EVENTS)).toEqual([
      expect.objectContaining({
        type: 'jotai/Checklist',
        action: { type: 'TickStep', args: [0] },
        changes: [{ path: 'Checklist[0].done', before: false, after: true }],
      }),
    ]);
    expect(stage.readView()).toContainEqual({ name: 'Checklist', value: '1 of 2 done' });
    expect(reader.readEvents()).toEqual(await listed());
  });

  it("reports what Total's read throws for the mystery crate, and the app goes on", async () => {
    const { app: stage, reader, listed } = await startStage();
    expect(() => stage.act('crate')).not.toThrow();
    await untilSent();

    expect((await listed()).slice(FIRST_EVENTS + 1)).toEqual([
      expect.objectContaining({
        type: 'jotai/Total',
        action: { type: 'AddToCart', args: ['mystery-crate'] },
        changes: [
          {
            path: 'Total',
            before: 0,
            after: {
              __type: 'Error',
              value: "TypeError: Cannot read properties of undefined (reading 'amount')",
            },
          },
        ],
      }),
    ]);
    expect(stage.readView()).toContainEqual({ name: 'Total', value: 'cannot be read' });
    expect(reader.readEvents()).toEqual(await listed());
  });

  it('ends every label when it stops', async () => {
    const { app: stage, listed } = await startStage();
    stage.stop();
    app = undefined;
    await untilSent();

    expect((await listed()).slice(FIRST_EVENTS).map((event) => [event.type, event.ended])).toEqual([
      ['jotai/Cart', true],
      ['jotai/Total', true],
      ['jotai/Coupon', true],
      ['jotai/Discount', true],
      ['jotai/Session', true],
      ['jotai/Checklist', true],
    ]);
  });
});
