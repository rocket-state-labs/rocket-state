import { _getGlobalState, isObservable, spy, toJS } from 'mobx';

type SpyEvent = Parameters<Parameters<typeof spy>[0]>[0];

/** An action MobX's spy has announced as started and not yet as ended. */
interface OpenAction {
  /** How many batches MobX was in as it announced the action. */
  batchDepth: number;
  /** What it announced: the action's name and arguments. */
  spyEvent: Extract<SpyEvent, { type: 'action' }>;
}

/**
 * The actions MobX's spy has started and not yet ended, outermost first. MobX names the
 * action a change belongs to nowhere else, so the adapter keeps this list while it
 * watches an observable for a session.
 */
let openActions: OpenAction[] = [];

/**
 * Keeps `openActions` in step with MobX by its batch depth, so that no throw can put it
 * out of step. MobX announces an action at some depth, runs the action's body at least
 * one batch deeper, and announces the action's end back at its own depth. So whatever
 * MobX announces at an action's depth or a shallower one, the action's body is over:
 * that is the action's end, or comes after an end a throw kept MobX from announcing.
 * (Matching ends to starts went out of step for good: a listener of `observe` that
 * throws inside a write leaves the write's end unannounced, and the action's end was
 * then taken for the write's.) The reactions MobX runs as the outermost action ends run
 * a batch deeper too, and see it open, as the report of a change needs.
 */
function hearSpyEvent(spyEvent: SpyEvent): void {
  // (MobX 6 and 7 keep the depth there; no public function says it)
  const batchDepth = _getGlobalState().inBatch;
  openActions = openActions.filter((openAction) => openAction.batchDepth < batchDepth);
  if (spyEvent.type === 'action') {
    openActions.push({ batchDepth, spyEvent });
  }
}

let reportsListening = 0;
/** Set while `reportsListening` is above zero. */
let stopSpying: () => void;

/**
 * Listens to MobX's spy, for an observable watched for a session, and returns the
 * function that stops it (call it once). A spy listener makes MobX describe every
 * action and every write, so the last one to stop removes it. In a production build of
 * MobX the spy is a no-op (MobX says so in the console), and reports carry no action.
 */
export function listenToActions(): () => void {
  reportsListening += 1;
  if (reportsListening === 1) {
    stopSpying = spy(hearSpyEvent);
  }
  return () => {
    reportsListening -= 1;
    if (reportsListening === 0) {
      stopSpying();
      // (Nothing open now will be announced as ended to this listener, and the
      // arguments of an action are the app's objects, which are not to be kept)
      openActions = [];
    }
  };
}

/** A plain object, a plain array, or not an object at all: what is safe to report as it is. */
function isPlainData(argument: unknown): boolean {
  if (typeof argument !== 'object' || argument === null || Array.isArray(argument)) {
    return true;
  }
  const prototype: unknown = Object.getPrototypeOf(argument);
  return prototype === Object.prototype || prototype === null;
}

/**
 * The arguments of an action as plain data: an observable is copied with `toJS`. `undefined`
 * when one of them is something else (a class instance, a DOM or React event, a node of
 * the page): walking such a thing could cost more than the change it made, or never end.
 */
function describeArguments(actionArguments: unknown[]): unknown[] | undefined {
  const plainArguments: unknown[] = [];
  for (const argument of actionArguments) {
    if (isObservable(argument)) {
      plainArguments.push(toJS(argument));
    } else if (isPlainData(argument)) {
      plainArguments.push(argument);
    } else {
      return undefined;
    }
  }
  return plainArguments;
}

/**
 * The outermost action that is running, as the report of a change names it:
 * `{ type: 'addItem', args: ['tea'] }`, or `{ type: 'addItem' }` when it was given no
 * arguments or arguments that are not plain data. `undefined` outside any action.
 */
export function describeRunningAction(): { type: string; args?: unknown[] } | undefined {
  const outermostAction = openActions[0]?.spyEvent;
  if (outermostAction === undefined) {
    return undefined;
  }
  const plainArguments = describeArguments(outermostAction.arguments);
  if (plainArguments === undefined || plainArguments.length === 0) {
    return { type: outermostAction.name };
  }
  return { type: outermostAction.name, args: plainArguments };
}
