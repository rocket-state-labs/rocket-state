// The release a blog capture names: the newest release tag whose `src/` is the source being
// captured, byte for byte. `version` in package.json is the first version of the series (it
// never changes between releases), so it cannot say which release an example ran on; a tag can.
//
//   releaseOfSource()   '0.1.0-alpha.1', or '0.1.0-alpha.1 and unreleased changes' when the
//                       source has changed since the newest tag
//
// `pnpm docs:blog-captures` records it in every capture, and `pnpm docs:check` and the recipes'
// tests hold each capture to it. It needs the release tags: a checkout without them (a shallow
// clone) fails here, with the command that fetches them, rather than guess.
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** What a capture of source that no release tag holds records after the newest tag. */
export const UNRELEASED = 'and unreleased changes';

function git(args) {
  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' }).trim();
}

/** `true` when `src/` in the working tree, committed or not, is the tag's. */
function isSourceOf(tag) {
  try {
    git(['diff', '--quiet', tag, '--', 'src']);
  } catch {
    return false;
  }
  // A file added to src/ and not yet known to git is a change too
  return git(['ls-files', '--others', '--exclude-standard', '--', 'src']) === '';
}

/** Semantic versions, newest first: `0.1.0` before `0.1.0-beta.0` before `0.1.0-alpha.2`. */
function newestFirst(left, right) {
  const parse = (tag) => {
    const [, core, pre] = /^v(\d+\.\d+\.\d+)(?:-(.+))?$/.exec(tag) ?? [, '0.0.0', undefined];
    return { numbers: core.split('.').map(Number), pre };
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    if (a.numbers[index] !== b.numbers[index]) return b.numbers[index] - a.numbers[index];
  }
  if (a.pre === b.pre) return 0;
  if (a.pre === undefined) return -1;
  if (b.pre === undefined) return 1;
  // `alpha.10` after `alpha.9`: the series by name, then its number
  const [aSeries, aNumber] = a.pre.split('.');
  const [bSeries, bNumber] = b.pre.split('.');
  if (aSeries !== bSeries) return aSeries < bSeries ? 1 : -1;
  return Number(bNumber) - Number(aNumber);
}

let found;

/** The release whose source this is (see the top of this file). */
export function releaseOfSource() {
  if (found !== undefined) return found;
  const tags = git(['tag', '--list', 'v[0-9]*'])
    .split('\n')
    .filter((tag) => /^v\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/.test(tag))
    .sort(newestFirst);
  if (tags.length === 0) {
    throw new Error(
      'No release tag (v0.1.0-alpha.1, ...) is in this checkout, so the release a blog capture ran on ' +
        'cannot be named: run `git fetch --tags` (a CI checkout needs `fetch-depth: 0`).',
    );
  }
  const matching = tags.find(isSourceOf);
  found = matching === undefined ? `${tags[0].slice(1)} ${UNRELEASED}` : matching.slice(1);
  return found;
}
