/**
 * The two daily checks. Each tests the lines that name it, and records what passed on a review
 * branch of its own, so that a React release and an adapter's release never wait on each
 * other's pull request.
 */
import type { WatchdogId } from './lines.ts';

export interface Watchdog {
  id: WatchdogId;
  /**
   * The tested commit plus one commit that changes the record alone; pushed again only by a run
   * that would record other versions than it holds.
   */
  reviewBranch: string;
  /** A Conventional Commit: the title of the pull request and its squashed commit. */
  pullRequestTitle: string;
  /** Applied to the failure issues and the pull request when they exist in the repository. */
  labels: readonly string[];
  /** How many releases of each line one scheduled run tests at most. */
  defaultCap: number;
}

export const WATCHDOGS: Readonly<Record<WatchdogId, Watchdog>> = {
  react: {
    id: 'react',
    reviewBranch: 'automation/react-compatibility',
    pullRequestTitle: 'docs: verify compatibility with new React release(s)',
    labels: ['compatibility', 'react'],
    defaultCap: 15,
  },
  adapters: {
    id: 'adapters',
    reviewBranch: 'automation/adapter-compatibility',
    pullRequestTitle: "docs: verify compatibility with new releases of the adapters' libraries",
    labels: ['compatibility', 'adapters'],
    defaultCap: 5,
  },
};

export function findWatchdog(watchdogId: unknown): Watchdog | null {
  if (watchdogId === 'react' || watchdogId === 'adapters') {
    return WATCHDOGS[watchdogId];
  }
  return null;
}
