import { PassThrough } from 'node:stream';
import { expect } from 'vitest';
import { startMcpServer, type RunningMcpServer } from '../../src/mcp/command';

/**
 * A real MCP server on a port of its own, and a client that calls its tools over the
 * protocol: what a coding agent does. An adapter's test starts one, points the session
 * at `port`, and asks the server what it saw. Stop it in `afterEach`.
 */
export interface McpServerUnderTest {
  port: number;
  callTool(name: string, toolArguments?: Record<string, unknown>): Promise<Record<string, unknown>>;
  stop(): Promise<void>;
}

export async function startMcpServerUnderTest(): Promise<McpServerUnderTest> {
  const server: RunningMcpServer = await startMcpServer(
    { port: 0, host: '127.0.0.1', usesStdio: false },
    '9.9.9',
    { input: new PassThrough(), output: new PassThrough(), log: () => {} },
  );
  let nextRequestId = 0;
  return {
    port: server.port,
    async callTool(name, toolArguments = {}) {
      nextRequestId += 1;
      const response = await fetch(`http://127.0.0.1:${server.port}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: nextRequestId,
          method: 'tools/call',
          params: { name, arguments: toolArguments },
        }),
      });
      const { result } = (await response.json()) as {
        result: { structuredContent: Record<string, unknown>; isError: boolean };
      };
      expect(result.isError).toBe(false);
      return result.structuredContent;
    },
    stop: () => server.stop(),
  };
}
