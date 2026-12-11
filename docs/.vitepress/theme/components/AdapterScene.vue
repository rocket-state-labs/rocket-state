<script setup lang="ts">
/**
 * "Keep your state library": one app keeps its state in four libraries, every store
 * reports into one MCP session, and the agent reads them all with the tools it uses
 * for pods. A scripted replay on one clock, as the hero's is: the app turns the
 * session on and every connected store says what it holds; the agent calls `status`
 * (its cursor marks now), clicks "Add to cart", and calls `wait_for_event` with that
 * cursor and `detail: "changes"`, which returns what the click changed, store by store.
 *
 * The event types (`redux/Shop`), the tool names, the actions and the changes are the
 * ones `npx rocket-state mcp` returned for these four stores in a recorded run
 * (`src/adapters/`, `summarizeEvent` in `src/mcp/eventViews.ts`); the event ids are
 * counted from 1, and each card's path is one `get_state` takes. Keep them true.
 *
 * The wires are measured from where the cards and the panels really are, so they hold
 * from a phone to a wide screen. It moves only while it is on screen and the tab is
 * visible; a reader who asked for less motion gets the finished session as a still,
 * and a play button.
 */
import { withBase } from 'vitepress';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import AgentConsole from '../landing/scene/AgentConsole.vue';
import type { EventRow, RichText, TranscriptItem } from '../landing/scene/scenarios';
import LibraryLogo from './LibraryLogo.vue';
import { useInView } from './useInView';

// ------------------------------------------------------------------ the stage

interface StoreCard {
  id: string;
  /** The key of the library's logo (`LOGOS` of the home page's race tables). */
  logo: string;
  library: string;
  /** What the server calls its events: `<source>/<label>`. */
  type: string;
  /** The path the card shows, written as the server writes paths. */
  path: string;
  value: string;
  /** The action of the last report, where the library names one. */
  action: string;
  /** Goes up by one each time the store reports: a light runs down its wire. */
  reportCount: number;
}

const INITIAL_STORES: StoreCard[] = [
  { id: 'redux', logo: 'reduxToolkit', library: 'Redux Toolkit', type: 'redux/Shop', path: 'Shop.cart.total', value: '0', action: '', reportCount: 0 },
  { id: 'zustand', logo: 'zustand', library: 'Zustand', type: 'zustand/Ui', path: 'Ui.cartOpen', value: 'false', action: '', reportCount: 0 },
  { id: 'xstate', logo: 'xstate', library: 'XState', type: 'xstate/Checkout', path: 'Checkout.value', value: '"browsing"', action: '', reportCount: 0 },
  { id: 'query', logo: 'tanstackQuery', library: 'TanStack Query', type: 'tanstackQuery/Queries ["stock"]', path: 'Queries ["stock"].state', value: '"fresh"', action: '', reportCount: 0 },
];

const stores = reactive<StoreCard[]>(INITIAL_STORES.map((store) => ({ ...store })));

interface HeldEvent {
  id: number;
  type: string;
}

const session = reactive({ isConnected: false, events: [] as HeldEvent[] });
/** The newest events, as many as the panel has room for. */
const shownEvents = computed(() => session.events.slice(-5));

const transcript = ref<TranscriptItem[]>([]);
const promptText = ref('');
const isWorking = ref(false);
/** What travels between the session and the agent: the tool it called last. */
const toolInUse = ref('');
const agentPulse = ref(0);

/** The store holds something else than it did when the replay began. */
function hasChanged(store: StoreCard): boolean {
  const initialStore = INITIAL_STORES.find((initial) => initial.id === store.id);
  return store.action !== '' || store.value !== initialStore?.value;
}

function findStore(id: string): StoreCard {
  return stores.find((store) => store.id === id) as StoreCard;
}

function findTool(id: string) {
  return transcript.value.find((item) => item.id === id && item.kind === 'tool');
}

/** What a cue can do. A cue never touches the page itself. */
const stage = {
  connectSession() {
    session.isConnected = true;
  },
  report(storeId: string, change?: { value: string; action?: string }) {
    const store = findStore(storeId);
    if (change !== undefined) {
      store.value = change.value;
      store.action = change.action ?? '';
    }
    store.reportCount += 1;
  },
  holdEvent(id: number, type: string) {
    session.events.push({ id, type });
  },
  setPrompt(text: string) {
    promptText.value = text;
  },
  sendPrompt(text: string) {
    promptText.value = '';
    isWorking.value = true;
    transcript.value.push({ kind: 'user', id: 'prompt', text });
  },
  startTool(id: string, server: 'browser' | 'rocket-state', call: string, detail: string) {
    transcript.value.push({ kind: 'tool', id, server, call, detail, isDone: false });
    if (server === 'rocket-state') {
      toolInUse.value = call;
      agentPulse.value += 1;
    }
  },
  finishTool(id: string) {
    const tool = findTool(id);
    if (tool !== undefined && tool.kind === 'tool') {
      tool.isDone = true;
    }
  },
  showResult(id: string, rows: EventRow[]) {
    transcript.value.push({ kind: 'result', id, rows });
  },
  say(id: string, parts: RichText) {
    transcript.value.push({ kind: 'say', id, parts });
  },
  finishTurn() {
    isWorking.value = false;
  },
};

type Stage = typeof stage;

// ------------------------------------------------------------------ the script

interface Cue {
  at: number;
  run(onStage: Stage): void;
}

/** Milliseconds a light takes down a wire; an event is held when it arrives. */
const WIRE_MILLISECONDS = 640;
const MILLISECONDS_PER_PROMPT_LETTER = 24;

function createCues(): Cue[] {
  const cues: Cue[] = [];
  const at = (time: number, run: Cue['run']): void => {
    cues.push({ at: time, run });
  };

  // `rocketStateMcp.enable()`: the session starts, and every store connected says what it holds
  at(500, (onStage) => onStage.connectSession());
  INITIAL_STORES.forEach((store, index) => {
    const sentAt = 760 + index * 160;
    at(sentAt, (onStage) => onStage.report(store.id));
    at(sentAt + WIRE_MILLISECONDS, (onStage) => onStage.holdEvent(index + 1, store.type));
  });

  const prompt = 'Add a fuel cell. What did that change?';
  for (let length = 1; length <= prompt.length; length += 1) {
    const textSoFar = prompt.slice(0, length);
    at(2100 + length * MILLISECONDS_PER_PROMPT_LETTER, (onStage) => onStage.setPrompt(textSoFar));
  }
  const promptSentAt = 2100 + prompt.length * MILLISECONDS_PER_PROMPT_LETTER + 320;
  at(promptSentAt, (onStage) => onStage.sendPrompt(prompt));

  // The agent asks what it is looking at, and keeps the cursor that marks now
  at(3700, (onStage) => onStage.startTool('status', 'rocket-state', 'status', ''));
  at(4500, (onStage) => {
    onStage.finishTool('status');
    onStage.say('stores', [
      'Four labels from four libraries: ',
      { code: 'Shop' },
      ', ',
      { code: 'Ui' },
      ', ',
      { code: 'Checkout' },
      ', ',
      { code: 'Queries ["stock"]' },
      '.',
    ]);
  });

  // It does what the user would do; two stores of two libraries report
  at(5500, (onStage) => onStage.startTool('click', 'browser', 'click', '"Add to cart"'));
  at(6200, (onStage) => onStage.report('redux', { value: '40', action: 'cart/added' }));
  at(6200 + WIRE_MILLISECONDS, (onStage) => onStage.holdEvent(5, 'redux/Shop'));
  at(6320, (onStage) => onStage.finishTool('click'));
  at(6380, (onStage) => onStage.report('zustand', { value: 'true', action: 'drawer/opened' }));
  at(6380 + WIRE_MILLISECONDS, (onStage) => onStage.holdEvent(6, 'zustand/Ui'));

  // ... and waits for what came after its cursor, each change with its value before and after
  at(7500, (onStage) =>
    onStage.startTool('events', 'rocket-state', 'wait_for_event', 'cursor: "1-4", detail: "changes"'),
  );
  at(8300, (onStage) => {
    onStage.finishTool('events');
    onStage.showResult('events-result', [
      {
        id: 5,
        type: 'redux/Shop',
        fields: [
          { key: 'action', value: '{ type: "cart/added", payload: "fuel-cell" }' },
          { key: 'changes', value: 'Shop.cart.items[0] → "fuel-cell", Shop.cart.total 0 → 40' },
        ],
      },
      {
        id: 6,
        type: 'zustand/Ui',
        fields: [
          { key: 'action', value: '{ type: "drawer/opened" }' },
          { key: 'changes', value: 'Ui.cartOpen false → true' },
        ],
      },
    ]);
  });
  at(9200, (onStage) =>
    onStage.say('verdict', [
      'The click reached two stores: ',
      { code: 'cart/added' },
      ' put the fuel cell in ',
      { code: 'Shop.cart' },
      ', and ',
      { code: 'drawer/opened' },
      ' opened the cart. ',
      { code: 'Checkout' },
      ' and the stock query did not change.',
    ]),
  );
  at(9450, (onStage) => onStage.finishTurn());

  return cues.sort((first, second) => first.at - second.at);
}

const CUES = createCues();
/** Milliseconds from the first cue to the hand-over to the next replay. */
const DURATION = 13600;
/** How long the finished session fades before it starts again. */
const HANDOVER_MILLISECONDS = 420;
/** A frame that took longer than this (a sleeping tab, a breakpoint) counts as this long. */
const LONGEST_FRAME_MILLISECONDS = 64;

// ------------------------------------------------------------------ the clock

const root = ref<HTMLElement>();
const controls = ref<HTMLElement>();
const isInView = useInView(root, 0.25);
const isMounted = ref(false);
const isTabHidden = ref(false);
const isPausedByUser = ref(false);
const isHandingOver = ref(false);

const isRunning = computed(
  () => isMounted.value && isInView.value && !isTabHidden.value && !isPausedByUser.value,
);

let elapsed = 0;
let nextCueIndex = 0;
let lastFrameTime = 0;
let frameHandle = 0;

function showProgress(): void {
  const share = Math.min(1, elapsed / DURATION);
  controls.value?.style.setProperty('--rs-adapters-progress', share.toFixed(4));
}

function runCuesUntil(time: number): void {
  while (nextCueIndex < CUES.length && CUES[nextCueIndex].at <= time) {
    CUES[nextCueIndex].run(stage);
    nextCueIndex += 1;
  }
}

/** Puts the stage as it is before anything has happened. */
function loadReplay(): void {
  INITIAL_STORES.forEach((initialStore, index) => Object.assign(stores[index], initialStore));
  session.isConnected = false;
  session.events = [];
  transcript.value = [];
  promptText.value = '';
  isWorking.value = false;
  toolInUse.value = '';
  agentPulse.value = 0;
  isHandingOver.value = false;
  elapsed = 0;
  nextCueIndex = 0;
  showProgress();
}

/** The whole session at once: what a reader who asked for less motion, or paused, sees. */
function showFinishedSession(): void {
  runCuesUntil(Number.POSITIVE_INFINITY);
  // A still shows where things ended up, not something on its way there
  stores.forEach((store) => {
    store.reportCount = 0;
  });
  agentPulse.value = 0;
  elapsed = DURATION;
  showProgress();
}

function onFrame(time: number): void {
  frameHandle = requestAnimationFrame(onFrame);
  elapsed += Math.min(time - lastFrameTime, LONGEST_FRAME_MILLISECONDS);
  lastFrameTime = time;
  runCuesUntil(elapsed);
  showProgress();
  if (elapsed >= DURATION) {
    isHandingOver.value = true;
  }
  if (elapsed >= DURATION + HANDOVER_MILLISECONDS) {
    loadReplay();
  }
}

watch(isRunning, (shouldRun) => {
  cancelAnimationFrame(frameHandle);
  if (shouldRun) {
    lastFrameTime = performance.now();
    frameHandle = requestAnimationFrame(onFrame);
  }
});

function togglePause(): void {
  if (isPausedByUser.value && nextCueIndex >= CUES.length) {
    // Paused on a finished session: play starts it from the beginning
    loadReplay();
  }
  isPausedByUser.value = !isPausedByUser.value;
}

// ------------------------------------------------------------------ the wires

const stageElement = ref<HTMLElement>();
const storeElements = ref<HTMLElement[]>([]);
const sessionBox = ref<HTMLElement>();
const consoleBox = ref<HTMLElement>();

/** Below this width the cards stand in a column, and their wires join one trunk on the left. */
const NARROW_STAGE_WIDTH = 470;
/** The radius of the corner a wire turns down at. */
const CORNER = 8;
/** How far short of a panel a wire stops, so its head sits clear of the edge. */
const ARROW_GAP = 8;

const isNarrow = ref(false);
const wires = reactive({
  storePaths: [] as string[],
  /** Where the wires of the stores plug into the session. */
  port: { x: 0, y: 0, width: 0 },
  agentPath: '',
  toolLabel: { left: '0px', top: '0px' },
  isReady: false,
});

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Where layout put an element in the stage, whatever an animation is doing to it. */
function boxOf(element: HTMLElement): Box {
  return {
    left: element.offsetLeft,
    right: element.offsetLeft + element.offsetWidth,
    top: element.offsetTop,
    bottom: element.offsetTop + element.offsetHeight,
  };
}

function measureWires(): void {
  const sessionElement = sessionBox.value;
  const consoleElement = consoleBox.value;
  if (sessionElement === undefined || consoleElement === undefined) {
    return;
  }
  const panel = boxOf(sessionElement);
  const agent = boxOf(consoleElement);
  const panelMiddle = (panel.left + panel.right) / 2;

  // (Vue does not promise the refs of a list in the list's order: each card says where it is)
  const cards = [...storeElements.value].sort(
    (first, second) => Number(first.dataset.order) - Number(second.dataset.order),
  );
  // The two columns of cards (on a wide stage) leave a gutter between them that the wires run down
  const columnGap = cards.length > 1 ? boxOf(cards[1]).left - boxOf(cards[0]).right : 0;
  const gutterMiddle = cards.length > 1 ? boxOf(cards[0]).right + columnGap / 2 : panelMiddle;
  // Every wire ends in the session's port, in a lane of its own
  const portTop = panel.top - 4;
  wires.storePaths = cards.map((element, index) => {
    const card = boxOf(element);
    const middle = (card.top + card.bottom) / 2;
    if (isNarrow.value) {
      // Out of the card's left edge, and down beside the cards: the top card takes the
      // outermost lane, so no wire crosses another
      const lane = 8 + index * 5;
      return `M${card.left - 3} ${middle}H${lane + CORNER}Q${lane} ${middle} ${lane} ${middle + CORNER}V${portTop}`;
    }
    // Out of the side that faces the gutter, then down it: the cards of the top row take
    // the inner lanes, so no wire crosses another
    const isLeftColumn = index % 2 === 0;
    const isTopRow = index < 2;
    const direction = isLeftColumn ? 1 : -1;
    const lane = gutterMiddle - direction * (isTopRow ? 4 : 12);
    const startX = isLeftColumn ? card.right + 3 : card.left - 3;
    return `M${startX} ${middle}H${lane - direction * CORNER}Q${lane} ${middle} ${lane} ${middle + CORNER}V${portTop}`;
  });
  wires.port = isNarrow.value
    ? { x: 3, y: portTop, width: 30 }
    : { x: gutterMiddle - 19, y: portTop, width: 38 };

  const agentX = wires.port.x + wires.port.width / 2;
  wires.agentPath = `M${agentX} ${panel.bottom + 3}V${agent.top - ARROW_GAP}`;
  wires.toolLabel = {
    left: `${agentX}px`,
    top: `${(panel.bottom + agent.top) / 2}px`,
  };
  wires.isReady = true;
}

// --------------------------------------------------------------------- set up

let stopWatchingPage: (() => void) | undefined;

onMounted(() => {
  const resizeObserver = new ResizeObserver(() => {
    const width = stageElement.value?.offsetWidth ?? 0;
    isNarrow.value = width > 0 && width < NARROW_STAGE_WIDTH;
    // The cards change places when the layout changes: measure once they have
    void nextTick(measureWires);
  });
  if (stageElement.value !== undefined) {
    resizeObserver.observe(stageElement.value);
  }
  const onVisibilityChange = (): void => {
    isTabHidden.value = document.hidden;
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  stopWatchingPage = () => {
    resizeObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };

  loadReplay();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    isPausedByUser.value = true;
    showFinishedSession();
  }
  isMounted.value = true;
});

onBeforeUnmount(() => {
  cancelAnimationFrame(frameHandle);
  stopWatchingPage?.();
});
</script>

<template>
  <div
    ref="root"
    class="rs-adapters"
    :class="{ 'is-narrow': isNarrow, 'is-handing-over': isHandingOver, 'is-paused': isPausedByUser }"
  >
    <p class="visually-hidden">
      An animation of one app that keeps its state in four libraries: a Redux Toolkit store
      labelled Shop, a Zustand store labelled Ui, an XState actor labelled Checkout and a
      TanStack Query query labelled Queries ["stock"]. Each reports to the same Rocket State MCP
      server. A coding agent calls status, which lists the four labels and gives a cursor,
      clicks Add to cart, and calls wait_for_event with that cursor: redux/Shop with the action
      cart/added and Shop.cart.total going from 0 to 40, and zustand/Ui with the action
      drawer/opened and Ui.cartOpen going from false to true.
    </p>

    <div ref="stageElement" class="rs-adapters-stage" aria-hidden="true">
      <ol class="rs-adapters-stores">
        <li
          v-for="(store, index) in stores"
          :key="store.id"
          ref="storeElements"
          class="rs-adapters-store"
          :class="{ 'is-changed': hasChanged(store) }"
          :data-order="index"
        >
          <i v-if="store.reportCount > 0" :key="store.reportCount" class="rs-adapters-glow" />
          <span class="rs-adapters-library">
            <LibraryLogo :id="store.logo" />
            <span>{{ store.library }}</span>
          </span>
          <span class="rs-adapters-value">
            <span>{{ store.path }}</span>
            <b :key="store.value">{{ store.value }}</b>
          </span>
          <code class="rs-adapters-type">{{ store.type }}</code>
          <Transition name="rs-adapters-pop">
            <span v-if="store.action !== ''" class="rs-adapters-action">{{ store.action }}</span>
          </Transition>
        </li>
      </ol>

      <div ref="sessionBox" class="rs-adapters-session" :class="{ 'is-connected': session.isConnected }">
        <div class="rs-adapters-session-bar">
          <span class="rs-adapters-server"><i />rocket-state mcp</span>
          <span class="rs-adapters-host">127.0.0.1:7717</span>
          <span class="rs-adapters-app">
            <template v-if="session.isConnected"><i>app</i> "Orbit Supply"</template>
            <template v-else>waiting for the app</template>
          </span>
          <span class="rs-adapters-count">
            <i>eventsHeld</i> <b :key="session.events.length" :class="{ 'is-counting': session.events.length > 0 }">{{ session.events.length }}</b>
          </span>
        </div>
        <TransitionGroup name="rs-adapters-tick" tag="div" class="rs-adapters-ticker">
          <span v-for="event in shownEvents" :key="event.id" class="rs-adapters-event">
            <i>#{{ event.id }}</i>{{ event.type }}
          </span>
        </TransitionGroup>
      </div>

      <div ref="consoleBox" class="rs-adapters-console">
        <AgentConsole
          assistant="claude"
          assistant-name="Claude"
          task-name="Cart check"
          :transcript="transcript"
          :prompt-text="promptText"
          :is-working="isWorking"
        />
      </div>

      <svg v-if="wires.isReady" class="rs-adapters-wires">
        <defs>
          <marker
            id="rs-adapters-arrow"
            viewBox="0 0 12 12"
            refX="9"
            refY="6"
            markerWidth="12"
            markerHeight="12"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M2.5 2 9.5 6 2.5 10" />
          </marker>
        </defs>
        <path
          v-for="(path, index) in wires.storePaths"
          :key="`wire-${index}`"
          class="rs-adapters-wire"
          :d="path"
        />
        <path class="rs-adapters-wire is-agent" :d="wires.agentPath" marker-end="url(#rs-adapters-arrow)" />
        <template v-for="(store, index) in stores" :key="`comet-${store.id}`">
          <path
            v-if="store.reportCount > 0 && wires.storePaths[index]"
            :key="`comet-${store.id}-${store.reportCount}`"
            class="rs-adapters-comet"
            :d="wires.storePaths[index]"
            pathLength="100"
          />
        </template>
        <rect
          class="rs-adapters-port"
          :class="{ 'is-live': session.isConnected }"
          :x="wires.port.x"
          :y="wires.port.y"
          :width="wires.port.width"
          height="6"
          rx="3"
        />
        <path
          v-if="agentPulse > 0"
          :key="`agent-${agentPulse}`"
          class="rs-adapters-comet is-agent"
          :d="wires.agentPath"
          pathLength="100"
        />
      </svg>

      <span
        v-if="wires.isReady"
        class="rs-adapters-tool"
        :class="{ 'is-calling': toolInUse !== '' }"
        :style="wires.toolLabel"
      >
        <i />
        <Transition name="rs-adapters-swap" mode="out-in">
          <span :key="toolInUse">{{ toolInUse === '' ? 'the same tools as for pods' : toolInUse }}</span>
        </Transition>
      </span>
    </div>

    <div ref="controls" class="rs-adapters-controls">
      <div class="rs-adapters-caption">
        <span>
          <b>One session, four libraries</b>
          Redux Toolkit, Zustand, XState and TanStack Query
        </span>
        <span class="rs-adapters-progress"><i /></span>
      </div>
      <button
        type="button"
        class="rs-adapters-toggle"
        :aria-label="isPausedByUser ? 'Play the animation' : 'Pause the animation'"
        @click="togglePause"
      >
        <svg v-if="isPausedByUser" viewBox="0 0 12 12"><path d="M3.4 1.9v8.2L10 6Z" /></svg>
        <svg v-else viewBox="0 0 12 12"><path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" /></svg>
      </button>
    </div>

    <p class="rs-adapters-note">
      A replay, not a recording. The event types and fields are the ones
      <a :href="withBase('/reference/mcp#tools')"><code>npx rocket-state mcp</code></a>
      returns for these stores.
    </p>
  </div>
</template>

<style scoped>
.rs-adapters {
  --adapters-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06), 0 14px 30px -10px rgba(22, 24, 28, 0.22),
    0 40px 70px -30px rgba(22, 24, 28, 0.3);
  width: 100%;
  max-width: 680px;
  margin: 0 auto;
}

.dark .rs-adapters {
  --adapters-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.03), 0 18px 40px -12px rgba(0, 0, 0, 0.7),
    0 40px 80px -30px rgba(0, 0, 0, 0.8);
}

.rs-adapters-stage {
  position: relative;
  display: flex;
  flex-direction: column;
}

/* ------------------------------------------------------------------- the stores */

/* Two columns, with a gutter between them that the wires run down */
.rs-adapters-stores {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 56px;
  margin: 0;
  padding: 10px 0 0;
  list-style: none;
}

/* (The library's name keeps its room; a long event type gives way, cut short at its end) */
.rs-adapters-store {
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-areas:
    'library type'
    'value value';
  align-items: center;
  gap: 7px 10px;
  min-width: 0;
  padding: 10px 12px 9px;
  border: 1px solid var(--rs-border);
  border-radius: 12px;
  background: var(--rs-paper);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.05),
    0 10px 22px -14px rgba(22, 24, 28, 0.3);
  transition: border-color 0.4s ease;
}

.dark .rs-adapters-store {
  box-shadow: 0 12px 26px -16px rgba(0, 0, 0, 0.8);
}

.rs-adapters-store.is-changed {
  border-color: rgba(246, 130, 31, 0.45);
}

/* The card lights as it reports, and the light runs down its wire */
.rs-adapters-glow {
  position: absolute;
  inset: -1px;
  border: 1px solid var(--rs-orange);
  border-radius: 12px;
  box-shadow: 0 0 0 4px rgba(246, 130, 31, 0.16);
  pointer-events: none;
  animation: rs-adapters-glow 1.1s ease both;
}

@keyframes rs-adapters-glow {
  0% {
    opacity: 0;
  }
  18% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

.rs-adapters-library {
  grid-area: library;
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--rs-text);
  white-space: nowrap;
}

.rs-adapters-library > span {
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-adapters-library .rs-library-logo {
  flex: none;
  margin: 0;
}

.rs-adapters-value {
  grid-area: value;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--rs-text-faint);
  white-space: nowrap;
  padding-top: 7px;
  border-top: 1px dashed var(--rs-border);
}

.rs-adapters-value > span {
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-adapters-value b {
  flex: none;
  padding: 0 4px;
  border-radius: 4px;
  font-weight: 500;
  color: var(--rs-text);
}

.rs-adapters-store.is-changed .rs-adapters-value b {
  animation: rs-adapters-flash 1.2s ease;
}

/* A new value arrives lit, and settles */
@keyframes rs-adapters-flash {
  0%,
  35% {
    background: var(--rs-orange-soft);
    color: var(--rs-orange-deep);
  }
}

.rs-adapters-type {
  grid-area: type;
  justify-self: end;
  max-width: 100%;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--rs-text-ghost);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-adapters-store.is-changed .rs-adapters-type {
  color: var(--rs-orange-deep);
}

/* The action a Redux reporter sends with the state, pinned to the card that dispatched it */
.rs-adapters-action {
  position: absolute;
  top: -9px;
  right: 8px;
  padding: 1px 7px;
  border: 1px solid rgba(246, 130, 31, 0.55);
  border-radius: 999px;
  background: var(--rs-paper);
  font-family: var(--rs-font-mono);
  font-size: 10px;
  line-height: 15px;
  color: var(--rs-orange-deep);
  white-space: nowrap;
}

.rs-adapters-pop-enter-active {
  transition:
    opacity 0.3s ease,
    transform 0.45s cubic-bezier(0.3, 1.6, 0.5, 1);
}

.rs-adapters-pop-enter-from {
  opacity: 0;
  transform: translateY(5px) scale(0.85);
}

/* ------------------------------------------------------------------ the session */

.rs-adapters-session {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 40px;
  padding: 9px 12px 10px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 12px;
  background: var(--rs-panel);
  box-shadow: var(--adapters-shadow);
  font-family: var(--rs-font-mono);
  font-size: 11px;
  line-height: 18px;
  color: var(--rs-panel-label);
}

.rs-adapters-session-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  white-space: nowrap;
}

.rs-adapters-server {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--rs-panel-bright);
}

.rs-adapters-server i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #2f9e62;
  box-shadow: 0 0 0 3px rgba(47, 158, 98, 0.22);
}

.rs-adapters-app {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--rs-panel-text);
  transition: color 0.3s ease;
}

.rs-adapters-session:not(.is-connected) .rs-adapters-app {
  color: var(--rs-panel-label);
}

.rs-adapters-app i,
.rs-adapters-count i {
  font-style: normal;
  color: var(--rs-panel-label);
}

.rs-adapters-count b {
  display: inline-block;
  font-weight: 500;
  color: var(--rs-orange-light);
}

/* Each event held turns the count over */
.rs-adapters-count b.is-counting {
  animation: rs-adapters-count 0.4s cubic-bezier(0.3, 1.6, 0.5, 1);
}

@keyframes rs-adapters-count {
  from {
    transform: translateY(-5px);
    opacity: 0;
  }
}

/* The newest event at the right; the older ones are pushed left, and out under a fade */
.rs-adapters-ticker {
  position: relative;
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  height: 22px;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(to right, transparent 0, #000 36px);
  mask-image: linear-gradient(to right, transparent 0, #000 36px);
}

.rs-adapters-ticker:empty::before {
  content: 'no events yet';
  line-height: 22px;
  color: var(--rs-panel-label);
  opacity: 0.7;
}

.rs-adapters-event {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 1px 8px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 6px;
  background: var(--rs-panel-soft);
  color: var(--rs-panel-bright);
  animation: rs-adapters-arrive 1.4s ease;
}

.rs-adapters-event i {
  font-style: normal;
  color: var(--rs-panel-label);
}

/* An event lands lit, in the colour of the light that brought it */
@keyframes rs-adapters-arrive {
  0%,
  30% {
    border-color: rgba(246, 130, 31, 0.8);
    box-shadow: 0 0 10px rgba(246, 130, 31, 0.35);
  }
}

.rs-adapters-tick-enter-active {
  transition:
    opacity 0.3s ease,
    transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-adapters-tick-move {
  transition: transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-adapters-tick-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}

.rs-adapters-tick-leave-active {
  display: none !important;
}

/* ------------------------------------------------------------------- the agent */

.rs-adapters-console {
  height: 280px;
  margin-top: 52px;
  border-radius: 14px;
  box-shadow: var(--adapters-shadow);
}

/* The finished session dims for a moment before it starts again */
.rs-adapters-console :deep(.rs-console-lines),
.rs-adapters-stores,
.rs-adapters-ticker {
  transition: opacity 0.35s ease;
}

.rs-adapters.is-handing-over .rs-adapters-console :deep(.rs-console-lines),
.rs-adapters.is-handing-over .rs-adapters-ticker {
  opacity: 0;
}

.rs-adapters.is-handing-over .rs-adapters-stores {
  opacity: 0.4;
}

/* -------------------------------------------------------------------- the wires */

.rs-adapters-wires {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
  color: var(--rs-text-ghost);
}

.rs-adapters-wires marker path {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-adapters-wire {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-dasharray: 2 7;
  animation: rs-adapters-march 0.9s linear infinite;
}

.rs-adapters.is-paused .rs-adapters-wire {
  animation: none;
}

/* The dashes walk the way the wire points */
@keyframes rs-adapters-march {
  to {
    stroke-dashoffset: -9;
  }
}

/* The socket on the session that every store's wire plugs into */
.rs-adapters-port {
  fill: var(--rs-panel-soft);
  stroke: var(--rs-text-ghost);
  stroke-width: 1.2;
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.rs-adapters-port.is-live {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
  filter: drop-shadow(0 0 4px rgba(246, 130, 31, 0.55));
}

/* A report travelling down a wire: one bright stroke, start to end */
.rs-adapters-comet {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 16 200;
  stroke-dashoffset: 16;
  filter: drop-shadow(0 0 5px rgba(246, 130, 31, 0.7));
  animation: rs-adapters-travel 0.72s cubic-bezier(0.45, 0.05, 0.3, 1) both;
}

.rs-adapters-comet.is-agent {
  animation-duration: 0.8s;
}

@keyframes rs-adapters-travel {
  0% {
    stroke-dashoffset: 16;
    opacity: 0;
  }
  12% {
    opacity: 1;
  }
  88% {
    opacity: 1;
  }
  100% {
    stroke-dashoffset: -100;
    opacity: 0;
  }
}

/* What the agent asks the session, on the wire between them */
.rs-adapters-tool {
  position: absolute;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transform: translate(-50%, -50%);
  padding: 3px 10px;
  border: 1px solid var(--rs-border);
  border-radius: 999px;
  background: var(--rs-paper);
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--rs-text-muted);
  white-space: nowrap;
  transition:
    border-color 0.3s ease,
    color 0.3s ease;
}

.rs-adapters-tool i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-text-ghost);
  transition: background-color 0.3s ease;
}

.rs-adapters-tool.is-calling {
  border-color: rgba(246, 130, 31, 0.5);
  color: var(--rs-text);
}

.rs-adapters-tool.is-calling i {
  background: var(--rs-orange);
}

.rs-adapters-swap-enter-active,
.rs-adapters-swap-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.rs-adapters-swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.rs-adapters-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* ---------------------------------------------------------------- the controls */

.rs-adapters-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 22px;
}

.rs-adapters-caption {
  position: relative;
  flex: 1;
  min-width: 0;
  padding: 9px 12px 11px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 10px;
  background: var(--rs-paper);
  color: var(--rs-text-faint);
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  line-height: 1.3;
  overflow: hidden;
}

.rs-adapters-caption b {
  display: block;
  font-weight: 600;
  font-size: 13px;
  color: var(--rs-text);
}

.rs-adapters-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--rs-border);
}

.rs-adapters-progress i {
  display: block;
  height: 100%;
  background: var(--rs-orange);
  transform-origin: left center;
  transform: scaleX(var(--rs-adapters-progress, 0));
}

.rs-adapters-toggle {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 1px solid var(--rs-border);
  border-radius: 10px;
  background: var(--rs-paper);
  color: var(--rs-text-muted);
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    color 0.2s ease;
}

.rs-adapters-toggle:hover {
  border-color: var(--rs-ink);
  color: var(--rs-text);
}

.rs-adapters-toggle svg {
  width: 12px;
  height: 12px;
  fill: currentColor;
}

.rs-adapters-toggle:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-adapters-note {
  margin: 12px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-text-faint);
}

.rs-adapters-note a {
  color: var(--rs-text-muted);
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 3px;
}

.rs-adapters-note a:hover {
  color: var(--rs-text);
  text-decoration-color: var(--rs-text);
}

.rs-adapters-note code {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
}

/* ------------------------------------------------------------- narrow screens */

.rs-adapters.is-narrow .rs-adapters-stores {
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  padding: 10px 0 0 44px;
}

.rs-adapters.is-narrow .rs-adapters-session {
  margin-top: 36px;
}

/* Beside the wire, at the left edge, with its dot on the wire */
.rs-adapters.is-narrow .rs-adapters-tool {
  transform: translate(-14px, -50%);
}

/* (It still takes the room between the server and the count) */
.rs-adapters.is-narrow .rs-adapters-app {
  visibility: hidden;
}

.rs-adapters.is-narrow .rs-adapters-host {
  display: none;
}

.rs-adapters.is-narrow .rs-adapters-console {
  height: 300px;
  margin-top: 50px;
}

@media (prefers-reduced-motion: reduce) {
  .rs-adapters-comet,
  .rs-adapters-glow {
    display: none;
  }

  .rs-adapters-wire,
  .rs-adapters-value b,
  .rs-adapters-count b,
  .rs-adapters-event {
    animation: none;
  }
}
</style>
