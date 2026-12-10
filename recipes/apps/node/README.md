# Orders API: Rocket State in a Node process

No browser and no React: the state of a service, with reactions, persistence and an agent
that can see what each request changed.

| File | Shows |
| :-- | :-- |
| `src/state.ts` | Process state in a pod, kept in a file; derived stats; a reaction; an async pod polled on a timer |
| `src/fileStorage.ts` | A storage adapter for `persist()`: a JSON file per key |
| `src/server.ts` | The bridge on a server, an `origin` per route, a clean exit |

## Run it

```bash
npm install
npm start                                  # Node 22.6 or later
curl -X POST "localhost:3000/orders?sku=oxygen&quantity=3"
curl localhost:3000/orders
```

## Let your agent see it

```bash
npm run mcp        # npx rocket-state mcp --port 7718
```

The server reports to port 7718, so that a browser app can keep the default, 7717: one MCP
server shows one app. Each order then appears to the agent as a write to `Orders` with the
origin `POST /orders`, followed by the reactions it woke.

Module-level pods are one copy for every request this process serves. That is right for the
service's own state, and wrong for anything that belongs to one user.
