import type { RecoilRootReports } from './recoilRootReports';

/**
 * When the reports of a reporter end. In StrictMode (in development, from React 18 on)
 * React cleans the reporter's effect up and sets it up again right after it mounts, with
 * no render and no transaction in between: its reports then go on as they were, and the
 * server hears neither that every label ended nor every atom again. So the reports of a
 * reporter whose effect is cleaned up end once the turn is over, unless the effect was
 * set up again by then.
 */

/** The reports of every reporter whose effect was cleaned up in this turn, and not set up again. */
const rootReportsEnding = new Set<RecoilRootReports>();

/**
 * Returns the reports if they were to end after this turn: they go on, and end no more.
 * `undefined` if they ended, or none were made.
 */
export function continueRootReports(
  rootReports: RecoilRootReports | undefined,
): RecoilRootReports | undefined {
  return rootReports !== undefined && rootReportsEnding.delete(rootReports)
    ? rootReports
    : undefined;
}

/**
 * Ends now the reports of every reporter that ends after this turn. Called as a reporter
 * makes new reports, so that those take the labels the ending ones hold, and not the
 * labels with a number. (From React 17 on, React cleans up every effect of a commit
 * before it sets any up, so none of those is set up again after this)
 */
export function endRootReportsEndingNow(): void {
  for (const rootReports of rootReportsEnding) {
    endRootReports(rootReports);
  }
}

export function endRootReportsAfterThisTurn(rootReports: RecoilRootReports): void {
  rootReportsEnding.add(rootReports);
  void Promise.resolve().then(() => {
    if (rootReportsEnding.has(rootReports)) {
      endRootReports(rootReports);
    }
  });
}

/** Ends every label of the reports: while a session is on, the server is told each ended. */
function endRootReports(rootReports: RecoilRootReports): void {
  rootReportsEnding.delete(rootReports);
  rootReports.stopReportingAll();
}
