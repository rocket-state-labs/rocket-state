/**
 * Where the commands work: the repository's root folder, whatever folder they are started
 * from, and the results file in it unless another is named.
 */
import { join, resolve } from 'node:path';
import { RESULTS_FILE_NAME } from './results.ts';

export const REPOSITORY_FOLDER = resolve(import.meta.dirname, '../../..');

/** `--results` is read from the caller's folder; the default file is at the repository's root. */
export function resolveResultsPath(resultsOption: string | undefined): string {
  if (resultsOption === undefined || resultsOption === '') {
    return join(REPOSITORY_FOLDER, RESULTS_FILE_NAME);
  }
  return resolve(resultsOption);
}
