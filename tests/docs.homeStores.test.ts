import { afterEach, beforeEach, describe, it } from 'vitest';
import { sampleOf } from '../docs/.vitepress/theme/landing/stores/storeEvents';
import {
  cursorOnceReported,
  expectEventAfter,
  loadFreshLibrary,
  SAMPLES_FOLDER,
} from './helpers/homeStores';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

// Every file the section shows, named here so that `pnpm typecheck` checks each against the
// library's source and the real third-party library. The tests below load them by a name made
// at run time, which the checker does not follow. The two that turn the session on are checked,
// never run: each would reach for the usual port, where the server under test is not.
export type SamplesTheSectionShows = [
  typeof import('../docs/.vitepress/theme/landing/stores/samples/session'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/sessionWithPods'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/rocket'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/redux'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/zustand'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/mobx'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/valtio'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/jotai'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/recoil'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/legend-state'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/xstate'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/tanstack-query'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/react'),
  typeof import('../docs/.vitepress/theme/landing/stores/samples/other'),
];

/**
 * The home page's code section shows one file per library, and beside it the event the MCP
 * server holds after one call (`landing/stores/storeEvents.ts`). Each test here runs that file
 * as it is, against a real server, makes that call, and reads the event back as an agent does.
 * React's hooks and Recoil, which need a React to render, are in the `.tsx` files beside this one.
 */

let server: McpServerUnderTest;
let stopSession: () => void = () => {};

beforeEach(async () => {
  loadFreshLibrary();
  server = await startMcpServerUnderTest();
});

afterEach(async () => {
  stopSession();
  await server.stop();
});

/** Turns the session on as the sample's app does, with the port of the server under test. */
async function startSession(kind: 'adapters' | 'pods'): Promise<void> {
  if (kind === 'pods') {
    const { rocketStateReduxDevTools } = await import('rocket-state/devtools');
    rocketStateReduxDevTools.enable({ mcp: { port: server.port } });
    stopSession = () => rocketStateReduxDevTools.disable();
    return;
  }
  const { rocketStateMcp } = await import('rocket-state/adapters');
  rocketStateMcp.enable({ name: 'Orbit Supply', port: server.port });
  stopSession = () => rocketStateMcp.disable();
}

describe("the home page's code section shows what the server really holds", () => {
  it('for pods', async () => {
    const sample = sampleOf('rocket');
    await startSession(sample.session);
    const { addToCart, cart$ } = await import(`${SAMPLES_FOLDER}rocket`);
    // A pod reports from its first write, which carries its whole value: the app has written it once
    cart$.items.set([]);
    const cursor = await cursorOnceReported(server, 'pod/Cart');

    addToCart('fuel-cell');

    await expectEventAfter(server, cursor, sample.event);
  });

  it('for Redux Toolkit', async () => {
    const sample = sampleOf('redux');
    await startSession(sample.session);
    const { added, store } = await import(`${SAMPLES_FOLDER}redux`);
    const cursor = await cursorOnceReported(server, 'redux/Shop');

    store.dispatch(added('fuel-cell'));

    await expectEventAfter(server, cursor, sample.event);
  });

  it('for Zustand', async () => {
    const sample = sampleOf('zustand');
    await startSession(sample.session);
    const { useCart } = await import(`${SAMPLES_FOLDER}zustand`);
    const cursor = await cursorOnceReported(server, 'zustand/Cart');

    useCart.getState().add('fuel-cell');

    await expectEventAfter(server, cursor, sample.event);
  });

  it('for MobX', async () => {
    const sample = sampleOf('mobx');
    await startSession(sample.session);
    const { cart } = await import(`${SAMPLES_FOLDER}mobx`);
    const cursor = await cursorOnceReported(server, 'mobx/Cart');

    cart.add('fuel-cell');

    await expectEventAfter(server, cursor, sample.event);
  });

  it('for Valtio', async () => {
    const sample = sampleOf('valtio');
    await startSession(sample.session);
    const { cart } = await import(`${SAMPLES_FOLDER}valtio`);
    const cursor = await cursorOnceReported(server, 'valtio/Cart');

    cart.items.push('fuel-cell');

    await expectEventAfter(server, cursor, sample.event);
  });

  it('for Jotai', async () => {
    const sample = sampleOf('jotai');
    await startSession(sample.session);
    const { addToCartAtom } = await import(`${SAMPLES_FOLDER}jotai`);
    const { getDefaultStore } = await import('jotai');
    const cursor = await cursorOnceReported(server, 'jotai/Cart');

    getDefaultStore().set(addToCartAtom, 'fuel-cell');

    await expectEventAfter(server, cursor, sample.event);
  });

  it('for Legend-State', async () => {
    const sample = sampleOf('legend-state');
    await startSession(sample.session);
    const { cart$ } = await import(`${SAMPLES_FOLDER}legend-state`);
    const cursor = await cursorOnceReported(server, 'legend/Cart');

    cart$.items.push('fuel-cell');

    await expectEventAfter(server, cursor, sample.event);
  });

  it('for XState', async () => {
    const sample = sampleOf('xstate');
    await startSession(sample.session);
    const { cart } = await import(`${SAMPLES_FOLDER}xstate`);
    const cursor = await cursorOnceReported(server, 'xstate/Cart');

    cart.send({ type: 'ADD', item: 'fuel-cell' });

    await expectEventAfter(server, cursor, sample.event);
  });

  it('for TanStack Query', async () => {
    const sample = sampleOf('tanstack-query');
    await startSession(sample.session);
    const { queryClient } = await import(`${SAMPLES_FOLDER}tanstack-query`);
    queryClient.setQueryData(['cart'], ['fuel-cell']);
    const cursor = await cursorOnceReported(server, sample.event.type);

    await queryClient.invalidateQueries({ queryKey: ['cart'] });

    await expectEventAfter(server, cursor, sample.event);
  });

  it('for any other store', async () => {
    const sample = sampleOf('other');
    await startSession(sample.session);
    const { cart } = await import(`${SAMPLES_FOLDER}other`);
    const cursor = await cursorOnceReported(server, 'store/Cart');

    cart.add('fuel-cell');

    await expectEventAfter(server, cursor, sample.event);
  });
});
