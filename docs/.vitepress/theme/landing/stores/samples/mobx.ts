// #region snippet
import { makeAutoObservable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class CartStore {
  items: string[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  get count() {
    return this.items.length;
  }

  add(item: string) {
    this.items.push(item);
  }
}

export const cart = new CartStore();

reportMobxObservable(cart, { identify: 'Cart', computeds: ['count'] });
// #endregion snippet
