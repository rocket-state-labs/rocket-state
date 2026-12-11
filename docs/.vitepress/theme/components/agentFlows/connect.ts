import type { AgentFlowScript } from './flowScript';

/**
 * `/agent/connect`: the client starts the server, the app reports to it, the agent asks
 * `status`, and `npx rocket-state skills` gives the agent the loop before its first call.
 */
export const connectFlow: AgentFlowScript = {
  title: 'setup',
  description: 'An agent client starting the server, an app reporting to it, and the agent asking it for the status',
  height: 168,
  code: [
    '$ claude mcp add rocket-state -- npx rocket-state mcp',
    "rocketStateMcp.enable({ name: 'Orbit Supply' }); // in the app",
    '$ npx rocket-state skills',
  ],
  headings: [
    { x: 12, y: 14, text: 'your app' },
    { x: 232, y: 14, text: 'on your machine' },
    { x: 452, y: 14, text: 'your agent' },
  ],
  tiles: [
    { id: 'app', x: 12, y: 26, width: 180, label: 'development build' },
    { id: 'server', x: 232, y: 26, width: 180, label: 'npx rocket-state mcp' },
    { id: 'agent', x: 452, y: 26, width: 176, label: 'MCP client' },
    { id: 'skills', x: 452, y: 112, width: 176, label: '.claude/skills' },
  ],
  wires: [
    { id: 'report', d: 'M192 49 L232 49' },
    { id: 'answer', d: 'M412 42 L452 42' },
    { id: 'call', d: 'M452 58 L412 58' },
    { id: 'teach', d: 'M540 112 L540 72' },
  ],
  frames: [
    {
      caption:
        'You add the server to your agent once. Its client starts npx rocket-state mcp itself and talks to it over standard input and output.',
      line: 0,
      tiles: {
        app: { value: 'not running', state: 'dim' },
        server: { value: '127.0.0.1:7717', state: 'flash', note: 'listening', notePlace: 'below' },
        agent: { value: 'Claude Code', state: 'lit' },
      },
      hidden: ['skills'],
      pulses: ['call'],
      cut: ['teach'],
      dim: ['report'],
    },
    {
      caption:
        'The app turns a session on, in development. It greets the server at once with what every connected store holds, so it shows before anything changes.',
      line: 1,
      tiles: {
        app: { value: 'Orbit Supply', state: 'flash', note: 'POST /events', notePlace: 'below' },
        server: { value: 'connected', state: 'lit' },
        agent: { value: 'Claude Code' },
      },
      hidden: ['skills'],
      pulses: ['report'],
      cut: ['teach'],
    },
    {
      caption:
        'The agent calls status: is the server listening, is an app connected, and which labels does it report. Every answer comes from what the app sent.',
      line: 1,
      tiles: {
        app: { value: 'Orbit Supply' },
        server: { value: 'connected', state: 'flash' },
        agent: { value: 'status', state: 'lit', note: 'connected: true', notePlace: 'below' },
      },
      hidden: ['skills'],
      pulses: ['call', 'answer'],
      cut: ['teach'],
    },
    {
      caption:
        'npx rocket-state skills writes two skills into the project, and offers a section for AGENTS.md. An agent then knows the loop before its first call.',
      line: 2,
      tiles: {
        app: { value: 'Orbit Supply' },
        server: { value: 'connected' },
        agent: { value: 'knows the loop', state: 'flash' },
        skills: { value: 'rocket-state-mcp', state: 'lit' },
      },
      pulses: ['teach'],
    },
  ],
};
