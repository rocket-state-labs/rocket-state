// demo.mjs: the Orbit Supply shop of shop.mjs, left running. The user clicks "Add" on sku-0007
// five seconds after the page opens. It reports to the server on ROCKET_STATE_PORT (default 7717).
import { startShop } from './shop.mjs';

const shop = startShop({ port: Number(process.env.ROCKET_STATE_PORT ?? 7717) });
setTimeout(() => shop.shop.getState().add('sku-0007'), 5000);
