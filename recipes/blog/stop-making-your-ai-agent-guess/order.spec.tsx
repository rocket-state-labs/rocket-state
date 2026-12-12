// #region file
// The failing test: a shopper ticks "Express shipping". Two fuel cells at $40 plus a $15 fee is $95.00.
// Run:  APP=app node --import tsx --test order.spec.tsx   (or APP=app-fixed)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mountApp } from './mountApp.tsx';

// #region test
test('the total includes the express fee once it is ticked', async () => {
  const page = await mountApp(process.env.APP ?? 'app');
  assert.equal(page.text('total'), 'Total $80.00');
  await page.click('express');
  assert.equal(page.text('total'), 'Total $95.00');
  page.close();
});
// #endregion test
// #endregion file
