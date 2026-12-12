// shop-app.mjs: the shop with the cart that takes the coupon off twice.
import * as cart from './store.mjs';
import { openShop } from './shop.mjs';

export const shop = openShop(cart);
