// What a coding agent reads while it works on the slice, as the article's capture plays it: the
// app is src/main.tsx rendered in jsdom, the clicks are real click events on its real buttons, and
// the tool calls are made by the capture's script over stdio, not by a model.
import '../domSetup.ts';

interface Session {
  call: (tool: string, args?: Record<string, unknown>) => Promise<{ cursor?: string }>;
  settle: (milliseconds?: number) => Promise<void>;
}

const products = [
  { id: 'fuel-cell', name: 'Fuel cell', priceInCents: 4000 },
  { id: 'antenna', name: 'Antenna', priceInCents: 1500 },
];

/** The server's answer to GET /api/products takes 400 ms; the reports to the session go through the real fetch. */
function answerProducts(mode: 'ok' | 'fail'): void {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (!String(input).startsWith('/api/products')) return realFetch(input, init);
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (mode === 'fail') return new Response('{}', { status: 503 });
    return new Response(JSON.stringify(products));
  };
}

const screen = () => (document.getElementById('root')?.textContent ?? '').replace(/Add/g, ' Add ');

function clickAdd(name: string): void {
  const button = [...document.querySelectorAll('button')].find(
    (candidate) => candidate.previousSibling?.textContent === name,
  );
  button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

export async function playShop(session: Session, mode: 'ok' | 'fail'): Promise<void> {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = false;
  answerProducts(mode);

  // The page opens: main.tsx starts the catalog request and renders the shop
  await import('../src/main.tsx');
  await session.settle(150);
  await session.call('status');
  // The request takes 400 ms: first while it is out, then once it has finished
  await session.call('list_events', { label: 'Catalog', detail: 'changes' });
  await session.settle(700);
  await session.call('list_events', { label: 'Catalog', detail: 'changes' });
  console.log(`screen after the catalog: ${screen()}`);

  if (mode === 'fail') {
    await session.call('get_state', { paths: ['Cart', 'Catalog'] });
    await session.call('status');
    return;
  }

  const first = await session.call('status');
  clickAdd('Fuel cell'); // the cart's label is reported for the first time
  await session.call('wait_for_event', {
    since: first.cursor,
    label: 'Cart',
    detail: 'changes',
    settleMs: 150,
  });

  const second = await session.call('status');
  clickAdd('Fuel cell');
  await session.call('wait_for_event', { since: second.cursor, detail: 'changes', settleMs: 150 });
  console.log(`screen after the second click: ${screen()}`);
  await session.call('get_state');

  // A token is state too: the user signs in with a made-up one
  const { signIn } = await import('../src/session/state.ts');
  signIn('ada', 'demo-token-123');
  await session.settle(200);
  await session.call('get_state', { path: 'Session' });
  await session.call('find_in_state', { text: 'demo-token-123' });
}
