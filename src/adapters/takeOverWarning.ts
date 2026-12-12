import { liveReports } from './sessions';
import type { AdapterSource } from '../types';

/**
 * The warning a developer gets when two stores are reported under one label, in
 * development only: every function here is empty in a production build, so a bundler
 * leaves all of this module out of one.
 *
 * Two stores under one label are most often one store made twice (a `useState`
 * initializer under React's StrictMode, a store made per request, a module run again by
 * hot reload), of which one is in use: the label shows the one that changed last.
 *
 * It is given only while a session is on, as the label is reported to it. With no
 * session on nobody is shown the label, and a suite that makes a store per test would
 * print it for nothing. So a label that is taken over is noted (`noteTakeOver`), the note
 * is dropped when a report under the label stops (`forgetTakeOver`), and the warning is
 * given when a report is made under a label that has a note (`warnOfTakeOver`): at once
 * when a session is on, or as the next session starts and is told what the label holds.
 */

/** The source that each label was last taken by. */
const labelSources = new Map<string, AdapterSource>();
/** The labels taken over and not warned of yet, each with its two sources (`redux, then zustand`). */
const takeOversToWarnOf = new Map<string, string>();
/** The labels a warning was given for: one warning each is enough to act on. */
const warnedLabels = new Set<string>();

/** How many labels are warned of by name in a program; one more warning says the rest are not. */
const MOST_LABELS_WARNED = 3;

/** Notes that a report of `source` takes `label`. Called before it does. */
export function noteTakeOver(label: string, source: AdapterSource): void {
  try {
    // (Written out in full, here and below, so that a bundler leaves all of it out of a
    // production build; read inside a `try`, so that where there is no `process` nothing
    // is thrown)
    if (process.env.NODE_ENV !== 'production') {
      if (liveReports.has(label)) {
        takeOversToWarnOf.set(label, `${labelSources.get(label)}, then ${source}`);
      }
      labelSources.set(label, source);
    }
  } catch {
    // No `process` here, and no bundler that replaced it: nothing is noted
  }
}

/**
 * Drops the note of `label`, as a report under it stops: the two stores that shared it
 * may be one now. If two still do, the next of them to take the label is noted again.
 */
export function forgetTakeOver(label: string): void {
  try {
    if (process.env.NODE_ENV !== 'production') {
      takeOversToWarnOf.delete(label);
    }
  } catch {
    // As in `noteTakeOver`
  }
}

/**
 * Tells a developer, once per label, that the label being reported to a session was
 * taken from another store. Three labels are named at most in a program: the fourth gets
 * one last warning, that further labels reported twice are not listed, and then nothing
 * is said (two TanStack Query clients under one label report each query twice: hundreds
 * of labels).
 */
export function warnOfTakeOver(label: string): void {
  try {
    if (process.env.NODE_ENV !== 'production') {
      const sources = takeOversToWarnOf.get(label);
      takeOversToWarnOf.delete(label);
      if (
        sources !== undefined &&
        !warnedLabels.has(label) &&
        warnedLabels.size <= MOST_LABELS_WARNED
      ) {
        warnedLabels.add(label);
        console.warn(
          warnedLabels.size > MOST_LABELS_WARNED
            ? `Rocket State: "${label}" is reported by two stores as well (${sources}); ` +
                `further labels reported twice are no longer listed.`
            : `Rocket State: two stores are reported as "${label}" (${sources}); the server ` +
                `shows the one that changed last. Give each its own label, or stop reporting ` +
                `the one not in use. (Under React's StrictMode, a store made in a useState ` +
                `initializer is made twice.)`,
        );
      }
    }
  } catch {
    // As in `noteTakeOver`
  }
}
