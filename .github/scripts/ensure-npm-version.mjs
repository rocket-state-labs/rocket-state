#!/usr/bin/env node
/**
 * Makes sure the global npm CLI is new enough for npm Trusted Publishing (OIDC).
 *
 * Usage: node .github/scripts/ensure-npm-version.mjs <minimum-version>
 *
 * npm Trusted Publishing needs npm >= 11.5.1. @semantic-release/npm runs the
 * `npm` found on PATH (the one next to the Node binary), so that is the one
 * checked here. It is upgraded only when it is too old, which keeps the
 * release job reproducible instead of always pulling `npm@latest`.
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)/;

/** True when `actualVersion` >= `minimumVersion` (both `major.minor.patch`). */
export function isAtLeast(actualVersion, minimumVersion) {
  const actualMatch = VERSION_PATTERN.exec(actualVersion.trim());
  const minimumMatch = VERSION_PATTERN.exec(minimumVersion.trim());
  if (!actualMatch || !minimumMatch) {
    throw new Error(
      `Cannot compare versions ${JSON.stringify(actualVersion)} and ${JSON.stringify(minimumVersion)}`,
    );
  }
  for (let index = 1; index <= 3; index += 1) {
    const difference = Number(actualMatch[index]) - Number(minimumMatch[index]);
    if (difference !== 0) {
      return difference > 0;
    }
  }
  return true;
}

function readNpmVersion() {
  return execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim();
}

export function main(minimumVersion) {
  if (!minimumVersion || !VERSION_PATTERN.test(minimumVersion)) {
    throw new Error('Usage: ensure-npm-version.mjs <minimum-version>, e.g. 11.5.1');
  }
  const currentVersion = readNpmVersion();
  if (isAtLeast(currentVersion, minimumVersion)) {
    console.log(`npm ${currentVersion} satisfies >= ${minimumVersion}.`);
    return;
  }
  console.log(`npm ${currentVersion} is older than ${minimumVersion}; installing npm@latest.`);
  execFileSync('npm', ['install', '--global', 'npm@latest'], { stdio: 'inherit' });
  const upgradedVersion = readNpmVersion();
  if (!isAtLeast(upgradedVersion, minimumVersion)) {
    throw new Error(`npm ${upgradedVersion} is still older than ${minimumVersion}.`);
  }
  console.log(`npm upgraded to ${upgradedVersion}.`);
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  main(process.argv[2]);
}
