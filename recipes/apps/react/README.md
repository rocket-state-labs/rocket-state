# Mission control: a React app with everything in it

A Vite app that uses every part of Rocket State once, in the place a real app would.

No component here renders again for a change it does not show: typing a name renders one
`<input>`, a new captain renders two badges, a tick of the countdown rewrites one number.

| File | Shows |
| :-- | :-- |
| `src/devtools.ts` | The bridge and the MCP server, on in development, absent from a production build |
| `src/state/crew.ts` | A pod with a list, read-only exports, a computed pod whose fields have their own readers, a computed list, writes with an `origin`, a launch |
| `src/state/settings.ts` | `persist()`: state kept in `localStorage` |
| `src/state/telemetry.ts` | A computed pod as a filter for readers; `shouldUpdate` as a filter for writes |
| `src/state/weather.ts` | `asyncPod` with `onCancel`, refetched when another pod changes |
| `src/state/session.ts` | `satellite`, `liftoff`, `restorePods({ except })` |
| `src/components/Roster.tsx` | `<Satellite.Each>` over a computed list, rows that render once, an `<input>` in its own `<Satellite>`, a row part that reads a pod outside its item through `usePodValue` |
| `src/components/Summary.tsx` | Two fields of a computed pod, each in its own `<Satellite>` |
| `src/components/AddMember.tsx` | `usePod` for a form's own state, one `<Satellite>` per control, `useSatellite` |
| `src/components/WeatherPanel.tsx` | Loading, data and error read where they are shown; `useSyncedPod` for a prop; `usePodValue` with a function |
| `src/components/SettingsPanel.tsx` | Controls that each follow one field |

## Run it

```bash
npm install
npm run dev
```

## Let your agent see it

```bash
npm run mcp
```

or let your MCP client start the server: `.mcp.json` here is the configuration. Then ask the
agent what a click changed. Every pod has an `identify` label and every write an `origin`, so
it can answer with what changed, who changed it and what that woke up.
