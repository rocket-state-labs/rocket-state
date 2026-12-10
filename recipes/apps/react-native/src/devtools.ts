// #region snippet
// React Native has no Redux DevTools extension, and needs none: with `mcp` the app
// reports to `npx rocket-state mcp` on your computer, where a coding agent reads the
// state while it drives the simulator.
//
// Metro keeps every `import`, used or not. The `require` inside `if (__DEV__)` is what
// leaves the bridge out of a release build.
if (__DEV__) {
  const { rocketStateReduxDevTools } =
    require('rocket-state/devtools') as typeof import('rocket-state/devtools');
  rocketStateReduxDevTools.enable({
    name: 'Checklist (React Native)',
    // The iOS simulator shares your computer's network. On the Android emulator the
    // computer is 10.0.2.2, and on a phone it is the computer's address on your Wi-Fi
    // (start the server with `--host 0.0.0.0` for that).
    mcp: { host: process.env.EXPO_PUBLIC_MCP_HOST ?? '127.0.0.1' },
  });
}
// #endregion snippet

export {};
