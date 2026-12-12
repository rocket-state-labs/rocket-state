import type { VisualData } from '../../visuals/types.ts';
import { whoTalksToWhom } from '../../visuals/whoTalksToWhom.ts';

/** The sample article shows the shared drawings that take their parts as data, and one of its own. */
export const VISUALS: Record<string, VisualData> = {
  flow: whoTalksToWhom({ client: 'Claude Code', library: 'Zustand', store: 'Cart', browserTool: 'Playwright MCP' }),
  flowAlone: whoTalksToWhom({ client: 'Codex', library: 'Redux Toolkit', store: 'Checkout' }),
  lights: {
    kind: 'drawing',
    component: 'ThreeLights',
    title: 'A drawing of its own',
    alt: 'Three lights that come on one at a time.',
    markdown: 'Three lights, the first on, then the second, then the third.',
    steps: [{ caption: 'The first light comes on.' }, { caption: 'Then the second.' }, { caption: 'Then the third.' }],
  },
};
