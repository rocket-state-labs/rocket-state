// An app (think of a small server) whose checkout throws from a timer, which nothing catches.
// This variant has no handler of its own, so the process ends.
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { reportErrors } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ name: 'Orbit Supply', mcp: {} });
  reportErrors();
}

setTimeout(() => {
  const order = undefined as unknown as { total: number };
  console.log(order.total);
}, 300);
