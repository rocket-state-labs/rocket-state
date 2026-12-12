// shop-fixed.tsx: the same page with the rule fixed (`>=` where the bug had `>`).
import * as cart from './cart.ts';
import { openShop } from './shop.tsx';

export const shop = await openShop(cart);
