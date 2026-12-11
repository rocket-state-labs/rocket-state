<script setup lang="ts">
/**
 * A coding agent at work on one library's app, replayed on one clock as the hero's scenes are:
 * the app's screen and its store side by side, the session the store reports to, and the
 * agent's window, which calls the tools and says what it found. The script is the library's
 * (`replay/replayScript.ts`); a page names the component `defineAgentReplay()` makes of it.
 *
 * It moves only while it is on screen and the tab is visible, and starts again after a pause.
 * A reader who asked for less motion gets the finished session as a still, and a play button.
 */
import { withBase } from 'vitepress';
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import LibraryLogo from '../components/LibraryLogo.vue';
import { useInView } from '../components/useInView';
import AgentConsole from '../landing/scene/AgentConsole.vue';
import { toResultRow } from '../landing/scene/scenarios';
import type { EventRow, RichText, TranscriptItem } from '../landing/scene/scenarios';
import { libraryOf } from '../libraries/libraries';
import { createReplayCues, type AgentReplayScript, type ReplayStage } from './replay/replayScript';
import { useHubReveal } from './useHubReveal';

const props = defineProps<{ script: AgentReplayScript }>();

const site = libraryOf(props.script.library);
/** The label and path the card shows: the script's, or those the last report named. */
const shownLabel = ref(props.script.label);
const shownPath = ref(props.script.card.store.path);
const eventType = computed(() => `${props.script.source}/${shownLabel.value}`);
const { cues, duration } = createReplayCues(props.script.steps);

// ------------------------------------------------------------------ the stage

const card = reactive({
  screenValue: props.script.card.screen.value,
  storeValue: props.script.card.store.value,
  action: '',
  origin: '',
  flag: '',
  reportCount: 0,
});
/** A badge holds a number or a word; what is longer reads as text, and wraps. */
const LONGEST_BADGE = 10;
const isScreenText = computed(() => {
  const form = props.script.card.screen.form;
  return form === undefined ? card.screenValue.length > LONGEST_BADGE : form === 'text';
});

/** Each store is reported as it is connected: the session holds those events (as many as the script says) before anything happens. */
const FIRST_REPORT_COUNT = props.script.reportsHeldAtStart ?? 1;
const session = reactive({ heldCount: FIRST_REPORT_COUNT, isConnected: false });
const transcript = ref<TranscriptItem[]>([]);
const promptText = ref('');
const isWorking = ref(false);
const toolInUse = ref('');
const agentPulse = ref(0);
const screenPulse = ref(0);

function findTool(id: string) {
  return transcript.value.find((item) => item.id === id && item.kind === 'tool');
}

const stage: ReplayStage = {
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
    const tool = findTool(id);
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
  report(change) {
    card.storeValue = change.value;
    if (change.label !== undefined) {
      shownLabel.value = change.label;
      shownPath.value = change.path ?? change.label;
    }
    card.action = change.action ?? '';
    card.origin = change.origin ?? '';
    card.flag = change.flag ?? '';
    card.reportCount += 1;
    if (change.screen !== undefined && change.screen !== card.screenValue) {
      card.screenValue = change.screen;
      screenPulse.value += 1;
    }
  },
  holdEvent() {
    session.heldCount += 1;
  },
  reload() {
    // A new session: the server holds the store's first report, and nothing before it
    session.heldCount = FIRST_REPORT_COUNT;
    card.storeValue = props.script.card.store.value;
    card.screenValue = props.script.card.screen.value;
    card.action = '';
    card.origin = '';
    card.flag = '';
    shownLabel.value = props.script.label;
    shownPath.value = props.script.card.store.path;
  },
  finishTurn() {
    isWorking.value = false;
  },
};

// ------------------------------------------------------------------ the clock

const root = ref<HTMLElement>();
const controls = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useHubReveal('agent-replay', root);
const isInView = useInView(root, 0.25);
const isMounted = ref(false);
const isTabHidden = ref(false);
const isPausedByUser = ref(false);
const isHandingOver = ref(false);

const isRunning = computed(
  () => isMounted.value && isInView.value && !isTabHidden.value && !isPausedByUser.value,
);

const HANDOVER_MILLISECONDS = 420;
const LONGEST_FRAME_MILLISECONDS = 64;
let elapsed = 0;
let nextCueIndex = 0;
let lastFrameTime = 0;
let frameHandle = 0;

function showProgress(): void {
  controls.value?.style.setProperty('--rs-replay-progress', Math.min(1, elapsed / duration).toFixed(4));
}

function runCuesUntil(time: number): void {
  while (nextCueIndex < cues.length && cues[nextCueIndex].at <= time) {
    cues[nextCueIndex].run(stage);
    nextCueIndex += 1;
  }
}

function loadReplay(): void {
  card.screenValue = props.script.card.screen.value;
  card.storeValue = props.script.card.store.value;
  card.action = '';
  card.origin = '';
  card.flag = '';
  card.reportCount = 0;
  shownLabel.value = props.script.label;
  shownPath.value = props.script.card.store.path;
  session.heldCount = FIRST_REPORT_COUNT;
  session.isConnected = true;
  transcript.value = [];
  promptText.value = '';
  isWorking.value = false;
  toolInUse.value = '';
  agentPulse.value = 0;
  screenPulse.value = 0;
  isHandingOver.value = false;
  elapsed = 0;
  nextCueIndex = 0;
  showProgress();
}

/** The whole session at once: what a reader who asked for less motion sees. */
function showFinishedSession(): void {
  runCuesUntil(Number.POSITIVE_INFINITY);
  card.reportCount = 0;
  agentPulse.value = 0;
  screenPulse.value = 0;
  elapsed = duration;
  showProgress();
}

function onFrame(time: number): void {
  frameHandle = requestAnimationFrame(onFrame);
  elapsed += Math.min(time - lastFrameTime, LONGEST_FRAME_MILLISECONDS);
  lastFrameTime = time;
  runCuesUntil(elapsed);
  showProgress();
  if (elapsed >= duration) {
    isHandingOver.value = true;
  }
  if (elapsed >= duration + HANDOVER_MILLISECONDS) {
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
  if (isPausedByUser.value && nextCueIndex >= cues.length) {
    loadReplay();
  }
  isPausedByUser.value = !isPausedByUser.value;
}

let stopWatchingTab: (() => void) | undefined;

onMounted(() => {
  const onVisibilityChange = (): void => {
    isTabHidden.value = document.hidden;
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  stopWatchingTab = () => document.removeEventListener('visibilitychange', onVisibilityChange);
  loadReplay();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    isPausedByUser.value = true;
    showFinishedSession();
  }
  isMounted.value = true;
});

onBeforeUnmount(() => {
  cancelAnimationFrame(frameHandle);
  stopWatchingTab?.();
});
</script>

<template>
  <div
    ref="root"
    class="rs-visual vp-raw rs-bay rs-hub-replay rs-reveal"
    :class="{
      'is-revealed': isRevealed,
      'was-revealed': wasSeenBefore,
      'is-handing-over': isHandingOver,
      'is-paused': isPausedByUser,
    }"
  >
    <p class="visually-hidden">{{ script.description }}</p>

    <div class="rs-hub-replay-stage" aria-hidden="true">
      <div class="rs-hub-replay-cards rs-rise">
        <div class="rs-hub-replay-card is-screen">
          <span class="rs-hub-replay-card-head"><i class="rs-hub-replay-screen-dot" />{{ script.appName }}, on screen</span>
          <span class="rs-hub-replay-screen">
            <span>{{ script.card.screen.name }}</span>
            <b
              :key="`screen-${screenPulse}`"
              :class="{ 'is-new': screenPulse > 0, 'is-text': isScreenText }"
              >{{ card.screenValue }}</b
            >
          </span>
        </div>
        <div class="rs-hub-replay-card is-store" :class="{ 'is-changed': card.action !== '' || card.origin !== '' }">
          <i v-if="card.reportCount > 0" :key="card.reportCount" class="rs-hub-replay-glow" />
          <span class="rs-hub-replay-card-head">
            <LibraryLogo :id="site.logo" />
            <span>{{ site.name }}</span>
            <code>{{ eventType }}</code>
          </span>
          <span class="rs-hub-replay-value">
            <span>{{ shownPath }}</span>
            <b :key="card.storeValue">{{ card.storeValue }}</b>
          </span>
          <Transition name="rs-hub-replay-pop">
            <span
              v-if="card.action !== '' || card.origin !== ''"
              :key="card.reportCount"
              class="rs-hub-replay-pills"
            >
              <span v-if="card.origin !== ''" class="rs-hub-replay-action is-origin">
                <i>origin</i> {{ card.origin }}
              </span>
              <span v-if="card.action !== ''" class="rs-hub-replay-action">{{ card.action }}</span>
              <span v-if="card.flag !== ''" class="rs-hub-replay-flag">{{ card.flag }}</span>
            </span>
          </Transition>
        </div>
      </div>

      <div class="rs-hub-replay-wire is-store rs-rise" style="--rs-rise-order: 0.5">
        <i v-if="card.reportCount > 0" :key="card.reportCount" class="rs-hub-replay-comet" />
      </div>

      <div class="rs-hub-replay-session rs-rise" style="--rs-rise-order: 1">
        <span class="rs-hub-replay-server"><i />rocket-state mcp</span>
        <span class="rs-hub-replay-app"><i>app</i> "{{ script.appName }}"</span>
        <span class="rs-hub-replay-count">
          <i>eventsHeld</i> <b :key="session.heldCount" :class="{ 'is-counting': session.heldCount > 0 }">{{ session.heldCount }}</b>
        </span>
      </div>

      <div class="rs-hub-replay-wire is-agent rs-rise" style="--rs-rise-order: 1.5">
        <i v-if="agentPulse > 0" :key="agentPulse" class="rs-hub-replay-comet is-up" />
        <span class="rs-hub-replay-tool" :class="{ 'is-calling': toolInUse !== '' }">
          <i />
          <Transition name="rs-hub-replay-swap" mode="out-in">
            <span :key="toolInUse">{{ toolInUse === '' ? 'the agent reads the session' : toolInUse }}</span>
          </Transition>
        </span>
      </div>

      <div class="rs-hub-replay-console rs-rise" style="--rs-rise-order: 2">
        <AgentConsole
          :assistant="script.assistant"
          :assistant-name="script.assistantName"
          :task-name="script.taskName"
          :transcript="transcript"
          :prompt-text="promptText"
          :is-working="isWorking"
        />
      </div>
    </div>

    <div ref="controls" class="rs-hub-replay-controls rs-rise" style="--rs-rise-order: 2.5">
      <div class="rs-hub-replay-caption">
        <span>
          <b>{{ script.caption.title }}</b>
          {{ script.caption.text }}
        </span>
        <span class="rs-hub-replay-progress"><i /></span>
      </div>
      <button
        type="button"
        class="rs-hub-replay-toggle"
        :aria-label="isPausedByUser ? 'Play the animation' : 'Pause the animation'"
        @click="togglePause"
      >
        <svg v-if="isPausedByUser" viewBox="0 0 12 12"><path d="M3.4 1.9v8.2L10 6Z" /></svg>
        <svg v-else viewBox="0 0 12 12"><path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" /></svg>
      </button>
    </div>

    <p class="rs-hub-replay-note">
      A replay, not a recording. The tools, events and fields are the ones
      <a :href="withBase('/reference/mcp#tools')"><code>npx rocket-state mcp</code></a>
      returned for this app's store.
    </p>
  </div>
</template>

<style scoped>
.rs-hub-replay {
  --replay-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06), 0 14px 30px -10px rgba(22, 24, 28, 0.22),
    0 40px 70px -30px rgba(22, 24, 28, 0.3);
}

.dark .rs-hub-replay {
  --replay-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.03), 0 18px 40px -12px rgba(0, 0, 0, 0.7),
    0 40px 80px -30px rgba(0, 0, 0, 0.8);
}

.rs-hub-replay-stage {
  display: flex;
  flex-direction: column;
}

/* ------------------------------------------------------- the screen, the store */

.rs-hub-replay-cards {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: 14px;
}

.rs-hub-replay-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
  padding: 11px 13px 12px;
  border: 1px solid var(--rs-border);
  border-radius: 12px;
  background: var(--rs-paper);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.05),
    0 10px 22px -14px rgba(22, 24, 28, 0.3);
  transition: border-color 0.4s ease;
}

.dark .rs-hub-replay-card {
  box-shadow: 0 12px 26px -16px rgba(0, 0, 0, 0.8);
}

.rs-hub-replay-card.is-changed {
  border-color: rgba(246, 130, 31, 0.45);
}

.rs-hub-replay-card-head {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  color: var(--rs-text);
  white-space: nowrap;
}

.rs-hub-replay-card-head :deep(.rs-library-logo) {
  flex: none;
  margin: 0;
}

.rs-hub-replay-card-head code {
  margin-left: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  font-weight: 400;
  color: var(--rs-orange-deep);
}

.rs-hub-replay-card.is-screen .rs-hub-replay-card-head {
  font-family: var(--rs-font-body);
  font-size: 12px;
  font-weight: 500;
  color: var(--rs-text-faint);
}

.rs-hub-replay-screen-dot {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--rs-text-ghost);
}

.rs-hub-replay-screen,
.rs-hub-replay-value {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  padding-top: 8px;
  border-top: 1px dashed var(--rs-border);
}

.rs-hub-replay-screen span {
  font-size: 13px;
  color: var(--rs-text-muted);
}

.rs-hub-replay-screen b {
  display: inline-grid;
  place-items: center;
  min-width: 26px;
  height: 22px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--rs-ink);
  font-family: var(--rs-font-mono);
  font-size: 12px;
  font-weight: 600;
  color: var(--rs-paper);
}

.rs-hub-replay-screen b.is-text {
  display: block;
  min-width: 0;
  height: auto;
  padding: 0;
  border-radius: 0;
  background: transparent;
  font-family: var(--rs-font-body);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--rs-text);
  text-align: right;
  overflow-wrap: anywhere;
}

/* A long value takes the room it needs, and wraps */
.rs-hub-replay-value b {
  min-width: 0;
  max-width: 70%;
  white-space: normal;
  overflow-wrap: anywhere;
  text-align: right;
}

/* A pill that does not fit beside the others goes under them */
.rs-hub-replay-pills {
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: calc(100% - 20px);
}

.rs-hub-replay-screen b.is-new {
  animation: rs-hub-replay-bump 0.6s cubic-bezier(0.3, 1.6, 0.5, 1);
}

@keyframes rs-hub-replay-bump {
  from {
    transform: scale(0.6);
  }
}

.rs-hub-replay-value {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-text-faint);
  white-space: nowrap;
}

.rs-hub-replay-value > span {
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-hub-replay-value b {
  flex: none;
  padding: 0 5px;
  border-radius: 4px;
  font-weight: 500;
  color: var(--rs-text);
  animation: rs-hub-replay-flash 1.2s ease;
}

@keyframes rs-hub-replay-flash {
  0%,
  35% {
    background: var(--rs-orange-soft);
    color: var(--rs-orange-deep);
  }
}

.rs-hub-replay-glow {
  position: absolute;
  inset: -1px;
  border: 1px solid var(--rs-orange);
  border-radius: 12px;
  box-shadow: 0 0 0 4px rgba(246, 130, 31, 0.16);
  pointer-events: none;
  animation: rs-hub-replay-glow 1.1s ease both;
}

@keyframes rs-hub-replay-glow {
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

/* The action the store reported with its state, and its mark, pinned to the card */
.rs-hub-replay-pills {
  position: absolute;
  top: -10px;
  right: 10px;
  display: flex;
  gap: 5px;
}

.rs-hub-replay-action,
.rs-hub-replay-flag {
  padding: 1px 8px;
  border: 1px solid rgba(246, 130, 31, 0.55);
  border-radius: 999px;
  background: var(--rs-paper);
  font-family: var(--rs-font-mono);
  font-size: 10px;
  line-height: 15px;
  color: var(--rs-orange-deep);
  white-space: nowrap;
}

.rs-hub-replay-action.is-origin i {
  font-style: normal;
  color: var(--rs-text-faint);
}

.rs-hub-replay-flag {
  border-color: var(--rs-orange);
  background: var(--rs-orange);
  color: #1a1206;
}

.rs-hub-replay-pop-enter-active {
  transition:
    opacity 0.3s ease,
    transform 0.45s cubic-bezier(0.3, 1.6, 0.5, 1);
}

.rs-hub-replay-pop-enter-from {
  opacity: 0;
  transform: translateY(5px) scale(0.85);
}

.rs-hub-replay-pop-leave-active {
  display: none;
}

/* ------------------------------------------------------------------ the wires */

.rs-hub-replay-wire {
  position: relative;
  height: 34px;
}

.rs-hub-replay-wire::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1.6px dashed var(--rs-text-ghost);
}

/* The store's wire runs down from the middle of its card */
.rs-hub-replay-wire.is-store::before,
.rs-hub-replay-wire.is-store .rs-hub-replay-comet {
  left: calc(40% + 7px + (60% - 7px) / 2);
}

.rs-hub-replay-wire.is-agent {
  height: 46px;
}

.rs-hub-replay-wire.is-agent::before,
.rs-hub-replay-wire.is-agent .rs-hub-replay-comet {
  left: 50%;
}

.rs-hub-replay-comet {
  position: absolute;
  top: 0;
  width: 3px;
  height: 16px;
  margin-left: -0.7px;
  border-radius: 3px;
  background: linear-gradient(180deg, transparent, var(--rs-orange));
  box-shadow: 0 0 8px rgba(246, 130, 31, 0.7);
  animation: rs-hub-replay-down 0.64s cubic-bezier(0.45, 0.05, 0.3, 1) both;
}

.rs-hub-replay-comet.is-up {
  background: linear-gradient(0deg, transparent, var(--rs-orange));
  animation-name: rs-hub-replay-up;
}

@keyframes rs-hub-replay-down {
  from {
    top: -4px;
    opacity: 0;
  }
  20%,
  80% {
    opacity: 1;
  }
  to {
    top: calc(100% - 12px);
    opacity: 0;
  }
}

@keyframes rs-hub-replay-up {
  from {
    top: calc(100% - 12px);
    opacity: 0;
  }
  20%,
  80% {
    opacity: 1;
  }
  to {
    top: -4px;
    opacity: 0;
  }
}

.rs-hub-replay-tool {
  position: absolute;
  top: 50%;
  left: 50%;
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

.rs-hub-replay-tool i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-text-ghost);
  transition: background-color 0.3s ease;
}

.rs-hub-replay-tool.is-calling {
  border-color: rgba(246, 130, 31, 0.5);
  color: var(--rs-text);
}

.rs-hub-replay-tool.is-calling i {
  background: var(--rs-orange);
}

.rs-hub-replay-swap-enter-active,
.rs-hub-replay-swap-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.rs-hub-replay-swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.rs-hub-replay-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* ---------------------------------------------------------------- the session */

.rs-hub-replay-session {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 9px 13px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 12px;
  background: var(--rs-panel);
  box-shadow: var(--replay-shadow);
  font-family: var(--rs-font-mono);
  font-size: 11px;
  line-height: 18px;
  color: var(--rs-panel-label);
  white-space: nowrap;
}

.rs-hub-replay-server {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--rs-panel-bright);
}

.rs-hub-replay-server i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-green);
  box-shadow: 0 0 0 3px rgba(47, 158, 98, 0.22);
}

.rs-hub-replay-app {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--rs-panel-text);
}

.rs-hub-replay-app i,
.rs-hub-replay-count i {
  font-style: normal;
  color: var(--rs-panel-label);
}

.rs-hub-replay-count b {
  display: inline-block;
  font-weight: 500;
  color: var(--rs-orange-light);
}

.rs-hub-replay-count b.is-counting {
  animation: rs-hub-replay-count 0.4s cubic-bezier(0.3, 1.6, 0.5, 1);
}

@keyframes rs-hub-replay-count {
  from {
    transform: translateY(-5px);
    opacity: 0;
  }
}

/* ------------------------------------------------------------------ the agent */

.rs-hub-replay-console {
  height: 330px;
  border-radius: 14px;
  box-shadow: var(--replay-shadow);
}

.rs-hub-replay-console :deep(.rs-console-lines),
.rs-hub-replay-cards {
  transition: opacity 0.35s ease;
}

.rs-hub-replay.is-handing-over .rs-hub-replay-console :deep(.rs-console-lines) {
  opacity: 0;
}

.rs-hub-replay.is-handing-over .rs-hub-replay-cards {
  opacity: 0.4;
}

/* --------------------------------------------------------------- the controls */

.rs-hub-replay-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 20px;
}

.rs-hub-replay-caption {
  position: relative;
  flex: 1;
  min-width: 0;
  padding: 9px 12px 11px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 10px;
  background: var(--rs-paper);
  color: var(--rs-text-faint);
  font-size: 12.5px;
  line-height: 1.35;
  overflow: hidden;
}

.rs-hub-replay-caption b {
  display: block;
  font-weight: 600;
  font-size: 13px;
  color: var(--rs-text);
}

.rs-hub-replay-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--rs-border);
}

.rs-hub-replay-progress i {
  display: block;
  height: 100%;
  background: var(--rs-orange);
  transform-origin: left center;
  transform: scaleX(var(--rs-replay-progress, 0));
}

.rs-hub-replay-toggle {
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

.rs-hub-replay-toggle:hover {
  border-color: var(--rs-ink);
  color: var(--rs-text);
}

.rs-hub-replay-toggle svg {
  width: 12px;
  height: 12px;
  fill: currentColor;
}

.rs-hub-replay-toggle:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-hub-replay-note {
  margin: 12px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-text-faint);
}

.rs-hub-replay-note a {
  color: var(--rs-text-muted);
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 3px;
}

.rs-hub-replay-note code {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
}

@media (max-width: 560px) {
  .rs-hub-replay-cards {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }

  .rs-hub-replay-wire.is-store::before,
  .rs-hub-replay-wire.is-store .rs-hub-replay-comet {
    left: 50%;
  }

  .rs-hub-replay-app {
    visibility: hidden;
  }

  .rs-hub-replay-console {
    height: 360px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-hub-replay-comet,
  .rs-hub-replay-glow {
    display: none;
  }

  .rs-hub-replay-value b,
  .rs-hub-replay-count b,
  .rs-hub-replay-screen b.is-new {
    animation: none;
  }
}
</style>
