// shop-app-fixed.mjs: the shop with the fixed cart.
import * as cart from './store-fixed.mjs';
import { openShop } from './shop.mjs';

export const shop = openShop(cart);
