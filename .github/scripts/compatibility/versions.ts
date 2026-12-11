/**
 * Version numbers as npm publishes them: `major.minor.patch`, optionally followed by a
 * pre-release tag (`3.0.0-beta.48`). Build metadata (`+...`) is refused, and so is a number
 * with a leading zero, so that one release has exactly one spelling.
 *
 * A version reaches a command line (`pnpm add -D react@<version>`), so the shape is checked
 * with an anchored pattern and a length limit before anything else looks at it.
 */

export const MAX_VERSION_LENGTH = 64;

const NUMBER = '(0|[1-9]\\d*)';
const PRE_RELEASE = '(?:-([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?';
const VERSION_SHAPE = new RegExp(`^${NUMBER}\\.${NUMBER}\\.${NUMBER}${PRE_RELEASE}$`);
const DIGITS_ONLY = /^\d+$/;

export interface ParsedVersion {
  /** The three release numbers, as digit strings: compared exactly, however long. */
  release: [string, string, string];
  /** The dot-separated pre-release identifiers; empty for a stable release. */
  preRelease: string[];
}

/** Parses a version, or returns null for anything that is not one. */
export function parseVersion(version: unknown): ParsedVersion | null {
  if (typeof version !== 'string' || version.length > MAX_VERSION_LENGTH) {
    return null;
  }
  const match = VERSION_SHAPE.exec(version);
  if (match === null) {
    return null;
  }
  // A numeric pre-release identifier with a leading zero (`beta.01`) has two spellings.
  const preRelease = match[4] === undefined ? [] : match[4].split('.');
  if (preRelease.some((identifier) => DIGITS_ONLY.test(identifier) && /^0\d/.test(identifier))) {
    return null;
  }
  return { release: [match[1], match[2], match[3]], preRelease };
}

export function isVersion(version: unknown): version is string {
  return parseVersion(version) !== null;
}

/** Compares two digit strings without leading zeros as numbers, however long they are. */
function compareDigits(left: string, right: string): number {
  if (left.length !== right.length) {
    return left.length - right.length;
  }
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/** Semantic versioning's order of two pre-release identifiers. */
function compareIdentifiers(left: string, right: string): number {
  const leftIsNumber = DIGITS_ONLY.test(left);
  const rightIsNumber = DIGITS_ONLY.test(right);
  if (leftIsNumber && rightIsNumber) {
    return compareDigits(left, right);
  }
  // A numeric identifier sorts before a word: `beta.9` < `beta.x`.
  if (leftIsNumber !== rightIsNumber) {
    return leftIsNumber ? -1 : 1;
  }
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function comparePreReleases(left: string[], right: string[]): number {
  // A release sorts after every pre-release of it: `3.0.0-beta.48` < `3.0.0`.
  if (left.length === 0 || right.length === 0) {
    return right.length - left.length;
  }
  const sharedLength = Math.min(left.length, right.length);
  for (let index = 0; index < sharedLength; index += 1) {
    const difference = compareIdentifiers(left[index], right[index]);
    if (difference !== 0) {
      return difference;
    }
  }
  return left.length - right.length;
}

/**
 * Sort comparator, oldest first, in semantic versioning's order: `3.0.0-beta.9` sorts before
 * `3.0.0-beta.48`. Throws for anything that is not a version, so a mistake is never sorted
 * somewhere quietly.
 */
export function compareVersions(leftVersion: string, rightVersion: string): number {
  const left = parseVersion(leftVersion);
  const right = parseVersion(rightVersion);
  if (left === null || right === null) {
    throw new Error(`Not a version: ${JSON.stringify(left === null ? leftVersion : rightVersion)}`);
  }
  for (let index = 0; index < 3; index += 1) {
    const difference = compareDigits(left.release[index], right.release[index]);
    if (difference !== 0) {
      return Math.sign(difference);
    }
  }
  return Math.sign(comparePreReleases(left.preRelease, right.preRelease));
}

export function compareVersionsNewestFirst(leftVersion: string, rightVersion: string): number {
  return compareVersions(rightVersion, leftVersion);
}
