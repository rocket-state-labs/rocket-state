// An app (think of a small server) whose checkout throws from a timer, which nothing catches.
// The app keeps its own last-resort handler, as many servers do, so the process stays up.
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { reportErrors } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ name: 'Orbit Supply', mcp: {} });
  reportErrors();
}
process.on('uncaughtException', () => {});

setTimeout(() => {
  const order = undefined as unknown as { total: number };
  console.log(order.total);
}, 300);
setTimeout(() => process.exit(0), 1500);
