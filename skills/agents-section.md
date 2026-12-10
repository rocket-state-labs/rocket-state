## State: Rocket State

This project keeps its state in [Rocket State](https://rocket-state.com) (`rocket-state`).

- Before you write or change code that imports from `rocket-state`, read the skill
  `{{SKILLS_DIR}}/rocket-state/SKILL.md`. It has the rules, the API and the mistakes to check for.
- To see what the running app's state is and what a change caused, use the `rocket-state` MCP
  server (`npx rocket-state mcp`). How: `{{SKILLS_DIR}}/rocket-state-mcp/SKILL.md`.
- Give every pod that matters `{ identify: 'Name' }` and every write that matters
  `origin('WhereItCameFrom')`. That is what makes the state visible in Redux DevTools and to you.
- Read state in components through `usePodValue`, `<Satellite>` or a `<Satellite.Each>` row; a
  `.get()` in a plain component body subscribes to nothing.
- Change state with the pod's methods (`.set`, `.push`, `.remove`, `dispatch`). Never assign to a
  pod and never mutate a value read from one.
- In tests, call `restorePods()` in `afterEach`.
