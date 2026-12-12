/**
 * What `pnpm docs:blog-captures` writes for an article (`<slug>/captured/capture.json`), as types,
 * and the readings every article makes of it. A capture holds what the MCP server built from this
 * repository returned, unedited: an article's drawings and figures are read from it, never typed.
 */
export interface CapturedChange {
  path: string;
  before?: unknown;
  after?: unknown;
}

export interface CapturedEvent {
  id: number;
  msSinceSessionStart: number;
  type: string;
  action?: { type: string };
  changes?: CapturedChange[];
}

export interface CapturedCall {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
}

export interface CapturedRun {
  name: string;
  /** The app the run started, in `recipes/`. */
  app: string;
  /** What the app printed, line by line. */
  screen: string[];
  calls: CapturedCall[];
}

export interface Capture {
  article: string;
  capturedWith: {
    /** The version in package.json when it was captured: `pnpm docs:check` compares it. */
    release: string;
    /** The server's own name and version, as it answered `initialize`. */
    server: string;
    commit: string;
    node: string;
    libraries: Record<string, string>;
  };
  runs: Record<string, CapturedRun>;
}

/** The first call of a tool in a run, as it was made and answered. A missing one throws. */
export function callOf(run: CapturedRun, tool: string): CapturedCall {
  const call = run.calls.find((candidate) => candidate.tool === tool);
  if (call === undefined) throw new Error(`The run "${run.name}" made no ${tool} call`);
  return call;
}

/** The events a run's `list_events` call returned. */
export function eventsOf(run: CapturedRun): CapturedEvent[] {
  return (callOf(run, 'list_events').result as { events: CapturedEvent[] }).events;
}

/** A number as the article prints it: `1,002`. */
export function inWords(value: number): string {
  return value.toLocaleString('en-US');
}

/** A value of a change as JSON shows it: `"fuel-cell"`, `false`. */
export function shown(value: unknown): string {
  return JSON.stringify(value);
}
