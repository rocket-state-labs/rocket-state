import { afterEach, describe, expect, it, vi } from 'vitest';
import { restorePods, satellite } from 'rocket-state';
import { CartStore, DiscountedCartStore } from './class-store';

describe('a store as a class', () => {
  afterEach(() => {
    restorePods();
  });

  it('changes state through its methods and derives the total', () => {
    const cart = new CartStore();

    cart.add({ sku: 'fuel', price: 10, quantity: 2 });
    cart.setQuantity('fuel', 3);

    expect(cart.total$.get()).toBe(30);
  });

  it('gives the outside pods it can read and cannot write', () => {
    const cart = new CartStore();
    expect((cart.items$ as { set?: unknown }).set).toBeUndefined();
  });

  it('runs a reader once for a method that makes several writes', () => {
    const cart = new DiscountedCartStore();
    cart.add({ sku: 'fuel', price: 10, quantity: 1 });
    const reads = vi.fn(() => void cart.discounted$.get());
    const [stop] = satellite(reads);

    expect(cart.checkout()).toEqual([{ sku: 'fuel', price: 10, quantity: 1 }]);

    expect(reads).toHaveBeenCalledTimes(2);
    expect(cart.discounted$.get()).toBe(0);
    stop();
  });
});
