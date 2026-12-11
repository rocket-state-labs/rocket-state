/**
 * Plays the home page's two stories against a real shop, built with a real state library and
 * reported by the real adapter to the real MCP server, and writes down what the server's tools
 * returned. The hero's scenes are drawn from those files only
 * (`docs/.vitepress/theme/landing/scene/fixtures/<library>.json`), and
 * `tests/docs.heroScenes.test.ts` fails if a scene shows something they do not hold.
 *
 * Each library's file (`<library>.capture.tsx`) builds the shop its own way and hands it to
 * `captureScenes()`, which does the rest the same way for every library:
 *
 *   boot     the shop is mounted, with the cart badge that reads the count once
 *   triage   get_state (keeps the cursor), a click on "Add to cart", wait_for_event since it
 *   fix      the badge that subscribes is swapped in, as a dev server swaps new code in
 *   feature  the coupon form is swapped in; get_state, "ORBIT10" typed and applied,
 *            wait_for_event since the cursor, and get_event of the event that moved the total
 *
 * The page is checked at each step too: the badge reads 0 after the click and 1 after the fix,
 * and the total goes from $40.00 to $36.00. A library whose shop does not behave as the story
 * says fails here, before any scene could claim it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { PassThrough } from 'node:stream';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React, { type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { expect } from 'vitest';
import { startMcpServer } from '../../../src/mcp/command';
import { recordedDevtoolsMessages, type DevtoolsMessage } from './devtoolsRecorder';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const fixturesDir = join(repoRoot, 'docs/.vitepress/theme/landing/scene/fixtures');
const rootRequire = createRequire(join(repoRoot, 'package.json'));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// ------------------------------------------------------------------ the shop

/** The one product, and the coupon the feature adds. */
export const FUEL_CELL = { id: 'fuel-cell', name: 'Fuel cell', price: 40 } as const;
export const COUPON = 'ORBIT10';
export const COUPON_RATE = 0.1;

/** A cart line, as every library's shop keeps it. */
export interface CartLine {
  id: string;
  name: string;
  price: number;
  qty: number;
}

export function formatMoney(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

/** The total of the lines, less the coupon's tenth when the coupon is ORBIT10. */
export function totalOf(lines: ReadonlyArray<CartLine>, coupon: string | null): number {
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
  return coupon === COUPON ? subtotal * (1 - COUPON_RATE) : subtotal;
}

/** Which version of the shop is on the page: before the fix, after it, and with the new form. */
export interface ShopProps {
  /** `once`: the cart badge reads the count once and never again (the bug). */
  badge: 'once' | 'subscribed';
  hasCouponForm: boolean;
}

/**
 * The page every library's shop renders: the same elements, so that the same clicks reach
 * them. The library's own components fill the slots.
 */
export function ShopPage(props: {
  addButton: React.ReactNode;
  badge: React.ReactNode;
  couponForm: React.ReactNode;
  total: React.ReactNode;
}) {
  return (
    <main>
      <header>{props.badge}</header>
      {props.addButton}
      {props.couponForm}
      {props.total}
    </main>
  );
}

/** A coupon field and its button; `onApply` gets what was typed. */
export function CouponFields(props: { onApply: (code: string) => void }) {
  const [code, setCode] = React.useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        props.onApply(code);
      }}
    >
      <input data-shop="coupon" value={code} onChange={(event) => setCode(event.target.value)} />
      <button type="submit" data-shop="apply">
        Apply
      </button>
    </form>
  );
}

// ------------------------------------------------------------- the MCP server

type ToolResult = Record<string, unknown>;

interface ServerUnderCapture {
  port: number;
  callTool(name: string, toolArguments: Record<string, unknown>): Promise<ToolResult>;
  stop(): Promise<void>;
}

async function startServer(): Promise<ServerUnderCapture> {
  const server = await startMcpServer({ port: 0, host: '127.0.0.1', usesStdio: false }, 'capture', {
    input: new PassThrough(),
    output: new PassThrough(),
    log: () => {},
  });
  let nextRequestId = 0;
  return {
    port: server.port,
    async callTool(name, toolArguments) {
      nextRequestId += 1;
      const response = await fetch(`http://127.0.0.1:${server.port}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: nextRequestId,
          method: 'tools/call',
          params: { name, arguments: toolArguments },
        }),
      });
      const { result } = (await response.json()) as {
        result: { structuredContent: ToolResult; isError: boolean; content: unknown };
      };
      if (result.isError) {
        throw new Error(`${name} refused: ${JSON.stringify(result.content)}`);
      }
      return result.structuredContent;
    },
    stop: () => server.stop(),
  };
}

// ------------------------------------------------------------------ the page

const pause = (milliseconds: number) =>
  new Promise<void>((resolveTimer) => setTimeout(resolveTimer, milliseconds));

/** Runs `work` in React's `act`, so that every render and effect it causes is done after it. */
async function inAct(work: () => void | Promise<void>): Promise<void> {
  await React.act(async () => {
    await work();
  });
}

function element(container: HTMLElement, name: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(`[data-shop="${name}"]`);
  if (found === null) {
    throw new Error(`The shop has no [data-shop="${name}"]`);
  }
  return found;
}

function textOf(container: HTMLElement, name: string): string {
  return element(container, name).textContent ?? '';
}

/** Types into a field the way a browser does: one letter at a time, each an input event. */
function typeInto(field: HTMLInputElement, text: string): void {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  for (let length = 1; length <= text.length; length += 1) {
    setValue?.call(field, text.slice(0, length));
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

// --------------------------------------------------------------- the capture

/** One call of a tool: what it was given, and what it returned. */
export interface ToolCall {
  tool: string;
  arguments: Record<string, unknown>;
  result: ToolResult;
}

/** What happened in one step of the session: the events the server holds, and the DevTools messages. */
export interface Step {
  events: ToolResult[];
  devtools: DevtoolsMessage[];
}

export interface CaptureSetup {
  /** The library's id in `LIBRARIES`. */
  library: string;
  /** The packages whose installed versions the fixture names. */
  packages: string[];
  /** Turns the session on with this port, makes the stores, and returns the shop. */
  start(port: number): { Shop: ComponentType<ShopProps>; stop(): void };
  /** What `get_state` reads before each action: the cart, and the coupon. */
  readPaths: { triage: string; feature: string };
  /** Which event of the feature's `wait_for_event` result is read with `get_event`. */
  eventToRead(events: ReadonlyArray<ToolResult>): ToolResult;
  /** How long `wait_for_event` keeps collecting after the first event. */
  settleMs?: number;
}

/** Waits until the server has held nothing new for a moment: the app has finished reporting. */
async function settle(server: ServerUnderCapture, since: string): Promise<string> {
  const result = await server.callTool('wait_for_event', { since, timeoutMs: 600, settleMs: 300 });
  return result.cursor as string;
}

function installedVersions(packages: ReadonlyArray<string>): Record<string, string> {
  return Object.fromEntries(
    packages.map((name) => {
      const manifest = rootRequire(`${name}/package.json`) as { version: string };
      return [name, manifest.version];
    }),
  );
}

export async function captureScenes(setup: CaptureSetup): Promise<void> {
  const settleMs = setup.settleMs ?? 300;
  const devtools = recordedDevtoolsMessages();
  const server = await startServer();
  const container = document.createElement('div');
  document.body.append(container);
  let root: Root | undefined;
  let stopShop: () => void = () => {};

  // What the server held and what DevTools was sent between two cursors
  let devtoolsSeen = 0;
  async function stepSince(cursor: string): Promise<Step> {
    const listed = await server.callTool('list_events', { since: cursor, limit: 100 });
    const step = { events: listed.events as ToolResult[], devtools: devtools.slice(devtoolsSeen) };
    devtoolsSeen = devtools.length;
    return step;
  }
  async function call(tool: string, toolArguments: Record<string, unknown>): Promise<ToolCall> {
    return { tool, arguments: toolArguments, result: await server.callTool(tool, toolArguments) };
  }
  async function mount(props: ShopProps, Shop: ComponentType<ShopProps>): Promise<void> {
    await inAct(() => {
      root ??= createRoot(container);
      root.render(<Shop {...props} />);
    });
  }

  try {
    const shop = setup.start(server.port);
    stopShop = shop.stop;

    // Boot: the shop on the page, with the badge that reads once
    await mount({ badge: 'once', hasCouponForm: false }, shop.Shop);
    const bootCursor = await settle(server, '0-0');
    const boot = await stepSince('0-0');

    // Triage: read the cart and keep the cursor, click, wait for what followed
    const triageRead = await call('get_state', { path: setup.readPaths.triage });
    const triageCursor = triageRead.result.cursor as string;
    await inAct(() => element(container, 'add').click());
    const badgeAfterClick = textOf(container, 'badge');
    const triageWait = await call('wait_for_event', { since: triageCursor, settleMs });
    const clickCursor = await settle(server, triageWait.result.cursor as string);
    const click = await stepSince(triageCursor);

    // The fix: the badge that subscribes, swapped in
    await mount({ badge: 'subscribed', hasCouponForm: false }, shop.Shop);
    const badgeAfterFix = textOf(container, 'badge');
    const fixCursor = await settle(server, clickCursor);
    const fix = await stepSince(clickCursor);

    // The feature: the coupon form, swapped in; read, type, apply, wait, read one event
    await mount({ badge: 'subscribed', hasCouponForm: true }, shop.Shop);
    const formCursor = await settle(server, fixCursor);
    const form = await stepSince(fixCursor);
    const totalBefore = textOf(container, 'total');
    const featureRead = await call('get_state', { path: setup.readPaths.feature });
    const featureCursor = featureRead.result.cursor as string;
    await inAct(() => typeInto(element(container, 'coupon') as HTMLInputElement, COUPON));
    await inAct(() => element(container, 'apply').click());
    const featureWait = await call('wait_for_event', { since: featureCursor, settleMs });
    await settle(server, featureWait.result.cursor as string);
    // (What an answer from a server rendered is on the page once React has flushed it)
    await inAct(() => {});
    const totalAfter = textOf(container, 'total');
    const apply = await stepSince(featureCursor);
    const eventToRead = setup.eventToRead(featureWait.result.events as ToolResult[]);
    const featureEvent = await call('get_event', { id: eventToRead.id });

    // The story holds on this page, or no scene may tell it
    expect(badgeAfterClick).toBe('0');
    expect(badgeAfterFix).toBe('1');
    expect(totalBefore).toBe(formatMoney(FUEL_CELL.price));
    expect(totalAfter).toBe(formatMoney(FUEL_CELL.price * (1 - COUPON_RATE)));
    expect(bootCursor).not.toBe('0-0');
    expect((triageWait.result.events as unknown[]).length).toBeGreaterThan(0);
    expect((featureWait.result.events as unknown[]).length).toBeGreaterThan(0);

    const fixture = {
      library: setup.library,
      capturedWith: installedVersions(setup.packages),
      screen: { badgeAfterClick, badgeAfterFix, totalBefore, totalAfter },
      steps: { boot, click, fix, form, apply },
      triage: { read: triageRead, wait: triageWait },
      feature: { read: featureRead, wait: featureWait, event: featureEvent },
    };
    mkdirSync(fixturesDir, { recursive: true });
    writeFileSync(
      join(fixturesDir, `${setup.library}.json`),
      `${JSON.stringify(fixture, null, 2)}\n`,
    );
  } finally {
    await inAct(() => root?.unmount());
    container.remove();
    stopShop();
    await pause(50);
    await server.stop();
  }
}
