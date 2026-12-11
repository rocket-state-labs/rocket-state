import { describe, expect, it } from 'vitest';
import {
  hasFlag,
  parseCount,
  parseWatchdog,
  readOption,
  selectLines,
} from '../.github/scripts/compatibility/arguments.ts';
import { LINES, linesOfWatchdog } from '../.github/scripts/compatibility/lines.ts';
import {
  failureIssueBody,
  failureIssueTitle,
  pullRequestBody,
} from '../.github/scripts/compatibility/messages.ts';
import { WATCHDOGS } from '../.github/scripts/compatibility/watchdogs.ts';

describe('readOption', () => {
  it('reads `--name value` and `--name=value`', () => {
    expect(readOption(['--cap', '5'], 'cap')).toBe('5');
    expect(readOption(['--cap=5'], 'cap')).toBe('5');
    expect(readOption(['--line', 'jotai'], 'cap')).toBeUndefined();
  });

  it('tells a flag from its absence', () => {
    expect(hasFlag(['--no-restore'], 'no-restore')).toBe(true);
    expect(hasFlag([], 'no-restore')).toBe(false);
  });
});

describe('parseCount', () => {
  it('falls back when no value is given', () => {
    expect(parseCount(undefined, 15, 100, 'cap')).toBe(15);
    expect(parseCount('', 15, 100, 'cap')).toBe(15);
  });

  it.each(['0', '-1', '1.5', '1e3', '101', '5; rm -rf /', 'five'])('refuses %j', (text) => {
    expect(() => parseCount(text, 15, 100, 'cap')).toThrow('--cap must be a whole number');
  });
});

describe('parseWatchdog and selectLines', () => {
  it('names the two checks and refuses anything else', () => {
    expect(parseWatchdog('react')).toBe(WATCHDOGS.react);
    expect(parseWatchdog(undefined)).toBeNull();
    expect(() => parseWatchdog('everything')).toThrow();
  });

  it("takes every line of a check when no line is named, or 'all' is", () => {
    expect(selectLines(undefined, WATCHDOGS.adapters)).toEqual(linesOfWatchdog('adapters'));
    expect(selectLines('all', WATCHDOGS.adapters)).toEqual(linesOfWatchdog('adapters'));
    expect(selectLines(undefined, null)).toEqual(LINES);
  });

  it('takes the named lines', () => {
    expect(selectLines('jotai,recoil', null).map((line) => line.id)).toEqual(['jotai', 'recoil']);
  });

  it("refuses a line that is not the check's, or not a line at all", () => {
    expect(() => selectLines('react', WATCHDOGS.adapters)).toThrow('not one of the adapters');
    expect(() => selectLines('jotai;id', null)).toThrow('Unknown line');
    expect(() => selectLines('__proto__', null)).toThrow('Unknown line');
  });
});

describe('What the report step writes on GitHub', () => {
  const legendThree = LINES.find((line) => line.id === 'legend-state-3');
  if (legendThree === undefined) {
    throw new Error('No legend-state-3 line');
  }

  it('titles a failure issue exactly, so that an open one is found again', () => {
    expect(failureIssueTitle(legendThree, '3.0.0-beta.49')).toBe(
      'Compatibility failure with Legend-State 3.0.0-beta.49',
    );
  });

  it('says in a failure issue how to stop testing a release', () => {
    expect(failureIssueBody(legendThree, '3.0.0-beta.49', 'https://run')).toContain(
      'supported-versions.ts',
    );
  });

  it("lists the passes in the pull request's body, links the run, and says what to do without checks", () => {
    const body = pullRequestBody(
      WATCHDOGS.adapters,
      [{ lineId: legendThree.id, line: legendThree, version: '3.0.0-beta.49', outcome: 'passed' }],
      'https://github.com/owner/repo/actions/runs/1',
      'a'.repeat(40),
    );
    expect(body).toContain('- Legend-State 3 (pre-releases) `3.0.0-beta.49`');
    expect(body).toContain(`\`${'a'.repeat(40)}\`, plus one commit`);
    expect(body).toContain('Run: https://github.com/owner/repo/actions/runs/1');
    expect(body).toContain('close this pull request and reopen it');
  });

  it('titles both pull requests as Conventional Commits that release nothing', () => {
    for (const watchdog of Object.values(WATCHDOGS)) {
      expect(watchdog.pullRequestTitle).toMatch(/^docs: /);
    }
  });
});
