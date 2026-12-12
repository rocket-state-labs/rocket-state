// "The Complete Guide to Debugging Vibe-Coded Applications": a small React shop whose cart is a
// Zustand store. One click on "Add Fuel cell to cart" by a shopper who has not signed in, before
// the fix (`before`) and after it (`fixed`); the shop's two tests before and after (`tests`); and
// four variations for the other side of the fork. Each run's app exports `play(session)`, which
// renders the page in jsdom, clicks the real button and makes the calls an agent makes: a script
// plays the agent's side, no model takes part.
const folder = 'recipes/blog/debugging-vibe-coded-applications/capture';

export const libraries = ['react', 'react-dom', 'zustand', 'redux', 'react-redux', 'jsdom'];

export const runs = ['before', 'fixed', 'tests', 'redux-mutation', 'text-price', 'usestate-mutation', 'own-store'].map(
  (name) => ({ name, app: `${folder}/${name}.mjs` }),
);

/** The lines of a test run the article shows: each test, then the assertion's two values, then the counts. Timings left out. */
function testLines(lines) {
  const listed = lines.slice(0, lines.findIndex((line) => line.startsWith('ℹ tests')));
  const tests = listed.filter((line) => /^\s+[✔✖] /.test(line)).map((line) => line.replace(/ \([\d.]+ms\)$/, ''));
  const assertion = lines.filter((line) => /^\s+[+-] /.test(line));
  const counts = lines.filter((line) => /^ℹ (pass|fail) /.test(line));
  return [...tests, ...assertion, ...counts];
}

/** The test runner's output of one heading (`# before the fix`) of the `tests` run. */
function testRun(screen, heading) {
  const start = screen.indexOf(`# ${heading}`);
  const end = screen.findIndex((line, index) => index > start && line.startsWith('# '));
  return screen.slice(start + 1, end === -1 ? undefined : end);
}

/** JSON on one line, spaced as a person writes it: `{ "path": "Cart.total", "after": 40 }`. */
function json(value) {
  const text = JSON.stringify(value);
  let spaced = '';
  let isInString = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"' && text[index - 1] !== '\\') isInString = !isInString;
    if (isInString) {
      spaced += character;
      continue;
    }
    const next = text[index + 1];
    if (character === '{' || character === '[') spaced += next === '}' || next === ']' ? character : `${character} `;
    else if (character === '}' || character === ']') spaced += text[index - 1] === '{' || text[index - 1] === '[' ? character : ` ${character}`;
    else if (character === ',' || character === ':') spaced += `${character} `;
    else spaced += character;
  }
  return spaced;
}
const callOf = (record, tool, index = 0) => record.calls.filter((call) => call.tool === tool)[index];
const withoutIdAndTime = ({ id, msSinceSessionStart, ...rest }) => rest;

/** The click as the article shows it: the calls, each answer cut to the fields that matter, and the screen. */
function clickTranscript(record) {
  const status = callOf(record, 'status');
  const { connected, app, cursor, eventsHeld, labels } = status.result;
  const wait = callOf(record, 'wait_for_event');
  const state = callOf(record, 'get_state');
  const after = record.screen.find((line) => line.startsWith('after the click: '))?.replace('after the click: ', '');
  const events = wait.result.events.map(withoutIdAndTime);
  return [
    '> status {}',
    `{ "connected": ${connected}, "app": ${JSON.stringify(app)},`,
    `  "cursor": ${JSON.stringify(cursor)}, "eventsHeld": ${eventsHeld},`,
    `  "labels": ${json(labels.map(({ label, source, events: count }) => ({ label, source, events: count })))} }`,
    '',
    '# The shopper clicks "Add Fuel cell to cart"',
    `# After the click, the screen shows: ${after}`,
    '',
    `> wait_for_event ${JSON.stringify(wait.args)}`,
    `{ "events": ${events.length === 0 ? '[]' : json(events)}, "timedOut": ${wait.result.timedOut} }`,
    '',
    `> get_state ${JSON.stringify(state.args)}`,
    `{ "state": ${json(state.result.state)} }`,
  ];
}

export function snippets(record) {
  if (record.name === 'tests') {
    return {
      'test-before-fix.txt': `${testLines(testRun(record.screen, 'before the fix')).join('\n')}\n`,
      'test-after-fix.txt': `${testLines(testRun(record.screen, 'after the fix')).join('\n')}\n`,
    };
  }
  if (record.name === 'before' || record.name === 'fixed') {
    return { [`transcript-${record.name}.txt`]: `${clickTranscript(record).join('\n')}\n` };
  }
  if (record.name === 'redux-mutation') {
    const [event] = callOf(record, 'wait_for_event').result.events;
    return {
      'redux-event.txt': [
        ` "type": ${JSON.stringify(event.type)}, "action": ${json(event.action)},`,
        ` "changedInPlace": ${event.changedInPlace},`,
        ` "changes": ${json(event.changes)}`,
        '',
      ].join('\n'),
    };
  }
  if (record.name === 'text-price') {
    const [event] = callOf(record, 'wait_for_event').result.events;
    const total = event.changes.find((change) => change.path === 'Cart.total');
    return { 'text-price-change.txt': `${json(total)}\n` };
  }
  return {};
}

export async function drive(session, startApp) {
  const scene = await startApp();
  await scene.play(session);
}
