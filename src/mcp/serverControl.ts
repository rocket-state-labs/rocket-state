/**
 * What the tools can ask of the server that serves them: whether it is listening
 * for an app, and to start or stop doing so. The server itself (`command.ts`)
 * provides it; the tools only describe what happened.
 *
 * "Running" means listening on the port an app reports to. The process a client
 * started keeps answering on its standard input and output either way, which is
 * how a stopped server can be asked to start again.
 */
export interface ServerControl {
  /** The address the server is listening on, or `undefined` while it is stopped. */
  readonly url: string | undefined;
  /**
   * Listens, on `port` when one is given, otherwise on the port it had. Does nothing
   * when it already listens there. Rejects with a message that says what to do.
   */
  start(port?: number): Promise<void>;
  /** Stops listening and gives up the port. What was already received is kept. */
  stop(): Promise<void>;
}

/** What `status` and `stop_server` say about a server that is not listening. */
export const STOPPED_HINT =
  'This server is stopped: it is not listening, so no app can report to it. Call start_server ' +
  'to listen again. What was received before it stopped is still held.';

/** What `start_server` and `stop_server` say when the server they are called on cannot be controlled. */
export const NO_CONTROL_MESSAGE = 'This server cannot be started or stopped through its tools';
