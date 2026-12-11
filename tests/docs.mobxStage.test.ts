import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireBatch } from '../src/mcp/wire';
import type { StageApp } from '../docs/.vitepress/theme/hub/stage/runStage';
import { StageReader } from '../docs/.vitepress/theme/hub/stage/stageReader';
import {
  COUPON_ANSWER_MILLISECONDS,
  createMobxStageApp,
} from '../docs/.vitepress/theme/libraries/mobx/mobxStageApp';
import { untilSent } from './helpers/mcpRequests';

// The stage's app imports the adapter as an app does; the site's build points that at `src/`
vi.mock('rocket-state/adapters/mobx', () => import('../src/adapters/mobx'));

/**
 * MobX's live stage (`docs/.vitepress/theme/libraries/mobx/`) shows what an agent reads of
 * its session, worked out in the browser by `StageReader`. Here every button of the stage's
 * app is pressed with the real session, the same requests go to the real server's store and to
 * the reader, and both must hold the same events: the stage shows only what the server would.
 */

const STARTING_NUMBER = 5212;

let app: StageApp | undefined;

afterEach(() => {
  app?.stop();
  app = undefined;
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Hands every request the session makes to the real server's store and to the stage's reader. */
function receiveInBoth() {
  const server = new EventStore(STARTING_NUMBER);
  const reader = new StageReader(STARTING_NUMBER);
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const batch = JSON.parse(init.body) as WireBatch;
    const wantsState = server.receive(batch);
    reader.receive(batch);
    return { ok: !wantsState, status: wantsState ? 409 : 204 };
  });
  return { server, reader };
}

describe("MobX's live stage", () => {
  it('shows the events the server holds, for every button of its app', async () => {
    // (MobX prints what the stage's reaction throws for the mystery crate)
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { server, reader } = receiveInBoth();
    rocketStateMcp.enable({ name: 'Orbit Supply' });
    app = createMobxStageApp(() => {});
    await untilSent();

    for (const control of app.controls) {
      await app.act(control.id);
      await untilSent();
    }
    await new Promise((resolve) => setTimeout(resolve, COUPON_ANSWER_MILLISECONDS + 100));
    await untilSent();

    const listed = await callTool(server, 'list_events', { detail: 'changes', limit: 100 });
    expect(reader.readEvents()).toEqual(listed.events);
    // (So that the comparison is of something: every kind of event the stage shows is there)
    const text = JSON.stringify(listed.events);
    expect(text).toContain('"via":["updateTotal"]');
    expect(text).toContain('"step":1');
    expect(text).toContain('"Shop.amountDue"');
    expect(text).toContain('"accessToken":{"__type":"Redacted"}');
    expect(text).toContain('"type":"error/mobx reaction"');
    expect(text).not.toContain('tok_4f9c2e71');
  });

  it('shows what its app shows, as its actions change it', async () => {
    captureNothing();
    rocketStateMcp.enable({ name: 'Orbit Supply' });
    const shown: string[] = [];
    app = createMobxStageApp(() => {
      shown.push((app as StageApp).readView()[1].value);
    });
    await app.act('fuel');
    await app.act('shield');

    expect(app.readView()).toEqual([
      { name: 'Cart', value: 'fuel-cell, heat-shield' },
      { name: 'Amount due', value: '$160' },
      { name: 'Coupon', value: 'none' },
      { name: 'Signed in', value: 'no' },
    ]);
    expect(shown).toEqual(['$40', '$160']);
  });
});

/** A session whose requests go nowhere. */
function captureNothing() {
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 204 }));
}
