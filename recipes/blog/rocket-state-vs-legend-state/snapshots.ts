// snapshots.ts: does a write change an object you already hold? The same lines for each library.
import { pod } from 'rocket-state';
import { observable } from '@legendapp/state';
import { observable as observable3 } from '@legendapp/state-v3';
import { versionOf } from './versions.ts';

interface Made {
  get: () => { user: { name: string }; settings: { theme: string } };
  user: { name: { set: (name: string) => void } };
}

function heldAfterAWrite(library: string, make: (value: object) => Made): void {
  // #region held
  const state$ = make({ user: { name: 'Ada' }, settings: { theme: 'dark' } });
  const before = state$.get();
  state$.user.name.set('Grace');
  const after = state$.get();
  // #endregion held
  console.log(
    `${library}: before.user.name = ${before.user.name}; after === before: ${after === before}; after.user === before.user: ${after.user === before.user}; after.settings === before.settings: ${after.settings === before.settings}`,
  );
}

heldAfterAWrite(
  `Rocket State ${versionOf('rocket-state')}`,
  (value) => pod(value) as unknown as Made,
);
heldAfterAWrite(
  `Legend-State ${versionOf('@legendapp/state')}`,
  (value) => observable(value) as unknown as Made,
);
heldAfterAWrite(
  `Legend-State ${versionOf('@legendapp/state-v3')}`,
  (value) => observable3(value) as unknown as Made,
);
