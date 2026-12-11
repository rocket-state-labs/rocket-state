import { readActiveSession } from '../devtools/mcpSender';

/** The most characters of an error's message that are sent: a message may hold a whole response. */
const MOST_MESSAGE_CHARACTERS = 500;

/**
 * What an error says of itself: its name (`TypeError`), where it has one, and its
 * message. Never its stack, and never the error object itself: an HTTP client's error
 * holds the request it made, headers and all. Read without ever throwing, whatever was
 * thrown (a string, `undefined`, an object whose `name` is a getter that throws).
 */
export function readError(error: unknown): { name: string | undefined; message: string } {
  try {
    const { name, message } = (error ?? {}) as { name?: unknown; message?: unknown };
    if (typeof message === 'string') {
      return {
        name: typeof name === 'string' ? name : undefined,
        message: message.slice(0, MOST_MESSAGE_CHARACTERS),
      };
    }
    return { name: undefined, message: String(error).slice(0, MOST_MESSAGE_CHARACTERS) };
  } catch {
    return { name: undefined, message: 'An error that could not be read' };
  }
}

/** An error as the server shows it: `"TypeError: x is undefined"`, or the message alone. */
export function describeError(error: unknown): string {
  const { name, message } = readError(error);
  return [name, message].filter(Boolean).join(': ');
}

/**
 * Tells the session that is on, if one is, of an error that belongs to no label: the
 * server lists it as `error/<kind>` (`error/uncaught`, `error/mobx reaction`), with
 * `action` beside it. It changes no state, and it never throws.
 */
export function reportErrorEvent(kind: string, error: unknown, action: unknown): void {
  readActiveSession()?.(
    { source: 'error', identify: kind, action, error: describeError(error) },
    false,
  );
}
