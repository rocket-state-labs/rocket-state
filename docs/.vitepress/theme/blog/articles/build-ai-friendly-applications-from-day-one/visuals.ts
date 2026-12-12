import type { MatrixData, VisualData } from '../../visuals/types.ts';
import { FACTS, SAVED, ZUSTAND_EVENTS, ZUSTAND_SAVE } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="friendly.chain" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const habits: MatrixData = {
  kind: 'matrix',
  title: 'Five habits, made once',
  alt: 'Five habits, each with the question an agent cannot answer from the screen and a line from the demo cart.',
  source: "The examples are lines of this article's demo",
  corner: 'Habit',
  columns: ['The question it answers', 'In the demo'],
  rows: [
    { label: 'Owned and labelled state', cells: [{ text: 'Who owns this, and what is it called?' }, { text: "`identify: 'Cart'`" }] },
    { label: 'Named domain actions', cells: [{ text: 'Which function changed it?' }, { text: "`origin('saveForLater')`" }] },
    { label: 'Synthetic local data', cells: [{ text: 'Can a value here ever leak?' }, { text: `\`${FACTS.email}\`` }] },
    { label: 'Errors that leave a trace', cells: [{ text: 'What failed, and why?' }, { text: '`checkoutError`' }] },
    { label: 'A check to run', cells: [{ text: 'Is it done, or does it only look done?' }, { text: `\`pass ${FACTS.testsPassed}\`` }] },
  ],
  steps: [
    { caption: 'Five decisions, made once, while the project is small.', rows: 2, columns: 2 },
    { caption: 'Safe data and visible failures: what an agent may read, and what it can find.', rows: 4, columns: 2 },
    { caption: 'A check to run closes the loop. Then connect the session.', rows: 5, columns: 2, lit: [4] },
  ],
};

const sprawl: VisualData = {
  kind: 'drawing',
  component: 'Sprawl',
  title: 'A copy that nothing reveals',
  alt: 'A cart where one item sits in both the cart and the saved-for-later list, one event with no origin, and an unlabelled pod that reports nothing.',
  source: FROM_CAPTURE,
  markdown: `Two writers change the cart. The cart page's move reports a removal and an addition; the product page's heart reports an addition only, with no origin, and the state ends with lines ${FACTS.sprawlLines} and savedForLater ${FACTS.sprawlSaved}. A pod with no label is written too, and reports nothing.`,
  steps: [
    { caption: 'A move is a removal and an addition.' },
    { caption: 'A copy is an addition only, and nothing says who did it.' },
    { caption: 'A pod nobody labelled stays invisible.' },
  ],
};

const chain: VisualData = {
  kind: 'drawing',
  component: 'SaveChain',
  title: `One click, ${SAVED.length} events`,
  alt: `A chain of ${SAVED.length} state events after one click on Save for later, each linked to what triggered it.`,
  source: FROM_CAPTURE,
  markdown: SAVED.map((event) => `- \`${event.type}\`${event.origin === undefined ? '' : `, origin ${event.origin}`}${event.triggeredBy === undefined ? '' : `, triggered by ${event.triggeredBy.join(', ')}`}`).join('\n'),
  steps: [
    { caption: 'The action writes, with its name.' },
    { caption: 'Derived values follow what they read.' },
    { caption: "The screen's functions run last." },
  ],
};

const boundary: VisualData = {
  kind: 'drawing',
  component: 'Boundary',
  title: 'Where the data stays',
  alt: 'A development app reporting through a redaction gate to a local server, and a production build with no connection.',
  source: 'The sign-in event and the two bundles, captured from this repository',
  markdown: `In development the app reports to the server on your machine; a value under a key such as \`accessToken\` arrives as ${FACTS.token}, while \`email\` (${FACTS.email}) is sent as it is. A production build carries no sender.`,
  steps: [
    { caption: 'In development, the app reports to the server on your machine.' },
    { caption: 'The token is kept in the app. The email, not on the default list, is sent.' },
    { caption: 'Synthetic data first. Redaction is the second layer. Production has no sender.' },
  ],
};

const pods = SAVED;
const foundations: MatrixData = {
  kind: 'matrix',
  title: 'The same save, two foundations',
  alt: 'A grid comparing what Rocket State pods and a Zustand adapter report for the same save-for-later action.',
  source: 'As shown by the captures on this page',
  corner: 'What is reported',
  columns: ['Pods (engine)', 'Zustand, through an adapter'],
  rows: [
    { label: 'The label', cells: [{ text: `\`${pods[0]?.type ?? ''}\`` }, { text: `\`${ZUSTAND_SAVE?.type ?? ''}\`` }] },
    { label: 'How the action is named', cells: [{ text: `\`origin: ${pods[0]?.origin ?? ''}\`` }, { text: `\`action: ${ZUSTAND_SAVE?.action?.type ?? ''}\`` }] },
    {
      label: 'Events for one save',
      cells: [
        { text: `${pods.filter((event) => event.type.startsWith('pod/')).length} writes and ${pods.filter((event) => !event.type.startsWith('pod/')).length} follow-ups` },
        { text: String(ZUSTAND_EVENTS.filter((event) => event.action?.type === ZUSTAND_SAVE?.action?.type).length) },
      ],
    },
    { label: 'The derived count', cells: [{ text: `\`${pods.find((event) => event.type.includes('count'))?.type ?? ''}\`` }, { text: 'no event: a selector' }] },
    { label: 'What woke each reaction', cells: [{ text: '`triggeredBy`' }, { text: 'not reported' }] },
    { label: 'The test reset', cells: [{ text: '`restorePods()`' }, { text: '`setState(getInitialState(), true)`' }] },
  ],
  steps: [
    { caption: 'The same habits hold: a label and a named action on each side.', rows: 2, columns: 2 },
    { caption: 'What is reported differs: the engine adds the derived values and their causes.', rows: 5, columns: 2, lit: [2, 3, 4] },
    { caption: 'Same habits. Different reports.', rows: 6, columns: 2 },
  ],
};

export const VISUALS: Record<string, VisualData> = { habits, sprawl, chain, boundary, foundations };
