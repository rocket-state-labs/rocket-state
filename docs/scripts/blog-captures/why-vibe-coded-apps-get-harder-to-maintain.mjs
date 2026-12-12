// "Why Vibe-Coded Apps Become Harder to Maintain as They Grow": a Zustand checkout whose panel
// keeps copies of the cart's sums, before the repair (`evidence-before`), with its Checkout store
// left unlabelled (`evidence-unlabelled`), after the repair (`evidence-after`), and on Rocket
// State's own engine (`pods`); `tests` runs the checkout's tests before and after. A script plays
// the shopper and the agent: no model takes part.
const folder = 'recipes/blog/why-vibe-coded-apps-get-harder-to-maintain/capture';

export const libraries = ['zustand'];

export const runs = ['tests', 'evidence-before', 'evidence-unlabelled', 'evidence-after', 'pods'].map((name) => ({
  name,
  app: `${folder}/${name}.mjs`,
}));

const withoutIdAndTime = ({ id, msSinceSessionStart, ...rest }) => rest;
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** A test run as the article shows it: each test, the failing assertion's values, the counts. Timings left out. */
function testLines(lines) {
  const listed = lines.slice(0, lines.findIndex((line) => line.startsWith('ℹ tests')));
  const tests = listed.filter((line) => /^\s*[✔✖] /.test(line)).map((line) => line.replace(/ \([\d.]+ms\)$/, ''));
  const values = lines.filter((line) => /^\s+\d+ !== \d+$/.test(line));
  const counts = lines.filter((line) => /^ℹ (pass|fail) /.test(line));
  return [...tests, ...values, ...counts];
}

/** The calls of a run, by tool, in order. */
const callsOf = (record, tool) => record.calls.filter((call) => call.tool === tool);

export function snippets(record) {
  if (record.name === 'tests') {
    const start = record.screen.indexOf('# SHOP=./shop-before.mjs node --test shop.test.mjs');
    const end = record.screen.findIndex((line, index) => index > start && line.startsWith('# '));
    return { 'tests-before.txt': `${testLines(record.screen.slice(start + 1, end)).join('\n')}\n` };
  }
  if (record.name === 'evidence-before') {
    const [anyStore, checkoutOnly] = callsOf(record, 'wait_for_event').map((call) => call.result);
    const [, everyStore] = callsOf(record, 'get_state').map((call) => call.result.state);
    // Every store as get_state returned it, without the stores' functions
    const values = Object.fromEntries(
      Object.entries(everyStore).map(([label, store]) => [
        label,
        Object.fromEntries(Object.entries(store).filter(([, value]) => value?.__type !== 'Function')),
      ]),
    );
    return {
      'shopper-before.txt': `${record.screen.join('\n')}\n`,
      'state-before.json': json(values),
      'wait-any.json': json({ events: anyStore.events.map(withoutIdAndTime), timedOut: anyStore.timedOut }),
      'wait-checkout.json': json({ events: checkoutOnly.events, timedOut: checkoutOnly.timedOut, notMatching: checkoutOnly.notMatching }),
    };
  }
  return {};
}

export async function drive(session, startApp) {
  const scene = await startApp();
  await scene.play(session);
}
