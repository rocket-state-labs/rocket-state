import { isSessionOn, reportState } from '../reportedState';
import type {
  ReportQueryClientOptions,
  TanStackMutation,
  TanStackMutationCache,
  TanStackMutationCacheEvent,
} from './queryClientTypes';
import { describeError, normaliseStatus, serializeData } from './queryValue';

/** How many of the latest mutations the label holds. */
const MUTATIONS_SHOWN = 20;

/** The events of a mutation that change what is shown of it. */
const MUTATION_CHANGES = new Set(['added', 'removed', 'updated']);

export interface MutationReports {
  /** The mutation cache's listener. */
  hearMutationEvent(event: TanStackMutationCacheEvent): void;
  stopReporting(): void;
}

/**
 * What one mutation is reported as. Not its `context`, the value `onMutate` returned,
 * which is most often a copy of the cache's data before an optimistic update.
 */
function readMutation(
  mutation: TanStackMutation,
  options: ReportQueryClientOptions,
): Record<string, unknown> {
  const state = mutation.state;
  const value: Record<string, unknown> = {
    mutationKey: mutation.options.mutationKey,
    status: normaliseStatus(state.status),
    isPaused: state.isPaused,
    failureCount: state.failureCount,
  };
  // (Left out by TanStack Query 4.0 to 4.12, which keep no reason)
  value.failureReason = describeError(state.failureReason);
  value.error = describeError(state.error);
  // (From TanStack Query 5)
  value.submittedAt = state.submittedAt;
  value.variables = state.variables;
  value.data = serializeData(state.data, mutation, options);
  value.scope = mutation.options.scope;
  return value;
}

/**
 * One label, `<identify> mutations`, whose value is the latest mutations of the cache
 * (twenty, the newest last), by their `mutationId`. `beforeRead` is called each time it
 * is read, every time a session starts among them.
 */
export function reportMutations(
  mutationCache: TanStackMutationCache,
  options: ReportQueryClientOptions,
  beforeRead: () => void,
): MutationReports {
  // (Asked once per mutation)
  const decisions = new WeakMap<TanStackMutation, boolean>();
  // The cache's `clear()` announces each removal before it lets go of the mutations
  // (TanStack Query 5.0 to 5.85 among others): one it announced is no longer shown
  const removedMutations = new WeakSet<TanStackMutation>();

  function isReported(mutation: TanStackMutation): boolean {
    if (removedMutations.has(mutation)) {
      return false;
    }
    let isShown = decisions.get(mutation);
    if (isShown === undefined) {
      try {
        isShown = options.shouldReportMutation?.(mutation) ?? true;
      } catch {
        isShown = false;
      }
      decisions.set(mutation, isShown);
    }
    return isShown;
  }

  function readMutations(): Record<string, unknown> {
    beforeRead();
    const shown: Record<string, unknown> = {};
    for (const mutation of mutationCache.getAll().filter(isReported).slice(-MUTATIONS_SHOWN)) {
      shown[mutation.mutationId] = readMutation(mutation, options);
    }
    return shown;
  }

  const stateReport = reportState('tanstackQuery', `${options.identify} mutations`, readMutations);

  return {
    hearMutationEvent(event) {
      // Called inside the library's own dispatch: nothing may be thrown into it
      try {
        const mutation = event.mutation;
        if (
          !isSessionOn() ||
          mutation === undefined ||
          !MUTATION_CHANGES.has(event.type) ||
          !isReported(mutation)
        ) {
          return;
        }
        if (event.type === 'removed') {
          removedMutations.add(mutation);
        }
        const action: Record<string, unknown> = {
          type: normaliseStatus(event.action?.type ?? event.type),
          mutationId: mutation.mutationId,
        };
        if (mutation.options.mutationKey !== undefined) {
          action.mutationKey = mutation.options.mutationKey;
        }
        stateReport.reportChange(action);
      } catch {
        // A mutation that cannot be read now is not reported now
      }
    },
    stopReporting() {
      stateReport.stopReporting();
    },
  };
}
