/**
 * Turns a results file into the new data file and README: the step the report job and the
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

export interface RecordRequest extends ValidationContext {
  resultsText: string;
  readme: string;
  /** Every configured line: the data file and the README list them all, whatever was tested. */
  allLines: readonly Line[];
  /** The day the passes are recorded on, `YYYY-MM-DD`. */
  date: string;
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
  const parsed = parseResultsText(request.resultsText);
  const validated = validateResults(parsed.results, request);
  const passes = validated.accepted.filter((result) => result.outcome === 'passed');
  const data = addVerifiedReleases(
    request.verified,
    passes.map((result) => ({ lineId: result.line.id, version: result.version })),
    request.date,
  );
  return {
    passes,
    failures: validated.accepted.filter((result) => result.outcome === 'failed'),
    skipped: validated.accepted.filter((result) => result.outcome === 'skipped'),
    ignored: [...parsed.ignored, ...validated.ignored],
    data,
    dataText: serializeVerifiedData(data, request.allLines),
    readme: renderReadme(request.readme, data, request.allLines),
  };
}
