// checkout-app-fixed.mjs: the fixed checkout (CouponForm declared once, at the top), on a page.
import './page.mjs';
import './jsx.mjs';
import { openShop } from './shop.mjs';

const { Checkout } = await import('./CheckoutFixed.jsx');
export const shop = await openShop(Checkout);
