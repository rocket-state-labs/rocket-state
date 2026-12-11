import { describe, expect, it } from 'vitest';
import { installSpecs, LINES, packagesOf } from '../.github/scripts/compatibility/lines.ts';
import {
  isInLine,
  isPublishedInLine,
  publishedByEveryPackage,
  selectCandidates,
} from '../.github/scripts/compatibility/selection.ts';
import { makeLine, publishedFor } from './helpers/compatibilityLines';

const stableLine = makeLine({ minimum: '4.0.0' });

const betaLine = makeLine({
  id: 'legend-state-3',
  installs: [{ packageName: '@legendapp/state', installAs: '@legendapp/state-v3' }],
  versionPattern: /^3\.0\.0-beta\.\d+$/,
  minimum: '3.0.0-beta.5',
});

const twoPackageLine = makeLine({
  id: 'react',
  installs: [
    { packageName: 'react', installAs: 'react' },
    { packageName: 'react-dom', installAs: 'react-dom' },
  ],
  minimum: '16.8.0',
});

describe('isInLine', () => {
  it('takes a stable release from the minimum on', () => {
    expect(isInLine(stableLine, '4.0.0')).toBe(true);
    expect(isInLine(stableLine, '5.1.0')).toBe(true);
  });

  it('refuses a release older than the minimum', () => {
    expect(isInLine(stableLine, '3.9.9')).toBe(false);
  });

  it('refuses every pre-release on a stable line', () => {
    expect(isInLine(stableLine, '5.0.0-rc.1')).toBe(false);
    expect(isInLine(stableLine, '5.0.0-beta.3')).toBe(false);
  });

  it("takes only the betas of a pre-release line's series", () => {
    expect(isInLine(betaLine, '3.0.0-beta.48')).toBe(true);
    expect(isInLine(betaLine, '3.0.0-next.1')).toBe(false);
    expect(isInLine(betaLine, '3.0.0-alpha.7')).toBe(false);
    expect(isInLine(betaLine, '3.0.0')).toBe(false);
    expect(isInLine(betaLine, '2.1.15')).toBe(false);
  });

  it('compares a beta with the minimum as a pre-release: beta.48 is not below beta.5', () => {
    expect(isInLine(betaLine, '3.0.0-beta.48')).toBe(true);
    expect(isInLine(betaLine, '3.0.0-beta.4')).toBe(false);
  });

  it('refuses an excluded release', () => {
    const line = makeLine({ excluded: { '4.5.0': 'published broken, withdrawn the same day' } });
    expect(isInLine(line, '4.5.0')).toBe(false);
    expect(isInLine(line, '4.5.1')).toBe(true);
  });

  it('never takes a name of Object.prototype for an excluded release', () => {
    expect(isInLine(stableLine, 'constructor')).toBe(false);
    expect(isInLine(makeLine({ excluded: {} }), '4.0.0')).toBe(true);
  });

  it('refuses what is not a version', () => {
    expect(isInLine(stableLine, '4.0.0; echo hacked')).toBe(false);
    expect(isInLine(stableLine, 4)).toBe(false);
  });
});

describe('publishedByEveryPackage', () => {
  it('keeps only the versions every package of the line has published', () => {
    const published = new Map([
      ['react', ['16.8.0', '16.8.1', '17.0.0']],
      ['react-dom', ['16.8.0', '17.0.0']],
    ]);
    expect(publishedByEveryPackage(twoPackageLine, published)).toEqual(['16.8.0', '17.0.0']);
  });

  it('has nothing when the registry listed nothing for the package', () => {
    expect(publishedByEveryPackage(stableLine, new Map())).toEqual([]);
  });
});

describe('isPublishedInLine', () => {
  it('needs both: the line takes it and the registry lists it', () => {
    const published = publishedFor('zustand', ['4.0.0', '4.1.0']);
    expect(isPublishedInLine(stableLine, '4.1.0', published)).toBe(true);
    expect(isPublishedInLine(stableLine, '4.2.0', published)).toBe(false);
  });
});

describe('selectCandidates', () => {
  const published = publishedFor('zustand', [
    '3.7.2',
    '4.0.0',
    '4.0.0-rc.1',
    '4.5.0',
    '4.5.1',
    '5.0.0',
    '5.0.1',
    '5.1.0',
  ]);

  it('lists the releases not verified yet, newest first', () => {
    expect(
      selectCandidates({
        line: stableLine,
        published,
        verified: new Set(['4.0.0', '5.0.0']),
        limit: 10,
      }),
    ).toEqual(['5.1.0', '5.0.1', '4.5.1', '4.5.0']);
  });

  it('stops at the cap, keeping the newest', () => {
    expect(
      selectCandidates({ line: stableLine, published, verified: new Set(), limit: 2 }),
    ).toEqual(['5.1.0', '5.0.1']);
  });

  it('leaves out what a resumed run has tested already', () => {
    expect(
      selectCandidates({
        line: stableLine,
        published,
        verified: new Set(),
        alreadyTested: new Set(['5.1.0', '5.0.1']),
        limit: 2,
      }),
    ).toEqual(['5.0.0', '4.5.1']);
  });

  it('orders the betas of a pre-release line by number, newest first', () => {
    const betas = publishedFor('@legendapp/state', [
      '2.1.15',
      '3.0.0-beta.9',
      '3.0.0-beta.48',
      '3.0.0-beta.10',
      '3.0.0-next.1',
      '3.0.0-beta.4',
    ]);
    expect(
      selectCandidates({ line: betaLine, published: betas, verified: new Set(), limit: 10 }),
    ).toEqual(['3.0.0-beta.48', '3.0.0-beta.10', '3.0.0-beta.9']);
  });

  it('lists a version the registry repeats once', () => {
    expect(
      selectCandidates({
        line: stableLine,
        published: publishedFor('zustand', ['5.1.0', '5.1.0']),
        verified: new Set(),
        limit: 10,
      }),
    ).toEqual(['5.1.0']);
  });
});

describe('the configured lines', () => {
  it('each have an id of their own', () => {
    const ids = LINES.map((line) => line.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('each take their own minimum and pinned versions', () => {
    for (const line of LINES) {
      expect(isInLine(line, line.minimum), `${line.id} ${line.minimum}`).toBe(true);
      for (const version of line.pinned) {
        expect(isInLine(line, version), `${line.id} ${version}`).toBe(true);
      }
    }
  });

  it('install React as react and react-dom of one version', () => {
    const react = LINES.find((line) => line.id === 'react');
    expect(react && installSpecs(react, '18.3.1')).toEqual(['react@18.3.1', 'react-dom@18.3.1']);
  });

  it("install Legend-State's betas under the name the tests import", () => {
    const legendThree = LINES.find((line) => line.id === 'legend-state-3');
    expect(legendThree && packagesOf(legendThree)).toEqual(['@legendapp/state']);
    expect(legendThree && installSpecs(legendThree, '3.0.0-beta.48')).toEqual([
      '@legendapp/state-v3@npm:@legendapp/state@3.0.0-beta.48',
    ]);
  });
});
