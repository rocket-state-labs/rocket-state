<script setup lang="ts">
/**
 * One app whose state is in every library the site documents, and in pods, all reporting to
 * one MCP session, which a coding agent reads (`missionScript.ts`, every figure checked by
 * `tests/docs.homeMission.test.ts`). On a wide stage the stores stand in a column like a
 * telemetry board, each wired straight into the session, and the agent's window beside it; on
 * a narrow one the stores make a grid above the session, and one trunk carries their reports.
 *
 * The wires are measured from where the cards and the panels really are. It moves only while
 * it is on screen, the tab is visible and `canStart` is true; a reader who asked for less
 * motion gets the finished session as a still, and a play button.
 */
import { withBase } from 'vitepress';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, toRef } from 'vue';
import LibraryLogo from '../../components/LibraryLogo.vue';
import AgentConsole from '../scene/AgentConsole.vue';
import { toResultRow } from '../scene/scenarios';
import type { EventRow, RichText, TranscriptItem } from '../scene/scenarios';
import { createMissionCues, MISSION_DURATION, type MissionStage } from './missionScript';
import { MISSION_STORES, type MissionStore } from './missionStores';
import { useReplay } from './useReplay';

const props = defineProps<{ canStart: boolean }>();

// ------------------------------------------------------------------ the stage

interface StoreCard extends MissionStore {
  /** The action, or the origin, of the last change, shown on the card. */
  action: string;
  /** Goes up by one each time the store reports: a light runs down its wire. */
  reportCount: number;
}

const stores = reactive<StoreCard[]>(
  MISSION_STORES.map((store) => ({ ...store, action: '', reportCount: 0 })),
);

interface HeldEvent {
  id: number;
  type: string;
  logo: string;
}

const session = reactive({ isConnected: false, events: [] as HeldEvent[] });
const transcript = ref<TranscriptItem[]>([]);
const promptText = ref('');
const isWorking = ref(false);
/** The tool the agent called last on the session. */
const toolInUse = ref('');
const agentPulse = ref(0);

const isNarrow = ref(false);
/** The newest events, as many as the panel has room for. */
const shownEvents = computed(() => session.events.slice(isNarrow.value ? -3 : -9));

function hasChanged(store: StoreCard): boolean {
  const initial = MISSION_STORES.find((candidate) => candidate.id === store.id);
  return store.action !== '' || store.value !== initial?.value;
}

function findStore(id: string): StoreCard {
  return stores.find((store) => store.id === id) as StoreCard;
}

/** The logo of the library an event type belongs to. */
function logoOfType(type: string): string {
  const source = type.slice(0, type.indexOf('/'));
  const store = stores.find((candidate) => candidate.type.startsWith(`${source}/`));
  return store?.logo ?? '';
}

const stage: MissionStage = {
  connectSession() {
    session.isConnected = true;
  },
  report(storeId, change) {
    const store = findStore(storeId);
    if (change !== undefined) {
      store.value = change.value;
      store.action = change.action ?? '';
    }
    store.reportCount += 1;
  },
  holdEvent(id, type) {
    session.events.push({ id, type, logo: logoOfType(type) });
  },
  setPrompt(text) {
    promptText.value = text;
  },
  sendPrompt(text) {
    promptText.value = '';
    isWorking.value = true;
    transcript.value.push({ kind: 'user', id: 'prompt', text });
  },
  startTool(id, server, call, detail) {
    transcript.value.push({ kind: 'tool', id, server, call, detail, isDone: false });
    if (server === 'rocket-state') {
      toolInUse.value = call;
      agentPulse.value += 1;
    }
  },
  finishTool(id) {
    const tool = transcript.value.find((item) => item.id === id);
    if (tool !== undefined && tool.kind === 'tool') {
      tool.isDone = true;
    }
  },
  showResult(id: string, rows: EventRow[]) {
    transcript.value.push({ kind: 'result', id, rows: rows.map(toResultRow) });
  },
  say(id: string, parts: RichText) {
    transcript.value.push({ kind: 'say', id, parts, isFromEngine: false });
  },
  finishTurn() {
    isWorking.value = false;
  },
};

const root = ref<HTMLElement>();
const controls = ref<HTMLElement>();

const { isPausedByReader, isHandingOver, togglePause } = useReplay(root, {
  cues: createMissionCues(),
  stage,
  duration: MISSION_DURATION,
  reset() {
    MISSION_STORES.forEach((initial, index) =>
      Object.assign(stores[index], initial, { action: '', reportCount: 0 }),
    );
    session.isConnected = false;
    session.events = [];
    transcript.value = [];
    promptText.value = '';
    isWorking.value = false;
    toolInUse.value = '';
    agentPulse.value = 0;
  },
  settleForStill() {
    stores.forEach((store) => {
      store.reportCount = 0;
    });
    agentPulse.value = 0;
  },
  progressElement: controls,
  progressProperty: '--rs-mission-progress',
  canStart: toRef(props, 'canStart'),
});

const labelCount = computed(() => new Set(session.events.map((event) => event.type)).size);

// ------------------------------------------------------------------ the wires

const stageElement = ref<HTMLElement>();
const storeElements = ref<HTMLElement[]>([]);
const sessionBox = ref<HTMLElement>();
const consoleBox = ref<HTMLElement>();

/** Below this width the stores make a grid above the session, and the agent comes under it. */
const NARROW_STAGE_WIDTH = 940;

const wires = reactive({
  storePaths: [] as string[],
  /** The edge of the session every store's wire plugs into. */
  port: { x: 0, y: 0, width: 0, height: 0 },
  agentPath: '',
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
  // (Vue does not promise the refs of a list in the list's order: each card says where it is)
  const cards = [...storeElements.value]
    .sort((first, second) => Number(first.dataset.order) - Number(second.dataset.order))
    .map(boxOf);

  if (!isNarrow.value) {
    // Straight across from each card into the session's left edge
    wires.storePaths = cards.map((card) => {
      const middle = (card.top + card.bottom) / 2;
      return `M${card.right + 3} ${middle}H${panel.left - 6}`;
    });
    wires.port = { x: panel.left - 6, y: panel.top + 14, width: 5, height: panel.bottom - panel.top - 28 };
    const agentY = (Math.max(panel.top, agent.top) + Math.min(panel.bottom, agent.bottom)) / 2;
    wires.agentPath = `M${panel.right + 3} ${agentY}H${agent.left - 8}`;
    wires.isReady = true;
    return;
  }

  // One trunk from under the grid down into the session: every card's report runs down it
  const gridBottom = Math.max(...cards.map((card) => card.bottom));
  const trunkX = (panel.left + panel.right) / 2;
  const trunk = `M${trunkX} ${gridBottom + 4}V${panel.top - 6}`;
  wires.storePaths = cards.map(() => trunk);
  wires.port = { x: trunkX - 19, y: panel.top - 6, width: 38, height: 5 };
  wires.agentPath = `M${trunkX} ${panel.bottom + 3}V${agent.top - 8}`;
  wires.isReady = true;
}

let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  resizeObserver = new ResizeObserver(() => {
    const width = stageElement.value?.offsetWidth ?? 0;
    isNarrow.value = width > 0 && width < NARROW_STAGE_WIDTH;
    // The cards change places when the layout changes: measure once they have
    void nextTick(measureWires);
  });
  if (stageElement.value !== undefined) {
    resizeObserver.observe(stageElement.value);
  }
});

onBeforeUnmount(() => resizeObserver?.disconnect());
</script>

<template>
  <div
    ref="root"
    class="rs-mission"
    :class="{
      'is-narrow': isNarrow,
      'is-handing-over': isHandingOver,
      'is-paused': isPausedByReader,
    }"
  >
    <p class="visually-hidden">
      An animation of one app that keeps its state in every library this site documents and in
      Rocket State pods, all reporting to one MCP server: a Redux Toolkit store labelled Shop, a
      Zustand store labelled Ui, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack
      Query and React's useState, and a pod labelled Rewards. As the session starts, every store
      reports what it holds; the pod reports when the app loads the rewards. A coding agent
      calls status, clicks Add to cart, and calls wait_for_event: redux/Shop with the action
      cart/added, zustand/Ui with the action drawer/opened, and pod/Rewards from AddButton, its
      points going from 120 to 160.
    </p>

    <div ref="stageElement" class="rs-mission-stage" aria-hidden="true">
      <ol class="rs-mission-stores">
        <li
          v-for="(store, index) in stores"
          :key="store.id"
          ref="storeElements"
          class="rs-mission-store"
          :class="{ 'is-changed': hasChanged(store), 'is-ours': store.id === 'rocket' }"
          :data-order="index"
        >
          <i v-if="store.reportCount > 0" :key="store.reportCount" class="rs-mission-glow" />
          <LibraryLogo :id="store.logo" />
          <span class="rs-mission-who">
            <b>{{ store.library }}</b>
            <code>{{ store.type }}</code>
          </span>
          <span class="rs-mission-value">
            <code>{{ store.path }}</code>
            <b :key="store.value">{{ store.value }}</b>
          </span>
          <Transition name="rs-mission-pop">
            <span v-if="store.action !== ''" :key="store.action" class="rs-mission-action">{{
              store.action
            }}</span>
          </Transition>
        </li>
      </ol>

      <div
        ref="sessionBox"
        class="rs-mission-session"
        :class="{ 'is-connected': session.isConnected }"
      >
        <div class="rs-mission-session-head">
          <span class="rs-mission-server"><i />rocket-state mcp</span>
          <span class="rs-mission-host">127.0.0.1:7717</span>
        </div>
        <div class="rs-mission-app">
          <template v-if="session.isConnected"><i>app</i> "Orbit Supply"</template>
          <template v-else>waiting for the app</template>
        </div>
        <div class="rs-mission-counts">
          <span>
            <b :key="session.events.length" :class="{ 'is-counting': session.events.length > 0 }">{{
              session.events.length
            }}</b>
            <i>eventsHeld</i>
          </span>
          <span>
            <b :key="labelCount" :class="{ 'is-counting': labelCount > 0 }">{{ labelCount }}</b>
            <i>labels</i>
          </span>
        </div>
        <TransitionGroup name="rs-mission-tick" tag="div" class="rs-mission-log">
          <span v-for="event in shownEvents" :key="event.id" class="rs-mission-event">
            <i>#{{ event.id }}</i>
            <LibraryLogo v-if="event.logo" :id="event.logo" />
            <span>{{ event.type }}</span>
          </span>
        </TransitionGroup>
        <div class="rs-mission-tool" :class="{ 'is-calling': toolInUse !== '' }">
          <i />
          <Transition name="rs-mission-swap" mode="out-in">
            <span :key="toolInUse">{{ toolInUse === '' ? 'the agent reads here' : toolInUse }}</span>
          </Transition>
        </div>
      </div>

      <div ref="consoleBox" class="rs-mission-console">
        <AgentConsole
          assistant="claude"
          assistant-name="Claude"
          task-name="Cart check"
          :transcript="transcript"
          :prompt-text="promptText"
          :is-working="isWorking"
        />
      </div>

      <svg v-if="wires.isReady" class="rs-mission-wires">
        <defs>
          <marker
            id="rs-mission-arrow"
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
          v-for="(path, index) in new Set(wires.storePaths)"
          :key="`wire-${index}`"
          class="rs-mission-wire"
          :d="path"
        />
        <path class="rs-mission-wire is-agent" :d="wires.agentPath" marker-end="url(#rs-mission-arrow)" />
        <template v-for="(store, index) in stores" :key="`comet-${store.id}`">
          <path
            v-if="store.reportCount > 0 && wires.storePaths[index]"
            :key="`comet-${store.id}-${store.reportCount}`"
            class="rs-mission-comet"
            :d="wires.storePaths[index]"
            pathLength="100"
          />
        </template>
        <rect
          class="rs-mission-port"
          :class="{ 'is-live': session.isConnected }"
          :x="wires.port.x"
          :y="wires.port.y"
          :width="wires.port.width"
          :height="wires.port.height"
          rx="2.5"
        />
        <path
          v-if="agentPulse > 0"
          :key="`agent-${agentPulse}`"
          class="rs-mission-comet is-agent"
          :d="wires.agentPath"
          pathLength="100"
        />
      </svg>
    </div>

    <div ref="controls" class="rs-mission-controls">
      <div class="rs-mission-caption">
        <span>
          <b>One session, every library</b>
          A replay. The events, fields and values are the ones
          <a :href="withBase('/reference/mcp#tools')"><code>npx rocket-state mcp</code></a>
          holds for this app.
        </span>
        <span class="rs-mission-progress"><i /></span>
      </div>
      <button
        type="button"
        class="rs-mission-toggle"
        :aria-label="isPausedByReader ? 'Play the animation' : 'Pause the animation'"
        @click="togglePause"
      >
        <svg v-if="isPausedByReader" viewBox="0 0 12 12"><path d="M3.4 1.9v8.2L10 6Z" /></svg>
        <svg v-else viewBox="0 0 12 12"><path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" /></svg>
      </button>
    </div>
  </div>
</template>

<style scoped src="./missionScene.css"></style>
