/**
 * A store as a class.
 *
 * The gap it fills: MobX lets a store be a class, with private fields, methods,
 * getters and inheritance. Rocket State has no class-based stores, but nothing stops
 * a class from holding pods: private state, read-only pods for the outside, computed
 * pods where MobX has getters, and methods where MobX has actions.
 */
import { launchPods, origin, pod, type ComputedPod, type ReadonlyPod } from 'rocket-state';

export interface CartItem {
  sku: string;
  price: number;
  quantity: number;
}

// #region snippet
export class CartStore {
  // Private: only this class can write
  private readonly state$ = pod<{ items: CartItem[]; coupon: string }>(
    { items: [], coupon: '' },
    { identify: 'Cart' },
  );

  /** What the rest of the app reads: the same pods, without write methods. */
  readonly items$: ReadonlyPod<CartItem[]> = this.state$.items.readonly();
  readonly coupon$: ReadonlyPod<string> = this.state$.coupon.readonly();

  /** Where MobX has a `get total()`: a computed pod, cached until an item changes. */
  readonly total$: ComputedPod<number> = pod(() =>
    this.state$.items.get().reduce((sum, item) => sum + item.price * item.quantity, 0),
  );

  add(item: CartItem): void {
    this.state$.items.push(item, origin('CartStore.add'));
  }

  setQuantity(sku: string, quantity: number): void {
    const index = this.state$.items.peek().findIndex((item) => item.sku === sku);
    if (index >= 0) {
      this.state$.items[index].quantity.set(quantity, origin('CartStore.setQuantity'));
    }
  }

  /** Where MobX has an `action`: several writes, one reaction. */
  checkout(): CartItem[] {
    const bought = this.state$.items.peek();
    launchPods(() => {
      this.state$.items.set([]);
      this.state$.coupon.set('');
    }, origin('CartStore.checkout'));
    return bought;
  }
}
// #endregion snippet

/** Inheritance works as it does for any class. */
export class DiscountedCartStore extends CartStore {
  readonly discounted$ = pod(() =>
    this.coupon$.get() === '' ? this.total$.get() : this.total$.get() * 0.9,
  );
}
