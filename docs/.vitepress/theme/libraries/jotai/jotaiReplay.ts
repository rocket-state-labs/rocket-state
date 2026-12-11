/**
 * Jotai's replay, on its page of families: the fuel cell's stepper stays at 0, and the agent
 * finds an `atomFamily` keyed by an object, which makes a new member at every render. Every
 * result row is what `npx rocket-state mcp` returned in one recorded run of this app, rendered
 * with Jotai's React bindings in jsdom and reported with `reportJotaiFamily()`: the ids are that
 * run's, and the second session's event is numbered on from the first, as the server numbers it
 * after a reload. The screen read 0 after the click before the fix, and 1 after it.
 *
 *     const quantityFamily = atomFamily((product: { id: string }) => atom(0));
 *     reportJotaiFamily(store, quantityFamily, { identify: 'Quantity', identifyParam: (product) => product.id });
 *     // In the stepper, at every render:
 *     const [quantity, setQuantity] = useAtom(quantityFamily({ id: 'fuel-cell' }));
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const JotaiAgentReplay = defineAgentReplay({
  library: 'jotai',
  source: 'jotai',
  label: 'Quantity:fuel-cell',
  appName: 'Orbit Supply',
  taskName: 'Quantity stepper',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Fuel cell quantity', value: '0' },
    store: { path: 'Quantity:fuel-cell', value: '0' },
  },
  steps: [
    { kind: 'prompt', text: 'Pressing + on the fuel cell leaves its quantity at 0. Why?' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: [
        'One member of a family is connected: ',
        { code: 'Quantity:fuel-cell' },
        ', from ',
        { code: 'jotai' },
        '. I keep the cursor and press +.',
      ],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"+" beside Fuel cell' },
    { kind: 'report', value: '1', action: 'Quantity:fuel-cell', screen: '0' },
    // The family's second member for the same product, which the stepper reads
    { kind: 'report', value: '0', label: 'Quantity:fuel-cell#2' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 17785250958002,
          type: 'jotai/Quantity:fuel-cell',
          fields: [
            { key: 'action', value: '{ type: "Quantity:fuel-cell" }' },
            { key: 'changes', value: 'Quantity:fuel-cell 0 → 1' },
          ],
        },
        {
          id: 17785250958003,
          type: 'jotai/Quantity:fuel-cell#2',
          fields: [{ key: 'changes', value: 'Quantity:fuel-cell#2 → 0' }],
        },
      ],
      say: [
        'The press reached the store: ',
        { code: 'Quantity:fuel-cell' },
        ' went to 1. Then the family made a second member for the same product, ',
        { code: 'Quantity:fuel-cell#2' },
        ', holding 0, and the stepper reads that one. ',
        { code: 'atomFamily' },
        ' compares params with ',
        { code: '===' },
        ', and ',
        { code: "{ id: 'fuel-cell' }" },
        ' is a new object at every render.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/atoms.ts',
      say: [
        'The family now compares products by id, its ',
        { code: 'areEqual' },
        ': ',
        { code: '(a, b) => a.id === b.id' },
        '.',
      ],
    },
    { kind: 'reload' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"+" beside Fuel cell' },
    { kind: 'report', value: '1', action: 'Quantity:fuel-cell', screen: '1' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 17785250958005,
          type: 'jotai/Quantity:fuel-cell',
          fields: [
            { key: 'action', value: '{ type: "Quantity:fuel-cell" }' },
            { key: 'changes', value: 'Quantity:fuel-cell 0 → 1' },
          ],
        },
      ],
      say: ['Fixed: one member for the fuel cell, and the stepper shows 1.'],
    },
  ],
  caption: {
    title: 'A Jotai family that forgets',
    text: 'An atomFamily keyed by an object, found from one numbered label',
  },
  description:
    'A replay of a coding agent at work on a Jotai app whose quantity stepper stays at 0. It ' +
    'calls status, which lists the family member Quantity:fuel-cell, presses +, and calls ' +
    'wait_for_event: Quantity:fuel-cell went from 0 to 1, and a new label, ' +
    'Quantity:fuel-cell#2, appeared holding 0. The agent says the atomFamily is keyed by an ' +
    'object made at every render, so the family made a second atom for the same product and ' +
    'the stepper reads it; it gives the family a comparison by id, presses + again, and the ' +
    'only event is Quantity:fuel-cell going from 0 to 1, with the stepper showing 1.',
});
