import { vi } from 'vitest';
import type { WireBatch, WireEvent } from '../../src/mcp/wire';

/** One request the app made to the MCP server, as `captureRequests` remembers it. */
export interface SentRequest {
  url: string;
  contentType: string;
  batch: WireBatch;
}

type FakeResponse = { ok: boolean; status?: number } | Error;

/**
 * Stands in for `fetch`: remembers every request the sender makes, and answers as
 * `respond` says (ok by default). Undo it with `vi.unstubAllGlobals()` in `afterEach`.
 */
export function captureRequests(
  respond: (requestNumber: number) => FakeResponse = () => ({ ok: true }),
): SentRequest[] {
  const requests: SentRequest[] = [];
  vi.stubGlobal(
    'fetch',
    async (url: string, init: { body: string; headers: Record<string, string> }) => {
      requests.push({
        url,
        contentType: init.headers['Content-Type'],
        batch: JSON.parse(init.body) as WireBatch,
      });
      const response = respond(requests.length);
      if (response instanceof Error) {
        throw response;
      }
      return response;
    },
  );
  return requests;
}

/** Lets the requests queued so far leave, and their answers arrive. */
export const untilSent = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Every event the requests carried, in the order the app reported them. */
export function sentEvents(requests: ReadonlyArray<SentRequest>): WireEvent[] {
  return requests.flatMap((request) => request.batch.events);
}

/** `redux/Shop` for an event, as the server names it: the source and the label. */
export function eventTypes(requests: ReadonlyArray<SentRequest>): string[] {
  return sentEvents(requests).map((event) => `${event.source}/${event.identify}`);
}

/** The ids of the sessions the requests belong to, each once, in the order they began. */
export function sessionIds(requests: ReadonlyArray<SentRequest>): string[] {
  return [...new Set(requests.map((request) => request.batch.session.id))];
}
