/**
 * What a live stage's page and its worker say to each other. The worker runs one library's
 * app, its adapter and a session of its own (`runStage.ts`); the page draws the app's
 * controls and view, and what the session sent and what an agent reads of it
 * (`HubLiveStage.vue`). Both sides import these types, nothing else of each other.
 */
import type { WireEvent } from '../../../../../src/mcp/wire';

/** A button of the app on the stage: what a visitor can do to the store. */
export interface StageControl {
  id: string;
  label: string;
  /** One line under the label: what it dispatches, sets or calls. */
  note: string;
  /** `throws` marks the control whose action the store refuses, so the page can say so. */
  tone?: 'plain' | 'throws';
}

/** One line of what the app shows: `Cart`, `2 items, $160`. */
export interface StageViewRow {
  name: string;
  value: string;
}

/** One request the sender made to the session's server, as it left the worker. */
export interface StageRequest {
  /** 1 for the first request of the session (its greeting), and on. */
  number: number;
  /** The characters of its body: what travelled. */
  characters: number;
  /** It carried the whole state, as a session's first request does. */
  carriesState: boolean;
  /** Its events, exactly as the app wrote them. */
  events: WireEvent[];
  /** The number the server gives the first of them (`id`), so the page can tie the two views. */
  firstId: number;
}

/** What the worker tells the page. */
export type StageMessage =
  | { kind: 'ready'; controls: StageControl[]; view: StageViewRow[]; sessionName: string }
  | { kind: 'view'; view: StageViewRow[] }
  | { kind: 'request'; request: StageRequest }
  /** Every event the server holds, newest last, as `list_events` with `detail: "changes"` shows them. */
  | { kind: 'read'; events: Array<Record<string, unknown>> }
  /** A control's action threw into the app: the message, as the app would see it. */
  | { kind: 'threw'; controlId: string; message: string }
  /** A stage run in a frame: the height of what its app renders, so the page can give it room. */
  | { kind: 'size'; height: number };

/** What the page asks of the worker. */
export type StageCommand = { kind: 'act'; controlId: string } | { kind: 'restart' };
