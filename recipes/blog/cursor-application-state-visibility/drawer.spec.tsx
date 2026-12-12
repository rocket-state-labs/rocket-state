// drawer.spec.tsx: the drawer's tests. They render the shop in jsdom under React's act(), click,
// and check what a person would see. DRAWER names the drawer under test, buggy or fixed:
//   DRAWER=fixed node --import ./node-jsx.mjs --test drawer.spec.tsx
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { useCart, useUi } from './stores.ts';
import { mountShop } from './mount.tsx';

const { Drawer } =
  process.env.DRAWER === 'fixed'
    ? await import('./DrawerFixed.tsx')
    : await import('./DrawerBuggy.tsx');

it('shows the drawer after "Add a fuel cell" is clicked', async () => {
  useCart.setState(useCart.getInitialState(), true);
  useUi.setState(useUi.getInitialState(), true);
  const page = await mountShop(Drawer);
  // #region test
  await page.click('add-to-cart');
  assert.deepEqual(
    page.readPage(),
    { drawerShown: true, drawerDataOpen: 'true', badge: '1' },
    'the drawer should be shown after the click',
  );
  // #endregion test
  await page.unmount();
});

it('hides the drawer again after "Close" is clicked', async () => {
  useCart.setState(useCart.getInitialState(), true);
  useUi.setState(useUi.getInitialState(), true);
  const page = await mountShop(Drawer);
  await page.click('add-to-cart');
  await page.click('close-drawer');
  assert.deepEqual(
    page.readPage(),
    { drawerShown: false, drawerDataOpen: 'false', badge: '1' },
    'the drawer should be hidden after Close',
  );
  await page.unmount();
});
