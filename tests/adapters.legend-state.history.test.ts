import { describe, it, expect, afterEach } from 'vitest';
import * as legendStateV2 from '@legendapp/state';
import * as legendStateV3 from '@legendapp/state-v3';
import { trackHistory as trackHistoryV2 } from '@legendapp/state/history';
import { version as legendStateV2Version } from '@legendapp/state/package.json';
import { version as legendStateV3Version } from '@legendapp/state-v3/package.json';
import { trackHistory as trackHistoryV3 } from '@legendapp/state-v3/helpers/trackHistory';
import { undoRedo } from '@legendapp/state-v3/helpers/undoRedo';
import { rocketStateMcp } from '../src/adapters';
import { reportLegendObservable } from '../src/adapters/legend-state';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/** The observables Legend-State's history helpers return, handed to the adapter as they are. */

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
});

const historyVersions = [
  {
    name: `Legend-State ${legendStateV2Version}`,
    legendState: legendStateV2 as unknown as typeof legendStateV3,
    trackHistory: trackHistoryV2 as unknown as typeof trackHistoryV3,
  },
  {
    name: `Legend-State ${legendStateV3Version}`,
    legendState: legendStateV3,
    trackHistory: trackHistoryV3,
  },
];

describe.each(historyVersions)(
  'the history of a $name observable',
  ({ legendState, trackHistory }) => {
    it('is reported by `trackHistory()`’s observable, holding nothing, then each entry with the values before', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const shop$ = legendState.observable({ user: 'Ada', total: 12 });
      stops.push(reportLegendObservable(trackHistory(shop$), { identify: 'Shop history' }));
      shop$.user.set('Grace');
      await untilSent();

      const values = sentEvents(requests).map((event) => event.value);
      expect(values[0]).toEqual({ __type: 'Undefined' });
      expect(Object.values(values[values.length - 1] as object)).toEqual([{ user: 'Ada' }]);
    });
  },
);

describe(`the undo and redo counts of a Legend-State ${legendStateV3Version} observable`, () => {
  it('are reported by `undoRedo()`’s `undos$` and `redos$`', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const shop$ = legendStateV3.observable({ user: 'Ada' });
    const { undo, undos$, redos$ } = undoRedo(shop$);
    stops.push(reportLegendObservable(undos$, { identify: 'Undos' }));
    stops.push(reportLegendObservable(redos$, { identify: 'Redos' }));
    shop$.user.set('Grace');
    undo();
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.identify, event.value])).toEqual([
      ['Undos', 0],
      ['Redos', 0],
      ['Undos', 1],
      ['Undos', 0],
      ['Redos', 1],
    ]);
  });
});
