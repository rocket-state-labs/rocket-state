import { DEFAULT_MCP_HOST, DEFAULT_MCP_PORT } from '../../../../../src/mcp/wire';
import type { FlowData, FlowLink, FlowParty, FlowStep } from './types.ts';

/**
 * The "who talks to whom" drawing every tutorial has, from its parts: which agent's client, which
 * state library, and which browser tool the agent drives, if any. One drawing serves every
 * tutorial, and each shows its own client and library by name.
 */
export interface WhoTalksToWhom {
  /** The agent's client: `Claude Code`, `Cursor`, `Codex`. */
  client: string;
  /** The app's state library: `Zustand`, `Redux Toolkit`. */
  library: string;
  /** What the store is called in the app: `Cart`. */
  store: string;
  /** The tool the agent drives the app with, if any: `Playwright MCP`. */
  browserTool?: string;
  title?: string;
}

export function whoTalksToWhom(parts: WhoTalksToWhom): FlowData {
  const address = `${DEFAULT_MCP_HOST}:${DEFAULT_MCP_PORT}`;
  const parties: FlowParty[] = [
    { id: 'store', label: parts.store, detail: `${parts.library}, with its adapter`, column: 0, row: 0 },
    { id: 'server', label: 'Rocket State MCP', detail: address, column: 1, row: 0, isOurs: true },
    { id: 'client', label: parts.client, detail: 'the coding agent', column: 2, row: 0 },
  ];
  const links: FlowLink[] = [
    { from: 'store', to: 'server', label: 'each write, as an event' },
    { from: 'client', to: 'server', label: 'status, wait_for_event' },
  ];
  const steps: FlowStep[] = [
    { caption: `The app's ${parts.library} store reports each write to the server on your machine.`, links: 1 },
    { caption: `${parts.client} asks the server what changed, and reads the events.`, links: 2 },
  ];
  if (parts.browserTool !== undefined) {
    parties.push({ id: 'browser', label: parts.browserTool, detail: 'drives the page', column: 1, row: 1 });
    links.push(
      { from: 'client', to: 'browser', label: 'click, read the screen' },
      { from: 'browser', to: 'store', label: 'the click reaches the app' },
    );
    steps.push({ caption: `It acts through ${parts.browserTool}, and the next events say what the click did.`, links: 4 });
  } else {
    links.push({ from: 'server', to: 'store', label: 'never writes to the app', isAbsent: true });
    steps.push({
      caption: "The server's tools read what the app reported, and none writes to the app. The agent changes state the way a user does, through the app.",
      links: 3,
    });
  }
  return {
    kind: 'flow',
    title: parts.title ?? 'Who talks to whom',
    alt: `${parts.client} reads the events that the app's ${parts.library} store reports to the Rocket State MCP server on the same machine.`,
    columns: ['Your app', 'On your machine', 'Your agent'],
    parties,
    links,
    steps,
  };
}
