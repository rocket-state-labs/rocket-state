import capture from './captured/capture.json' with { type: 'json' };
import { shown, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "How to Give AI Visibility Into MobX, Jotai and Valtio Applications", as its
 * capture tells it: the same wishlist in three libraries, the same five user actions on each
 * (add a fuel cell, add an antenna, remove the fuel cell, mark the antenna seen, add a heat
 * shield), and each app again with the fix for the write that makes no event. The cover, the
 * visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;

export interface Library {
  /** The run's name and the library's id: `mobx`. */
  id: 'mobx' | 'jotai' | 'valtio';
  name: string;
  /** What the library calls its unit of state. */
  unit: string;
  run: CapturedRun;
  fixed: CapturedRun;
}

export const LIBRARIES: Library[] = [
  { id: 'mobx', name: 'MobX', unit: 'observable', run: CAPTURE.runs.mobx, fixed: CAPTURE.runs['mobx-fixed'] },
  { id: 'jotai', name: 'Jotai', unit: 'atom', run: CAPTURE.runs.jotai, fixed: CAPTURE.runs['jotai-fixed'] },
  { id: 'valtio', name: 'Valtio', unit: 'proxy', run: CAPTURE.runs.valtio, fixed: CAPTURE.runs['valtio-fixed'] },
];
export const [MOBX, JOTAI, VALTIO] = LIBRARIES;

export interface WishlistEvent extends CapturedEvent {
  action?: { type: string; args?: unknown[] };
}

export interface UserStep {
  /** As the script printed it: `add fuel-cell`, `markSeen antenna`. */
  action: string;
  events: WishlistEvent[];
  timedOut: boolean;
  args: Record<string, unknown>;
}

/** A run's five user actions, each with what the wait after it returned. */
export function stepsOf(run: CapturedRun): UserStep[] {
  const actions = run.screen.filter((line) => line.startsWith('user: ')).map((line) => line.replace(/^user: /, ''));
  const waits = run.calls.filter((call) => call.tool === 'wait_for_event');
  return waits.map((call, index) => {
    const answer = call.result as { events: WishlistEvent[]; timedOut: boolean };
    return { action: actions[index] ?? '', events: answer.events, timedOut: answer.timedOut, args: call.args };
  });
}

interface Status {
  cursor: string;
  eventsHeld: number;
  labels: Array<{ label: string; source: string; events: number }>;
}

/** The status calls of a run: the first, as the script began, and the last. */
export function statusesOf(run: CapturedRun): Status[] {
  return run.calls.filter((call) => call.tool === 'status').map((call) => call.result as Status);
}

/** The `seen` set as each `get_state` returned it: at the start, after the quiet write, after the next add. */
export function seenReadOf(library: Library, run = library.run): string[][] {
  return run.calls
    .filter((call) => call.tool === 'get_state')
    .map((call) => {
      const state = (call.result as { state: Record<string, unknown> }).state;
      const holder = library.id === 'jotai' ? state.Seen : (state.Wishlist as Record<string, unknown>).seen;
      return ((holder as { value: string[] }).value ?? []).slice();
    });
}

/** What the app itself held in `seen`, as the run printed it from inside the app. */
export function seenHeldOf(run: CapturedRun): string[][] {
  return run.screen
    .filter((line) => line.startsWith('in the app, seen holds '))
    .map((line) => JSON.parse(line.replace('in the app, seen holds ', '')) as string[]);
}

/** A change as a short line: `- Wishlist.items[0] "fuel-cell"`, `Wishlist.count 2 → 1`. */
export function changeLine(change: CapturedChange & { removed?: boolean }): string {
  if (!('before' in change)) return `+ ${change.path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${change.path} ${shown(change.before)}`;
  return `${change.path} ${shown(change.before)} → ${shown(change.after)}`;
}

/** Whether an event carried the hidden write into the agent's view: a change of `seen`. */
export function carriesSeen(event: WishlistEvent): boolean {
  return (event.changes ?? []).some((change) => /\.seen$|^Seen$/.test(change.path));
}

/** The release the capture was made with, as the site names a version (`0.1 alpha`). */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
const inWordsSmall = (count: number) => WORDS[count] ?? String(count);

export const REMOVE = 2;
export const QUIET = 3;
export const NEXT = 4;
/** The last status call of a run. */
export function lastStatusOf(run: CapturedRun): Status {
  const statuses = statusesOf(run);
  return statuses[statuses.length - 1];
}
const finalHeld = (library: Library) => String(lastStatusOf(library.run).eventsHeld);
const removeCount = (library: Library) => String(stepsOf(library.run)[REMOVE].events.length);
const seenEvents = lastStatusOf(JOTAI.run).labels.find((label) => label.label === 'Seen')?.events ?? 0;

/** The figures the article's sentences read (`<Fact name="wishlist.heldJotai" />`). */
export const FACTS: Record<string, string> = {
  mobx: CAPTURE.capturedWith.libraries.mobx,
  jotai: CAPTURE.capturedWith.libraries.jotai,
  valtio: CAPTURE.capturedWith.libraries.valtio,
  node: CAPTURE.capturedWith.node,
  release: releaseLabel(CAPTURE.capturedWith.release),
  heldMobx: finalHeld(MOBX),
  heldJotai: finalHeld(JOTAI),
  heldValtio: finalHeld(VALTIO),
  removeMobx: removeCount(MOBX),
  removeJotai: removeCount(JOTAI),
  removeValtio: removeCount(VALTIO),
  removeJotaiWords: inWordsSmall(stepsOf(JOTAI.run)[REMOVE].events.length),
  quietWaitMs: String(stepsOf(MOBX.run)[QUIET].args.timeoutMs),
  seenEventsJotai: String(seenEvents),
};
