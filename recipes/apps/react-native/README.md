# Checklist: Rocket State in React Native (Expo)

| File | Shows |
| :-- | :-- |
| `src/devtools.ts` | The bridge loaded only in development (`require` inside `if (__DEV__)`), reporting to the MCP server on your computer |
| `src/state.ts` | A pod kept with AsyncStorage, computed pods, writes with an `origin`, a launch, an async pod with cancellation |
| `src/App.tsx` | Waiting for stored state (`isHydrated`), a `FlatList` whose rows render one at a time, `<Satellite>` inside `<Text>`, `usePod` for an input |

## Run it

```bash
npm install
npm run ios        # or: npm run android
```

## Let your agent see it

```bash
npm run mcp        # npx rocket-state mcp --host 0.0.0.0
```

- The iOS simulator reaches the server at `127.0.0.1`, the default.
- The Android emulator reaches your computer at `10.0.2.2`: start the app with
  `EXPO_PUBLIC_MCP_HOST=10.0.2.2`.
- A phone needs your computer's address on the network: `EXPO_PUBLIC_MCP_HOST=192.168.x.x`.
  `--host 0.0.0.0` lets it in; use that only on a network you trust.

This recipe is type-checked against React Native 0.88 and Expo 58. It has not been run on a
device as part of the repository's checks.
