import { describe, it, expect, afterEach } from 'vitest';
import { action, autorun, configure, observable, reaction, runInAction, when } from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable } from '../src/adapters/mobx';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/** What every test connected or started, ended in `afterEach`. */
const stops: Array<() => void> = [];

function connect(observableToReport: object, identify: string) {
  stops.push(reportMobxObservable(observableToReport, { identify }));
}

/** The action of every event the requests carried, in the order they were reported. */
function sentActions(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests).map((event) => event.action);
}

/** A cart whose `label` the app keeps up to date with a reaction of its own. */
function createCart() {
  return observable({ items: 0, label: 'empty' });
}

/** The action of the app that adds an item to `cart`. */
const addOneTo = (cart: { items: number }) =>
  action('addOne', () => {
    cart.items += 1;
  });

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  configure({ enforceActions: 'observed' });
});

describe('reportMobxObservable names the reactions a change came through', () => {
  it('names a `reaction` that wrote as the action ended, beside the action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    stops.push(
      reaction(
        () => cart.items,
        (items) => {
          cart.label = `${items} items`;
        },
        { name: 'updateLabel' },
      ),
    );
    connect(cart, 'Cart');
    addOneTo(cart)();
    await untilSent();

    expect(sentEvents(requests).slice(1)).toMatchObject([
      { action: { type: 'addOne', via: ['updateLabel'] }, value: { items: 1, label: '1 items' } },
    ]);
  });

  it('names an `autorun` that wrote, by the function it was given', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    configure({ enforceActions: 'never' });
    const cart = createCart();
    stops.push(
      autorun(function updateLabel() {
        cart.label = `${cart.items} items`;
      }),
    );
    connect(cart, 'Cart');
    addOneTo(cart)();
    await untilSent();

    expect(sentActions(requests)[1]).toEqual({ type: 'addOne', via: ['updateLabel'] });
  });

  it('names the `autorun`, not the action it called to write', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    const setLabel = action('setLabel', (label: string) => {
      cart.label = label;
    });
    stops.push(autorun(() => setLabel(`${cart.items} items`), { name: 'updateLabel' }));
    connect(cart, 'Cart');
    addOneTo(cart)();
    await untilSent();

    expect(sentActions(requests)[1]).toEqual({ type: 'addOne', via: ['updateLabel'] });
  });

  it('names a `when` whose effect wrote', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    stops.push(
      when(
        () => cart.items > 0,
        () => {
          cart.label = 'not empty';
        },
        { name: 'whenNotEmpty' },
      ),
    );
    connect(cart, 'Cart');
    addOneTo(cart)();
    await untilSent();

    expect(sentActions(requests)[1]).toEqual({ type: 'addOne', via: ['whenNotEmpty'] });
  });

  it('names each reaction of a chain once, in the order they first wrote, as far as it has run', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: 0, label: '', banner: '' });
    stops.push(
      reaction(
        () => cart.items,
        (items) => {
          cart.label = `${items} items`;
        },
        { name: 'updateLabel' },
      ),
      reaction(
        () => cart.label,
        (label) => {
          cart.banner = `Cart: ${label}`;
          cart.banner += '!';
        },
        { name: 'updateBanner' },
      ),
    );
    connect(cart, 'Cart');
    addOneTo(cart)();
    await untilSent();

    // (MobX runs the watcher after the first reaction, which woke it again, and before
    // the second, which the first set off)
    expect(sentEvents(requests).slice(1)).toMatchObject([
      { action: { type: 'addOne', via: ['updateLabel'] }, value: { banner: '' } },
      {
        action: { type: 'addOne', via: ['updateLabel', 'updateBanner'] },
        value: { items: 1, label: '1 items', banner: 'Cart: 1 items!' },
      },
    ]);
  });

  it('names MobX’s own name of a reaction that was given none', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    stops.push(
      reaction(
        () => cart.items,
        (items) => {
          cart.label = `${items} items`;
        },
      ),
    );
    connect(cart, 'Cart');
    addOneTo(cart)();
    await untilSent();

    expect(sentActions(requests)[1]).toEqual({
      type: 'addOne',
      via: [expect.stringMatching(/^Reaction@\d+$/)],
    });
  });

  it('names no reaction that only read', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    const seenItems: number[] = [];
    stops.push(autorun(() => seenItems.push(cart.items)));
    connect(cart, 'Cart');
    addOneTo(cart)();
    await untilSent();

    expect(seenItems).toEqual([0, 1]);
    expect(sentActions(requests)[1]).toEqual({ type: 'addOne' });
  });

  it('names the reactions of each action alone', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    stops.push(
      reaction(
        () => cart.items > 1,
        () => {
          cart.label = 'many';
        },
        { name: 'markMany' },
      ),
    );
    connect(cart, 'Cart');
    addOneTo(cart)();
    addOneTo(cart)();
    addOneTo(cart)();
    await untilSent();

    expect(sentActions(requests).slice(1)).toEqual([
      { type: 'addOne' },
      { type: 'addOne', via: ['markMany'] },
      { type: 'addOne' },
    ]);
  });

  it('names what a reaction wrote in a report of its own when the store was watched first', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    // (Connected before the reaction is made: MobX runs the watcher first, then the reaction)
    connect(cart, 'Cart');
    stops.push(
      reaction(
        () => cart.items,
        (items) => {
          cart.label = `${items} items`;
        },
        { name: 'updateLabel' },
      ),
    );
    addOneTo(cart)();
    await untilSent();

    expect(sentEvents(requests).slice(1)).toMatchObject([
      { action: { type: 'addOne' }, value: { items: 1, label: 'empty' } },
      { action: { type: 'addOne', via: ['updateLabel'] }, value: { items: 1, label: '1 items' } },
    ]);
  });

  it('names a reaction that wrote another observable too, as it names every one that wrote', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    const history = observable({ entries: 0 });
    stops.push(
      reaction(
        () => cart.items,
        () => {
          history.entries += 1;
        },
        { name: 'recordHistory' },
      ),
    );
    connect(cart, 'Cart');
    addOneTo(cart)();
    await untilSent();

    expect(sentEvents(requests).slice(1)).toMatchObject([
      { action: { type: 'addOne', via: ['recordHistory'] }, value: { items: 1, label: 'empty' } },
    ]);
  });

  it('names no action for what a reaction writes after a write outside any action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    configure({ enforceActions: 'never' });
    const cart = createCart();
    stops.push(
      reaction(
        () => cart.items,
        (items) => {
          cart.label = `${items} items`;
        },
        { name: 'updateLabel' },
      ),
    );
    connect(cart, 'Cart');
    cart.items = 1;
    await untilSent();

    expect(sentEvents(requests).slice(1)).toMatchObject([
      { value: { items: 1, label: '1 items' } },
    ]);
    expect(sentEvents(requests)[1]).not.toHaveProperty('action');
  });

  it('names a delayed reaction’s effect as the action, with nothing it came through', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    stops.push(
      reaction(
        () => cart.items,
        (items) => {
          cart.label = `${items} items`;
        },
        { name: 'updateLabelLater', delay: 1 },
      ),
    );
    connect(cart, 'Cart');
    addOneTo(cart)();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await untilSent();

    expect(sentActions(requests).slice(1)).toEqual([
      { type: 'addOne' },
      { type: 'updateLabelLater' },
    ]);
  });

  it('names no reaction for a write in a nested action of the app', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = createCart();
    connect(cart, 'Cart');
    runInAction(function checkout() {
      addOneTo(cart)();
    });
    await untilSent();

    expect(sentActions(requests)[1]).toEqual({ type: 'checkout' });
  });
});
