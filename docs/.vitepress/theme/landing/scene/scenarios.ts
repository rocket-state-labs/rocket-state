/**
 * The two sessions the hero replays: an agent finding a bug, and an agent adding
 * a feature and checking it. Each is a list of cues on one clock; a cue changes
 * what is on the stage (the agent's console, the app in the browser, the DevTools
 * list). Nothing here draws anything.
 *
 * The tool names and the fields of every event are the ones `npx rocket-state mcp`
 * returns (`src/mcp/toolDefinitions.ts`, `summarizeEvent` in `src/mcp/eventViews.ts`),
 * and the action types are the ones the DevTools bridge sends. Keep them true.
 */

export type AssistantId = 'claude' | 'chatgpt';

/** Something in the app the pointer can go to. */
export type PointerTarget = 'rest' | 'aside' | 'add' | 'coupon' | 'apply';

/** Which of the two arrows between the windows carries something right now. */
export type LinkName = 'drive' | 'state';

/** A sentence of the agent's: plain words, with the names it quotes set apart as code. */
export type RichText = Array<string | { code: string }>;

export interface EventRow {
  id: number;
  type: string;
  fields: Array<{ key: string; value: string }>;
}

export interface UserItem {
  kind: 'user';
  id: string;
  text: string;
}

export interface ToolItem {
  kind: 'tool';
  id: string;
  server: 'browser' | 'rocket-state' | 'editor';
  call: string;
  detail: string;
  isDone: boolean;
}

export interface ResultItem {
  kind: 'result';
  id: string;
  rows: EventRow[];
}

export interface SayItem {
  kind: 'say';
  id: string;
  parts: RichText;
}

export type TranscriptItem = UserItem | ToolItem | ResultItem | SayItem;

/** One line of the Redux DevTools list. */
export interface DevtoolsAction {
  id: number;
  type: string;
  /** What DevTools shows after the type: where a write came from, or what woke a reaction. */
  note: string;
  /** Reported before the session began: drawn quieter. */
  isEarlier?: boolean;
}

/** Everything the little shop on screen shows. */
export interface AppState {
  hasCartLine: boolean;
  badgeCount: number;
  badgeStatus: 'normal' | 'stale' | 'fixed';
  hasCouponField: boolean;
  couponText: string;
  isCouponFocused: boolean;
  isCouponApplied: boolean;
  pressedTarget: '' | 'add' | 'apply';
  /** Goes up by one each time the dev server swaps new code in. */
  reloadCount: number;
}

/** What a cue can do. The scene implements it; a cue never touches the page itself. */
export interface Stage {
  setPrompt(text: string): void;
  sendPrompt(text: string): void;
  startTool(id: string, server: ToolItem['server'], call: string, detail: string): void;
  finishTool(id: string): void;
  showResult(id: string, rows: EventRow[]): void;
  say(id: string, parts: RichText): void;
  finishTurn(): void;
  movePointer(target: PointerTarget): void;
  click(): void;
  patchApp(patch: Partial<AppState>): void;
  reloadApp(): void;
  report(action: DevtoolsAction): void;
  pulse(link: LinkName): void;
}

export interface Cue {
  at: number;
  run(stage: Stage): void;
}

export interface Scenario {
  id: 'triage' | 'feature';
  assistant: AssistantId;
  assistantName: string;
  taskName: string;
  initialApp: AppState;
  initialActions: DevtoolsAction[];
  cues: Cue[];
  /** Where the pointer is when the session is over. */
  finalPointerTarget: PointerTarget;
  /** Milliseconds from the first cue to the hand-over to the next scenario. */
  duration: number;
}

const MILLISECONDS_PER_PROMPT_LETTER = 24;
const MILLISECONDS_PER_FIELD_LETTER = 72;

/** Collects the cues of one scenario in the order they are written, then sorts them by time. */
function createScript() {
  const cues: Cue[] = [];

  function at(time: number, run: Cue['run']): void {
    cues.push({ at: time, run });
  }

  /** One cue per letter. Returns the time of the last one. */
  function typeLetters(
    startTime: number,
    text: string,
    millisecondsPerLetter: number,
    write: (stage: Stage, textSoFar: string) => void,
  ): number {
    for (let length = 1; length <= text.length; length += 1) {
      const textSoFar = text.slice(0, length);
      at(startTime + length * millisecondsPerLetter, (stage) => write(stage, textSoFar));
    }
    return startTime + text.length * millisecondsPerLetter;
  }

  function finish(): Cue[] {
    return cues.slice().sort((first, second) => first.at - second.at);
  }

  return { at, typeLetters, finish };
}

const EMPTY_APP: AppState = {
  hasCartLine: false,
  badgeCount: 0,
  badgeStatus: 'normal',
  hasCouponField: false,
  couponText: '',
  isCouponFocused: false,
  isCouponApplied: false,
  pressedTarget: '',
  reloadCount: 0,
};

/** Claude is told the cart badge is wrong, and finds out whether the state or the screen is. */
function createTriageScenario(): Scenario {
  const script = createScript();
  const prompt = 'The cart badge stays at 0 after Add to cart. Why?';

  const promptTyped = script.typeLetters(400, prompt, MILLISECONDS_PER_PROMPT_LETTER, (stage, text) =>
    stage.setPrompt(text),
  );
  script.at(promptTyped + 320, (stage) => stage.sendPrompt(prompt));

  // The agent does what the user did
  script.at(2500, (stage) => {
    stage.startTool('click-add', 'browser', 'click', '"Add to cart"');
    stage.movePointer('add');
    stage.pulse('drive');
  });
  script.at(3350, (stage) => {
    stage.click();
    stage.patchApp({ pressedTarget: 'add' });
  });
  script.at(3470, (stage) => {
    stage.patchApp({ hasCartLine: true });
    stage.report({ id: 4, type: 'pod/Cart', note: '[origin] AddButton' });
  });
  script.at(3560, (stage) => {
    stage.patchApp({ pressedTarget: '' });
    stage.finishTool('click-add');
  });
  script.at(3700, (stage) => stage.report({ id: 5, type: 'satellite/SaveCart', note: 'Cart.items' }));
  script.at(4150, (stage) => stage.movePointer('rest'));

  // ... and then reads what the click did to the state
  script.at(4050, (stage) => {
    stage.startTool('events', 'rocket-state', 'list_events', 'since: "1-3"');
    stage.pulse('state');
  });
  script.at(4850, (stage) => {
    stage.finishTool('events');
    stage.showResult('events-result', [
      {
        id: 4,
        type: 'pod/Cart',
        fields: [
          { key: 'origin', value: 'AddButton' },
          { key: 'changed', value: 'Cart.items[0]' },
        ],
      },
      { id: 5, type: 'satellite/SaveCart', fields: [{ key: 'triggeredBy', value: 'Cart.items' }] },
    ]);
  });
  script.at(5700, (stage) => {
    stage.say('diagnosis', [
      'The click reached the state: ',
      { code: 'Cart.items' },
      ' has one item. No ',
      { code: 'usePodValue/CartBadge' },
      ' followed, so the badge never read it.',
    ]);
  });
  script.at(6000, (stage) => stage.patchApp({ badgeStatus: 'stale' }));

  // The fault is in the component, so that is what it changes
  script.at(7700, (stage) => stage.startTool('edit-badge', 'editor', 'edit', 'CartBadge.tsx  +1 −1'));
  script.at(8450, (stage) => {
    stage.finishTool('edit-badge');
    stage.reloadApp();
  });
  script.at(8800, (stage) => {
    stage.patchApp({ badgeCount: 1, badgeStatus: 'fixed' });
    stage.report({ id: 6, type: 'usePodValue/CartBadge', note: 'value: 1' });
  });
  script.at(9250, (stage) => {
    stage.say('fix', [
      'Fixed. It read the count with ',
      { code: '.peek()' },
      ', which never subscribes. It reads with ',
      { code: 'usePodValue' },
      ' now.',
    ]);
  });
  script.at(9500, (stage) => stage.finishTurn());

  return {
    id: 'triage',
    assistant: 'claude',
    assistantName: 'Claude',
    taskName: 'Bug triage',
    initialApp: { ...EMPTY_APP },
    initialActions: [
      { id: 1, type: 'pod/Catalog', note: '[origin] Boot', isEarlier: true },
      { id: 2, type: 'asyncPod/Products', note: 'status: loading', isEarlier: true },
      { id: 3, type: 'asyncPod/Products', note: 'status: success', isEarlier: true },
    ],
    cues: script.finish(),
    finalPointerTarget: 'rest',
    duration: 12800,
  };
}

/** ChatGPT is asked for a coupon field, writes it, uses it, and checks what it did to the state. */
function createFeatureScenario(): Scenario {
  const script = createScript();
  const prompt = 'Add a coupon field. ORBIT10 takes 10% off.';
  const coupon = 'ORBIT10';

  const promptTyped = script.typeLetters(400, prompt, MILLISECONDS_PER_PROMPT_LETTER, (stage, text) =>
    stage.setPrompt(text),
  );
  script.at(promptTyped + 320, (stage) => stage.sendPrompt(prompt));

  script.at(2300, (stage) => stage.startTool('edit-cart', 'editor', 'edit', 'Cart.tsx  +18 −2'));
  script.at(3100, (stage) => {
    stage.finishTool('edit-cart');
    stage.reloadApp();
  });
  script.at(3300, (stage) => stage.patchApp({ hasCouponField: true }));

  // It tries what it built, in the running app
  script.at(3750, (stage) => {
    stage.startTool('type-coupon', 'browser', 'type', `"${coupon}"`);
    stage.movePointer('coupon');
    stage.pulse('drive');
  });
  script.at(4500, (stage) => {
    stage.click();
    stage.patchApp({ isCouponFocused: true });
  });
  const couponTyped = script.typeLetters(4560, coupon, MILLISECONDS_PER_FIELD_LETTER, (stage, text) =>
    stage.patchApp({ couponText: text }),
  );
  script.at(couponTyped + 120, (stage) => stage.finishTool('type-coupon'));

  script.at(5350, (stage) => {
    stage.startTool('click-apply', 'browser', 'click', '"Apply"');
    stage.movePointer('apply');
    stage.pulse('drive');
  });
  script.at(6050, (stage) => {
    stage.click();
    stage.patchApp({ pressedTarget: 'apply', isCouponFocused: false });
  });
  script.at(6170, (stage) => {
    stage.patchApp({ isCouponApplied: true });
    stage.report({ id: 7, type: 'pod/Cart', note: '[origin] CouponForm' });
  });
  script.at(6260, (stage) => {
    stage.patchApp({ pressedTarget: '' });
    stage.finishTool('click-apply');
  });
  script.at(6400, (stage) => stage.report({ id: 8, type: 'computedPod/Total', note: 'Cart.coupon' }));
  // Out of the way of the new total, which is what there is to look at now
  script.at(6800, (stage) => stage.movePointer('aside'));

  script.at(6750, (stage) => {
    stage.startTool('events', 'rocket-state', 'list_events', 'since: "1-6"');
    stage.pulse('state');
  });
  script.at(7550, (stage) => {
    stage.finishTool('events');
    stage.showResult('events-result', [
      {
        id: 7,
        type: 'pod/Cart',
        fields: [
          { key: 'origin', value: 'CouponForm' },
          { key: 'changed', value: 'Cart.coupon' },
        ],
      },
      { id: 8, type: 'computedPod/Total', fields: [{ key: 'triggeredBy', value: 'Cart.coupon' }] },
    ]);
  });
  script.at(8350, (stage) => {
    stage.say('verdict', [
      'Built and checked in the running app. ',
      { code: 'CouponForm' },
      ' wrote ',
      { code: 'Cart.coupon' },
      ', and ',
      { code: 'Total' },
      ' recomputed once: 40 to 36.',
    ]);
  });
  script.at(8600, (stage) => stage.finishTurn());

  return {
    id: 'feature',
    assistant: 'chatgpt',
    assistantName: 'ChatGPT',
    taskName: 'New feature',
    initialApp: { ...EMPTY_APP, hasCartLine: true, badgeCount: 1 },
    initialActions: [
      { id: 4, type: 'pod/Cart', note: '[origin] AddButton', isEarlier: true },
      { id: 5, type: 'satellite/SaveCart', note: 'Cart.items', isEarlier: true },
      { id: 6, type: 'usePodValue/CartBadge', note: 'value: 1', isEarlier: true },
    ],
    cues: script.finish(),
    finalPointerTarget: 'aside',
    duration: 11900,
  };
}

export const SCENARIOS: Scenario[] = [createTriageScenario(), createFeatureScenario()];
