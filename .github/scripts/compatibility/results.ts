/**
 * The results file: one JSON object per line, `{"line":"jotai","version":"3.1.0","outcome":"passed"}`,
 * appended as each candidate finishes, so that a long local run can be stopped and resumed.
 *
 * The file is written on the machine that tested the releases: by this engine alone, outside
 * the containers the releases ran in, but a release that broke out of one (or ran on the machine,
 * with `--no-container`) could rewrite it. So whoever records it trusts nothing in it: `validateResults` keeps an entry only if its line
 * is known, its version is one the registry lists for that line and that is not verified yet
 * (and, for the report, one the run planned to test), and its outcome is one of three words.
 * Everything else is reported and dropped.
 */
import type { Line } from './lines.ts';
import { isPublishedInLine, type PublishedVersions, type RunPlan } from './selection.ts';
import type { VerifiedData } from './verified-data.ts';

export type Outcome = 'passed' | 'failed' | 'skipped';

export interface CandidateResult {
  lineId: string;
  version: string;
  outcome: Outcome;
}

export interface AcceptedResult extends CandidateResult {
  line: Line;
}

export const RESULTS_FILE_NAME = 'compatibility-results.jsonl';

/** The artifact one line's test job uploads its results file as; the report reads one per line. */
export function resultsArtifactName(lineId: string): string {
  return `compatibility-results-${lineId}`;
}

/** Larger than any honest file: thousands of results are under 100 kB. */
export const MAX_RESULTS_FILE_BYTES = 1_000_000;
const MAX_ENTRY_LENGTH = 300;
const OUTCOMES: readonly string[] = ['passed', 'failed', 'skipped'];

export function formatResult(result: CandidateResult): string {
  const entry = { line: result.lineId, version: result.version, outcome: result.outcome };
  return `${JSON.stringify(entry)}\n`;
}

export interface ParsedResults {
  results: CandidateResult[];
  /** Each dropped entry, quoted with JSON.stringify so that it prints on one line. */
  ignored: string[];
}

function readEntry(text: string): CandidateResult | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const { line, version, outcome } = parsed as Record<string, unknown>;
  if (typeof line !== 'string' || typeof version !== 'string' || typeof outcome !== 'string') {
    return null;
  }
  if (!OUTCOMES.includes(outcome)) {
    return null;
  }
  return { lineId: line, version, outcome: outcome as Outcome };
}

/**
 * Reads the file's entries by shape alone. A release tested twice (a resumed run) counts by
 * its last result.
 */
export function parseResultsText(text: string): ParsedResults {
  const latest = new Map<string, CandidateResult>();
  const ignored: string[] = [];
  if (text.length > MAX_RESULTS_FILE_BYTES) {
    return { results: [], ignored: [`the whole file: ${text.length} bytes`] };
  }
  for (const rawEntry of text.split('\n')) {
    const entryText = rawEntry.trim();
    if (entryText === '') {
      continue;
    }
    const entry = entryText.length <= MAX_ENTRY_LENGTH ? readEntry(entryText) : null;
    if (entry === null) {
      ignored.push(JSON.stringify(entryText.slice(0, MAX_ENTRY_LENGTH)));
      continue;
    }
    // Deleted first, so that the entry moves to the end of the order.
    const key = `${entry.lineId}\n${entry.version}`;
    latest.delete(key);
    latest.set(key, entry);
  }
  return { results: [...latest.values()], ignored };
}

export interface ValidationContext {
  /** The lines whose results are wanted, from the configuration: any other entry is dropped. */
  lines: readonly Line[];
  published: PublishedVersions;
  verified: VerifiedData;
  /**
   * The releases this run set out to test, computed again by whoever records (`planRun`): a
   * result for any other release is dropped. Absent for a local record, whose results file may
   * gather many runs.
   */
  plan?: RunPlan;
}

export interface ValidatedResults {
  accepted: AcceptedResult[];
  ignored: string[];
}

export function validateResults(
  results: readonly CandidateResult[],
  context: ValidationContext,
): ValidatedResults {
  const accepted: AcceptedResult[] = [];
  const ignored: string[] = [];
  for (const result of results) {
    // Compared by equality with each id, never used as a key: `__proto__` finds nothing.
    const line = context.lines.find((candidateLine) => candidateLine.id === result.lineId);
    const quoted = `${JSON.stringify(result.lineId)} ${JSON.stringify(result.version)}`;
    if (line === undefined) {
      ignored.push(`${quoted}: not a line of this check`);
      continue;
    }
    if (!isPublishedInLine(line, result.version, context.published)) {
      ignored.push(`${quoted}: not a published release this line tests`);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(context.verified[line.id] ?? {}, result.version)) {
      ignored.push(`${quoted}: verified already`);
      continue;
    }
    if (context.plan !== undefined && !context.plan.get(line.id)?.includes(result.version)) {
      ignored.push(`${quoted}: not one of the releases this run set out to test`);
      continue;
    }
    accepted.push({ ...result, line });
  }
  return { accepted, ignored };
}
