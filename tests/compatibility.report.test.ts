import { describe, expect, it } from 'vitest';
import { isReviewBranch } from '../.github/scripts/compatibility/check-review-branch.ts';
import {
  isOwnIssue,
  MAX_NEW_FAILURE_ISSUES,
  ownIssueNumbers,
  planFailureIssues,
} from '../.github/scripts/compatibility/issues.ts';
import { findLine } from '../.github/scripts/compatibility/lines.ts';
import { summaryIssueBody, summaryIssueTitle } from '../.github/scripts/compatibility/messages.ts';
import {
  datesToKeep,
  decideReviewBranch,
  filesOutsideRecord,
  recordsSameVersions,
} from '../.github/scripts/compatibility/review-branch.ts';
import { planRun } from '../.github/scripts/compatibility/selection.ts';
import { WATCHDOGS } from '../.github/scripts/compatibility/watchdogs.ts';
import { makeLine, publishedFor } from './helpers/compatibilityLines';

const BOT = { login: 'app/github-actions', is_bot: true };

describe('isOwnIssue', () => {
  it("takes an issue opened by the workflow's account", () => {
    expect(isOwnIssue({ number: 1, title: 't', author: BOT })).toBe(true);
    expect(
      isOwnIssue({ number: 1, title: 't', author: { login: 'github-actions', is_bot: true } }),
    ).toBe(true);
  });

  it.each([
    ['a person', { login: 'someone', is_bot: false }],
    ['a person who names themselves after the bot', { login: 'github-actions', is_bot: false }],
    ['another app', { login: 'app/dependabot', is_bot: true }],
    ['no author (a deleted account)', null],
    ['a login that is not text', { login: ['app/github-actions'], is_bot: true }],
  ])('refuses an issue opened by %s', (_description, author) => {
    expect(isOwnIssue({ number: 1, title: 't', author })).toBe(false);
  });

  it('finds the own issues of one title, and neither a stranger’s nor a similar title', () => {
    const title = 'Compatibility failure with React 19.4.0';
    const issues = [
      { number: 1, title, author: { login: 'mallory', is_bot: false } },
      { number: 2, title: `${title}.1`, author: BOT },
      { number: 3, title, author: BOT },
    ];
    expect(ownIssueNumbers(issues, title)).toEqual([3]);
  });
});

describe('planFailureIssues', () => {
  const failures = Array.from({ length: 9 }, (_unused, index) => `1.0.${index}`);

  it('opens a few issues per run and lists the rest in one', () => {
    const plan = planFailureIssues(failures, () => false);
    expect(plan.open).toEqual(failures.slice(0, MAX_NEW_FAILURE_ISSUES));
    expect(plan.overflow).toEqual(failures.slice(MAX_NEW_FAILURE_ISSUES));
  });

  it('does not count a failure whose issue is open already', () => {
    const plan = planFailureIssues(failures, (version) => version < '1.0.4', 3);
    expect(plan.open).toEqual(['1.0.4', '1.0.5', '1.0.6']);
    expect(plan.overflow).toEqual(['1.0.7', '1.0.8']);
  });

  it('opens none and lists none when every failure has its issue', () => {
    expect(planFailureIssues(failures, () => true)).toEqual({ open: [], overflow: [] });
  });
});

describe('The summary issue', () => {
  it('has one stable title per watchdog and lists each failure it was given', () => {
    const jotai = findLine('jotai');
    if (jotai === null) {
      throw new Error('No jotai line');
    }
    expect(summaryIssueTitle(WATCHDOGS.adapters)).toBe(
      'Compatibility failures not filed one by one (adapters)',
    );
    const body = summaryIssueBody(
      [{ lineId: 'jotai', line: jotai, version: '9.9.9', outcome: 'failed' }],
      'https://run',
    );
    expect(body).toContain('- Jotai `9.9.9`');
    expect(body).toContain('Run: https://run');
  });
});

describe('planRun', () => {
  const zustand = makeLine({ minimum: '4.0.0' });
  const published = publishedFor('zustand', ['4.0.0', '4.1.0', '5.0.0', '5.1.0']);

  it("is each line's newest releases not verified yet, up to the cap", () => {
    const plan = planRun({
      lines: [zustand],
      published,
      verifiedOf: () => new Set(['5.1.0']),
      cap: 2,
    });
    expect(plan.get('zustand')).toEqual(['5.0.0', '4.1.0']);
  });

  it('is the same when computed again from the same inputs (the report and the test job)', () => {
    const request = { lines: [zustand], published, verifiedOf: () => new Set<string>(), cap: 3 };
    expect(planRun(request)).toEqual(planRun(request));
  });

  it('leaves out what a resumed local run has settled', () => {
    const plan = planRun({
      lines: [zustand],
      published,
      verifiedOf: () => new Set(),
      alreadyTestedOf: () => new Set(['5.1.0']),
      cap: 1,
    });
    expect(plan.get('zustand')).toEqual(['5.0.0']);
  });
});

describe('The review branch', () => {
  const recorded = { react: { '19.3.1': '2026-12-01', '19.4.0': '2026-12-09' }, jotai: {} };

  it('may change the record alone', () => {
    expect(filesOutsideRecord(['compatibility/verified.json', 'README.md'])).toEqual([]);
    expect(
      filesOutsideRecord([
        'README.md',
        '.github/workflows/release.yml',
        'src/index.ts',
        'readme.md',
      ]),
    ).toEqual(['.github/workflows/release.yml', 'src/index.ts', 'readme.md']);
  });

  it('records the same versions whatever their dates and empty lines', () => {
    expect(
      recordsSameVersions(recorded, {
        react: { '19.4.0': '2026-12-10', '19.3.1': '2026-12-01' },
      }),
    ).toBe(true);
    expect(recordsSameVersions(recorded, { react: { '19.3.1': '2026-12-01' } })).toBe(false);
    expect(recordsSameVersions(recorded, { ...recorded, jotai: { '3.1.0': '2026-12-10' } })).toBe(
      false,
    );
  });

  it('keeps only real days no later than today from the branch', () => {
    expect(
      datesToKeep(
        { react: { '19.4.0': '2026-12-09', '19.5.0': '2027-01-01', '19.6.0': 'yesterday' } },
        '2026-12-10',
      ),
    ).toEqual({ react: { '19.4.0': '2026-12-09' } });
  });

  const clean = {
    changedFiles: ['compatibility/verified.json', 'README.md'],
    data: recorded,
    hasOpenPullRequest: true,
  };

  it('is left alone, approval and all, when it records exactly these versions', () => {
    expect(decideReviewBranch(clean, recorded)).toBe('nothing');
  });

  it('gets its pull request opened again, without a push, when that was closed', () => {
    expect(decideReviewBranch({ ...clean, hasOpenPullRequest: false }, recorded)).toBe(
      'open pull request',
    );
  });

  it('is pushed when a release is new, or one is gone', () => {
    expect(decideReviewBranch(clean, { ...recorded, jotai: { '3.1.0': '2026-12-10' } })).toBe(
      'push',
    );
    expect(decideReviewBranch(clean, { react: { '19.3.1': '2026-12-01' } })).toBe('push');
  });

  it('is pushed when there is none, or its record cannot be read', () => {
    expect(decideReviewBranch(null, recorded)).toBe('push');
    expect(decideReviewBranch({ ...clean, data: null }, recorded)).toBe('push');
  });

  it('is replaced when someone changed more than the record on it', () => {
    expect(
      decideReviewBranch(
        { ...clean, changedFiles: [...clean.changedFiles, 'package.json'] },
        recorded,
      ),
    ).toBe('push');
  });
});

describe("ci.yml's review branch check", () => {
  it("applies to this repository's automation branches", () => {
    expect(isReviewBranch('automation/react-compatibility', 'o/r', 'o/r')).toBe(true);
  });

  it.each([
    ['main', 'o/r'],
    ['feat/adapters', 'o/r'],
    ['automation/react-compatibility', 'fork/r'],
    [undefined, 'o/r'],
    ['automation/x', undefined],
  ])('does not apply to %s from %s', (branch, headRepository) => {
    expect(isReviewBranch(branch, headRepository, 'o/r')).toBe(false);
  });
});
