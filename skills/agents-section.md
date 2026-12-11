## State: Rocket State

This project uses [Rocket State](https://rocket-state.com) (`rocket-state`): to show you the state
of the running app, whatever library keeps it, and perhaps for its state as well.

- To see what the running app's state is and what a change caused, use the `rocket-state` MCP
  server (`npx rocket-state mcp`). How: `{{SKILLS_DIR}}/rocket-state-mcp/SKILL.md`.
- State the project keeps in another library (Redux, Zustand, MobX, Valtio, Jotai, Recoil,
  Legend-State, XState, TanStack Query, React's own hooks, or any store with `subscribe` and
  `getSnapshot`) reaches that server through the library's adapter (`rocket-state/adapters/...`),
  one call per store: connect the store, do not move it into pods. The same skill says how, and
  each library's pages are under https://rocket-state.com/libraries/.
- Before you write or change code that imports from `rocket-state` itself (pods, Rocket State's
  own state engine), read the skill `{{SKILLS_DIR}}/rocket-state/SKILL.md`. It has the rules, the
  API and the mistakes to check for. The rules below are for pods.
- Give every pod that matters `{ identify: 'Name' }` and every write that matters
  `origin('WhereItCameFrom')`. That is what makes the state visible in Redux DevTools and to you.
- Read state in components through `usePodValue`, `<Satellite>` or a `<Satellite.Each>` row; a
  `.get()` in a plain component body subscribes to nothing.
- Change state with the pod's methods (`.set`, `.push`, `.remove`, `dispatch`). Never assign to a
  pod and never mutate a value read from one.
- In tests, call `restorePods()` in `afterEach`.
