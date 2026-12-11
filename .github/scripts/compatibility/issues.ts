/**
 * Which failure issues the report opens, and which issues are its own. Pure: `github.ts` asks
 * GitHub and acts.
 *
 * An issue is the watchdog's own only if the workflow's account opened it: anyone can open an
 * issue with the same title, and such an issue must neither stop the watchdog from opening its
 * own nor be closed by a pass. One run opens a few issues at most; the rest of its failures are
 * listed in one summary issue, so that a bad day (or a release that lies about its tests) cannot
 * flood the tracker.
 */

/** The most failure issues one run opens; the rest go into one summary issue. */
export const MAX_NEW_FAILURE_ISSUES = 5;

/** The login `gh` reports for an issue opened with a workflow's `GITHUB_TOKEN`. */
const WORKFLOW_LOGINS: readonly string[] = ['app/github-actions', 'github-actions'];

export interface ListedIssue {
  number: number;
  title: string;
  author?: { login?: unknown; is_bot?: unknown } | null;
}

/**
 * Opened by the workflow's account. `app/github-actions` cannot be a person's login (a login has
 * no `/`); the bare `github-actions` counts only when GitHub says it is a bot.
 */
export function isOwnIssue(issue: ListedIssue): boolean {
  const login = issue.author?.login;
  if (login === WORKFLOW_LOGINS[0]) {
    return true;
  }
  return login === WORKFLOW_LOGINS[1] && issue.author?.is_bot === true;
}

/** The numbers of the watchdog's own open issues with exactly this title. */
export function ownIssueNumbers(issues: readonly ListedIssue[], title: string): number[] {
  return issues
    .filter((issue) => issue.title === title && isOwnIssue(issue))
    .map((issue) => issue.number);
}

export interface FailurePlan<Failure> {
  /** Each gets an issue of its own. */
  open: Failure[];
  /** Listed together in the summary issue. */
  overflow: Failure[];
}

/** Splits the failures that have no open issue yet into those to open and the rest. */
export function planFailureIssues<Failure>(
  failures: readonly Failure[],
  hasOpenIssue: (failure: Failure) => boolean,
  limit: number = MAX_NEW_FAILURE_ISSUES,
): FailurePlan<Failure> {
  const plan: FailurePlan<Failure> = { open: [], overflow: [] };
  for (const failure of failures) {
    if (hasOpenIssue(failure)) {
      continue;
    }
    if (plan.open.length < limit) {
      plan.open.push(failure);
    } else {
      plan.overflow.push(failure);
    }
  }
  return plan;
}
