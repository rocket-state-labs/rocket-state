import capture from './captured/capture.json' with { type: 'json' };
import { callOf, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "We Built an MCP Server for Almost Every Major React State Library", as its
 * capture tells it: one cart in each of eleven stores, in one process and one session, the same
 * write in each, then `list_events` and `find_in_state`. With the release record the repository
 * keeps (`compatibility/verified.json`) and the server's own tools. The cover, the visuals and the
 * figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const ELEVEN: CapturedRun = CAPTURE.runs.eleven;

export interface StoreEvent extends CapturedEvent {
  action?: { type: string };
}

export const EVENTS: StoreEvent[] = (callOf(ELEVEN, 'list_events').result as { events: StoreEvent[] }).events;

export interface Match {
  path: string;
  value: unknown;
}

export const MATCHES: Match[] = (callOf(ELEVEN, 'find_in_state').result as { matches: Match[] }).matches;

/** The store an event type names: `redux/Redux` is `Redux`, `tanstackQuery/Queries ["cart"]` is `Queries`. */
export function storeOf(type: string): string {
  return type.slice(type.indexOf('/') + 1).replace(/ \[.*$/, '');
}

export interface StoreRow {
  type: string;
  /** The action the event names, or undefined where the library names none. */
  action: string | undefined;
  /** The path where the fuel cell went, as the server wrote it. */
  path: string;
}

/**
 * One row per store, in the order the events arrived: the event that put the fuel cell in. For
 * TanStack Query, whose cache tells its fetch in several events, the one whose `data` changed.
 */
export const ROWS: StoreRow[] = EVENTS.flatMap((event) => {
  const change = (event.changes ?? []).find((candidate) => candidate.path.endsWith('[0]') || candidate.path.endsWith('.data'));
  if (change === undefined) return [];
  return [{ type: event.type, action: event.action?.type, path: change.path }];
});

/** The labels the app reported, in the order `status` listed them, the stores' own and TanStack Query's. */
export const LABELS = (callOf(ELEVEN, 'status').result as { labels: Array<{ label: string; source: string }> }).labels;

/** The release the capture was made with, as the site names a version (`0.1 alpha`). */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}
