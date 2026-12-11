import type { EventQuery, StoredEvent } from './eventStore';
import { splitPath, type PathStep } from './paths';
import { labelInPath } from './wire';

/**
 * Which events a call asks for, beyond the cursor: `list_events` and `wait_for_event`
 * take the same filters, so that an agent can wait for exactly the event it expects
 * (`wait_for_event({ action: 'fulfilled' })`) and leave out what is noisy
 * (`except: { action: 'tick' }`).
 */

/** One set of conditions. Each field holds alternatives: an event meets it if it meets one. */
export interface EventConditions {
  /** The source, exactly: `pod`, `redux`, `broadcast`. */
  sources?: string[];
  /** The label, exactly: `Cart`, `Shop`. */
  labels?: string[];
  /** Paths, each as its steps: an event that changed or was triggered at, below or above one. */
  paths?: string[][];
  /** Part of the action's `type`, or of the action when it is a string, in any case. */
  actions?: string[];
  /** `true`: an event that carries an error, of a store's action or of the source `error`. */
  hasError?: true;
}

/** What an event must meet (every field given), and what it must not (any field given). */
export interface EventFilter {
  wanted: EventConditions;
  except: EventConditions;
}

/** The kinds of event the app reports: `source` names one of them. */
export const EVENT_SOURCES: ReadonlyArray<string> = [
  'pod',
  'computedPod',
  'usePod',
  'refPod',
  'useRefPod',
  'useSyncedPod',
  'reducerPod',
  'asyncPod',
  'useReducerPod',
  'useAsyncPod',
  'satellite',
  'useSatellite',
  'liftoff',
  'onChange',
  'usePodValue',
  'Satellite',
  'broadcast',
  'error',
  'redux',
  'zustand',
  'mobx',
  'valtio',
  'jotai',
  'recoil',
  'legend',
  'useState',
  'useReducer',
  'useMemo',
  'useActionState',
  'useOptimistic',
  'useReport',
  'store',
  'xstate',
  'xstateStore',
  'tanstackQuery',
];

/** A step as text, so that two paths compare step by step: `Cart.items.0` is `Cart.items[0]`. */
function stepText(step: PathStep): string {
  return typeof step === 'string' ? `.${step}` : `#${step.member}(${JSON.stringify(step.key)})`;
}

/** The steps of `path` as text, or `undefined` for what is no path. */
export function pathSteps(path: string): string[] | undefined {
  return splitPath(path)?.map(stepText);
}

/** Whether one of two paths leads to the other, or they are the same. */
function isOnOnePath(first: string[], second: string[]): boolean {
  const shorter = first.length < second.length ? first : second;
  const longer = shorter === first ? second : first;
  return shorter.every((step, index) => longer[index] === step);
}

/**
 * The paths an event touched: those it changed, those that triggered it, and the label
 * of a report that ended. One whose changes were too many to list may have touched any
 * path of its label, so it is taken to.
 */
function touchedPaths(event: StoredEvent): string[] {
  const label = labelInPath(event.identify);
  if (event.ended === true || event.moreChanges > 0) {
    return [label];
  }
  return [...event.changes.map((change) => change.path), ...(event.triggeredBy ?? [])];
}

function touchesPath(event: StoredEvent, wantedSteps: string[]): boolean {
  return touchedPaths(event).some((path) => {
    const steps = pathSteps(path);
    return steps !== undefined && isOnOnePath(steps, wantedSteps);
  });
}

/** The text an action is matched by: its `type`, or the action itself when it is a string. */
function actionText(action: unknown): string | undefined {
  if (typeof action === 'string') {
    return action;
  }
  const type = (action as { type?: unknown } | null | undefined)?.type;
  return typeof type === 'string' ? type : undefined;
}

function hasAction(event: StoredEvent, parts: string[]): boolean {
  const text = actionText(event.action)?.toLowerCase();
  return text !== undefined && parts.some((part) => text.includes(part.toLowerCase()));
}

/** For each field that is given: whether the event meets it. */
function checkConditions(event: StoredEvent, conditions: EventConditions): boolean[] {
  const { sources, labels, paths, actions, hasError } = conditions;
  const checks: boolean[] = [];
  if (sources !== undefined) {
    checks.push(sources.includes(event.source));
  }
  if (labels !== undefined) {
    checks.push(labels.includes(event.identify));
  }
  if (paths !== undefined) {
    checks.push(paths.some((steps) => touchesPath(event, steps)));
  }
  if (actions !== undefined) {
    checks.push(hasAction(event, actions));
  }
  if (hasError !== undefined) {
    checks.push(event.error !== undefined);
  }
  return checks;
}

function matchesText(event: StoredEvent, match: string | undefined): boolean {
  if (match === undefined || match === '') {
    return true;
  }
  const wanted = match.toLowerCase();
  return (
    event.type.toLowerCase().includes(wanted) ||
    (event.origin !== undefined && event.origin.toLowerCase().includes(wanted))
  );
}

/** Whether an event is one that `query` asks for (its cursor aside). */
export function matchesQuery(event: StoredEvent, query: EventQuery): boolean {
  if (!matchesText(event, query.match)) {
    return false;
  }
  if (query.filter === undefined) {
    return true;
  }
  const meetsWanted = checkConditions(event, query.filter.wanted).every(Boolean);
  return meetsWanted && !checkConditions(event, query.filter.except).some(Boolean);
}
