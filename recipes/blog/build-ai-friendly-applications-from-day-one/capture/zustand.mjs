// The run "zustand": the same cart in a Zustand store with the reporter, and the agent's calls
// around two adds and one save. A script plays the user and the agent; no model takes part.
/** @param {{ call: (tool: string, args?: object) => Promise<any>, settle: (ms?: number) => Promise<void> }} session */
export async function play(session) {
  const { enableAgentSession } = await import('../zustand/dev.ts');
  enableAgentSession();
  const { cartStore } = await import('../zustand/cartStore.ts');
  await session.settle();
  const { cursor } = await session.call('status');
  cartStore.getState().addItem('fuel-cell');
  cartStore.getState().addItem('antenna');
  cartStore.getState().saveForLater('fuel-cell');
  await session.call('wait_for_event', { since: cursor, detail: 'changes', settleMs: 300 });
  await session.call('get_state', {});
}
