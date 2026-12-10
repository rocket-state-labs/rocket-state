import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { pod, restorePods } from '../src';
import { Satellite, usePodValue } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

/**
 * A field of a computed pod (`summary$.total`) in a component: it is a pod like any
 * other, so a hook or a `<Satellite>` that reads it renders for that field alone.
 */
describe('the fields of a computed pod in React', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  function createCartSummary() {
    const cart$ = pod({ price: 10, quantity: 2, note: 'gift' });
    const summary$ = pod(() => ({
      total: cart$.price.get() * cart$.quantity.get(),
      details: { note: cart$.note.get(), units: cart$.quantity.get() },
    }));
    return { cart$, summary$ };
  }

  it('re-renders a usePodValue reader of a field only when that field changes', () => {
    const { cart$, summary$ } = createCartSummary();
    const renderCounts = { total: 0 };
    function Total() {
      renderCounts.total += 1;
      return <b>{usePodValue(summary$.total)}</b>;
    }
    const { container } = render(<Total />);
    expect(container.textContent).toBe('20');

    act(() => cart$.note.set('for Ada'));
    expect(renderCounts.total).toBe(1);

    act(() => cart$.price.set(11));
    expect(container.textContent).toBe('22');
    expect(renderCounts.total).toBe(2);
  });

  it('re-renders a selector that reads a nested field only when its result changes', () => {
    const { cart$, summary$ } = createCartSummary();
    const renderCounts = { units: 0 };
    function Units() {
      renderCounts.units += 1;
      return <b>{usePodValue(() => summary$.details.units.get() > 2)}</b>;
    }
    render(<Units />);

    act(() => cart$.price.set(11));
    act(() => cart$.note.set('for Ada'));
    expect(renderCounts.units).toBe(1);

    act(() => cart$.quantity.set(3));
    expect(renderCounts.units).toBe(2);
  });

  it('updates a <Satellite> given a field, without rendering the component around it', () => {
    const { cart$, summary$ } = createCartSummary();
    const renderCounts = { receipt: 0 };
    function Receipt() {
      renderCounts.receipt += 1;
      return (
        <p>
          <Satellite>{summary$.details.note}</Satellite>: <Satellite>{summary$.total}</Satellite>
        </p>
      );
    }
    const { container } = render(<Receipt />);
    expect(container.textContent).toBe('gift: 20');

    act(() => cart$.note.set('for Ada'));
    act(() => cart$.quantity.set(3));
    expect(container.textContent).toBe('for Ada: 30');
    expect(renderCounts.receipt).toBe(1);
  });

  it('stops listening to the sources when the reader unmounts', () => {
    const { cart$, summary$ } = createCartSummary();
    function Total() {
      return <b>{usePodValue(summary$.total)}</b>;
    }
    const { unmount } = render(<Total />);
    expect(countSubscribers(cart$.price)).toBe(1);

    unmount();
    expect(countSubscribers(cart$.price)).toBe(0);
    expect(countSubscribers(summary$)).toBe(0);
  });

  it('renders a computed list through usePodValue', () => {
    const crew$ = pod([
      { id: 1, name: 'Ada', onBoard: true },
      { id: 2, name: 'Grace', onBoard: false },
    ]);
    const onBoard$ = pod(() => crew$.get().filter((member) => member.onBoard));
    function Roster() {
      const members = usePodValue(onBoard$);
      return (
        <ul>
          {members.map((member) => (
            <li key={member.id}>{member.name}</li>
          ))}
        </ul>
      );
    }
    const { container } = render(<Roster />);
    expect(container.textContent).toBe('Ada');

    act(() => crew$[1].onBoard.set(true));
    expect(container.textContent).toBe('AdaGrace');
  });
});
