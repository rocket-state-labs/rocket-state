# Flight board: a React app driven by a reducer

Every change to the board is an action. The reducer returns a whole new state; the pod works
out which leaves changed and wakes only their readers.

| File | Shows |
| :-- | :-- |
| `src/flights.ts` | `reducerPod` with a typed action union, middleware that observes each dispatch, computed pods over the reducer's state |
| `src/actions.ts` | Action creators: `dispatch((type) => ...)`, action types with a slash, an `origin` per dispatch |
| `src/Board.tsx` | Rows that read fields of the reducer's state, one `<Satellite>` per cell that can change, `useReducerPod` for a form |
| `src/devtools.ts` | Each dispatch in Redux DevTools and the MCP server, as `reducerPod/Flights` with its action |

## Run it

```bash
npm install
npm run dev
```

`npm run mcp` starts the MCP server for a coding agent; `.mcp.json` is the client's side.

To keep the board across reloads, see `recipes/patterns/persisted-reducer.ts`; for middleware
that can stop or change an action, `recipes/patterns/intercepting-middleware.ts`.
