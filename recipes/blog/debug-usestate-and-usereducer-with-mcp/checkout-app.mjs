// checkout-app.mjs: the checkout with the bug (CouponForm declared inside Checkout), on a page.
import './page.mjs';
import './jsx.mjs';
import { openShop } from './shop.mjs';

const { Checkout } = await import('./Checkout.jsx');
export const shop = await openShop(Checkout);
