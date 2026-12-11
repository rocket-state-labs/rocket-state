/**
 * Recoil's replay, on the page of what the agent reads: dark mode is lost at every reload, and
 * the agent finds an atom effect that saves under one key and loads another. Every result row
 * is what `npx rocket-state mcp` returned for this atom, `<ReportRecoilState />` in its root, in
 * one recorded run on one server: the ids are that run's, a reload starts a new session, and the
 * server numbers its events on from the last.
 *
 *     const themeState = atom({
 *       key: 'theme',
 *       default: 'light',
 *       effects: [
 *         ({ setSelf, onSet, trigger }) => {
 *           if (trigger === 'get') {
 *             void loadSetting('theme').then((saved) => saved !== null && setSelf(saved));
 *           }
 *           onSet((theme) => saveSetting('app-theme', theme)); // the fix: 'theme'
 *         },
 *       ],
 *     });
 *
 * The storage is read in a promise, as `AsyncStorage` or IndexedDB is: the restored value comes
 * in a transaction of its own, after the atom connected with its default.
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const RecoilAgentReplay = defineAgentReplay({
  library: 'recoil',
  source: 'recoil',
  label: 'theme',
  appName: 'Orbit Supply',
  taskName: 'Dark mode',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Theme', value: 'Light' },
    store: { path: 'theme', value: '"light"' },
  },
  steps: [
    { kind: 'prompt', text: 'Dark mode is lost every time the page reloads. Why?' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: ['One atom is connected: ', { code: 'theme' }, ', from ', { code: 'recoil' }, '. I keep the cursor and switch to dark.'],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Dark mode"' },
    { kind: 'report', value: '"dark"', screen: 'Dark' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 6410956464002,
          type: 'recoil/theme',
          fields: [{ key: 'changes', value: 'theme "light" → "dark"' }],
        },
      ],
      say: ['The switch reached the atom: ', { code: 'theme' }, ' is ', { code: '"dark"' }, '. Now a reload.'],
    },
    { kind: 'tool', server: 'browser', call: 'navigate', detail: 'reload' },
    { kind: 'reload' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, settleMs: 1000',
      rows: [
        {
          id: 6410956464003,
          type: 'recoil/theme',
          fields: [{ key: 'changes', value: 'theme → "light"' }],
        },
      ],
      say: [
        'A new session. After the reload ',
        { code: 'theme' },
        ' connects as ',
        { code: '"light"' },
        ' and nothing follows: the atom effect never called ',
        { code: 'setSelf' },
        '. It loads the key ',
        { code: '"theme"' },
        ' and saves ',
        { code: '"app-theme"' },
        '.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/state/theme.ts',
      say: ['The effect now saves under the key it loads, ', { code: '"theme"' }, '.'],
    },
    { kind: 'reload' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Dark mode"' },
    { kind: 'report', value: '"dark"', screen: 'Dark' },
    { kind: 'tool', server: 'browser', call: 'navigate', detail: 'reload' },
    { kind: 'reload' },
    { kind: 'report', value: '"dark"', screen: 'Dark' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, settleMs: 1000',
      rows: [
        {
          id: 6410956464006,
          type: 'recoil/theme',
          fields: [{ key: 'changes', value: 'theme → "light"' }],
        },
        {
          id: 6410956464007,
          type: 'recoil/theme',
          fields: [{ key: 'changes', value: 'theme "light" → "dark"' }],
        },
      ],
      say: ['Fixed: after the reload the effect restores ', { code: '"dark"' }, ' a moment after the atom connects.'],
    },
  ],
  caption: {
    title: 'A Recoil bug the screen cannot show',
    text: 'An atom effect that saves under one key and loads another, found from two events',
  },
  description:
    'A replay of a coding agent at work on a Recoil app that loses dark mode at every reload. It ' +
    'calls status, which lists the atom theme, clicks Dark mode, and calls wait_for_event: the ' +
    'event recoil/theme has theme going from "light" to "dark". It reloads the page and calls ' +
    'wait_for_event again: theme connects as "light" in a new session and nothing follows, so the ' +
    'atom effect never restored the saved value. The agent finds that the effect loads the key ' +
    '"theme" and saves "app-theme", makes both "theme", switches to dark and reloads: theme ' +
    'connects as "light" and a moment later the effect sets it to "dark".',
});
