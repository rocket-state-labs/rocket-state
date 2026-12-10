# Missions: Rocket State in the Next.js App Router

| File | Shows |
| :-- | :-- |
| `instrumentation.ts` | The bridge for the server process, reporting to its own MCP server |
| `server/missions.ts` | State of the server process, with an `origin` per route |
| `app/api/missions/route.ts` | A route handler that changes it |
| `app/page.tsx` | A Server Component that loads data and hands it to client components |
| `app/state/ProfileProvider.tsx` | Per-request state: a pod made with `usePod`, shared through context |
| `app/state/MissionsHydrator.tsx` | Server data moved into a global pod, in the browser only |
| `app/state/settings.ts`, `app/components/ThemeToggle.tsx` | A persisted pod shown without a hydration mismatch |
| `app/components/MissionList.tsx` | `<Satellite.Each>`, an async pod that posts to the route handler |
| `app/components/DevTools.tsx` | The bridge for the browser |

`rocket-state/react` is client-only: import it only from files that start with `'use client'`.
The other entry points can be imported anywhere.

## Run it

```bash
npm install
npm run dev
```

## Let your agent see both sides

One MCP server shows one app, so the browser and the server process each get their own:

```bash
npm run mcp:browser     # port 7717, the default
npm run mcp:server      # port 7718
```

`.mcp.json` registers both with an MCP client, as `rocket-state-browser` and
`rocket-state-server`.
