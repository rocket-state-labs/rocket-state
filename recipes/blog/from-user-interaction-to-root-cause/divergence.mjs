// #region file
// divergence.mjs: replays the events of one run and, after each, compares the stores against one
// rule: "the shipping the page shows is for the number of items in the cart".
//
//   node divergence.mjs events.json     (the result of a wait_for_event call, saved as JSON)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** After each event: the items in the cart, the count the shown shipping is for, and the rule. */
export function checkRule(events) {
  let itemsInCart = 0;
  let shippingFor = null;
  return events.map((event) => {
    for (const change of event.changes ?? []) {
      const item = /^Cart\.items\[(\d+)\]$/.exec(change.path);
      if (item) itemsInCart = Number(item[1]) + 1;
      if (change.path === 'Ui.shipping') shippingFor = change.after?.count ?? null;
      if (change.path === 'Ui.shipping.count') shippingFor = change.after;
    }
    const holds = shippingFor === null || shippingFor === itemsInCart;
    return { event, itemsInCart, shippingFor, holds };
  });
}

/** The table the article shows: one line per event, and the first after which the rule fails. */
export function ruleTable(events) {
  const rows = checkRule(events);
  const name = (event) => {
    const type = event.type.replace('tanstackQuery/', 'query ').replace('zustand/', '');
    return `${type} ${event.action?.type ?? ''}`;
  };
  const lines = [['event'.padEnd(38), 'cart items', 'Ui.shipping.count', 'rule holds'].join(' ')];
  for (const row of rows) {
    const cells = [
      name(row.event).padEnd(38),
      String(row.itemsInCart).padEnd(10),
      String(row.shippingFor ?? '-').padEnd(17),
      row.holds ? 'yes' : 'NO',
    ];
    lines.push(cells.join(' '));
  }
  const first = rows.find((row) => !row.holds);
  lines.push(
    first
      ? `first event after which the rule fails: ${first.event.action.type}, event ${rows.indexOf(first) + 1}`
      : 'the rule held after every event',
  );
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { events } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  console.log(ruleTable(events));
}
// #endregion file
