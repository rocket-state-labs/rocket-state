// checkout-app-unlabelled.mjs: the checkout with the bug, the coupon draft's hook left unlabelled.
import './page.mjs';
import './jsx.mjs';
import { openShop } from './shop.mjs';

const { Checkout } = await import('./CheckoutNoDraftLabel.jsx');
export const shop = await openShop(Checkout);
