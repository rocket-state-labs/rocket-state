import { describe, it, expect, vi, afterEach } from 'vitest';
import { launchPods, origin, pod, restorePods, satellite } from '../src';
import { rocketStateReduxDevTools } from '../src/devtools';
import { toWireJson } from '../src/devtools/wireJson';
import type { WireBatch, WireEvent } from '../src/mcp/wire';
import { reducerPod } from '../src/reducer';

/** Stands in for `fetch`: every batch the bridge sends, as the server would read it. */
function captureBatches(): WireBatch[] {
  const batches: WireBatch[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    batches.push(JSON.parse(init.body) as WireBatch);
    return { ok: true };
  });
  return batches;
}

const untilSent = () => new Promise((resolve) => setTimeout(resolve, 0));

function sentEvents(batches: WireBatch[]): WireEvent[] {
  return batches.flatMap((batch) => batch.events);
}

/** A Redux DevTools extension that writes every action and state down as JSON, as the real one does. */
function installSerialisingExtension(): string[] {
  const sentTypes: string[] = [];
  (globalThis as Record<string, unknown>).__REDUX_DEVTOOLS_EXTENSION__ = {
    connect: () => ({
      init: () => {},
      send: (action: { type: string }, state: unknown) => {
        JSON.stringify([action, state]);
        sentTypes.push(action.type);
      },
    }),
  };
  return sentTypes;
}

afterEach(() => {
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
  delete (globalThis as Record<string, unknown>).__REDUX_DEVTOOLS_EXTENSION__;
  restorePods();
});

/** A satellite that dispatches an action whose `toJSON()` reads another pod, as a debugging aid. */
function prepareLabels() {
  const selected$ = pod('invoice-17');
  const channel$ = pod('primary');
  const auditMetadata = { toJSON: () => ({ channel: channel$.get() }) };
  type LabelAction = { type: 'PREPARE_LABEL'; shipment: string; auditMetadata: object };
  const orders$ = reducerPod((count: number, _action: LabelAction) => count + 1, 0, {
    identify: 'Shipment labels',
  });
  const runs: string[] = [];
  satellite(() => {
    const shipment = selected$.get();
    runs.push(shipment);
    orders$.dispatch((type) => ({ type: type.PREPARE_LABEL, shipment, auditMetadata }));
  });
  return { selected$, channel$, orders$, runs };
}

describe('DevTools reporting is never seen by the app', () => {
  it('a pod read while an action is turned into JSON for the MCP server is no dependency', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const { selected$, channel$, runs } = prepareLabels();

    channel$.set('standby');
    selected$.set('receipt-26');
    await untilSent();

    expect(runs).toEqual(['invoice-17', 'receipt-26']);
    const actions = sentEvents(batches).map((event) => event.action);
    expect(actions).toEqual([
      { type: 'PREPARE_LABEL', shipment: 'invoice-17', auditMetadata: { channel: 'primary' } },
      { type: 'PREPARE_LABEL', shipment: 'receipt-26', auditMetadata: { channel: 'standby' } },
    ]);
  });

  it('a pod read while the extension writes an action down is no dependency', () => {
    const sentTypes = installSerialisingExtension();
    rocketStateReduxDevTools.enable();
    const { selected$, channel$, runs } = prepareLabels();

    channel$.set('standby');
    selected$.set('receipt-26');

    expect(runs).toEqual(['invoice-17', 'receipt-26']);
    expect(sentTypes).toEqual(['reducerPod/Shipment labels', 'reducerPod/Shipment labels']);
  });

  it("a pod read by a pod value's toJSON() is no dependency of the satellite that wrote it", async () => {
    captureBatches();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const unit$ = pod('kg');
    const weight = { grams: 1200, toJSON: () => `1.2 ${unit$.get()}` };
    const source$ = pod(weight);
    const shown$ = pod<unknown>(undefined, { identify: 'Shown weight' });
    let runs = 0;
    satellite(() => {
      runs += 1;
      shown$.set(source$.get());
    });

    unit$.set('lb');
    await untilSent();

    expect(runs).toBe(1);
  });

  it('the same app with the bridge disabled runs the same reactions', () => {
    const { selected$, channel$, runs } = prepareLabels();

    channel$.set('standby');
    selected$.set('receipt-26');

    expect(runs).toEqual(['invoice-17', 'receipt-26']);
  });
});

/** The quote is read only while the review is open; closing it and a new shipment come in one launch. */
function closeReviewAndReceiveShipment() {
  const menuOpen$ = pod(true, { identify: 'Shipping review is open' });
  const shipments$ = pod(2, { identify: 'Shipments' });
  let calculations = 0;
  const quote$ = pod(
    () => {
      calculations += 1;
      return shipments$.get() * 25;
    },
    { identify: 'Shipping quote' },
  );
  const values: unknown[] = [];
  satellite(() => void values.push(menuOpen$.get() ? quote$.get() : 'Closed'), {
    identify: 'Shipping review',
  });
  launchPods(() => {
    menuOpen$.set(false);
    shipments$.set(3, origin('Receive shipment'));
  });
  return { values, calculations: () => calculations, quote$ };
}

describe('DevTools reports what the app worked out, and works nothing out', () => {
  it('leaves a computed pod nobody reads any more unevaluated (Redux DevTools)', () => {
    const sentTypes = installSerialisingExtension();
    rocketStateReduxDevTools.enable();

    const { values, calculations } = closeReviewAndReceiveShipment();

    expect(values).toEqual([50, 'Closed']);
    expect(calculations()).toBe(1);
    expect(sentTypes.filter((type) => type.startsWith('computedPod/'))).toEqual([
      'computedPod/Shipping quote',
    ]);
  });

  it('leaves it unevaluated with the MCP server, and the server keeps the value it had', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: {} });

    const { calculations } = closeReviewAndReceiveShipment();
    await untilSent();

    expect(calculations()).toBe(1);
    const quoteReports = sentEvents(batches).filter((event) => event.source === 'computedPod');
    expect(quoteReports.map((event) => event.value)).toEqual([50]);
  });

  it('names as a trigger only what the app had seen change', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: {} });

    closeReviewAndReceiveShipment();
    await untilSent();

    const reviewRuns = sentEvents(batches).filter((event) => event.identify === 'Shipping review');
    expect(reviewRuns.map((event) => event.triggeredBy)).toEqual([[], ['Shipping review is open']]);
  });

  it('still names a computed pod the reaction was woken by', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const shipments$ = pod(2, { identify: 'Shipments' });
    const quote$ = pod(() => shipments$.get() * 25, { identify: 'Shipping quote' });
    satellite(() => void quote$.get(), { identify: 'Quote logger' });

    shipments$.set(3);
    await untilSent();

    const runs = sentEvents(batches).filter((event) => event.identify === 'Quote logger');
    expect(runs.map((event) => event.triggeredBy)).toEqual([[], ['Shipping quote']]);
  });
});

describe('only and except match a label whole', () => {
  function reportCatalogs(previewLabel: string) {
    const published$ = pod(0, { identify: 'Catalog' });
    const preview$ = pod(0, { identify: previewLabel });
    const dashboard$ = pod(0, { identify: 'Dashboard' });
    published$.set(10, origin('Publish catalog'));
    preview$.set(3, origin('Preview catalog'));
    dashboard$.set(1, origin('Refresh dashboard'));
  }

  it('except leaves in a pod whose label begins with a listed label and a dot', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: { except: ['Catalog'] } });

    reportCatalogs('Catalog.preview');
    await untilSent();

    expect(sentEvents(batches).map((event) => event.identify)).toEqual([
      'Catalog.preview',
      'Dashboard',
    ]);
    expect(batches[0].state).toEqual({ 'Catalog.preview': 3, Dashboard: 1 });
  });

  it('only leaves out a pod whose label begins with a listed label and a bracket', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: { only: ['Catalog'] } });

    reportCatalogs('Catalog[draft]');
    await untilSent();

    expect(sentEvents(batches).map((event) => event.identify)).toEqual(['Catalog']);
  });

  it('matches an origin whole too', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: { except: ['Publish'] } });
    const catalog$ = pod(0, { identify: 'Catalog' });

    catalog$.set(1, origin('Publish.v2'));
    catalog$.set(2, origin('Publish'));
    await untilSent();

    expect(sentEvents(batches).map((event) => event.value)).toEqual([1]);
  });

  it('leaves out a trigger by the label of its root pod, not by how its name begins', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: { except: ['Catalog'] } });
    const published$ = pod({ count: 0 }, { identify: 'Catalog' });
    const preview$ = pod({ count: 0 }, { identify: 'Catalog.preview' });
    satellite(() => void (published$.count.get() + preview$.count.get()), {
      identify: 'Catalog totals',
    });

    launchPods(() => {
      published$.count.set(1);
      preview$.count.set(1);
    });
    await untilSent();

    const runs = sentEvents(batches).filter((event) => event.identify === 'Catalog totals');
    expect(runs[1].triggeredBy).toEqual(['(not reported)', '["Catalog.preview"].count']);
  });
});

describe('the name of a pod in a report', () => {
  it('writes a key that is no name after a dot as code writes it', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const rollout$ = pod(
      { 'eu.west': 1, 'first name': 'Ada', items: [{ '0x': 1 }] },
      {
        identify: 'Rollout',
      },
    );
    satellite(
      () =>
        void [
          rollout$['eu.west'].get(),
          rollout$['first name'].get(),
          rollout$.items[0]['0x'].get(),
        ],
      { identify: 'Rollout watcher' },
    );

    launchPods(() => {
      rollout$['eu.west'].set(2);
      rollout$['first name'].set('Grace');
      rollout$.items[0]['0x'].set(2);
    });
    await untilSent();

    const runs = sentEvents(batches).filter((event) => event.identify === 'Rollout watcher');
    expect(runs[1].triggeredBy).toEqual([
      'Rollout["eu.west"]',
      'Rollout["first name"]',
      'Rollout.items[0]["0x"]',
    ]);
  });
});

describe('an object of the app that has a __type field, on the wire', () => {
  const roundTrip = (value: unknown): unknown => JSON.parse(toWireJson({ value })).value;

  it('is written under the tag Object, as persist writes it', () => {
    expect(roundTrip({ __type: 'Undefined' })).toEqual({
      __type: 'Object',
      value: ['Undefined', {}],
    });
    expect(roundTrip({ __type: 'Map', value: [1], label: 'Vendor' })).toEqual({
      __type: 'Object',
      value: ['Map', { value: [1], label: 'Vendor' }],
    });
  });

  it('is told by what toJSON() returned, and inside lists and other objects too', () => {
    const record = { toJSON: () => ({ __type: 'Date', value: 'soon' }) };

    expect(roundTrip({ rows: [record] })).toEqual({
      rows: [{ __type: 'Object', value: ['Date', { value: 'soon' }] }],
    });
  });

  it('still marks the place where it contains itself', () => {
    const loop: Record<string, unknown> = { __type: 'Node' };
    loop.next = loop;

    expect(roundTrip(loop)).toEqual({
      __type: 'Object',
      value: ['Node', { next: { __type: 'Circular' } }],
    });
  });

  it('is told from a pod that holds undefined, in the report and in the state', async () => {
    const batches = captureBatches();
    rocketStateReduxDevTools.enable({ mcp: {} });
    const review$ = pod<unknown>('waiting', { identify: 'Import review' });

    review$.set(JSON.parse('{"__type":"Undefined"}'));
    await untilSent();
    review$.set(undefined);
    await untilSent();

    expect(sentEvents(batches).map((event) => event.value)).toEqual([
      { __type: 'Object', value: ['Undefined', {}] },
      { __type: 'Undefined' },
    ]);
  });
});
