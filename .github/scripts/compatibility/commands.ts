/**
 * Every external command of the compatibility checks runs through here: with an argument
 * array and no shell, so that no value is ever read by a shell.
 */
import { execFileSync } from 'node:child_process';

/** Runs a command with its output shown; throws when it exits with an error. */
export function run(command: string, args: readonly string[]): void {
  execFileSync(command, args, { stdio: 'inherit', shell: false });
}

/** Runs a command and returns what it printed; throws when it exits with an error. */
export function capture(command: string, args: readonly string[]): string {
  return execFileSync(command, args, {
    encoding: 'utf8',
    shell: false,
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Whether a command ended because the person pressed Ctrl-C (it got SIGINT too). */
export function wasInterrupted(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { signal?: unknown }).signal === 'SIGINT'
  );
}

/** Runs a command; 'passed', 'failed', or 'interrupted' when Ctrl-C stopped it. */
export function runForOutcome(
  command: string,
  args: readonly string[],
): 'passed' | 'failed' | 'interrupted' {
  try {
    run(command, args);
    return 'passed';
  } catch (error) {
    return wasInterrupted(error) ? 'interrupted' : 'failed';
  }
}
