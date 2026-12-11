import { isObservable, spy, toJS } from 'mobx';

/** An action MobX has started and not yet ended, as its spy announced it. */
interface StartedAction {
  name: string;
  actionArguments: unknown[];
}

/**
 * What MobX's spy has started and not yet ended, outermost first: an action, or
 * `undefined` for anything else that has a start and an end (a write, a reaction's run).
 * MobX names the action a change belongs to nowhere else, so the adapter keeps this
 * list while at least one observable is reported.
 */
const openSpyReports: Array<StartedAction | undefined> = [];

let reportsWatchingActions = 0;
/** Set while `reportsWatchingActions` is above zero. */
let stopSpying: () => void;

/**
 * Starts listening to MobX's spy for the first observable reported, and returns the
 * function that stops it once the last one has ended (call it once): a spy listener
 * makes MobX describe every action and every write, and an app that reports nothing
 * should not pay for that. In a production build of MobX the spy is a no-op (MobX
 * says so in the console), and reports carry no action.
 */
export function watchActions(): () => void {
  reportsWatchingActions += 1;
  if (reportsWatchingActions === 1) {
    // (Whatever was open before the spy listened will never be announced as ended)
    openSpyReports.length = 0;
    stopSpying = spy((spyEvent) => {
      if (spyEvent.type === 'report-end') {
        openSpyReports.pop();
      } else if (spyEvent.spyReportStart === true) {
        openSpyReports.push(
          spyEvent.type === 'action'
            ? { name: spyEvent.name, actionArguments: spyEvent.arguments }
            : undefined,
        );
      }
    });
  }
  return () => {
    reportsWatchingActions -= 1;
    if (reportsWatchingActions === 0) {
      stopSpying();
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
  const outermostAction = openSpyReports.find((openReport) => openReport !== undefined);
  if (outermostAction === undefined) {
    return undefined;
  }
  const plainArguments = describeArguments(outermostAction.actionArguments);
  if (plainArguments === undefined || plainArguments.length === 0) {
    return { type: outermostAction.name };
  }
  return { type: outermostAction.name, args: plainArguments };
}
