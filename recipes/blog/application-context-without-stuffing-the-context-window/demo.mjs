// demo.mjs: the Orbit Supply shop of shop.ts, left running. The user clicks "Add" on sku-0007
// five seconds after the page opens. It reports to the server on its default port.
import { startShop } from './shop.ts';

const shop = startShop();
setTimeout(() => shop.shop.getState().add('sku-0007'), 5000);
