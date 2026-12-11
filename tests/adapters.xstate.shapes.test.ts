import { describe, it, expect, afterEach, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { xstateInspector } from '../src/adapters/xstate';
import { captureRequests, untilSent } from './helpers/mcpRequests';
import { reportsOf } from './adapters.xstate.helpers';

/**
 * The inspector reads what it is told by its shape, not by a release: here it is told
 * what XState 6's pre-releases send (`@xstate.actor` with a snapshot, then one
 * `@xstate.transition` per event, with its sender), with hand-made actors, and snapshots
 * whose internal fields have other shapes.
 */

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/**
 * An actor as the inspector reads one: an id, a session id, a system, its snapshot, and
 * its source (a child's is named by a string, the root's is its machine).
 */
function handMadeActor(
  id: string,
  sessionId: string,
  system: object,
  snapshot: () => unknown,
  source: unknown = { machine: id },
) {
  // (`getSnapshot` in brackets: the build shortens a property of that name)
  return { id, sessionId, system, src: source, ['getSnapshot']: snapshot };
}

/** A snapshot of XState 6's shape: `nodes` for the active state nodes, `tags` a `Set`. */
function snapshotOfVersion6(value: string, context: object, eventTypes: string[], children = {}) {
  return {
    status: 'active',
    value,
    context,
    tags: new Set(['busy']),
    nodes: [{ transitions: new Map(eventTypes.map((eventType) => [eventType, []])) }],
    children,
  };
}

describe('xstateInspector told what XState 6 sends', () => {
  it('reports `@xstate.transition` with its event and sender, and reads `nodes` for what is handled', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const inspect = xstateInspector({ identify: 'Checkout' });
    stops.push(() => inspect.stopReporting());
    const system = {};
    const formSnapshot = { status: 'active', value: 'valid', context: {} };
    const form = handMadeActor('paymentForm', 's:0:1', system, () => formSnapshot, 'logic');
    const cart = snapshotOfVersion6('cart', { items: 1 }, ['FORM_OK'], { paymentForm: form });
    const checkout = handMadeActor('checkout', 's:0:0', system, () => cart);
    const rootId = checkout.sessionId;

    inspect.next({ type: '@xstate.actor', actorRef: form, snapshot: formSnapshot, rootId });
    inspect.next({ type: '@xstate.actor', actorRef: checkout, snapshot: cart, rootId });
    inspect.next({
      type: '@xstate.transition',
      actorRef: checkout,
      event: { type: 'xstate.init' },
      snapshot: cart,
      rootId,
    });
    inspect.next({
      type: '@xstate.transition',
      actorRef: checkout,
      event: { type: 'FORM_OK' },
      sourceRef: form,
      snapshot: snapshotOfVersion6('review', { items: 1 }, ['PAY']),
      rootId,
    });
    await untilSent();

    expect(reportsOf(requests)).toEqual([
      {
        action: undefined,
        origin: undefined,
        value: {
          value: 'cart',
          status: 'active',
          tags: ['busy'],
          handles: ['FORM_OK'],
          context: { items: 1 },
          children: {
            paymentForm: { value: 'valid', status: 'active', context: {}, src: 'logic' },
          },
        },
      },
      {
        action: { type: 'FORM_OK' },
        origin: 'paymentForm',
        value: {
          value: 'review',
          status: 'active',
          tags: ['busy'],
          handles: ['PAY'],
          context: { items: 1 },
        },
      },
    ]);
  });

  it.each([
    ['transitions that are no map', [{ transitions: {} }]],
    ['a node that is no object', ['cart']],
  ])('leaves `handles` out of a snapshot whose state nodes have %s', async (_, nodes) => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const inspect = xstateInspector({ identify: 'Checkout' });
    stops.push(() => inspect.stopReporting());
    const snapshot = { status: 'active', value: 'cart', nodes };
    const checkout = handMadeActor('checkout', 'r', {}, () => snapshot);
    inspect.next({
      type: '@xstate.transition',
      actorRef: checkout,
      event: { type: 'go' },
      snapshot,
      rootId: 'r',
    });
    await untilSent();

    expect(reportsOf(requests)[0].value).toEqual({ value: 'cart', status: 'active' });
  });

  it('ignores what it cannot read: no actor, an event with no type, a child it cannot read', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const inspect = xstateInspector({ identify: 'Checkout' });
    stops.push(() => inspect.stopReporting());
    const system = {};
    // (A child that has no snapshot to read, and a place for a child that holds nothing)
    const unreadable = { id: 'unreadable', sessionId: 'r:1', system };
    const snapshot = { status: 'active', children: { unreadable, gone: undefined } };
    const checkout = handMadeActor('checkout', 'r', system, () => snapshot);
    const told = (inspectionEvent: Record<string, unknown>) =>
      inspect.next({ type: '@xstate.transition', snapshot, rootId: 'r', ...inspectionEvent });
    told({ event: { type: 'go' } });
    told({ actorRef: checkout, event: {} });
    told({ actorRef: checkout, event: { type: 'go' } });
    told({
      type: '@xstate.event',
      actorRef: unreadable,
      event: { type: 'go' },
      snapshot: undefined,
    });
    told({
      type: '@xstate.action',
      actorRef: checkout,
      event: { type: 'go' },
      snapshot: undefined,
    });
    await untilSent();

    expect(reportsOf(requests)).toEqual([
      {
        action: undefined,
        origin: undefined,
        value: { status: 'active', children: { unreadable: {}, gone: {} } },
      },
    ]);
  });
});

describe('the bounds of the tree shown', () => {
  /** An actor with `count` children, each with the children `childrenOf` gives it. */
  function actorWithChildren(
    id: string,
    count: number,
    childrenOf: (level: number) => number,
    level = 0,
  ): object {
    const children: Record<string, object> = {};
    for (let index = 0; index < count; index += 1) {
      children[`${id}.${index}`] = actorWithChildren(
        `${id}.${index}`,
        childrenOf(level + 1),
        childrenOf,
        level + 1,
      );
    }
    const snapshot = { status: 'active', children };
    return handMadeActor(id, id, {}, () => snapshot, 'logic');
  }

  async function reportRoot(root: object & { sessionId?: unknown }) {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const inspect = xstateInspector({ identify: 'Tree' });
    stops.push(() => inspect.stopReporting());
    const snapshot = (root as Record<string, () => unknown>)['getSnapshot']();
    inspect.next({
      type: '@xstate.transition',
      actorRef: root,
      event: { type: 'go' },
      snapshot,
      rootId: root.sessionId,
    });
    await untilSent();
    return reportsOf(requests)[0].value;
  }

  it('shows fifty children of an actor and counts the rest', async () => {
    const shown = await reportRoot(actorWithChildren('root', 60, () => 0));

    expect(Object.keys(shown.children as object)).toHaveLength(50);
    expect(shown.childrenNotShown).toBe(10);
  });

  it('shows five levels of children below the root and counts what is below', async () => {
    const shown = await reportRoot(actorWithChildren('root', 1, (level) => (level < 7 ? 2 : 0)));

    let actor = shown;
    for (let level = 0; level < 5; level += 1) {
      actor = Object.values(actor.children as Record<string, Record<string, unknown>>)[0];
    }
    expect(actor).toEqual({ status: 'active', src: 'logic', childrenNotShown: 2 });
  });
});
