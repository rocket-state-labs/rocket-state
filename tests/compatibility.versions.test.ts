import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  compareVersionsNewestFirst,
  isVersion,
  MAX_VERSION_LENGTH,
  parseVersion,
} from '../.github/scripts/compatibility/versions.ts';

describe('parseVersion', () => {
  it('reads a stable release into its three numbers', () => {
    expect(parseVersion('19.3.1')).toEqual({ release: ['19', '3', '1'], preRelease: [] });
  });

  it('reads a pre-release tag into its identifiers', () => {
    expect(parseVersion('3.0.0-beta.48')).toEqual({
      release: ['3', '0', '0'],
      preRelease: ['beta', '48'],
    });
  });

  it.each([
    '',
    '1',
    '1.2',
    '1.2.3.4',
    'v1.2.3',
    ' 1.2.3',
    '1.2.3 ',
    '01.2.3',
    '1.02.3',
    '1.2.3-beta.01',
    '1.2.3+build.5',
    '1.2.3-',
    '1.2.3-beta..1',
    '1.2.3\n',
    '1.2.3;rm -rf /',
    '1.2.3 && curl evil',
    '1.2.3$(id)',
    '1.2.3`id`',
    '../../1.2.3',
    '1.2.3/../../etc/passwd',
    'latest',
    '*',
    '>=1.2.3',
  ])('refuses %j', (text) => {
    expect(parseVersion(text)).toBeNull();
  });

  it('refuses anything that is not a string', () => {
    for (const value of [undefined, null, 1, ['1.2.3'], { version: '1.2.3' }]) {
      expect(isVersion(value)).toBe(false);
    }
  });

  it('refuses a version longer than the limit', () => {
    const long = `1.2.3-${'a'.repeat(MAX_VERSION_LENGTH)}`;
    expect(parseVersion(long)).toBeNull();
  });
});

describe('compareVersions', () => {
  it('orders by major, then minor, then patch, as numbers', () => {
    const ordered = ['2.10.0', '2.9.1', '10.0.0', '2.9.10', '2.9.2'].sort(compareVersions);
    expect(ordered).toEqual(['2.9.1', '2.9.2', '2.9.10', '2.10.0', '10.0.0']);
  });

  it('puts beta.48 after beta.9: numeric identifiers compare as numbers', () => {
    expect(compareVersions('3.0.0-beta.9', '3.0.0-beta.48')).toBe(-1);
  });

  it('puts every pre-release of a version before the release itself', () => {
    expect(compareVersions('3.0.0-beta.48', '3.0.0')).toBe(-1);
    expect(compareVersions('3.0.0', '3.0.0-rc.1')).toBe(1);
  });

  it('follows semantic versioning between pre-release identifiers', () => {
    const ordered = [
      '1.0.0',
      '1.0.0-rc.1',
      '1.0.0-beta.11',
      '1.0.0-beta.2',
      '1.0.0-beta',
      '1.0.0-alpha.beta',
      '1.0.0-alpha.1',
      '1.0.0-alpha',
    ].sort(compareVersions);
    expect(ordered).toEqual([
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0-rc.1',
      '1.0.0',
    ]);
  });

  it('compares numbers too large for a float exactly', () => {
    expect(compareVersions('1.0.90071992547409920', '1.0.90071992547409921')).toBe(-1);
  });

  it('says two equal versions are equal', () => {
    expect(compareVersions('3.0.0-beta.48', '3.0.0-beta.48')).toBe(0);
  });

  it('throws for anything that is not a version, instead of sorting it somewhere', () => {
    expect(() => compareVersions('1.2.3', 'latest')).toThrow('Not a version: "latest"');
  });

  it('sorts newest first on request', () => {
    expect(['1.0.0', '3.0.0-beta.9', '3.0.0-beta.48'].sort(compareVersionsNewestFirst)).toEqual([
      '3.0.0-beta.48',
      '3.0.0-beta.9',
      '1.0.0',
    ]);
  });
});
