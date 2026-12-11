import { describeActor } from './actorTree';
import { createInspectionReport, type InspectionReport } from './inspectionReport';
import type { ReportXStateActorOptions } from './xstateTypes';

/**
 * The inspection report of an actor's system, shared by `reportXStateActor()` and
 * `xstateInspector()`: what is shown is the root and its children, through the app's
 * `select` when it gave one.
 */
export function createActorReport(
  options: ReportXStateActorOptions,
  findsRoot: boolean,
): InspectionReport {
  const { select } = options;
  return createInspectionReport({
    source: 'xstate',
    identify: options.identify,
    ignoreEvent: options.ignoreEvent,
    describe(root, readSnapshot) {
      const state = describeActor(root, readSnapshot, 0);
      return select === undefined ? state : select(state);
    },
    watchesActors: true,
    findsRoot,
  });
}
