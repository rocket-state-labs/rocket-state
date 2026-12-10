// #region snippet
/**
 * Next.js runs `register` once when the server process starts. In development the
 * server's own pods then report to `npx rocket-state mcp --port 7718`, where a coding
 * agent reads what each request changed. (The browser reports to the default port,
 * 7717, from `app/components/DevTools.tsx`: one MCP server shows one app.)
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NODE_ENV !== 'production') {
    const { rocketStateReduxDevTools } = await import('rocket-state/devtools');
    rocketStateReduxDevTools.enable({ name: 'Next.js server', mcp: { port: 7718 } });
  }
}
// #endregion snippet
