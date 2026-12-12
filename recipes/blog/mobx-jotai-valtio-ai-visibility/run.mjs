// run.mjs: acts like a user, one step every few seconds, so an agent can watch.
// usage: node run.mjs mobx   (or jotai, or valtio)
const { userActions } = await import(`./wishlist-${process.argv[2]}.mjs`);

const steps = [
  ['add', 'fuel-cell'],
  ['add', 'antenna'],
  ['remove', 'fuel-cell'],
  ['markSeen', 'antenna'],
  ['add', 'heat-shield'],
];
const pause = Number(process.env.STEP_MS ?? 3000);
const wait = (milliseconds) => new Promise((done) => setTimeout(done, milliseconds));

for (const [name, id] of steps) {
  await wait(pause);
  console.log(`user: ${name} ${id}`);
  userActions[name](id);
}
await wait(pause); // let the last report leave before the process ends
