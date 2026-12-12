// limits-probe.mjs: a store made to be cut, so the server's own replies say where it cuts: a list
// longer than it shows, an object wider than it shows, a string longer than it shows, and a value
// deeper than it reads by default. The article's figures for those limits are read from here.
import { createStore } from 'zustand/vanilla';
import { rocketStateMcp } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Limits', port: Number(process.env.ROCKET_STATE_PORT ?? 7717) });
}

createStore(
  zustandReporter({ identify: 'Probe' })(() => ({
    many: Array.from({ length: 50 }, (_, index) => index),
    wide: Object.fromEntries(Array.from({ length: 60 }, (_, index) => [`key${index}`, index])),
    long: 'x'.repeat(500),
    deep: { one: { two: { three: { four: { five: 5 } } } } },
  })),
);
