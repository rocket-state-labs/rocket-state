/**
 * What the scenes show of a capture: the rows of a tool's result, and the lines of the app's
 * developer panel, read from a fixture that `docs/scripts/capture-hero-scenes.mjs` wrote from
 * a real run. Nothing here writes a value of its own: it picks, orders and shortens
 * (`tests/docs.heroScenes.test.ts` checks every row against the fixture it came from).
 */

/** An event as `wait_for_event`, `list_events` and `get_event` return it. */
export interface FixtureEvent {
  id: number;
  type: string;
  origin?: string;
  action?: unknown;
  triggeredBy?: string[];
  changed?: string[];
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

/** One call of a tool: what it was given, and what it returned. */
export interface FixtureCall {
  tool: string;
  arguments: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface FixtureStep {
  events: FixtureEvent[];
  devtools: Array<{ instance: string; type: string }>;
}

export type StepName = 'boot' | 'click' | 'fix' | 'form' | 'apply';

/** A capture of the two stories against one library's shop. */
export interface SceneFixture {
  library: string;
  capturedWith: Record<string, string>;
  screen: {
    badgeAfterClick: string;
    badgeAfterFix: string;
    totalBefore: string;
    totalAfter: string;
  };
  steps: Record<StepName, FixtureStep>;
  triage: { read: FixtureCall; wait: FixtureCall };
  feature: { read: FixtureCall; wait: FixtureCall; event: FixtureCall };
}

/** One row of a tool's result in the console. */
export interface ResultRow {
  /** The event's id, shortened, or nothing for a value read with `get_state`. */
  tag: string;
  /** The event's type, or the path a value was read at. */
  type: string;
  fields: Array<{ key: string; value: string }>;
  /** Something only the engine reports: what a write woke, and why. */
  isEngine: boolean;
}

/** One line of the developer panel docked in the app's window. */
export interface PanelLine {
  type: string;
  note: string;
}

/** The most of a list of paths a row shows; the rest are counted. */
const MOST_PATHS_SHOWN = 2;

/** A number of the server's (an id, a cursor), by its last four digits: they are what differs. */
export function shortNumber(text: string | number): string {
  return `…${String(text).slice(-4)}`;
}

/**
 * A path, with a label that has to be quoted (`["Queries [\"cart\"]"]`) left out: the row's
 * type already names it.
 */
export function shortPath(path: string): string {
  const quotedLabel = /^\[("(?:[^"\\]|\\.)*")\]/.exec(path);
  if (quotedLabel === null) {
    return path;
  }
  return `…${path.slice(quotedLabel[0].length).replace(/^\./, '')}`;
}

/** A value as JSON writes it, on one line. */
export function formatValue(value: unknown): string {
  if (value === undefined) {
    return '(none)';
  }
  const text = JSON.stringify(value);
  return text.length > 28 ? `${text.slice(0, 26)}…` : text;
}

/** An action by its type, as a library names it, or as JSON when it is a string. */
export function formatAction(action: unknown): string {
  if (typeof action === 'string') {
    return action;
  }
  const type = (action as { type?: unknown } | null)?.type;
  return typeof type === 'string' ? type : formatValue(action);
}

function formatPaths(paths: ReadonlyArray<string>, keep: (path: string) => boolean): string {
  const kept = paths.filter(keep);
  const shown = (kept.length > 0 ? kept : paths).slice(0, MOST_PATHS_SHOWN);
  const rest = paths.length - shown.length;
  const text = shown.map(shortPath).join(', ');
  return rest > 0 ? `${text} +${rest}` : text;
}

export interface RowOptions {
  /** The paths worth naming first, where an event changed many. */
  keepPath?: (path: string) => boolean;
}

/** An event in a row: its origin, its action, what triggered it and what it changed. */
export function eventRow(event: FixtureEvent, options: RowOptions = {}): ResultRow {
  const keep = options.keepPath ?? (() => true);
  const fields: ResultRow['fields'] = [];
  if (event.origin !== undefined) {
    fields.push({ key: 'origin', value: event.origin });
  }
  if (event.action !== undefined) {
    fields.push({ key: 'action', value: formatAction(event.action) });
  }
  if (event.triggeredBy !== undefined && event.triggeredBy.length > 0) {
    fields.push({ key: 'triggeredBy', value: event.triggeredBy.join(', ') });
  }
  if (event.changed !== undefined) {
    fields.push({ key: 'changed', value: formatPaths(event.changed, keep) });
  }
  for (const change of (event.changes ?? []).filter((candidate) => keep(candidate.path))) {
    fields.push({
      key: shortPath(change.path),
      value: `${formatValue(change.before)} → ${formatValue(change.after)}`,
    });
  }
  return {
    tag: shortNumber(event.id),
    type: event.type,
    fields,
    isEngine: event.triggeredBy !== undefined,
  };
}

/** What `get_state` returned: the value at the path, and the cursor it keeps. */
export function stateRow(call: FixtureCall): ResultRow {
  return {
    tag: '',
    type: shortPath(String(call.result.path)),
    fields: [
      { key: 'state', value: formatValue(call.result.state) },
      { key: 'cursor', value: shortNumber(String(call.result.cursor)) },
    ],
    isEngine: false,
  };
}

/** The events of a call's result, in the order the server returned them. */
export function eventsOf(call: FixtureCall): FixtureEvent[] {
  if (Array.isArray(call.result.events)) {
    return call.result.events as FixtureEvent[];
  }
  return [call.result as unknown as FixtureEvent];
}

/** How a tool's call is written on its line: its arguments, numbers shortened. */
export function callDetail(call: FixtureCall): string {
  return Object.entries(call.arguments)
    .map(([key, value]) => {
      if (key === 'since' || key === 'id') {
        return typeof value === 'string'
          ? `${key}: "${shortNumber(value)}"`
          : `${key}: ${shortNumber(String(value))}`;
      }
      // A path that quotes a label is written in single quotes, as the tools' own descriptions write it
      if (typeof value === 'string' && value.includes('"')) {
        return `${key}: '${value}'`;
      }
      return `${key}: ${JSON.stringify(value)}`;
    })
    .join(', ');
}

/**
 * The developer panel's lines for one step. A library that sends to the Redux DevTools
 * extension shows what it sent (the engine's bridge writes an origin into the type, as
 * `pod/Cart [origin] AddButton`); any other shows what the app reported to the server.
 */
export function panelLines(step: FixtureStep, usesReduxDevTools: boolean): PanelLine[] {
  if (usesReduxDevTools) {
    const firstChange = step.events.find((event) => event.changed !== undefined);
    return step.devtools.map((message, index) => {
      const [type, origin] = message.type.split(' [origin] ');
      const event = step.events[index];
      if (origin !== undefined) {
        return { type, note: `[origin] ${origin}` };
      }
      if (event?.type === type && event.triggeredBy !== undefined) {
        return { type, note: event.triggeredBy.join(', ') };
      }
      return { type, note: firstChange?.changed?.map(shortPath).join(', ') ?? '' };
    });
  }
  // The source is the library's, the same on every line but React's hooks: the label leads
  return step.events.map((event) => {
    const [source, ...label] = event.type.split('/');
    let detail = event.changed?.map(shortPath).join(', ') ?? '';
    if (event.action !== undefined) {
      detail = formatAction(event.action);
    }
    if (event.origin !== undefined) {
      detail = `[origin] ${event.origin}`;
    }
    return { type: label.join('/'), note: detail === '' ? source : `${source} · ${detail}` };
  });
}
