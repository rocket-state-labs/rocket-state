<script setup lang="ts">
/**
 * The picture in the hero: an agent's console and the app it drives, joined by
 * two arrows. Down the one, clicks; up the other, what each click did to the
 * state. It replays two scripted sessions in turn (`scenarios.ts`), the bug and
 * the feature, for each library in `LIBRARIES`, and moves on to the next library
 * by itself; the row under it puts a library on stage. Given `library`, it plays
 * that library's two sessions only, and shows no row.
 *
 * This file owns the stage (everything the two windows show), the clock that
 * runs the cues, and the arrows, which are measured from where the windows
 * really are, so they hold on every screen. It moves only while it is on screen
 * and the tab is visible; anyone who asked for less motion gets the finished
 * session as a still, and a play button.
 */
import { withBase } from 'vitepress';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useInView } from '../../components/useInView';
import { LIBRARIES, libraryOf } from '../../libraries/libraries';
import { pickedLibraryId, pickLibrary } from '../../libraries/pickedLibrary';
import AgentConsole from './AgentConsole.vue';
import AppBrowser from './AppBrowser.vue';
import AssistantMark from './AssistantMark.vue';
import LibraryPicker from './LibraryPicker.vue';
import { LIBRARY_SCENES } from './libraryScenes';
import { createScenarios } from './scenarios';
import type { AppState, DevtoolsAction, PointerTarget, Stage, TranscriptItem } from './scenarios';

const props = withDefaults(
  defineProps<{
    /** The replay waits for this: the hero has arrived, so its first moment is seen. */
    canStart?: boolean;
    /** The reader has seen the hero arrive in this visit: the windows are simply there. */
    skipsEntrance?: boolean;
    /** One library's sessions only, by its id in `LIBRARIES`: a library's own page asks for its own. */
    library?: string;
  }>(),
  { canStart: true, skipsEntrance: false, library: undefined },
);

/** How long the finished session fades before the next one begins. */
const HANDOVER_MILLISECONDS = 420;
/** A frame that took longer than this (a sleeping tab, a breakpoint) counts as this long. */
const LONGEST_FRAME_MILLISECONDS = 64;
/** The panel keeps the newest lines; older ones have scrolled away. */
const MOST_PANEL_LINES = 5;

// ------------------------------------------------------------------ the stage

/** The libraries on the bill: all of them in the row's order, or the one a page asked for. */
const playbill = (props.library === undefined ? LIBRARY_SCENES : LIBRARY_SCENES.filter((scene) => scene.id === props.library)).map(
  (scene) => ({ library: libraryOf(scene.id), scenarios: createScenarios(scene) }),
);
if (playbill.length === 0) {
  throw new Error(`The hero has no scenes for "${props.library}"`);
}
const hasPicker = playbill.length > 1;

const libraryIndex = ref(0);
const scenarioIndex = ref(0);
const scenarios = computed(() => playbill[libraryIndex.value].scenarios);
const scenario = computed(() => scenarios.value[scenarioIndex.value]);
const libraryOnStage = computed(() => playbill[libraryIndex.value].library);

const transcript = ref<TranscriptItem[]>([]);
const promptText = ref('');
const isWorking = ref(false);
const app = reactive<AppState>({ ...playbill[0].scenarios[0].initialApp });
const actions = ref<DevtoolsAction[]>([]);
const pointer = reactive({ x: 0, y: 0, clickCount: 0, isLabelOnLeft: false });
const pulses = reactive({ drive: 0, state: 0 });
const isHandingOver = ref(false);

const browser = ref<InstanceType<typeof AppBrowser>>();

function movePointer(target: PointerTarget): void {
  const place = browser.value?.locate(target);
  if (place !== undefined) {
    pointer.x = place.x;
    pointer.y = place.y;
    pointer.isLabelOnLeft = place.isLabelOnLeft;
  }
}

function findTool(id: string) {
  return transcript.value.find((item) => item.id === id && item.kind === 'tool');
}

const stage: Stage = {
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
  },
  finishTool(id) {
    const tool = findTool(id);
    if (tool !== undefined && tool.kind === 'tool') {
      tool.isDone = true;
    }
  },
  showResult(id, rows) {
    transcript.value.push({ kind: 'result', id, rows });
  },
  showDiff(id, edit) {
    transcript.value.push({ kind: 'diff', id, edit });
  },
  say(id, parts, isFromEngine) {
    transcript.value.push({ kind: 'say', id, parts, isFromEngine });
  },
  finishTurn() {
    isWorking.value = false;
  },
  movePointer,
  click() {
    pointer.clickCount += 1;
  },
  patchApp(patch) {
    Object.assign(app, patch);
  },
  reloadApp() {
    app.reloadCount += 1;
  },
  report(action) {
    actions.value = [...actions.value, action].slice(-MOST_PANEL_LINES);
  },
  pulse(link) {
    pulses[link] += 1;
  },
};

// ------------------------------------------------------------------ the clock

const root = ref<HTMLElement>();
const controls = ref<HTMLElement>();
const isInView = useInView(root, 0.2);
const isMounted = ref(false);
const isTabHidden = ref(false);
const isPausedByUser = ref(false);

const isRunning = computed(
  () =>
    isMounted.value &&
    props.canStart &&
    isInView.value &&
    !isTabHidden.value &&
    !isPausedByUser.value,
);

let elapsed = 0;
let nextCueIndex = 0;
let lastFrameTime = 0;
let frameHandle = 0;

function showProgress(): void {
  const share = Math.min(1, elapsed / scenario.value.duration);
  controls.value?.style.setProperty('--rs-scene-progress', share.toFixed(4));
  // The library's own bar runs through both of its sessions
  const libraryShare = (scenarioIndex.value + share) / scenarios.value.length;
  controls.value?.style.setProperty('--rs-library-progress', libraryShare.toFixed(4));
}

function runCuesUntil(time: number): void {
  const cues = scenario.value.cues;
  while (nextCueIndex < cues.length && cues[nextCueIndex].at <= time) {
    cues[nextCueIndex].run(stage);
    nextCueIndex += 1;
  }
}

/** Puts a library's scenario on the stage as it is before anything has happened. */
function loadScenario(index: number, library: number = libraryIndex.value): void {
  libraryIndex.value = library;
  scenarioIndex.value = index;
  transcript.value = [];
  promptText.value = '';
  isWorking.value = false;
  Object.assign(app, scenario.value.initialApp);
  actions.value = scenario.value.initialActions.slice(-MOST_PANEL_LINES);
  pointer.clickCount = 0;
  pulses.drive = 0;
  pulses.state = 0;
  isHandingOver.value = false;
  elapsed = 0;
  nextCueIndex = 0;
  showProgress();
  // The pointer waits where the new page puts it, which is known once the page is drawn
  void nextTick(() => movePointer('rest'));
}

/** The whole session at once: what a reader who asked for less motion, or paused, sees. */
function showFinishedSession(): void {
  runCuesUntil(Number.POSITIVE_INFINITY);
  // A still shows where things ended up, not something on its way there
  pulses.drive = 0;
  pulses.state = 0;
  elapsed = scenario.value.duration;
  showProgress();
  // The cues pointed at things that were not drawn yet; point again now that they are
  void nextTick(() => movePointer(scenario.value.finalPointerTarget));
}

function onFrame(time: number): void {
  frameHandle = requestAnimationFrame(onFrame);
  elapsed += Math.min(time - lastFrameTime, LONGEST_FRAME_MILLISECONDS);
  lastFrameTime = time;
  runCuesUntil(elapsed);
  showProgress();

  const duration = scenario.value.duration;
  if (elapsed >= duration) {
    isHandingOver.value = true;
  }
  if (elapsed >= duration + HANDOVER_MILLISECONDS) {
    loadNextScenario();
  }
}

/**
 * The next session: the library's feature after its bug, then the next library's bug. The
 * replay moving on is not a pick: it never writes `pickedLibraryId`.
 */
function loadNextScenario(): void {
  const nextScenario = scenarioIndex.value + 1;
  if (nextScenario < scenarios.value.length) {
    loadScenario(nextScenario);
    return;
  }
  loadScenario(0, (libraryIndex.value + 1) % playbill.length);
}

watch(isRunning, (shouldRun) => {
  cancelAnimationFrame(frameHandle);
  if (shouldRun) {
    lastFrameTime = performance.now();
    frameHandle = requestAnimationFrame(onFrame);
  }
});

function selectScenario(index: number, library: number = libraryIndex.value): void {
  loadScenario(index, library);
  if (isPausedByUser.value) {
    showFinishedSession();
  }
}

/** A click on a library: its bug goes on stage, and the rest of the page follows the pick. */
function selectLibrary(id: string): void {
  pickLibrary(id);
  showLibrary(id);
}

function showLibrary(id: string): void {
  const index = playbill.findIndex((entry) => entry.library.id === id);
  if (index === -1 || (index === libraryIndex.value && scenarioIndex.value === 0 && nextCueIndex === 0)) {
    return;
  }
  selectScenario(0, index);
}

// A library picked elsewhere on the page (its code section) is put on stage here too
watch(pickedLibraryId, (id) => {
  if (hasPicker && id !== undefined && id !== libraryOnStage.value.id) {
    showLibrary(id);
  }
});

function togglePause(): void {
  if (isPausedByUser.value && nextCueIndex >= scenario.value.cues.length) {
    // Paused on a finished session: play starts it from the beginning
    loadScenario(scenarioIndex.value);
  }
  isPausedByUser.value = !isPausedByUser.value;
}

// ----------------------------------------------------------------- the arrows

const stageElement = ref<HTMLElement>();
const consoleBox = ref<HTMLElement>();
const browserBox = ref<HTMLElement>();

interface Point {
  x: number;
  y: number;
}

const links = reactive({
  drivePath: '',
  statePath: '',
  driveLabel: { x: 0, y: 0 } as Point,
  stateLabel: { x: 0, y: 0 } as Point,
  isStacked: false,
  isReady: false,
});

/** How far short of a window an arrow stops, so its head sits clear of the edge. */
const ARROW_GAP = 9;

function curve(start: Point, startHandle: Point, endHandle: Point, end: Point): string {
  return `M${start.x} ${start.y}C${startHandle.x} ${startHandle.y} ${endHandle.x} ${endHandle.y} ${end.x} ${end.y}`;
}

/** The point half way along a curve drawn by `curve()`. */
function middleOf(start: Point, startHandle: Point, endHandle: Point, end: Point): Point {
  return {
    x: (start.x + 3 * startHandle.x + 3 * endHandle.x + end.x) / 8,
    y: (start.y + 3 * startHandle.y + 3 * endHandle.y + end.y) / 8,
  };
}

function measureLinks(): void {
  const stageBox = stageElement.value;
  const consoleElement = consoleBox.value;
  const browserElement = browserBox.value;
  if (stageBox === undefined || consoleElement === undefined || browserElement === undefined) {
    return;
  }
  // offset* is where layout put a window, whatever its entrance animation is doing to it
  const agent = {
    left: consoleElement.offsetLeft,
    right: consoleElement.offsetLeft + consoleElement.offsetWidth,
    top: consoleElement.offsetTop,
    bottom: consoleElement.offsetTop + consoleElement.offsetHeight,
  };
  const page = {
    left: browserElement.offsetLeft,
    right: browserElement.offsetLeft + browserElement.offsetWidth,
    top: browserElement.offsetTop,
    bottom: browserElement.offsetTop + browserElement.offsetHeight,
  };
  links.isStacked = page.top >= agent.bottom;

  if (links.isStacked) {
    // One window above the other: two short arrows in the gap between them, one near
    // each side, each with its label beside it (the labels sit on two lines, so they
    // pass each other however narrow the screen is)
    const width = stageBox.offsetWidth;
    const middle = (agent.bottom + page.top) / 2;
    const driveX = width - 26;
    const stateX = 26;
    links.drivePath = `M${driveX} ${agent.bottom + 3}L${driveX} ${page.top - ARROW_GAP}`;
    links.statePath = `M${stateX} ${page.top - 3}L${stateX} ${agent.bottom + ARROW_GAP}`;
    links.driveLabel = { x: driveX - 14, y: middle + 14 };
    links.stateLabel = { x: stateX + 14, y: middle - 14 };
    links.isReady = true;
    return;
  }

  // Down: out of the bottom of the console, round to the right-hand edge of the browser
  const driveStart = { x: agent.right - 58, y: agent.bottom + 3 };
  const driveEnd = { x: page.right + ARROW_GAP, y: page.top + (page.bottom - page.top) * 0.6 };
  const driveStartHandle = { x: driveStart.x, y: driveStart.y + (driveEnd.y - driveStart.y) * 0.82 };
  const driveEndHandle = { x: driveEnd.x + (driveStart.x - driveEnd.x) * 0.72, y: driveEnd.y };
  links.drivePath = curve(driveStart, driveStartHandle, driveEndHandle, driveEnd);
  links.driveLabel = middleOf(driveStart, driveStartHandle, driveEndHandle, driveEnd);

  // Up: out of the top of the browser, round to the left-hand edge of the console
  const stateStart = { x: page.left + 62, y: page.top - 3 };
  const stateEnd = { x: agent.left - ARROW_GAP, y: agent.top + 60 };
  const stateStartHandle = { x: stateStart.x, y: stateStart.y - (stateStart.y - stateEnd.y) * 0.82 };
  const stateEndHandle = { x: stateEnd.x - (stateEnd.x - stateStart.x) * 0.72, y: stateEnd.y };
  links.statePath = curve(stateStart, stateStartHandle, stateEndHandle, stateEnd);
  links.stateLabel = middleOf(stateStart, stateStartHandle, stateEndHandle, stateEnd);
  links.isReady = true;
}

function placeAt(point: Point): { left: string; top: string } {
  return { left: `${point.x}px`, top: `${point.y}px` };
}

// --------------------------------------------------------------------- set up

let stopWatchingPage: (() => void) | undefined;

onMounted(() => {
  const resizeObserver = new ResizeObserver(() => {
    measureLinks();
    // The page under the pointer has a new size; a still has nothing coming to move it
    if (isPausedByUser.value) {
      movePointer(nextCueIndex === 0 ? 'rest' : scenario.value.finalPointerTarget);
    }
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

  measureLinks();
  loadScenario(0);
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
    class="rs-scene"
    :class="{ 'is-handing-over': isHandingOver, 'skips-entrance': skipsEntrance }"
  >
    <p class="visually-hidden">
      An animation of two windows. In one, a coding agent is asked to find a bug or to build a
      feature. It clicks through an app in the other window, a browser, then reads from the
      Rocket State MCP server which state each click changed and where the change came from,
      and answers from that. The app keeps its state in {{ libraryOnStage.name }}.
    </p>

    <div ref="stageElement" class="rs-scene-stage" aria-hidden="true">
      <div ref="consoleBox" class="rs-scene-window is-console" :data-assistant="scenario.assistant">
        <AgentConsole
          :assistant="scenario.assistant"
          :assistant-name="scenario.assistantName"
          :task-name="scenario.taskName"
          :transcript="transcript"
          :prompt-text="promptText"
          :is-working="isWorking"
        />
      </div>

      <div ref="browserBox" class="rs-scene-window is-browser">
        <AppBrowser
          ref="browser"
          :assistant="scenario.assistant"
          :assistant-name="scenario.assistantName"
          :app="app"
          :actions="actions"
          :panel-title="scenario.panelTitle"
          :pointer="pointer"
        />
      </div>

      <svg v-if="links.isReady" class="rs-scene-links">
        <defs>
          <marker
            id="rs-scene-arrow"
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
        <path class="rs-scene-link" :d="links.drivePath" marker-end="url(#rs-scene-arrow)" />
        <path class="rs-scene-link" :d="links.statePath" marker-end="url(#rs-scene-arrow)" />
        <path
          v-if="pulses.drive > 0"
          :key="`drive-${pulses.drive}`"
          class="rs-scene-comet"
          :d="links.drivePath"
          pathLength="100"
        />
        <path
          v-if="pulses.state > 0"
          :key="`state-${pulses.state}`"
          class="rs-scene-comet is-state"
          :d="links.statePath"
          pathLength="100"
        />
      </svg>

      <template v-if="links.isReady">
        <span
          class="rs-scene-label is-drive"
          :class="{ 'is-beside': links.isStacked }"
          :style="placeAt(links.driveLabel)"
        >
          clicks and types
        </span>
        <span
          class="rs-scene-label is-state"
          :class="{ 'is-beside': links.isStacked }"
          :style="placeAt(links.stateLabel)"
        >
          <i />
          what changed, and why
        </span>
      </template>
    </div>

    <div ref="controls" class="rs-scene-controls" :class="{ 'has-picker': hasPicker }">
      <LibraryPicker
        v-if="hasPicker"
        class="rs-scene-picker"
        :libraries="LIBRARIES"
        :selected-id="libraryOnStage.id"
        @select="selectLibrary"
      />
      <div class="rs-scene-tabs" role="group" aria-label="Session to replay">
        <button
          v-for="(option, index) in scenarios"
          :key="option.id"
          type="button"
          class="rs-scene-tab"
          :class="{ 'is-active': index === scenarioIndex }"
          :aria-pressed="index === scenarioIndex"
          @click="selectScenario(index)"
        >
          <AssistantMark :assistant="option.assistant" />
          <span>
            <b>{{ option.taskName }}</b>
            with {{ option.assistantName }}
          </span>
          <span class="rs-scene-progress"><i /></span>
        </button>
      </div>
      <button
        type="button"
        class="rs-scene-toggle"
        :aria-label="isPausedByUser ? 'Play the animation' : 'Pause the animation'"
        @click="togglePause"
      >
        <svg v-if="isPausedByUser" viewBox="0 0 12 12"><path d="M3.4 1.9v8.2L10 6Z" /></svg>
        <svg v-else viewBox="0 0 12 12"><path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" /></svg>
      </button>
    </div>

    <p class="rs-scene-note">
      A replay of a real run: every result is what
      <a :href="withBase('/learn/practice/mcp')"><code>npx rocket-state mcp</code></a>
      returned for this shop, built with {{ libraryOnStage.name }}.
    </p>
  </div>
</template>

<style scoped>
.rs-scene {
  --scene-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06), 0 14px 30px -10px rgba(22, 24, 28, 0.22),
    0 40px 70px -30px rgba(22, 24, 28, 0.3);
  width: 100%;
  max-width: 680px;
  margin: 0 auto;
}

.dark .rs-scene {
  --scene-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.03), 0 18px 40px -12px rgba(0, 0, 0, 0.7),
    0 40px 80px -30px rgba(0, 0, 0, 0.8);
}

/* ------------------------------------------------------------- the two windows */

.rs-scene-stage {
  position: relative;
  height: 580px;
}

.rs-scene-window {
  position: absolute;
  border-radius: 14px;
  box-shadow: var(--scene-shadow);
  animation: rs-scene-rise 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

.rs-scene-window.is-console {
  right: 0;
  top: 0;
  width: 64%;
  height: 318px;
  animation-delay: 0.15s;
}

.rs-scene-window.is-browser {
  left: 0;
  top: 292px;
  width: 73%;
  height: 288px;
  z-index: 1;
  animation-delay: 0.3s;
}

/* Back on the home page after seeing it: nothing arrives a second time */
.rs-scene.skips-entrance .rs-scene-window,
.rs-scene.skips-entrance .rs-scene-links,
.rs-scene.skips-entrance .rs-scene-label,
.rs-scene.skips-entrance .rs-scene-controls,
.rs-scene.skips-entrance .rs-scene-note {
  animation: none;
}

@keyframes rs-scene-rise {
  from {
    opacity: 0;
    transform: translateY(22px) scale(0.985);
  }
}

/* The finished session dims for a moment before the next one takes the stage */
.rs-scene-window :deep(.rs-console-lines),
.rs-scene-window :deep(.rs-shop),
.rs-scene-window :deep(.rs-devtools-list) {
  transition: opacity 0.35s ease;
}

.rs-scene.is-handing-over .rs-scene-window :deep(.rs-console-lines),
.rs-scene.is-handing-over .rs-scene-window :deep(.rs-shop),
.rs-scene.is-handing-over .rs-scene-window :deep(.rs-devtools-list) {
  opacity: 0;
}

/* ------------------------------------------------------------------ the arrows */

.rs-scene-links {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
  z-index: 2;
  color: var(--rs-text-ghost);
  animation: rs-scene-appear 0.6s ease 0.95s both;
}

.rs-scene-links marker path {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-scene-link {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-dasharray: 2 7;
  animation: rs-scene-march 0.9s linear infinite;
}

/* The dashes walk the way the arrow points */
@keyframes rs-scene-march {
  to {
    stroke-dashoffset: -9;
  }
}

/* Something travelling along an arrow: one bright stroke, start to end */
.rs-scene-comet {
  fill: none;
  stroke: var(--rs-ink);
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-dasharray: 16 200;
  stroke-dashoffset: 16;
  animation: rs-scene-travel 0.95s cubic-bezier(0.45, 0.05, 0.3, 1) both;
}

.rs-scene-comet.is-state {
  stroke: var(--rs-orange);
  stroke-width: 3;
  filter: drop-shadow(0 0 5px rgba(246, 130, 31, 0.7));
}

@keyframes rs-scene-travel {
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

@keyframes rs-scene-appear {
  from {
    opacity: 0;
  }
}

.rs-scene-label {
  position: absolute;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transform: translate(-50%, -50%);
  padding: 3px 9px;
  border: 1px solid var(--rs-border);
  border-radius: 999px;
  background: var(--rs-paper);
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--rs-text-muted);
  white-space: nowrap;
  animation: rs-scene-appear 0.6s ease 1.05s both;
}

/* Beside its arrow instead of on it: to the right of the one on the left, and the other way round */
.rs-scene-label.is-state.is-beside {
  transform: translate(0, -50%);
}

.rs-scene-label.is-drive.is-beside {
  transform: translate(-100%, -50%);
}

.rs-scene-label.is-state {
  border-color: rgba(246, 130, 31, 0.5);
  color: var(--rs-text);
}

.rs-scene-label i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-orange);
}

/* ---------------------------------------------------------------- the controls */

.rs-scene-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 22px;
  animation: rs-scene-appear 0.6s ease 0.9s both;
}

/* With the row of libraries: the row above, the two sessions and the pause button under it */
.rs-scene-controls.has-picker {
  flex-wrap: wrap;
  row-gap: 12px;
}

.rs-scene-picker {
  flex: 1 1 100%;
  min-width: 0;
}

/* (The row may run past the column's edges on a phone: the sessions start a line of their own) */
.rs-scene-controls.has-picker .rs-scene-tabs {
  flex-basis: calc(100% - 48px);
}

.rs-scene-tabs {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.rs-scene-tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 12px 11px;
  border: 1px solid var(--rs-border);
  border-radius: 10px;
  background: var(--rs-paper);
  color: var(--rs-text-faint);
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  transition:
    border-color 0.2s ease,
    color 0.2s ease;
}

.rs-scene-tab b {
  display: block;
  font-weight: 600;
  font-size: 13px;
  color: var(--rs-text-muted);
  transition: color 0.2s ease;
}

.rs-scene-tab:hover {
  border-color: var(--rs-border-strong);
}

.rs-scene-tab.is-active {
  border-color: var(--rs-border-strong);
}

.rs-scene-tab.is-active b,
.rs-scene-tab:hover b {
  color: var(--rs-text);
}

.rs-scene-tab .rs-assistant-mark {
  width: 20px;
  height: 20px;
  color: var(--rs-text);
  opacity: 0.55;
  transition: opacity 0.2s ease;
}

.rs-scene-tab.is-active .rs-assistant-mark,
.rs-scene-tab:hover .rs-assistant-mark {
  opacity: 1;
}

.rs-scene-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--rs-border);
  opacity: 0;
}

.rs-scene-tab.is-active .rs-scene-progress {
  opacity: 1;
}

.rs-scene-progress i {
  display: block;
  height: 100%;
  background: var(--rs-orange);
  transform-origin: left center;
  transform: scaleX(var(--rs-scene-progress, 0));
}

.rs-scene-toggle {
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

.rs-scene-toggle:hover {
  border-color: var(--rs-ink);
  color: var(--rs-text);
}

.rs-scene-toggle svg {
  width: 12px;
  height: 12px;
  fill: currentColor;
}

.rs-scene-tab:focus-visible,
.rs-scene-toggle:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-scene-note {
  margin: 12px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-text-faint);
  animation: rs-scene-appear 0.6s ease 1s both;
}

.rs-scene-note a {
  color: var(--rs-text-muted);
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 3px;
}

.rs-scene-note a:hover {
  color: var(--rs-text);
  text-decoration-color: var(--rs-text);
}

.rs-scene-note code {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
}

/* ---------------------------------------------------------------- small screens */

@media (max-width: 560px) {
  .rs-scene-stage {
    height: auto;
    display: flex;
    flex-direction: column;
    gap: 78px;
  }

  .rs-scene-window {
    position: relative;
    width: 100% !important;
  }

  .rs-scene-window.is-console {
    height: 312px;
  }

  .rs-scene-window.is-browser {
    top: 0;
    height: 378px;
  }

  .rs-scene-tab {
    padding: 8px 10px 10px;
  }

  .rs-scene-tab .rs-assistant-mark {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-scene-comet {
    display: none;
  }

  .rs-scene-window,
  .rs-scene-links,
  .rs-scene-link,
  .rs-scene-label,
  .rs-scene-controls,
  .rs-scene-note {
    animation: none;
  }
}
</style>
