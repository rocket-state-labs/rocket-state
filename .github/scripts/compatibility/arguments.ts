/**
 * The command-line options of the compatibility commands, read and checked before anything
 * runs. A value from a workflow input arrives here as an argument, never inside a shell
 * command, and is refused unless it is one the configuration knows.
 */
import { findLine, LINES, linesOfWatchdog, type Line } from './lines.ts';
import { findWatchdog, type Watchdog } from './watchdogs.ts';

/** The value after `--name`, or undefined. `--name=value` is accepted too. */
export function readOption(argv: readonly string[], name: string): string | undefined {
  const flag = `--${name}`;
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === flag) {
      return argv[index + 1];
    }
    if (argv[index].startsWith(`${flag}=`)) {
      return argv[index].slice(flag.length + 1);
    }
  }
  return undefined;
}

export function hasFlag(argv: readonly string[], name: string): boolean {
  return argv.includes(`--${name}`);
}

/** The largest `--cap`: the test step and the report read it with the same bound. */
export const MAX_CAP = 10_000;

/** A whole number from 1 to `maximum`; no value gives the fallback, anything else throws. */
export function parseCount(
  text: string | undefined,
  fallback: number,
  maximum: number,
  name: string,
): number {
  if (text === undefined || text === '') {
    return fallback;
  }
  if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > maximum) {
    throw new Error(
      `--${name} must be a whole number from 1 to ${maximum}, not ${JSON.stringify(text)}`,
    );
  }
  return Number(text);
}

export function parseWatchdog(text: string | undefined): Watchdog | null {
  if (text === undefined || text === '') {
    return null;
  }
  const watchdog = findWatchdog(text);
  if (watchdog === null) {
    throw new Error(`--watchdog must be react or adapters, not ${JSON.stringify(text)}`);
  }
  return watchdog;
}

/**
 * The lines to work on: `--line a,b` (or `all`), narrowed to the watchdog's lines when one is
 * named. Neither option means every line.
 */
export function selectLines(lineOption: string | undefined, watchdog: Watchdog | null): Line[] {
  const watchdogLines = watchdog === null ? null : linesOfWatchdog(watchdog.id);
  if (lineOption === undefined || lineOption === '' || lineOption === 'all') {
    return watchdogLines ?? [...LINES];
  }
  const lines: Line[] = [];
  for (const lineId of lineOption.split(',')) {
    const line = findLine(lineId.trim());
    if (line === null) {
      throw new Error(`Unknown line ${JSON.stringify(lineId)}`);
    }
    if (watchdogLines !== null && !watchdogLines.includes(line)) {
      throw new Error(`The line ${line.id} is not one of the ${watchdog?.id} check's`);
    }
    lines.push(line);
  }
  return lines;
}
