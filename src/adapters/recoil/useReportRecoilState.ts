import * as React from 'react';
import * as Recoil from 'recoil';
import { useRecoilCallback, useRecoilTransactionObserver_UNSTABLE, type Snapshot } from 'recoil';
import type { RecoilNodeDescription } from './recoilNodeDescription';
import { createRecoilRootReports, type RecoilRootReports } from './recoilRootReports';
import {
  continueRootReports,
  endRootReportsAfterThisTurn,
  endRootReportsEndingNow,
} from './rootReportsLifetime';

/** The options of `useReportRecoilState()`, and of `<ReportRecoilState />`. */
export interface ReportRecoilStateOptions {
  /**
   * The label a node is reported under, from its key, or `undefined` to leave it out.
   * The key itself by default. It is asked once per key, the first time the node is
   * reported, and told whether the node is an atom or a selector and, for a member of an
   * `atomFamily` or a `selectorFamily`, the family's key and the member's parameter, read
   * back from the key (Recoil names a member `todo__{"id":3}`, and one of a
   * `selectorFamily` `todoView__selectorFamily/{"id":3}/0`):
   *
   * ```tsx
   * <ReportRecoilState
   *   identify={(key, { family }) =>
   *     family === undefined ? key : `${family.key} ${JSON.stringify(family.parameter)}`
   *   }
   * />
   * ```
   *
   * reports `todo__{"id":3}` as `todo {"id":3}`. An atom of the app's own whose key ends in
   * `__` and JSON (`retry__2`) is described as a member too. An `identify` that throws
   * leaves that key out. Two roots hold nodes of the same keys, and are two stores: the
   * root that reports a key first has the label, and the other reports it as `key#2`
   * (then `#3`, the lowest number free), unless `identify` gives each root labels of its
   * own (`(key) => \`Editor ${key}\``). So are two keys `identify` gives one label.
   */
  identify?: ((key: string, description: RecoilNodeDescription) => string | undefined) | undefined;
}

/** The props of `<ReportRecoilState />`. */
export interface ReportRecoilStateProps extends ReportRecoilStateOptions {
  /**
   * Reports the selectors too, each by the value Recoil already has for it
   * (`<ReportRecoilState />` says how). Off by default, and read as the reporter mounts:
   * it renders the reporter again after every transaction, and then walks the selectors
   * downstream of every node the transaction modified and the list of the nodes Recoil
   * knows. A prop of the component only: the hook would render the component of the app
   * that calls it again.
   */
  selectors?: boolean | undefined;
}

/**
 * Recoil's `useGetRecoilValueInfo_UNSTABLE`, which names the components subscribed to a
 * node, used from 0.5.0: `undefined` before. Recoil 0.2.0 has it, but 0.2.0 to 0.4.0 keep
 * the subscription of a component that unmounted (a component's effect returns without
 * its release unless the flag `recoil_suppress_rerender_in_callback` is on, which it is by
 * default from 0.4.1), so it would name components long gone. 0.5.0 is the first release
 * with `useRecoilRefresher_UNSTABLE`, which is asked for, with `in`: a bundler and a test's
 * mock of Recoil answer it for an export that is missing.
 */
const useRecoilValueInfo =
  'useRecoilRefresher_UNSTABLE' in Recoil ? Recoil.useGetRecoilValueInfo_UNSTABLE : undefined;

/** New reports of a root, which take their labels from the reports that end in this turn. */
function makeRootReports(
  identifyOption: React.MutableRefObject<ReportRecoilStateOptions['identify']>,
  renderAfterTransaction: ((transaction: number) => void) | undefined,
): RecoilRootReports {
  endRootReportsEndingNow();
  return createRecoilRootReports((key, description) => {
    const identify = identifyOption.current;
    return identify === undefined ? key : identify(key, description);
  }, renderAfterTransaction);
}

/**
 * The reporter itself. `renderAfterTransaction`, for the selectors, is handed the number of
 * each transaction, to render the reporter again with it.
 */
function useRecoilReports(
  options: ReportRecoilStateOptions,
  renderAfterTransaction?: (transaction: number) => void,
): React.MutableRefObject<RecoilRootReports | undefined> {
  const identifyOption = React.useRef(options.identify);
  /** The reports while the effect is set up: nothing is reported through them otherwise. */
  const reportsOfThisRoot = React.useRef<RecoilRootReports | undefined>(undefined);
  /** The reports the effect last set up, which go on if it is set up again in the same turn. */
  const reportsLastMade = React.useRef<RecoilRootReports | undefined>(undefined);

  // (Recoil hands a snapshot of the root's state to a callback, and to nothing else
  // outside a transaction)
  const reportEveryAtomRead = useRecoilCallback(
    ({ snapshot }) =>
      (rootReports: RecoilRootReports) =>
        rootReports.reportEveryAtomRead(snapshot),
    [],
  );

  React.useEffect(() => {
    identifyOption.current = options.identify;
  });

  React.useEffect(() => {
    const rootReports =
      continueRootReports(reportsLastMade.current) ??
      makeRootReports(identifyOption, renderAfterTransaction);
    reportsLastMade.current = rootReports;
    reportsOfThisRoot.current = rootReports;
    // (Reports nothing again of reports that go on, unless an atom changed meanwhile)
    reportEveryAtomRead(rootReports);
    return () => {
      reportsOfThisRoot.current = undefined;
      endRootReportsAfterThisTurn(rootReports);
    };
  }, [reportEveryAtomRead]);

  // (A callback that stays the same, or Recoil would subscribe it again at every render)
  const reportTransaction = React.useCallback(({ snapshot }: { snapshot: Snapshot }) => {
    reportsOfThisRoot.current?.reportTransaction(snapshot);
  }, []);
  useRecoilTransactionObserver_UNSTABLE(reportTransaction);
  return reportsOfThisRoot;
}

/**
 * Reports the atoms of the `<RecoilRoot>` it is called in, and every change of them, to
 * the MCP session that is on: each atom as a piece of state of its own, under its key.
 * `<ReportRecoilState />` is this hook as a component that renders nothing, and the
 * component alone can report the selectors as well.
 *
 * As it mounts, it reports every atom that has been read; after that, at every
 * transaction, every atom the transaction modified and every atom first read since the
 * last one. Unmounting ends it: the server is told every label it reported ended. (The
 * unmount and mount that StrictMode makes as it mounts are not one: the reports go on.)
 *
 * - Recoil tells nothing of a first read: an atom first read after the reporter mounted
 *   (a family's member made as the app runs, an atom an effect set up) is reported at the
 *   next transaction, whatever that transaction changes.
 * - An atom that is loading is reported as the promise it waits for (the server shows
 *   `{ __type: 'Promise' }`), then with its value, or its error, as it settles: Recoil makes
 *   a transaction of that. An atom whose default is another atom or a selector is reported
 *   while it holds a value of its own: once it is set, and not when it is reset (the
 *   server keeps the value it was last set to). Before Recoil 0.3.0 that is every atom of
 *   an `atomFamily`: Recoil made a member's default a selector.
 * - Selectors are not reported (see `<ReportRecoilState selectors />`), and neither are
 *   the nodes Recoil makes for itself: an atom's fallback to its default (`__withFallback`,
 *   `__atomFamily/Default`), `waitForAll()` and the other `waitFor` helpers, `noWait()`,
 *   `constSelector()`, `errorSelector()`, recoil-relay's `__Wrapper`.
 * - Recoil names no action for a change, so the server shows what changed and not who
 *   asked for it.
 *
 * It reports nothing until a session is on (`rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well), but it
 * watches the root from the start, so that a session that starts later is told at once
 * what every atom holds: at every transaction it looks at the value of each atom the
 * transaction modified (Recoil's `getInfo_UNSTABLE`, which runs no selector), walks the
 * list of the nodes Recoil knows for those it has not reported yet, asks `identify` for
 * the label of one it has not seen before, and keeps the latest value of each. And it is
 * built on Recoil's transaction observer, for which Recoil copies the root's state twice
 * at every transaction, session or not: render it in development only.
 */
export function useReportRecoilState(options: ReportRecoilStateOptions = {}): void {
  useRecoilReports(options);
}

/**
 * Reports the state of the `<RecoilRoot>` it is rendered in to the MCP session, and
 * renders nothing: `useReportRecoilState()` as a component. Render it once in each root
 * (a tree bridged with `useRecoilBridgeAcrossReactRoots_UNSTABLE` shares its root's).
 *
 * ```tsx
 * <RecoilRoot>
 *   {process.env.NODE_ENV !== 'production' && <ReportRecoilState selectors />}
 *   <App />
 * </RecoilRoot>
 * ```
 *
 * With `selectors`, it reports each selector too, under its key, by the value Recoil
 * already has for it (`getInfo_UNSTABLE`, which looks Recoil's cache up by the current
 * values of what the selector read): it never runs a selector, which would run the app's
 * code, and start its requests, where the app did not. Recoil computes a selector as a
 * component reads it, so the reporter renders again after every transaction and looks,
 * once React has rendered and its effects have run, at the selectors downstream of what
 * the transaction modified and at those not reported yet:
 *
 * - A selector that has a value for the current state is reported with it (one that
 *   failed, with its error), once per change of its value: one a component reads, with
 *   the value that component rendered with. One that resolved, or was refreshed, is
 *   looked at after the transaction Recoil makes of that.
 * - A selector that is loading is reported as a promise (`{ __type: 'Promise' }`), then
 *   with its value as it settles. From Recoil 0.2.0 Recoil keeps nothing of a selector
 *   that is loading, and the reporter knows one loads because a mounted component reads
 *   it, or reads a selector that reads it: so from 0.5.0, the first release that names
 *   those components rightly by default. A selector whose only reader suspends on its
 *   first render (and so has not subscribed), and any selector on 0.2.0 to 0.4.1, is
 *   reported once it settles, and not while it loads. (An app that turns Recoil's flag
 *   `recoil_suppress_rerender_in_callback` off has Recoil keep the subscription of a
 *   component that unmounted: a selector it read is then reported as loading, rather
 *   than as holding nothing, once what it read changes)
 * - A selector that has no value for the current state and that nothing reads (its
 *   component unmounted, then what it read changed) is not being computed, and has no
 *   value to show: if it was reported, its label ends (the server is told so), and it is
 *   reported afresh, with its value, once something reads it again.
 * - A selector nothing has read is never shown. One first read without a transaction (by
 *   a component that mounted) is reported after the next transaction.
 * - With `identify`, a selector is labelled as an atom is, and is told it is a selector.
 */
export function ReportRecoilState(props: ReportRecoilStateProps): null {
  const [transactionToLookAfter, setTransactionToLookAfter] = React.useState(0);
  const readCurrentInfo = useRecoilValueInfo === undefined ? undefined : useRecoilValueInfo();
  const rootReports = useRecoilReports(
    props,
    props.selectors === true ? setTransactionToLookAfter : undefined,
  );
  // (Looked at as the effects of the render are done: a component that mounted in it has
  // subscribed to what it reads by then)
  const lookAtSelectors = useRecoilCallback(
    ({ snapshot }) =>
      (transactionRendered: number) =>
        rootReports.current?.lookAfterRender(transactionRendered, {
          snapshot,
          readInfo: readCurrentInfo ?? snapshot.getInfo_UNSTABLE,
          namesComponents: readCurrentInfo !== undefined,
        }),
  );
  React.useEffect(() => {
    void Promise.resolve(transactionToLookAfter).then(lookAtSelectors);
  }, [transactionToLookAfter]);
  return null;
}
