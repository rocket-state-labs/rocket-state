// scale.mjs: 200 components that show the user's name and never read the cart. How many of them
// run for one cart write, and for one rename? A count of calls, never a time. Run: node scale.mjs
import { rootElement } from './dom.mjs';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { sceneControls, variants } from './variants.mjs';

const READER_COUNT = 200;
// Setups 3 and 4 change the readers, not the provider: these five are the ways to hold the values
const shown = variants.filter((variant) => ['1', '2', '5', '6', '7'].includes(variant.id));

for (const variant of shown) {
  let renderCalls = 0;
  function UserTag() {
    renderCalls += 1;
    return createElement('li', null, variant.useUserName());
  }
  const tags = Array.from({ length: READER_COUNT }, (_unused, index) =>
    createElement(UserTag, { key: index }),
  );
  const root = createRoot(rootElement);
  await act(async () =>
    root.render(
      createElement(variant.Provider, { controls: sceneControls }, createElement('ul', null, tags)),
    ),
  );
  renderCalls = 0;
  await act(async () => sceneControls.current.addToCart());
  const afterCartWrite = renderCalls;
  renderCalls = 0;
  await act(async () => sceneControls.current.rename('Grace'));
  const afterRename = renderCalls;
  console.log(
    `${variant.id} ${variant.title}: cart write -> ${afterCartWrite} of ${READER_COUNT} readers rendered; rename -> ${afterRename}`,
  );
  await act(async () => root.unmount());
}
