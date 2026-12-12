// shop-buggy.tsx: the page with the cart whose rule is wrong at exactly $50.
import * as cart from './cart-buggy.ts';
import { openShop } from './shop.tsx';

export const shop = await openShop(cart);
