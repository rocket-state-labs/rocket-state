/**
 * The Model Context Protocol over standard input and output, which is how a client
 * that starts the server itself (`npx rocket-state mcp` in its configuration) talks
 * to it: one JSON message per line each way. Nothing else may be written to the
 * output; whatever the server has to say for itself goes to standard error.
 */
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { createErrorReply, PARSE_ERROR, type RpcHandler } from './protocol';

/** What the requests that arrive on standard input are told apart by: they all have one client. */
export const STDIO_CLIENT = 'stdio';

export interface StdioSession {
  /** Resolves when the input has ended, with whether a client ever spoke on it. */
  ended: Promise<{ hadMessages: boolean }>;
}

export function serveStdio(input: Readable, output: Writable, handleRpc: RpcHandler): StdioSession {
  const lines = createInterface({ input, crlfDelay: Infinity });
  let hadMessages = false;

  const writeMessage = (message: Record<string, unknown>): void => {
    // (`JSON.stringify` writes no line break of its own, so a message is always one line)
    output.write(`${JSON.stringify(message)}\n`);
  };

  lines.on('line', (line) => {
    if (line.trim() === '') {
      return;
    }
    hadMessages = true;
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      writeMessage(createErrorReply(null, PARSE_ERROR, 'Parse error'));
      return;
    }
    // (Everything on these streams comes from the one client that started the server)
    void handleRpc(message, undefined, STDIO_CLIENT).then(({ reply }) => {
      if (reply !== undefined) {
        writeMessage(reply);
      }
    });
  });

  const ended = new Promise<{ hadMessages: boolean }>((resolveEnded) => {
    lines.on('close', () => resolveEnded({ hadMessages }));
  });
  return { ended };
}
