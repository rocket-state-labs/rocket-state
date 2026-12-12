// checkout-app-strict.mjs: the fixed checkout in React's StrictMode, which mounts every
// component, unmounts it and mounts it again in development.
import './page.mjs';
import './jsx.mjs';
import { openShop } from './shop.mjs';

const { Checkout } = await import('./CheckoutFixed.jsx');
export const shop = await openShop(Checkout, { strict: true });
