// The run "transcript": the cart app, and the calls the server tells an agent to make around each
// thing a user does. A script plays the user and the agent; no model takes part.
const { addItem, saveForLater, checkout } = await import('../src/cart/state.ts');
const { signIn } = await import('../src/account/state.ts');

/** @param {{ call: (tool: string, args?: object) => Promise<any>, settle: (ms?: number) => Promise<void> }} session */
export async function play(session) {
  await import('../src/app.ts');
  await session.settle();

  const act = async (what, work) => {
    const { cursor } = await session.call('status');
    console.log(`the user: ${what}`);
    work();
    await session.call('wait_for_event', { since: cursor, detail: 'changes', settleMs: 300 });
  };
  await session.call('status');
  await act('presses Checkout on an empty cart', () => checkout());
  await act('adds a fuel cell', () => addItem('fuel-cell'));
  await act('adds an antenna', () => addItem('antenna'));
  await act('saves the fuel cell for later', () => saveForLater('fuel-cell'));
  await act('signs in, with a synthetic token', () => signIn('ada', 'synthetic-token-0002'));
  await session.call('get_state', { depth: 3 });
}
