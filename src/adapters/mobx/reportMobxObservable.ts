import { Reaction, toJS, untracked } from 'mobx';
import { isSessionOn, reportState } from '../reportedState';
import { describeRunningAction, listenToActions } from './runningAction';

export interface ReportMobxObservableOptions {
  /** The name the MCP server shows the observable under, as a pod's `identify` is. */
  identify: string;
}

/**
 * Reports what a MobX observable holds, and every change of it, to the MCP session that
 * is on: `reportMobxObservable(cartStore, { identify: 'Cart' })`. Returns the function
 * that ends it. It takes an observable object, array, `Map`, `Set` or box, or a class
 * instance made observable with `makeObservable` / `makeAutoObservable`.
 *
 * What is reported is the observable's data, copied with MobX's `toJS`: nested
 * observables included, computed values (getters) left out, as the data they come from
 * is there. A field that is not observable is copied as it is, but a change of it alone
 * is not reported; `#private` fields and methods are not reported. A field declared
 * with `@observable accessor` is reported from MobX 7.1.0 on; before that, `toJS`
 * leaves it out, so neither it nor a change of it alone is reported.
 *
 * A change is reported as MobX's own reactions see it: the writes of an action,
 * `runInAction` or `transaction` make one report, when the outermost of them ends. Its
 * action is that outermost action, by its MobX name and with its arguments where they
 * are plain data: `{ type: 'addItem', args: ['tea'] }` (the step of a `flow` is named as
 * MobX names it, `load - runid: 1 - yield 0`). A write outside any action has none. The
 * names come from MobX's `spy`, which works in development builds of MobX only, and is
 * listened to while the observable is watched (below): an action that was already
 * running when the watching began is not seen, and what it changes is reported with no
 * action.
 *
 * It does nothing to the observable but read it, never throws into it, and sends
 * nothing until a session is on (`rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well). It starts
 * to watch the observable when a session asks what it holds: as it is connected, if one
 * is on, or as the next one starts. From then on it reads the whole observable after
 * every change, which is what a report of it takes, and listens to MobX's spy, which
 * then describes every action and write of the app. At the first change after the
 * session ended it stops both: until a session asks again, it does not read or watch
 * the observable, and once no observable is watched, the adapter does not listen to the
 * spy.
 */
export function reportMobxObservable(
  observable: object,
  options: ReportMobxObservableOptions,
): () => void {
  let latestCopy: unknown;
  /** `true` while `latestCopy` is what the observable holds now. */
  let hasCopy = false;
  /** Set while the observable is watched for a session: MobX's spy is listened to then. */
  let stopListeningToActions: (() => void) | undefined;

  // Reading everything inside `track` is what makes MobX run the reaction again after
  // any change of it, and the copy that reading makes is what is reported. (A
  // `Reaction`, not `reaction()`: that one runs its effect as an action of its own,
  // which every spy, MobX's developer tools included, would show beside the app's)
  function copyObservable(): void {
    try {
      latestCopy = toJS(observable);
      hasCopy = true;
    } catch {
      hasCopy = false;
    }
  }

  /** Lets go of the copy, and of the spy unless another observable is watched. */
  function stopWatching(): void {
    latestCopy = undefined;
    stopListeningToActions?.();
    stopListeningToActions = undefined;
  }

  const watcher = new Reaction(`reportMobxObservable(${options.identify})`, () => {
    hasCopy = false;
    if (!isSessionOn()) {
      // Nobody to report to. The observable is not read, so MobX tells this watcher of
      // no further change, and the spy is not listened to for it: it costs nothing more
      // until a session asks what it holds
      stopWatching();
      return;
    }
    let runningAction: ReturnType<typeof describeRunningAction>;
    watcher.track(() => {
      copyObservable();
      // (Inside `track`, where MobX lets an observable argument be read, but not
      // tracked: a change of it alone is no change of this observable)
      runningAction = untracked(describeRunningAction);
    });
    stateReport.reportChange(runningAction);
  });

  // The observable is first read when a session asks what it holds: as it is connected,
  // if one is on, and otherwise as the next one starts. Until then it is not watched
  const stateReport = reportState('mobx', options.identify, () => {
    if (!hasCopy) {
      stopListeningToActions ??= listenToActions();
      watcher.track(copyObservable);
    }
    if (!hasCopy) {
      throw new Error('The observable could not be read');
    }
    return latestCopy;
  });

  // (Each of the three may be called again, and does nothing then)
  return () => {
    watcher.dispose();
    stopWatching();
    stateReport.stopReporting();
  };
}
