/**
 * The script of the home page's "one session" scene, on one clock: the app turns the session
 * on and every store says what it holds, the app loads the rewards into its pod, the agent
 * asks what it is looking at, clicks "Add to cart", and waits for what that click changed.
 * Every event, field and value comes from `missionStores.ts`, which a test checks against a
 * real server; the agent's words say only what those events say.
 */
import type { ReplayCue } from './useReplay';
import type { EventRow, RichText, ToolItem } from '../scene/scenarios';
import { CLICK_EVENTS, MISSION_STORES, REWARDS_LOADED } from './missionStores';
import type { ShownEvent } from '../stores/storeEvents';

/** What a cue can do. A cue never touches the page itself. */
export interface MissionStage {
  connectSession(): void;
  /** A store reports: a light runs down its wire. With a change, its card shows the new value. */
  report(storeId: string, change?: { value: string; action?: string }): void;
  holdEvent(id: number, type: string): void;
  setPrompt(text: string): void;
  sendPrompt(text: string): void;
  startTool(id: string, server: ToolItem['server'], call: string, detail: string): void;
  finishTool(id: string): void;
  showResult(id: string, rows: EventRow[]): void;
  say(id: string, parts: RichText): void;
  finishTurn(): void;
}

/** Milliseconds a light takes down a wire; an event is held when it arrives. */
export const WIRE_MILLISECONDS = 560;
const MILLISECONDS_PER_PROMPT_LETTER = 24;
/** Milliseconds from the first cue to the hand-over to the next replay. */
export const MISSION_DURATION = 14500;

/** A value as the server's JSON writes it, with the keys of an object left bare. */
function formatValue(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(formatValue).join(', ')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const fields = Object.entries(value).map(([key, field]) => `${key}: ${formatValue(field)}`);
    return `{ ${fields.join(', ')} }`;
  }
  return JSON.stringify(value);
}

/** An event as the agent's window lists it: its fields, its changes in one line. */
function rowOf(id: number, event: ShownEvent): EventRow {
  const fields: EventRow['fields'] = [];
  if (event.origin !== undefined) {
    fields.push({ key: 'origin', value: event.origin });
  }
  if (event.action !== undefined) {
    fields.push({ key: 'action', value: formatValue(event.action) });
  }
  const changes = event.changes.map((change) => {
    const before = 'before' in change ? `${formatValue(change.before)} → ` : '→ ';
    return `${change.path} ${before}${formatValue(change.after)}`;
  });
  fields.push({ key: 'changes', value: changes.join(', ') });
  return { id, type: event.type, fields };
}

/** The value a click event leaves at a card's path, as the card shows it. */
function valueAfter(event: ShownEvent, path: string): string {
  const change = event.changes.find((candidate) => candidate.path === path);
  return formatValue(change?.after);
}

function actionTypeOf(event: ShownEvent): string | undefined {
  const action = event.action as { type?: string } | undefined;
  return action?.type;
}

export function createMissionCues(): Array<ReplayCue<MissionStage>> {
  const cues: Array<ReplayCue<MissionStage>> = [];
  const at = (time: number, run: (stage: MissionStage) => void): void => {
    cues.push({ at: time, run });
  };

  // The app turns the session on: every store of a library says what it holds
  at(400, (stage) => stage.connectSession());
  let eventId = 0;
  MISSION_STORES.filter((store) => store.reportsAtStart).forEach((store, index) => {
    const sentAt = 650 + index * 120;
    at(sentAt, (stage) => stage.report(store.id));
    // (A TanStack Query client also reports its list of mutations, under a label of its own)
    const types =
      store.id === 'tanstack-query' ? ['tanstackQuery/Queries mutations', store.type] : [store.type];
    types.forEach((type) => {
      eventId += 1;
      const id = eventId;
      at(sentAt + WIRE_MILLISECONDS, (stage) => stage.holdEvent(id, type));
    });
  });

  // The rewards load into the pod: its first write, and its first report
  const loadedAt = 2200;
  eventId += 1;
  const loadId = eventId;
  const loadedPoints = (REWARDS_LOADED.changes[0].after as { points: number }).points;
  at(loadedAt, (stage) =>
    stage.report('rocket', { value: String(loadedPoints), action: REWARDS_LOADED.origin }),
  );
  at(loadedAt + WIRE_MILLISECONDS, (stage) => stage.holdEvent(loadId, REWARDS_LOADED.type));
  const cursor = `1-${loadId}`;

  const prompt = 'Add a fuel cell. What did that change?';
  for (let length = 1; length <= prompt.length; length += 1) {
    const textSoFar = prompt.slice(0, length);
    at(2700 + length * MILLISECONDS_PER_PROMPT_LETTER, (stage) => stage.setPrompt(textSoFar));
  }
  const promptSentAt = 2700 + prompt.length * MILLISECONDS_PER_PROMPT_LETTER + 300;
  at(promptSentAt, (stage) => stage.sendPrompt(prompt));

  // The agent asks what it is looking at, and keeps the cursor that marks now
  at(4300, (stage) => stage.startTool('status', 'rocket-state', 'status', ''));
  at(5000, (stage) => {
    stage.finishTool('status');
    stage.say('labels', [
      'Every store reports to this session: ',
      { code: 'Shop' },
      ', ',
      { code: 'Ui' },
      ', ',
      { code: 'Checkout' },
      ', ',
      { code: 'Rewards' },
      ' and the rest, ten libraries and a pod.',
    ]);
  });

  // It does what the user would do: two stores of two libraries and a pod report
  at(6000, (stage) => stage.startTool('click', 'browser', 'click', '"Add to cart"'));
  const cardOfType: Record<string, { id: string; path: string }> = {};
  for (const store of MISSION_STORES) {
    cardOfType[store.type] = { id: store.id, path: store.path };
  }
  CLICK_EVENTS.forEach((event, index) => {
    const card = cardOfType[event.type];
    const sentAt = 6600 + index * 150;
    eventId += 1;
    const id = eventId;
    at(sentAt, (stage) =>
      stage.report(card.id, {
        value: valueAfter(event, card.path),
        action: actionTypeOf(event) ?? event.origin,
      }),
    );
    at(sentAt + WIRE_MILLISECONDS, (stage) => stage.holdEvent(id, event.type));
  });
  at(6750, (stage) => stage.finishTool('click'));

  // ... and waits for what came after its cursor, each change with its value before and after
  at(7900, (stage) =>
    stage.startTool('events', 'rocket-state', 'wait_for_event', `cursor: "${cursor}", detail: "changes"`),
  );
  at(8700, (stage) => {
    stage.finishTool('events');
    stage.showResult(
      'events-result',
      CLICK_EVENTS.map((event, index) => rowOf(loadId + 1 + index, event)),
    );
  });
  at(9700, (stage) =>
    stage.say('verdict', [
      'One click, three libraries: ',
      { code: 'cart/added' },
      ' put the fuel cell in ',
      { code: 'Shop.cart' },
      ', ',
      { code: 'drawer/opened' },
      ' opened the cart, and ',
      { code: 'AddButton' },
      ' added 40 to ',
      { code: 'Rewards.points' },
      '. No other store changed.',
    ]),
  );
  at(9950, (stage) => stage.finishTurn());

  return cues.sort((first, second) => first.at - second.at);
}
