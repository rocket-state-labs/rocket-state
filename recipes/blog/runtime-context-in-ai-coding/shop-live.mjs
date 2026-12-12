// shop-live.mjs: the same shop, kept running. Press Enter in this terminal to click "Add a fuel cell".
import { createInterface } from 'node:readline';
import { clickAddFuelCell } from './shop.mjs';

console.log('shop is up. Press Enter to add a fuel cell.');
createInterface({ input: process.stdin }).on('line', clickAddFuelCell);
