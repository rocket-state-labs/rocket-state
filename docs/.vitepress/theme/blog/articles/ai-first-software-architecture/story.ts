import capture from './captured/capture.json' with { type: 'json' };
import { DEFAULT_MCP_HOST } from '../../../../../../src/mcp/wire.ts';
import { callOf, type Capture, type CapturedChange, type CapturedRun } from '../capture.ts';

/**
 * The story of "Why AI-First Software Architecture Will Look Different", as its capture tells it:
 * the same three actions of a shopper on one checkout held four ways (one shared store with
 * anonymous writes, the same with named writes, two small stores, the same two domains as pods),
 * the events each returned to `wait_for_event`, and the product page's title after each write.
 */
export const CAPTURE = capture as unknown as Capture;

export interface ReportedEvent {
  id: number;
  msSinceSessionStart: number;
  type: string;
  action?: { type: string };
  origin?: string;
  triggeredBy?: string[];
  changes?: CapturedChange[];
}

export interface Shape {
  run: CapturedRun;
  events: ReportedEvent[];
  /** The product page's title after each write, as the app printed it. */
  titles: string[];
}

function shapeOf(name: string): Shape {
  const run = CAPTURE.runs[name];
  const events = (callOf(run, 'wait_for_event').result as { events: ReportedEvent[] }).events;
  const titles = run.screen.map((line) => line.replace(/^product page: /, ''));
  return { run, events, titles };
}

export const BEFORE = shapeOf('before-anon');
export const NAMED = shapeOf('before-named');
export const AFTER = shapeOf('after');
export const PODS = shapeOf('pods');

const lastOf = <Value>(list: Value[]) => list[list.length - 1];

/** The figures the article's sentences read (`<Fact name="architecture.brokenTitle" />`). */
export const FACTS: Record<string, string> = {
  firstTitle: BEFORE.titles[0],
  secondTitle: BEFORE.titles[1],
  brokenTitle: lastOf(BEFORE.titles),
  afterTitle: lastOf(AFTER.titles),
  host: DEFAULT_MCP_HOST,
  zustand: CAPTURE.capturedWith.libraries.zustand,
  release: CAPTURE.capturedWith.release,
  node: CAPTURE.capturedWith.node,
  namedAction: JSON.stringify({ action: lastOf(NAMED.events).action }).slice(1, -1),
};
