import capture from './captured/capture.json' with { type: 'json' };
import type { Capture, CapturedEvent, CapturedRun } from '../capture.ts';

/**
 * The story of "The Best MCP Servers for React and TypeScript Developers", as its capture tells
 * it: a button stuck on "Saving..." after a save that failed (`stuck`), and the same app with the
 * failure path fixed (`fixed`). For each run: what the jsdom stand-in showed, the stand-in
 * server's request log, the two waits and the status `get_state` read. The cover, the drawing of
 * the stuck button and the figures are read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const STUCK: CapturedRun = CAPTURE.runs.stuck;
export const FIXED: CapturedRun = CAPTURE.runs.fixed;

interface Wait {
  events: CapturedEvent[];
  cursor: string;
  timedOut: boolean;
}

export interface StuckStory {
  /** The button before and after the click, as the page showed it: `button "Saving..." (disabled)`. */
  before: string;
  after: string;
  /** The stand-in server's request log: `POST /api/cart {"item":"fuel-cell"} -> 503`. */
  requests: string[];
  first: Wait;
  second: Wait;
  /** What the first event changed, as `status: "idle" → "saving"`. */
  changeLines: string[];
  /** What `get_state` returned for `Cart.status`. */
  status: unknown;
  /** How long the second wait waited, as its call asked. */
  secondTimeoutMs: number;
}

export function storyOf(run: CapturedRun): StuckStory {
  const screens = run.screen.filter((line) => line.startsWith('screen: ')).map((line) => line.replace(/^screen: /, ''));
  const waits = run.calls.filter((call) => call.tool === 'wait_for_event');
  const first = waits[0].result as Wait;
  const second = waits[1].result as Wait;
  return {
    before: screens[0] ?? '',
    after: screens[screens.length - 1] ?? '',
    requests: run.screen.filter((line) => line.startsWith('network: ')).map((line) => line.replace(/^network: /, '')),
    first,
    second,
    changeLines: first.events.flatMap((event) =>
      (event.changes ?? []).map((change) => `${change.path} ${JSON.stringify(change.before)} → ${JSON.stringify(change.after)}`),
    ),
    status: (run.calls.find((call) => call.tool === 'get_state')?.result as { state?: unknown } | undefined)?.state,
    secondTimeoutMs: Number((waits[1].args as { timeoutMs?: number }).timeoutMs ?? 0),
  };
}

export const STUCK_STORY = storyOf(STUCK);
export const FIXED_STORY = storyOf(FIXED);

/** The release the capture was made with, as the site names a version: `0.1 alpha`. */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

/** The text of a button as the page showed it: `Saving...` from `button "Saving..." (disabled)`. */
export function buttonText(screen: string): string {
  return /"([^"]*)"/.exec(screen)?.[1] ?? screen;
}

/** The figures the article's sentences read (`<Fact name="mcpservers.react" />`). */
export const FACTS: Record<string, string> = {
  react: CAPTURE.capturedWith.libraries.react,
  zustand: CAPTURE.capturedWith.libraries.zustand,
  release: releaseLabel(CAPTURE.capturedWith.release),
  version: CAPTURE.capturedWith.release,
  secondWaitSeconds: String(STUCK_STORY.secondTimeoutMs / 1000),
};
