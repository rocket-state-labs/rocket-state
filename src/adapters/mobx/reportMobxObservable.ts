import {
  getDependencyTree,
  isObservable,
  isObservableObject,
  Reaction,
  toJS,
  untracked,
} from 'mobx';
import { isSessionOn, reportState } from '../reportedState';
import { addComputedValues } from './computedValues';
import { copyMembers } from './copies';
import { warnOfNothingWatched } from './nothingWatched';
import type { ReportMobxObservableOptions } from './options';
import { describeRunningAction, listenToActions } from './runningAction';

/**
 * Reports what a MobX store holds, and every change of it, to the MCP session that is on:
 * `reportMobxObservable(cartStore, { identify: 'Cart' })`. Returns the function that ends
 * it: while a session is on, the server is told the label ended. It takes an observable
 * object, array, `Map`, `Set` or box, a class instance made observable with
 * `makeObservable` / `makeAutoObservable`, or a plain object or class instance that is
 * not observable and holds such stores (a root store: `{ cart: cartStore, user: userStore }`).
 *
 * What is reported is the store's data. An observable is copied with MobX's `toJS`:
 * nested observables included, computed values (getters) left out unless `computeds`
 * asks for them. A field that is not observable is copied as it is, but a change of it
 * alone is not reported (it shows with the next change of an observable);
 * `#private` fields and methods are not reported, but from MobX 6.2 on `toJS` copies
 * the methods of `observable({ ... })` and the arrow-function fields `makeAutoObservable`
 * makes actions, which the server shows as functions (`omit` leaves them out). A field
 * declared with `@observable accessor` is reported from MobX 7.1.0 on; before that,
 * `toJS` leaves it out, so neither it nor a change of it alone is reported.
 * An object that is not observable, and an observable object with `omit`, is copied
 * member by member instead: each own enumerable member (and each `@observable accessor`
 * field) with `toJS`, the plain arrays and objects inside copied through, function
 * members and functions in plain objects left out, and a reference back to the store from
 * inside a member that is not observable shown as `Circular` (a store that holds its root
 * store). If what it was given holds no observable at all, it says so once on the
 * console, in development.
 *
 * A change is reported as MobX's own reactions see it: the writes of an action,
 * `runInAction` or `transaction` make one report, when the outermost of them ends. Its
 * action is that outermost action, by its MobX name and with its arguments where they
 * are plain data: `{ type: 'addItem', args: ['tea'] }`.
 * - A method of `observable({ ... })` is named with the object's MobX name from MobX
 *   6.2.0 on: `ObservableObject@2.setCode`, or `Form.setCode` for
 *   `observable({ ... }, undefined, { name: 'Form' })` (`setCode` before 6.2.0).
 * - `runInAction(() => ...)`, as an `async` function writes after an `await`, is named
 *   as MobX names it, `<unnamed action>`: give it a named function
 *   (`runInAction(function saveItems() { ... })`), or make the action with
 *   `action('saveItems', ...)`, for a name.
 * - A step of a `flow` is named by the flow, with the arguments of the call it belongs
 *   to, and the call and the step: `{ type: 'load', args: [7], flow: { run: 3, step: 1 } }`.
 *   `run` is MobX's run id, the same for every step of one call and new for every call;
 *   `step` is `0` for the body up to the first `yield`, `1` from there to the next, and
 *   so on, or `cancel`. The arguments are those the call was given (read as the step is
 *   reported), kept from the call until it is cancelled or a hundred later calls of flows
 *   have started: MobX does not say when a call has ended. A call that started before the
 *   watching began has no `args`.
 * - `via` lists the reactions of the app (`reaction`, `autorun`, `when`) that wrote
 *   observable state as the action ended, in the order they first wrote:
 *   `{ type: 'addItem', args: ['tea'], via: ['updateLabel'] }`. It names every reaction
 *   that had written by the time of the report, whichever observable it wrote, by the
 *   reaction's name (its `name` option, else the function given to `autorun`, else
 *   MobX's `Reaction@12` or `Autorun@12`).
 *
 * A write outside any action has no action. The names come from MobX's `spy`, which
 * works in development builds of MobX only, and is listened to while the store is
 * watched (below): an action that was already running when the watching began is not
 * seen, and what it changes is reported with no action.
 *
 * It never writes to the store, never throws into it, and sends nothing until a session
 * is on (`rocketStateMcp.enable()`, or `rocketStateReduxDevTools.enable({ mcp })` in an
 * app that has pods as well). It starts to watch the store when a session asks what it
 * holds: as it is connected, if one is on, or as the next one starts. From then on it
 * reads the whole store (all but what `omit` names) after every change, which is what a
 * report of it takes, and listens to MobX's spy, which then describes every action and
 * write of the app. At the first change after the session ended it stops both: until a
 * session asks again, it does not read or watch the store, and once no store is watched,
 * the adapter does not listen to the spy.
 *
 * For as long, it reports what the app's reactions throw (`reaction`, `autorun`, `when`),
 * which MobX catches and only prints: an event of its own, `error/mobx reaction`, with
 * the error (`"TypeError: ..."`) and `{ reaction: <its name> }`, whichever store the
 * reaction reads. A reaction with an `onError` option of its own is not reported, and
 * neither is what an `observer` component throws as it renders: `mobx-react-lite`
 * throws that on to React.
 *
 * A store watched for a session goes on being watched while that session is on when
 * another report takes its label (a store made twice, as one made in a `useState`
 * initializer under React's StrictMode is), so that its next change takes the label back.
 * A session that starts later is told of the label's holder alone: a store that was not
 * watched when it lost its label is not watched then, and its changes take nothing back.
 * Turn the session on before such stores are made (`rocketStateMcp.enable()` as the app
 * starts), or give each its own label.
 *
 * Reading inside a reaction is not without effect: what the watcher reads is observed,
 * so MobX calls the `onBecomeObserved` handlers of every observable it reads. A store
 * that starts work there (an observable that starts loading as it is first observed,
 * `fromResource` of `mobx-utils`, an atom of `createAtom` with a function that starts it)
 * starts as a session asks what the store holds, and stops (`onBecomeUnobserved`) only
 * as the watching ends: at the first change after the session ended, or when the function
 * this returns is called. A member named in `omit` is not read, and starts nothing.
 */
export function reportMobxObservable(
  observable: object,
  options: ReportMobxObservableOptions,
): () => void {
  /** An observable with nothing omitted is copied with `toJS`; anything else member by member. */
  const isCopiedWhole =
    isObservable(observable) && (options.omit === undefined || !isObservableObject(observable));
  let latestCopy: unknown;
  /** `true` once it has warned that it found nothing to watch. */
  let hasWarned = false;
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
      latestCopy = isCopiedWhole ? toJS(observable) : copyMembers(observable, options.omit ?? []);
      if (options.computeds !== undefined) {
        addComputedValues(observable, latestCopy, options.computeds);
      }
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

  /** Set while the observable is watched for a session. */
  let watcher: Reaction | undefined;

  function createWatcher(): Reaction {
    const newWatcher = new Reaction(`reportMobxObservable(${options.identify})`, () => {
      hasCopy = false;
      if (!isSessionOn()) {
        // Nobody to report to. The watcher lets go of all it read (MobX then calls the
        // `onBecomeUnobserved` handlers), and the spy is not listened to for it: it costs
        // nothing more until a session asks what the observable holds, and a new watcher
        // reads it
        newWatcher.dispose();
        watcher = undefined;
        stopWatching();
        return;
      }
      let runningAction: ReturnType<typeof describeRunningAction>;
      newWatcher.track(() => {
        copyObservable();
        // (Inside `track`, where MobX lets an observable argument be read, but not
        // tracked: a change of it alone is no change of this observable)
        runningAction = untracked(describeRunningAction);
      });
      stateReport.reportChange(runningAction);
    });
    return newWatcher;
  }

  /** Warns once if what it was given holds no observable: no change of it would be heard. */
  function warnIfNothingIsWatched(readingWatcher: Reaction): void {
    if (
      hasWarned ||
      isCopiedWhole ||
      getDependencyTree(readingWatcher)['dependencies'] !== undefined
    ) {
      return;
    }
    hasWarned = true;
    warnOfNothingWatched(options.identify);
  }

  // The observable is first read when a session asks what it holds: as it is connected,
  // if one is on, and otherwise as the next one starts. Until then it is not watched
  const stateReport = reportState('mobx', options.identify, () => {
    if (!hasCopy) {
      stopListeningToActions ??= listenToActions();
      watcher ??= createWatcher();
      watcher.track(copyObservable);
      warnIfNothingIsWatched(watcher);
    }
    if (!hasCopy) {
      throw new Error('The observable could not be read');
    }
    return latestCopy;
  });

  // (Each of the three may be called again, and does nothing then)
  return () => {
    watcher?.dispose();
    watcher = undefined;
    stopWatching();
    stateReport.stopReporting();
  };
}
