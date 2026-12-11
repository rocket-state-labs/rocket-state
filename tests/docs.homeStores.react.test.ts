import { afterEach, beforeEach, describe, it } from 'vitest';
import { sampleOf } from '../docs/.vitepress/theme/landing/stores/storeEvents';
import {
  cursorOnceReported,
  expectEventAfter,
  loadFreshLibrary,
  provideDocument,
  SAMPLES_FOLDER,
} from './helpers/homeStores';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

/**
 * The home page's code section, for React's own hooks: the component it shows is rendered,
 * its button clicked, and the event read back from a real server (`docs.homeStores.test.ts`
 * has the libraries that need no React). The origin is the component that made the call,
 * which React names from 19.1 (`captureOwnerStack`); on an older React the event is the same
 * without it.
 */

let server: McpServerUnderTest;
const cleanups: Array<() => void> = [];

beforeEach(async () => {
  loadFreshLibrary();
  cleanups.push(await provideDocument());
  server = await startMcpServerUnderTest();
});

afterEach(async () => {
  cleanups
    .splice(0)
    .reverse()
    .forEach((cleanup) => cleanup());
  await server.stop();
});

describe("the home page's code section shows what the server really holds", () => {
  it("for React's own hooks", async () => {
    const sample = sampleOf('react');
    const React = await import('react');
    // (The harness speaks to whichever React is installed, 16.8 to 19, and loads React DOM)
    // (`cleanup` is read in brackets: the suite of shortened names shortens it as a property)
    const harness = await import('./helpers/reactHarness');
    const { act, render } = harness;
    const cleanup = harness['cleanup'];
    const { rocketStateMcp } = await import('rocket-state/adapters');
    const { AddButton } = await import(`${SAMPLES_FOLDER}react`);
    rocketStateMcp.enable({ name: 'Orbit Supply', port: server.port });
    const { container } = render(React.createElement(AddButton));
    cleanups.push(() => {
      cleanup();
      rocketStateMcp.disable();
    });
    const cursor = await cursorOnceReported(server, sample.event.type);

    act(() => container.querySelector('button')?.click());

    const hasOwnerStack =
      typeof (React as { captureOwnerStack?: unknown }).captureOwnerStack === 'function';
    const { origin: _origin, ...withoutOrigin } = sample.event;
    await expectEventAfter(server, cursor, hasOwnerStack ? sample.event : withoutOrigin);
  });
});
