/**
 * The two sessions the hero replays, written once for every library: an agent finding a bug,
 * and an agent adding a feature and checking it. Each is a list of cues on one clock; a cue
 * changes what is on the stage (the agent's console, the app in the browser, the developer
 * panel). Nothing here draws anything.
 *
 * What differs between libraries comes from the library's entry in `libraryScenes.ts`: every
 * row of a tool's result and every line of the panel is read from the capture of a real run
 * (`fixtureRows.ts`), so the two stories cannot drift apart between libraries, nor from what
 * `npx rocket-state mcp` returns. The loop is the server's own (`src/mcp/toolDefinitions.ts`):
 * read with `get_state` and keep its cursor, act in the app, `wait_for_event` with the cursor,
 * and `get_event` for a closer look at one event.
 */
import {
  callDetail,
  eventRow,
  eventsOf,
  panelLines,
  stateRow,
  type FixtureEvent,
  type PanelLine,
  type ResultRow,
  type StepName,
} from './fixtureRows';
import { libraryScene, type CodeEdit, type LibraryScene, type RichText } from './libraryScenes';

export type { CodeEdit, ResultRow, RichText };

export type AssistantId = 'claude' | 'chatgpt';

/** Something in the app the pointer can go to. */
export type PointerTarget = 'rest' | 'aside' | 'add' | 'coupon' | 'apply';

/** Which of the two arrows between the windows carries something right now. */
export type LinkName = 'drive' | 'state';

/**
 * A row as the site's other scenes write it (the home page's mission control, the adapters'
 * scene, a library's own replay): an event by its number.
 */
export interface EventRow {
  id: number;
  type: string;
  fields: Array<{ key: string; value: string }>;
}

/** The console's row for it: the event's number as its tag, and no mark of the engine's. */
export function toResultRow(row: EventRow): ResultRow {
  return { tag: `#${row.id}`, type: row.type, fields: row.fields, isEngine: false };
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
  rows: ResultRow[];
}

/** The lines an edit took out and put in, under the edit's line. */
export interface DiffItem {
  kind: 'diff';
  id: string;
  edit: CodeEdit;
}

export interface SayItem {
  kind: 'say';
  id: string;
  parts: RichText;
  /** It rests on what only the engine reports. */
  isFromEngine: boolean;
}

export type TranscriptItem = UserItem | ToolItem | ResultItem | DiffItem | SayItem;

/** One line of the developer panel. */
export interface DevtoolsAction extends PanelLine {
  id: string;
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
  showResult(id: string, rows: ResultRow[]): void;
  showDiff(id: string, edit: CodeEdit): void;
  say(id: string, parts: RichText, isFromEngine: boolean): void;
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
  libraryId: string;
  assistant: AssistantId;
  assistantName: string;
  taskName: string;
  /** The developer panel's name: the extension the library sends to, or the reports themselves. */
  panelTitle: string;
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
/** Lines that arrive in the panel together arrive this far apart, so each is seen to land. */
const MILLISECONDS_BETWEEN_PANEL_LINES = 110;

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

  /** The panel's lines for what one step reported, one after another from `startTime`. */
  function reportStep(startTime: number, lines: ReadonlyArray<DevtoolsAction>): void {
    lines.forEach((line, index) => {
      at(startTime + index * MILLISECONDS_BETWEEN_PANEL_LINES, (stage) => stage.report(line));
    });
  }

  function finish(): Cue[] {
    return cues.slice().sort((first, second) => first.at - second.at);
  }

  return { at, typeLetters, reportStep, finish };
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

/** The panel's lines for some steps of the capture, each with an id of its own. */
function panelFor(scene: LibraryScene, steps: StepName[], isEarlier: boolean): DevtoolsAction[] {
  return steps.flatMap((step) =>
    panelLines(scene.fixture.steps[step], scene.usesReduxDevTools).map((line, index) => ({
      ...line,
      id: `${step}-${index}`,
      isEarlier,
    })),
  );
}

function panelTitleOf(scene: LibraryScene): string {
  return scene.usesReduxDevTools ? 'Redux DevTools' : 'Reported to MCP';
}

/** The rows of a call's events that the library's entry shows. */
function rowsOf(scene: LibraryScene, events: FixtureEvent[]): ResultRow[] {
  const isShown = scene.shows?.event ?? (() => true);
  return events.filter(isShown).map((event) => eventRow(event, { keepPath: scene.shows?.path }));
}

/** The line of an edit: the file, and how many lines went in and out where any went out. */
function editDetail(edit: CodeEdit): string {
  if (edit.removed.length === 0) {
    return edit.file;
  }
  return `${edit.file}  +${edit.added.length} −${edit.removed.length}`;
}

/** Claude is told the cart badge is wrong, and finds out whether the state or the screen is. */
function createTriageScenario(scene: LibraryScene): Scenario {
  const script = createScript();
  const prompt = 'The cart badge stays at 0 after Add to cart. Why?';
  const { read, wait } = scene.fixture.triage;

  const promptTyped = script.typeLetters(
    400,
    prompt,
    MILLISECONDS_PER_PROMPT_LETTER,
    (stage, text) => stage.setPrompt(text),
  );
  script.at(promptTyped + 320, (stage) => stage.sendPrompt(prompt));

  // It reads the cart first, and keeps the cursor that marks now
  script.at(2500, (stage) => {
    stage.startTool('read', 'rocket-state', read.tool, callDetail(read));
    stage.pulse('state');
  });
  script.at(3200, (stage) => {
    stage.finishTool('read');
    stage.showResult('read-result', [stateRow(read)]);
  });

  // It does what the user did
  script.at(3900, (stage) => {
    stage.startTool('click-add', 'browser', 'click', '"Add to cart"');
    stage.movePointer('add');
    stage.pulse('drive');
  });
  script.at(4750, (stage) => {
    stage.click();
    stage.patchApp({ pressedTarget: 'add' });
  });
  script.at(4870, (stage) => stage.patchApp({ hasCartLine: true }));
  script.reportStep(4870, panelFor(scene, ['click'], false));
  script.at(4960, (stage) => {
    stage.patchApp({ pressedTarget: '' });
    stage.finishTool('click-add');
  });
  script.at(5550, (stage) => stage.movePointer('rest'));

  // ... and waits for what the click did to the state, from the cursor on
  script.at(5450, (stage) => {
    stage.startTool('wait', 'rocket-state', wait.tool, callDetail(wait));
    stage.pulse('state');
  });
  script.at(6250, (stage) => {
    stage.finishTool('wait');
    stage.showResult('wait-result', rowsOf(scene, eventsOf(wait)));
  });
  script.at(7150, (stage) =>
    stage.say('diagnosis', scene.triage.diagnosis, scene.triage.isDiagnosisFromEngine === true),
  );
  script.at(7450, (stage) => stage.patchApp({ badgeStatus: 'stale' }));

  // The fault is in the component, so that is what it changes
  script.at(9100, (stage) =>
    stage.startTool('edit-badge', 'editor', 'edit', editDetail(scene.triage.badgeEdit)),
  );
  script.at(9600, (stage) => stage.showDiff('badge-diff', scene.triage.badgeEdit));
  script.at(10150, (stage) => {
    stage.finishTool('edit-badge');
    stage.reloadApp();
  });
  script.at(10500, (stage) => stage.patchApp({ badgeCount: 1, badgeStatus: 'fixed' }));
  script.reportStep(10500, panelFor(scene, ['fix'], false));
  script.at(10950, (stage) => stage.say('fix', scene.triage.fix, false));
  script.at(11200, (stage) => stage.finishTurn());

  return {
    id: 'triage',
    libraryId: scene.id,
    assistant: 'claude',
    assistantName: 'Claude',
    taskName: 'Bug triage',
    panelTitle: panelTitleOf(scene),
    initialApp: { ...EMPTY_APP },
    initialActions: panelFor(scene, ['boot'], true),
    cues: script.finish(),
    finalPointerTarget: 'rest',
    duration: 14600,
  };
}

/** ChatGPT is asked for a coupon field, writes it, uses it, and checks what it did to the state. */
function createFeatureScenario(scene: LibraryScene): Scenario {
  const script = createScript();
  const prompt = 'Add a coupon field. ORBIT10 takes 10% off.';
  const coupon = 'ORBIT10';
  const { read, wait, event } = scene.fixture.feature;

  const promptTyped = script.typeLetters(
    400,
    prompt,
    MILLISECONDS_PER_PROMPT_LETTER,
    (stage, text) => stage.setPrompt(text),
  );
  script.at(promptTyped + 320, (stage) => stage.sendPrompt(prompt));

  script.at(2300, (stage) =>
    stage.startTool('edit-store', 'editor', 'edit', editDetail(scene.feature.storeEdit)),
  );
  script.at(2800, (stage) => stage.showDiff('store-diff', scene.feature.storeEdit));
  script.at(3350, (stage) => {
    stage.finishTool('edit-store');
    stage.reloadApp();
  });
  script.at(3550, (stage) => stage.patchApp({ hasCouponField: true }));
  script.reportStep(3550, panelFor(scene, ['form'], false));

  // Before it acts, the coupon as it is and the cursor that marks now
  script.at(4000, (stage) => {
    stage.startTool('read', 'rocket-state', read.tool, callDetail(read));
    stage.pulse('state');
  });
  script.at(4650, (stage) => {
    stage.finishTool('read');
    stage.showResult('read-result', [stateRow(read)]);
  });

  // It tries what it built, in the running app
  script.at(5250, (stage) => {
    stage.startTool('type-coupon', 'browser', 'type', `"${coupon}"`);
    stage.movePointer('coupon');
    stage.pulse('drive');
  });
  script.at(6000, (stage) => {
    stage.click();
    stage.patchApp({ isCouponFocused: true });
  });
  const couponTyped = script.typeLetters(
    6060,
    coupon,
    MILLISECONDS_PER_FIELD_LETTER,
    (stage, text) => stage.patchApp({ couponText: text }),
  );
  script.at(couponTyped + 120, (stage) => stage.finishTool('type-coupon'));

  script.at(6850, (stage) => {
    stage.startTool('click-apply', 'browser', 'click', '"Apply"');
    stage.movePointer('apply');
    stage.pulse('drive');
  });
  script.at(7550, (stage) => {
    stage.click();
    stage.patchApp({ pressedTarget: 'apply', isCouponFocused: false });
  });
  script.at(7670, (stage) => stage.patchApp({ isCouponApplied: true }));
  script.reportStep(7670, panelFor(scene, ['apply'], false));
  script.at(7760, (stage) => {
    stage.patchApp({ pressedTarget: '' });
    stage.finishTool('click-apply');
  });
  // Out of the way of the new total, which is what there is to look at now
  script.at(8300, (stage) => stage.movePointer('aside'));

  script.at(8200, (stage) => {
    stage.startTool('wait', 'rocket-state', wait.tool, callDetail(wait));
    stage.pulse('state');
  });
  script.at(9000, (stage) => {
    stage.finishTool('wait');
    stage.showResult('wait-result', rowsOf(scene, eventsOf(wait)));
  });

  // A closer look at the event that moved the total: each change, before and after
  script.at(9750, (stage) => {
    stage.startTool('event', 'rocket-state', event.tool, callDetail(event));
    stage.pulse('state');
  });
  script.at(10450, (stage) => {
    stage.finishTool('event');
    stage.showResult('event-result', rowsOf(scene, eventsOf(event)));
  });
  script.at(11250, (stage) =>
    stage.say('verdict', scene.feature.verdict, scene.feature.isVerdictFromEngine === true),
  );
  script.at(11500, (stage) => stage.finishTurn());

  return {
    id: 'feature',
    libraryId: scene.id,
    assistant: 'chatgpt',
    assistantName: 'ChatGPT',
    taskName: 'New feature',
    panelTitle: panelTitleOf(scene),
    initialApp: { ...EMPTY_APP, hasCartLine: true, badgeCount: 1 },
    initialActions: panelFor(scene, ['boot', 'click', 'fix'], true),
    cues: script.finish(),
    finalPointerTarget: 'aside',
    duration: 14700,
  };
}

/** The bug, then the feature, as they are true of one library. */
export function createScenarios(scene: LibraryScene): Scenario[] {
  return [createTriageScenario(scene), createFeatureScenario(scene)];
}

/** Rocket State's two sessions: what the README's picture of the hero replays. */
export const SCENARIOS: Scenario[] = createScenarios(libraryScene('rocket'));
