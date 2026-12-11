import * as React from 'react';
import { useRecoilCallback, useRecoilTransactionObserver_UNSTABLE, type Snapshot } from 'recoil';
import { createRecoilAtomReports, type RecoilAtomReports } from './recoilAtomReports';

/** The options of `<ReportRecoilState />` and `useReportRecoilState()`. */
export interface ReportRecoilStateOptions {
  /**
   * The label an atom is reported under, from its key, or `undefined` to leave the atom
   * out. The key itself by default. It is asked once per atom, the first time the atom
   * is seen with a value. Two roots hold atoms of the same keys: give each its own
   * labels (`(key) => \`Editor ${key}\``), or both report under the same ones.
   */
  identify?: ((key: string) => string | undefined) | undefined;
}

/**
 * Reports the atoms of the `<RecoilRoot>` it is called in, and every change of them, to
 * the MCP session that is on: each atom as a piece of state of its own, under its key.
 * `<ReportRecoilState />` is this hook as a component that renders nothing.
 *
 * As it mounts, it reports every atom that has been read and has a value; after that,
 * every atom a transaction modified, once per transaction. Unmounting ends it.
 *
 * - Selectors are not reported, the atoms they read are. Recoil does not tell which
 *   selectors a transaction changed, and the reporter never runs one itself (it would
 *   run the app's code, and start its requests, where the app did not).
 * - An atom that is loading is reported once it has a value; one that failed is
 *   reported with its error. An atom whose default is another atom or a selector is
 *   reported while it holds a value of its own: once it is set, and not when it is
 *   reset (the server keeps the value it was last set to). Before Recoil 0.3.0, so is
 *   an atom of an `atomFamily` whose default is a function: Recoil made that default a
 *   selector.
 * - Recoil names no action for a change, so the server shows what changed and not who
 *   asked for it.
 *
 * It reports nothing until a session is on (`rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well), but it
 * watches the root from the start, so that a session that starts later is told at once
 * what every atom holds: at every transaction it looks at the value of each atom the
 * transaction modified (Recoil's `getInfo_UNSTABLE`, which runs no selector), asks
 * `identify` for the label of one it has not seen before, and keeps the latest value
 * of each. And it is built on Recoil's transaction observer, which copies the root's
 * state at every transaction, session or not: render it in development only.
 */
export function useReportRecoilState(options: ReportRecoilStateOptions = {}): void {
  const identifyOption = React.useRef(options.identify);
  const atomReportsOfThisRoot = React.useRef<RecoilAtomReports | undefined>(undefined);

  // (Recoil hands a snapshot of the root's state to a callback, and to nothing else
  // outside a transaction)
  const reportEveryAtomRead = useRecoilCallback(
    ({ snapshot }) =>
      (atomReports: RecoilAtomReports) =>
        atomReports.reportAtoms(snapshot, snapshot.getNodes_UNSTABLE({ isInitialized: true })),
    [],
  );

  React.useEffect(() => {
    identifyOption.current = options.identify;
  });

  React.useEffect(() => {
    const atomReports = createRecoilAtomReports((key) => {
      const identify = identifyOption.current;
      return identify === undefined ? key : identify(key);
    });
    atomReportsOfThisRoot.current = atomReports;
    reportEveryAtomRead(atomReports);
    return () => {
      atomReportsOfThisRoot.current = undefined;
      atomReports.stopReportingAll();
    };
  }, [reportEveryAtomRead]);

  // (A callback that stays the same, or Recoil would subscribe it again at every render)
  const reportTransaction = React.useCallback(({ snapshot }: { snapshot: Snapshot }) => {
    atomReportsOfThisRoot.current?.reportAtoms(
      snapshot,
      snapshot.getNodes_UNSTABLE({ isModified: true }),
    );
  }, []);
  useRecoilTransactionObserver_UNSTABLE(reportTransaction);
}

/**
 * Reports the state of the `<RecoilRoot>` it is rendered in to the MCP session, and
 * renders nothing: `useReportRecoilState()` as a component. Render it once in each root.
 *
 * ```tsx
 * <RecoilRoot>
 *   {process.env.NODE_ENV !== 'production' && <ReportRecoilState />}
 *   <App />
 * </RecoilRoot>
 * ```
 */
export function ReportRecoilState(props: ReportRecoilStateOptions): null {
  useReportRecoilState(props);
  return null;
}
