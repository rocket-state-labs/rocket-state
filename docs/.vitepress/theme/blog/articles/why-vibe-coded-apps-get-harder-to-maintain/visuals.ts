import type { MatrixData, VisualData } from '../../visuals/types.ts';
import { AFTER_CHECKOUT, CHECKOUT_AFTER, CHECKOUT_BEFORE, CHECKOUT_ONLY, FACTS, FOUND_AFTER, FOUND_BEFORE, valuesOf } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="drift.silence" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const ownership: VisualData = {
  kind: 'drawing',
  component: 'OwnershipMap',
  title: 'Who owns each piece of state',
  alt: "Two diagrams of the checkout's state: three stored copies kept in step by a listener, then a single function computing them from the cart and the gift-wrap choice.",
  source: `Field names and stored values from get_state; ${FROM_CAPTURE.toLowerCase()}`,
  markdown: [
    `Before: \`Cart.items\` and \`Checkout.giftWrap\` are the owners; \`Checkout.subtotal\` (${String(CHECKOUT_BEFORE.subtotal)}), \`Checkout.shipping\` (${String(CHECKOUT_BEFORE.shipping)}) and \`Checkout.total\` (${String(CHECKOUT_BEFORE.total)}) are stored copies a listener keeps in step only when the item count changes.`,
    'After: the copies are gone, and `orderSummary()` works the three out from the two owners each time they are read.',
  ].join(' '),
  steps: [
    { caption: 'Before: three of the four fields in Checkout are copies, kept in step by a listener.' },
    { caption: 'After: the copies are gone. One function works them out from the two owners.' },
    { caption: 'Store the inputs. Compute the outputs.' },
  ],
};

const silence: VisualData = {
  kind: 'drawing',
  component: 'Silence',
  title: 'The click and the silence',
  alt: `A timeline where the cart records a quantity change and the checkout records nothing, leaving the panel at ${FACTS.panel} against ${FACTS.byHand}.`,
  source: FROM_CAPTURE,
  markdown: `The click wrote \`cart/quantitySet\` to the cart. A wait on the Checkout label timed out with nothing written. The panel shows ${FACTS.panel}; worked out by hand, the total is ${FACTS.byHand}.`,
  steps: [
    { caption: 'The click reached the cart.' },
    { caption: 'Nothing reached the checkout.' },
    { caption: `The panel is ${FACTS.short} short.` },
  ],
};

const timedOut = (waited: { timedOut: boolean; notMatching?: string }) =>
  waited.timedOut ? `timed out: "${(waited.notMatching ?? '').split(': ').pop() ?? ''}"` : 'an event';
const stored = (state: Record<string, unknown>) =>
  Object.entries(valuesOf(state))
    .map(([key, value]) => `\`${key}: ${JSON.stringify(value)}\``)
    .join(', ');
const found = (matches: unknown[]) =>
  matches.length === 0 ? 'no matches' : matches.map((match) => `\`${(match as { path: string }).path}\``).join(', ');

const meaning: MatrixData = {
  kind: 'matrix',
  title: 'The same silence, two meanings',
  alt: 'The same three calls before and after the repair: the wait on Checkout times out both times, but before it hides a stale stored total and after there is no stored total to go stale.',
  source: FROM_CAPTURE,
  corner: 'Call',
  columns: ['Before: copies', 'After: derived'],
  rows: [
    { label: '`wait_for_event` on Checkout', cells: [{ text: timedOut(CHECKOUT_ONLY) }, { text: timedOut(AFTER_CHECKOUT) }] },
    { label: '`get_state` Checkout', cells: [{ text: stored(CHECKOUT_BEFORE) }, { text: stored(CHECKOUT_AFTER) }] },
    { label: '`find_in_state` "total" in keys', cells: [{ text: found(FOUND_BEFORE) }, { text: found(FOUND_AFTER) }] },
  ],
  steps: [
    { caption: 'Before the repair, the wait on Checkout times out.', rows: 1, columns: 1 },
    { caption: 'After the repair, the very same answer.', rows: 1, columns: 2 },
    { caption: 'Before, the silence hides a stale total. After, there is no stored total to go stale.', rows: 3, columns: 2, lit: [1, 2] },
  ],
};

export const VISUALS: Record<string, VisualData> = { ownership, silence, meaning };
