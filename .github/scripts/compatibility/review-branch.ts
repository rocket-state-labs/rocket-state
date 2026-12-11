/**
 * What the report decides about a watchdog's review branch, and what a review branch may hold.
 * Pure: `github.ts` reads the branch with git, and `report-results.ts` acts on the decision.
 *
 * A review branch is the tested commit plus one commit that changes the record alone, so that
 * the owner reviews it as data. When the branch on GitHub already records exactly the versions
 * a run would record, the run leaves it alone: a push would dismiss the owner's approval and run
 * every check again for nothing.
 */
import { README_PATH } from './readme-blocks.ts';
import { isDate, VERIFIED_DATA_PATH, type VerifiedData } from './verified-data.ts';

/** The only files a review branch may change. */
export const RECORD_FILES: readonly string[] = [VERIFIED_DATA_PATH, README_PATH];

/** The prefix of every branch the watchdogs push. */
export const REVIEW_BRANCH_PREFIX = 'automation/';

/** The files of a branch's changes that are not the record: each makes it more than data. */
export function filesOutsideRecord(changedFiles: readonly string[]): string[] {
  return changedFiles.filter((file) => !RECORD_FILES.includes(file));
}

function versionKeys(data: VerifiedData): Set<string> {
  const keys = new Set<string>();
  for (const [lineId, versions] of Object.entries(data)) {
    for (const version of Object.keys(versions)) {
      keys.add(`${lineId}\n${version}`);
    }
  }
  return keys;
}

/** True when both record exactly the same releases of every line, whatever their dates. */
export function recordsSameVersions(left: VerifiedData, right: VerifiedData): boolean {
  const leftKeys = versionKeys(left);
  const rightKeys = versionKeys(right);
  return leftKeys.size === rightKeys.size && [...leftKeys].every((key) => rightKeys.has(key));
}

/**
 * The dates a branch gave its releases, to be kept when the same releases are recorded again:
 * a pass waiting in a pull request keeps the day it was first recorded. Only days, and none
 * later than today: the branch is not trusted to say more.
 */
export function datesToKeep(branchData: VerifiedData, today: string): VerifiedData {
  const kept: VerifiedData = {};
  for (const [lineId, versions] of Object.entries(branchData)) {
    kept[lineId] = {};
    for (const [version, date] of Object.entries(versions)) {
      if (isDate(date) && date <= today) {
        kept[lineId][version] = date;
      }
    }
  }
  return kept;
}

/** The review branch on GitHub, as the report found it. */
export interface ReviewBranchState {
  /** The files it changes from where it left `main`. */
  changedFiles: readonly string[];
  /** Its `compatibility/verified.json`, or null when that could not be read. */
  data: VerifiedData | null;
  /** An open pull request from it exists. */
  hasOpenPullRequest: boolean;
}

export type ReviewBranchAction =
  /** Commit the record on the tested commit, push it, update the pull request, start the checks. */
  | 'push'
  /** The branch holds this record already: open its pull request, push nothing. */
  | 'open pull request'
  /** The branch holds this record already and its pull request is open: nothing to do. */
  | 'nothing';

export function decideReviewBranch(
  branch: ReviewBranchState | null,
  newData: VerifiedData,
): ReviewBranchAction {
  if (branch === null || branch.data === null) {
    return 'push';
  }
  // A branch someone changed beyond the record is replaced, never left for review.
  if (filesOutsideRecord(branch.changedFiles).length > 0) {
    return 'push';
  }
  if (!recordsSameVersions(branch.data, newData)) {
    return 'push';
  }
  return branch.hasOpenPullRequest ? 'nothing' : 'open pull request';
}
