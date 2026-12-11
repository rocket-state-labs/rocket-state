/**
 * Turns results files into the new data file and README: the step the report job and the
 * local record command share. Pure: the callers read and write the files.
 */
import type { Line } from './lines.ts';
import { renderReadme } from './readme-blocks.ts';
import {
  parseResultsText,
  validateResults,
  type AcceptedResult,
  type ValidationContext,
} from './results.ts';
import { addVerifiedReleases, serializeVerifiedData, type VerifiedData } from './verified-data.ts';

/**
 * One results file and the lines it may speak for. The report reads one per line, uploaded by
 * that line's own job, so that the code of one release cannot report on another library.
 */
export interface ResultsSource {
  text: string;
  lines: readonly Line[];
}

export interface RecordRequest extends Omit<ValidationContext, 'lines'> {
  sources: readonly ResultsSource[];
  readme: string;
  /** Every configured line: the data file and the README list them all, whatever was tested. */
  allLines: readonly Line[];
  /** The day the passes are recorded on, `YYYY-MM-DD`. */
  date: string;
  /** Days already given to some of these releases (on the review branch): kept, not replaced. */
  earlierDates?: VerifiedData;
}

export interface RecordOutcome {
  passes: AcceptedResult[];
  failures: AcceptedResult[];
  skipped: AcceptedResult[];
  ignored: string[];
  data: VerifiedData;
  dataText: string;
  readme: string;
}

export function recordResults(request: RecordRequest): RecordOutcome {
  const accepted: AcceptedResult[] = [];
  const ignored: string[] = [];
  for (const source of request.sources) {
    const parsed = parseResultsText(source.text);
    const validated = validateResults(parsed.results, { ...request, lines: source.lines });
    accepted.push(...validated.accepted);
    ignored.push(...parsed.ignored, ...validated.ignored);
  }
  const passes = accepted.filter((result) => result.outcome === 'passed');
  const data = addVerifiedReleases(
    request.verified,
    passes.map((result) => ({
      lineId: result.line.id,
      version: result.version,
      date: request.earlierDates?.[result.line.id]?.[result.version],
    })),
    request.date,
  );
  return {
    passes,
    failures: accepted.filter((result) => result.outcome === 'failed'),
    skipped: accepted.filter((result) => result.outcome === 'skipped'),
    ignored,
    data,
    dataText: serializeVerifiedData(data, request.allLines),
    readme: renderReadme(request.readme, data, request.allLines),
  };
}
