// page.tsx: the shop's page mounted in jsdom (a browser simulation for Node) under React, in one
// of the five ways the article runs it, with its session on in development.
import { JSDOM } from 'jsdom';
import type { ComponentType } from 'react';
import { QueryClientProvider, focusManager } from '@tanstack/react-query';
import { rocketStateMcp } from 'rocket-state/adapters';
import { makeClient } from './client.ts';
import { makeServer, type Server, type ServerOptions } from './server.ts';
import { Stock as FixedStock } from './stock.tsx';
import { Stock as TypoStock } from './stock-typo.tsx';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

interface Variant {
  Stock: ComponentType<{ server: Server; staleTime?: number }>;
  server: ServerOptions;
  staleTime: number;
}

/** The five ways: the typo, the typo with TanStack's default staleTime (0), the server's lagging read, refused, and fixed. */
export const VARIANTS: Record<string, Variant> = {
  typo: { Stock: TypoStock, server: {}, staleTime: 30_000 },
  defaultStale: { Stock: TypoStock, server: {}, staleTime: 0 },
  lagging: { Stock: FixedStock, server: { readLagsBehindWrite: true }, staleTime: 30_000 },
  soldOut: { Stock: FixedStock, server: { soldOut: true }, staleTime: 30_000 },
  fixed: { Stock: FixedStock, server: {}, staleTime: 30_000 },
};

export async function mountPage(variantName: string) {
  const variant = VARIANTS[variantName];
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:5173/' });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const document = dom.window.document;
  const queryClient = makeClient();
  const server = makeServer(variant.server);
  const root = createRoot(document.getElementById('root') as HTMLElement);
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <variant.Stock server={server} staleTime={variant.staleTime} />
      </QueryClientProvider>,
    );
  });
  const text = (testId: string) =>
    document.querySelector(`[data-testid="${testId}"]`)?.textContent ?? '';
  return {
    /** What the page shows: the badge, and the note under it when there is one. */
    screen: () => `${text('badge')} ${text('note')}`.trim(),
    async pause(milliseconds: number) {
      await act(async () => {
        await new Promise((done) => setTimeout(done, milliseconds));
      });
    },
    async click(testId: string) {
      await act(async () => {
        document
          .querySelector(`[data-testid="${testId}"]`)
          ?.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
      });
    },
    /** The window loses focus and regains it: a person switches tabs and comes back. */
    async refocus() {
      await act(async () => {
        focusManager.setFocused(false);
      });
      await act(async () => {
        focusManager.setFocused(true);
      });
    },
    async close() {
      await act(async () => {
        root.unmount();
      });
      queryClient.clear();
      dom.window.close();
    },
  };
}
