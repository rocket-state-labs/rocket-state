// One click on "Add Fuel cell to cart", as the article's capture plays it: the shop rendered in
// jsdom, a real click event on its real button, and the calls an agent makes around it. The calls
// are made by docs/scripts/blog-captures/debugging-vibe-coded-applications.mjs, not by a model.
import '../domSetup.ts';
import '../devtools.ts';
import type { ComponentType } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

interface Session {
  call: (tool: string, args?: Record<string, unknown>) => Promise<{ cursor?: string }>;
  settle: (milliseconds?: number) => Promise<void>;
}

const container = document.getElementById('root') as HTMLElement;

/** What the screen shows, as one line the capture keeps. */
function printScreen(when: string): void {
  const badge = container.querySelector('[data-testid=badge]')?.textContent;
  const summary = container.querySelector('[data-testid=cart-summary]')?.textContent;
  console.log(`${when}: badge "${badge}", cart panel "${summary}"`);
}

export async function clickAdd(session: Session, App: ComponentType): Promise<void> {
  const root = createRoot(container);
  await act(async () => root.render(<App />));
  await session.settle();

  const status = await session.call('status');
  printScreen('before the click');
  const button = [...container.querySelectorAll('button')].find((candidate) =>
    candidate.textContent?.includes('Fuel cell'),
  ) as HTMLButtonElement;
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  printScreen('after the click');

  await session.call('wait_for_event', {
    since: status.cursor,
    detail: 'changes',
    timeoutMs: 1500,
  });
  await session.call('get_state', { path: 'Cart' });
}
