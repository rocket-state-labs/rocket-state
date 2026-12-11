import { createRequire } from 'node:module';
import * as queryCore from '@tanstack/query-core';
import { sentEvents, type SentRequest } from './helpers/mcpRequests';

/**
 * What the TanStack Query tests share. They run against every release of
 * `@tanstack/query-core` from 4.0.0 on, so they make queries the way both majors take them
 * (`gcTime` is TanStack Query 5's name for 4's `cacheTime`: both are given), and read
 * what the adapter sent as an agent's server would receive it.
 */

// (Read with a string: `version` is a name the run with the short names shortens)
const coreVersion = (
  createRequire(import.meta.url)('@tanstack/query-core/package.json') as Record<string, string>
)['version'];

/** `true` when the installed `@tanstack/query-core` is `version` or later. */
export function isQueryCoreAtLeast(version: string): boolean {
  const installed = coreVersion.split('.').map(Number);
  const wanted = version.split('.').map(Number);
  const firstDifference = installed.findIndex((part, index) => part !== wanted[index]);
  return firstDifference === -1 || installed[firstDifference] > wanted[firstDifference];
}

export const core = queryCore;

/** The options of a query or a mutation, untyped: each major names some of them its own way. */
type LooseOptions = Record<string, unknown>;

export const sleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/** A query function that answers after a few milliseconds, with what `answer` returns. */
export function answerSoon<Data>(answer: () => Data): () => Promise<Data> {
  return async () => {
    await sleep(5);
    return answer();
  };
}

/** Subscribes an observer of a query, as a component does as it mounts; returns its unmount. */
export function observeQuery(client: queryCore.QueryClient, options: LooseOptions): () => void {
  const observer = new queryCore.QueryObserver(client, options as never);
  return observer.subscribe(() => {});
}

/** Runs a mutation with an observer, as `useMutation` does; resolves once it settled. */
export async function runMutation(
  client: queryCore.QueryClient,
  options: LooseOptions,
  variables: unknown,
): Promise<void> {
  const observer = new queryCore.MutationObserver(client, options as never);
  await observer.mutate(variables as never).catch(() => {});
}

/** One report the adapter sent: its label, action and origin, and what its value holds. */
export interface SentReport {
  label: string;
  action?: unknown;
  origin?: string;
  ended?: true;
  value?: Record<string, unknown>;
}

/** Every report of the TanStack Query adapter, in the order it was made. */
export function sentReports(requests: ReadonlyArray<SentRequest>): SentReport[] {
  return sentEvents(requests)
    .filter((event) => event.source === 'tanstackQuery')
    .map((event) => {
      const report: SentReport = { label: event.identify };
      if (event.action !== undefined) {
        report.action = event.action;
      }
      if (event.origin !== undefined) {
        report.origin = event.origin;
      }
      if (event.ended === true) {
        report.ended = true;
      }
      if (event.value !== undefined) {
        report.value = event.value as Record<string, unknown>;
      }
      return report;
    });
}

/**
 * The reports of one label, each as its action and origin with the fields of its value
 * named: what a test asserts, in order.
 */
export function reportsOf(
  requests: ReadonlyArray<SentRequest>,
  label: string,
  fields: readonly string[] = ['state', 'status', 'fetchStatus'],
): Array<Record<string, unknown>> {
  return sentReports(requests)
    .filter((report) => report.label === label)
    .map((report) => {
      const described: Record<string, unknown> = {};
      if (report.action !== undefined) {
        described.action = report.action;
      }
      if (report.origin !== undefined) {
        described.origin = report.origin;
      }
      if (report.ended === true) {
        described.ended = true;
      }
      for (const field of fields) {
        if (report.value !== undefined && field in report.value) {
          described[field] = report.value[field];
        }
      }
      return described;
    });
}

/** The labels and actions of every report, in order, the origin after them where there is one. */
export function reportSteps(requests: ReadonlyArray<SentRequest>): unknown[][] {
  return sentReports(requests).map((report) => {
    const step: unknown[] = [report.label, report.ended === true ? 'ended' : report.action];
    if (report.origin !== undefined) {
      step.push(report.origin);
    }
    return step;
  });
}
