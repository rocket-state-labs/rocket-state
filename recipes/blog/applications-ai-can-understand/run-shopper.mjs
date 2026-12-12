// #region file
// run-shopper.mjs: plays the shopper once against the checkout app, then waits for the reports to leave.
import { runShopper } from './checkout-app.mjs';

await runShopper();
await new Promise((resolve) => setTimeout(resolve, 1500));
console.log('shopper done');
// #endregion file
