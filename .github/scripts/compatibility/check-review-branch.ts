/**
 * The `review branch` check of `ci.yml`: a branch the watchdogs push (`automation/...`) may
 * differ from `main` in `compatibility/verified.json` and README.md alone, so that the owner
 * reviews its pull request as data. Any other branch passes.
 *
 *   BRANCH=automation/react-compatibility HEAD_REPOSITORY=owner/repo REPOSITORY=owner/repo \
 *     node .github/scripts/compatibility/check-review-branch.ts
 *
 * Run on a checkout of the branch's head with `origin/main` fetched. A fork's branch is not a
 * review branch, whatever its name.
 */
import { changedFilesSinceMain } from './github.ts';
import { filesOutsideRecord, RECORD_FILES, REVIEW_BRANCH_PREFIX } from './review-branch.ts';

export function isReviewBranch(
  branch: string | undefined,
  headRepository: string | undefined,
  repository: string | undefined,
): boolean {
  return (
    branch !== undefined &&
    branch.startsWith(REVIEW_BRANCH_PREFIX) &&
    headRepository !== undefined &&
    headRepository === repository
  );
}

export function checkReviewBranch(environment: NodeJS.ProcessEnv): void {
  const { BRANCH, HEAD_REPOSITORY, REPOSITORY } = environment;
  if (!isReviewBranch(BRANCH, HEAD_REPOSITORY, REPOSITORY)) {
    console.log('Not a review branch of the compatibility checks: nothing to check.');
    return;
  }
  const outside = filesOutsideRecord(changedFilesSinceMain('HEAD'));
  if (outside.length > 0) {
    throw new Error(
      `This review branch changes more than ${RECORD_FILES.join(' and ')}: ` +
        `${JSON.stringify(outside)}. Close its pull request; the next run replaces the branch.`,
    );
  }
  console.log(`This review branch changes ${RECORD_FILES.join(' and ')} alone, or less.`);
}

if (import.meta.main) {
  try {
    checkReviewBranch(process.env);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
