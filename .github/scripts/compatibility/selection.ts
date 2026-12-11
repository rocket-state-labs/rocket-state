/**
 * Which releases of a line are tested: published by every package the line installs, in the
 * line's series, not older than its minimum, not excluded, and not verified yet. Newest first,
 * so that the release a user is most likely to install is the one tested first.
 */
import { packagesOf, type Line } from './lines.ts';
import { compareVersions, compareVersionsNewestFirst, isVersion } from './versions.ts';

/** Published versions, per package name, as the registry lists them. */
export type PublishedVersions = ReadonlyMap<string, readonly string[]>;

/** True when the line follows this release at all, whether or not it was verified. */
export function isInLine(line: Line, version: unknown): version is string {
  if (!isVersion(version) || !line.versionPattern.test(version)) {
    return false;
  }
  // An own key only: `constructor` or `__proto__` is never an excluded release by accident.
  if (Object.prototype.hasOwnProperty.call(line.excluded, version)) {
    return false;
  }
  return compareVersions(version, line.minimum) >= 0;
}

/** The versions every package of the line has published. */
export function publishedByEveryPackage(line: Line, published: PublishedVersions): string[] {
  const [firstPackage, ...otherPackages] = packagesOf(line);
  const otherLists = otherPackages.map((packageName) => new Set(published.get(packageName)));
  return (published.get(firstPackage) ?? []).filter((version) =>
    otherLists.every((versions) => versions.has(version)),
  );
}

/** True when the release is one of the line's and the registry lists it for every package. */
export function isPublishedInLine(
  line: Line,
  version: unknown,
  published: PublishedVersions,
): version is string {
  return isInLine(line, version) && publishedByEveryPackage(line, published).includes(version);
}

export interface SelectionRequest {
  line: Line;
  published: PublishedVersions;
  /** Recorded as verified already. */
  verified: ReadonlySet<string>;
  /** Tested already in this series of runs (a local run that is resumed). */
  alreadyTested?: ReadonlySet<string>;
  limit: number;
}

export function selectCandidates({
  line,
  published,
  verified,
  alreadyTested = new Set(),
  limit,
}: SelectionRequest): string[] {
  const candidates = publishedByEveryPackage(line, published).filter(
    (version) => isInLine(line, version) && !verified.has(version) && !alreadyTested.has(version),
  );
  return [...new Set(candidates)].sort(compareVersionsNewestFirst).slice(0, limit);
}

/** The releases one run tests, per line id: what the test job tested and the report accepts. */
export type RunPlan = ReadonlyMap<string, readonly string[]>;

export interface PlanRequest {
  lines: readonly Line[];
  published: PublishedVersions;
  /** Every line's verified versions, from `compatibility/verified.json`. */
  verifiedOf: (lineId: string) => ReadonlySet<string>;
  /** Per line, what a results file of an earlier, resumed run settled already. */
  alreadyTestedOf?: (lineId: string) => ReadonlySet<string>;
  cap: number;
}

/**
 * The plan of a run: `selectCandidates` for each line with one cap. The test job tests it, and
 * the report computes it again from the same commit, cap and lines, and records nothing else.
 */
export function planRun({
  lines,
  published,
  verifiedOf,
  alreadyTestedOf,
  cap,
}: PlanRequest): RunPlan {
  const plan = new Map<string, string[]>();
  for (const line of lines) {
    plan.set(
      line.id,
      selectCandidates({
        line,
        published,
        verified: verifiedOf(line.id),
        alreadyTested: alreadyTestedOf?.(line.id) ?? new Set(),
        limit: cap,
      }),
    );
  }
  return plan;
}
