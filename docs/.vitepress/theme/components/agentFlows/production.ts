import type { AgentFlowScript } from './flowScript';

/**
 * `/agent/production`: the session and the stores it reports are turned on behind a check the
 * bundler settles at build time. The development build carries the switch, the adapter and the
 * sender; a production build carries nothing of the package (`tests/dist/adaptersStripped.mjs`).
 */
export const productionFlow: AgentFlowScript = {
  title: 'main.ts',
  description: 'The same code built for development, with the session, and for production, without any of it',
  height: 182,
  code: [
    "if (process.env.NODE_ENV !== 'production') {",
    "  rocketStateMcp.enable({ name: 'Orbit Supply' });",
    "  reportZustandStore(useUi, { identify: 'Ui' });",
    '}',
  ],
  headings: [
    { x: 12, y: 14, text: 'your code' },
    { x: 236, y: 14, text: 'the bundler' },
    { x: 452, y: 14, text: 'what it ships' },
  ],
  tiles: [
    { id: 'code', x: 12, y: 66, width: 180, label: 'main.ts' },
    { id: 'bundler', x: 236, y: 66, width: 172, label: 'NODE_ENV' },
    { id: 'dev', x: 452, y: 26, width: 176, label: 'development build' },
    { id: 'prod', x: 452, y: 112, width: 176, label: 'production build' },
  ],
  wires: [
    { id: 'build', d: 'M192 89 L236 89' },
    { id: 'toDev', d: 'M408 82 C430 82 430 49 452 49' },
    { id: 'toProd', d: 'M408 96 C430 96 430 135 452 135' },
  ],
  frames: [
    {
      caption:
        'The session and the stores it reports are turned on behind one check. The import of the package stays at the top of the file.',
      line: 0,
      tiles: {
        code: { value: 'one check', state: 'lit' },
        bundler: { value: 'not built yet', state: 'dim' },
        dev: { value: 'nothing yet', state: 'dim' },
        prod: { value: 'nothing yet', state: 'dim' },
      },
      dim: ['build', 'toDev', 'toProd'],
    },
    {
      caption:
        'In development the check is true. The build carries the switch, the adapter and the sender, and the app reports to the server.',
      line: 1,
      tiles: {
        code: { value: 'one check' },
        bundler: { value: "'development'", state: 'flash' },
        dev: { value: 'switch · adapter', state: 'flash', note: 'reports', notePlace: 'below' },
        prod: { value: 'nothing yet', state: 'dim' },
      },
      pulses: ['build', 'toDev'],
      dim: ['toProd'],
    },
    {
      caption:
        "A production build settles the check as it builds. The branch can never run, so the bundler drops it, with everything only that branch imported: nothing of the package is left.",
      line: 0,
      tiles: {
        code: { value: 'one check' },
        bundler: { value: "'production'", state: 'flash' },
        dev: { value: 'switch · adapter', state: 'dim' },
        prod: { value: 'none of it', state: 'flash' },
      },
      pulses: ['build', 'toProd'],
      dim: ['toDev'],
    },
  ],
};
