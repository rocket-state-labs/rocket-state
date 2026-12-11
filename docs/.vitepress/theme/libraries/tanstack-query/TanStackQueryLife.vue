<script setup lang="ts">
/**
 * A query's life, drawn: the stations its `state` passes through (inactive, stale, fetching,
 * fresh, stale again, inactive, gone) on one rail, a light that travels along it, and under
 * it what the app did and the very event the agent read for that step (`queryLife.ts`, from a
 * recorded run). It plays once it is on screen, step after step, and starts again; each
 * station is a button that shows its step. A reader who asked for less motion gets the rail
 * still, every station lit, and picks the steps.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { describeChange, inlineValue } from '../../hub/eventText';
import { useHubReveal } from '../../hub/useHubReveal';
import { createSpring, isSpringAtRest, stepSpring } from '../../landing/spring';
import { QUERY_LIFE } from './queryLife';

/** How long each step stays before the next, and how long the last rests before the loop. */
const STEP_MILLISECONDS = 2600;
const REST_MILLISECONDS = 3600;

const root = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useHubReveal('query-life', root);

const stepIndex = ref(0);
const isPausedByUser = ref(false);
const prefersStillness = ref(false);
const isTabHidden = ref(false);
/** Where the light is on the rail: 0 at the first station, 1 at the last. */
const lightPosition = ref(0);

const step = computed(() => QUERY_LIFE[stepIndex.value]);
const lastIndex = QUERY_LIFE.length - 1;
const isPlaying = computed(
  () => hasArrived.value && !isPausedByUser.value && !prefersStillness.value && !isTabHidden.value,
);

const changes = computed(() => step.value.changes.map(describeChange));

/** The label, which every path starts with, written once in the caption: `…` stands for it. */
const LABEL_PATH = '["Queries [\\"orders\\"]"]';
function shortPath(path: string): string {
  return `…${path.slice(LABEL_PATH.length)}`;
}

let advanceTimer: ReturnType<typeof setTimeout> | undefined;
let frameHandle = 0;
const light = createSpring(0, 90, 15);

function scheduleNext(): void {
  clearTimeout(advanceTimer);
  if (!isPlaying.value) {
    return;
  }
  const wait = stepIndex.value === lastIndex ? REST_MILLISECONDS : STEP_MILLISECONDS;
  advanceTimer = setTimeout(() => {
    stepIndex.value = stepIndex.value === lastIndex ? 0 : stepIndex.value + 1;
  }, wait);
}

/** The light follows the step on a spring, as the home page's stage moves its parts. */
function moveLight(): void {
  cancelAnimationFrame(frameHandle);
  // (Still, the whole life is lit: the light rests at its end)
  light.target = prefersStillness.value ? 1 : stepIndex.value / lastIndex;
  if (prefersStillness.value || stepIndex.value === 0) {
    light.value = light.target;
    light.velocity = 0;
    lightPosition.value = light.value;
    return;
  }
  let previous = performance.now();
  const frame = (now: number): void => {
    let seconds = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    // (Small steps keep the spring steady whatever the frame rate)
    while (seconds > 0) {
      const slice = Math.min(seconds, 0.004);
      stepSpring(light, slice);
      seconds -= slice;
    }
    lightPosition.value = Math.min(Math.max(light.value, 0), 1);
    if (!isSpringAtRest(light)) {
      frameHandle = requestAnimationFrame(frame);
    }
  };
  frameHandle = requestAnimationFrame(frame);
}

function show(index: number): void {
  stepIndex.value = index;
  isPausedByUser.value = true;
}

function togglePause(): void {
  isPausedByUser.value = !isPausedByUser.value;
}

watch(stepIndex, () => {
  moveLight();
  scheduleNext();
});
watch(isPlaying, scheduleNext);

let stopWatchingTab: (() => void) | undefined;

onMounted(() => {
  prefersStillness.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersStillness.value) {
    // Still: the whole life is lit, and the step shown is the answer's
    stepIndex.value = 3;
    lightPosition.value = 1;
  }
  const onVisibilityChange = (): void => {
    isTabHidden.value = document.hidden;
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  stopWatchingTab = () => document.removeEventListener('visibilitychange', onVisibilityChange);
  scheduleNext();
});

onBeforeUnmount(() => {
  clearTimeout(advanceTimer);
  cancelAnimationFrame(frameHandle);
  stopWatchingTab?.();
});

function stationClass(index: number): Record<string, boolean> {
  return {
    'is-current': index === stepIndex.value,
    'is-passed': prefersStillness.value || index < stepIndex.value,
    'is-gone': QUERY_LIFE[index].ended === true,
  };
}

const description =
  'The life of the query ["orders"], as the agent read it: added and inactive, stale once its ' +
  'observer subscribes, fetching, fresh with its data, stale when staleTime passes, inactive ' +
  'when the list unmounts, and gone, its label ended, when gcTime passes.';
</script>

<template>
  <figure
    ref="root"
    class="rs-visual vp-raw rs-bay tq-life rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore, 'is-still': prefersStillness }"
    :style="{ '--tq-light': lightPosition }"
  >
    <p class="visually-hidden">{{ description }}</p>

    <div class="tq-life-head rs-rise">
      <span class="tq-life-key"><i />useQuery</span>
      <code>queryKey: ['orders'], staleTime: 400, gcTime: 600</code>
    </div>

    <!-- The rail: one station per state the query passed through -->
    <ol class="tq-life-rail rs-rise" style="--rs-rise-order: 0.5" aria-label="The steps of the query's life">
      <span class="tq-life-track" aria-hidden="true"><span class="tq-life-fill" /><i class="tq-life-light" /></span>
      <li v-for="(station, index) in QUERY_LIFE" :key="station.id" class="tq-life-station" :class="stationClass(index)">
        <button
          type="button"
          :aria-pressed="index === stepIndex"
          :aria-label="`Step ${index + 1}: ${station.action}, the query is ${station.state}`"
          @click="show(index)"
        >
          <span class="tq-life-word">{{ station.state }}</span>
          <span class="tq-life-node" aria-hidden="true"><i /></span>
          <span class="tq-life-action">{{ station.action }}</span>
        </button>
      </li>
    </ol>

    <div class="tq-life-cards rs-rise" style="--rs-rise-order: 1">
      <!-- What the app did -->
      <section class="tq-life-card is-app" aria-live="polite">
        <span class="tq-life-card-head"><i />In the app</span>
        <Transition name="tq-life-swap" mode="out-in">
          <div :key="step.id" class="tq-life-app">
            <p>{{ step.happened }}</p>
            <dl>
              <div v-for="field in step.fields" :key="field.name">
                <dt>{{ field.name }}</dt>
                <dd :class="{ 'is-gone': step.ended === true }">{{ field.value }}</dd>
              </div>
            </dl>
          </div>
        </Transition>
      </section>

      <!-- The event an agent read -->
      <section class="tq-life-card is-event">
        <span class="tq-life-card-head">
          <span class="tq-life-server"><i />rocket-state</span>
          <b>list_events</b>
          <span>detail: "changes"</span>
        </span>
        <Transition name="tq-life-swap" mode="out-in">
          <div :key="step.id" class="tq-life-event">
            <p class="tq-life-event-type">
              <span>#{{ step.id }}</span>
              <span><i>tanstackQuery/</i>Queries ["orders"]</span>
              <span class="tq-life-ms">{{ step.msSinceSessionStart }} ms</span>
            </p>
            <p v-if="step.ended" class="tq-life-field">
              <i>ended</i>
              <span class="tq-life-flag">true</span>
            </p>
            <p v-else class="tq-life-field">
              <i>action</i>
              <span>{{ inlineValue({ type: step.action }) }}</span>
            </p>
            <div v-if="changes.length > 0" class="tq-life-field">
              <i>changes</i>
              <span class="tq-life-changes">
                <span v-for="change in changes" :key="change.path" class="tq-life-change">
                  <span class="tq-life-path">{{ shortPath(change.path) }}</span>
                  <span v-if="change.before !== undefined" class="tq-life-before">{{ change.before }}</span>
                  <span class="tq-life-arrow">→</span>
                  <span v-if="change.after !== undefined" class="tq-life-after">{{ change.after }}</span>
                </span>
              </span>
            </div>
            <p v-if="step.ended" class="tq-life-note">get_state answers a path of it with <code>ended</code>.</p>
          </div>
        </Transition>
      </section>
    </div>

    <figcaption class="tq-life-controls rs-rise" style="--rs-rise-order: 1.5">
      <span class="tq-life-caption">
        <b>One query, from first mount to garbage collection</b>
        Every step is an event the agent read. <code>…</code> stands for the label, <code>["Queries [\"orders\"]"]</code>.
      </span>
      <button
        v-if="!prefersStillness"
        type="button"
        class="tq-life-toggle"
        :aria-label="isPausedByUser ? 'Play the steps' : 'Pause the steps'"
        @click="togglePause"
      >
        <svg v-if="isPausedByUser" viewBox="0 0 12 12"><path d="M3.4 1.9v8.2L10 6Z" /></svg>
        <svg v-else viewBox="0 0 12 12"><path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" /></svg>
      </button>
    </figcaption>
  </figure>
</template>

<style scoped>
.tq-life {
  --tq-shadow:
    0 1px 2px rgba(22, 24, 28, 0.05), 0 10px 22px -14px rgba(22, 24, 28, 0.3);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.dark .tq-life {
  --tq-shadow: 0 12px 26px -16px rgba(0, 0, 0, 0.8);
}

/* ------------------------------------------------------------------ the head */

.tq-life-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-text-faint);
}

.tq-life-key {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  border: 1px solid var(--rs-border);
  border-radius: 999px;
  background: var(--rs-paper);
  color: var(--rs-text);
}

.tq-life-key i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-orange);
}

.tq-life-head code {
  font-family: inherit;
  color: var(--rs-text-muted);
}

/* ------------------------------------------------------------------ the rail */

.tq-life-rail {
  position: relative;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  margin: 0;
  padding: 0;
  list-style: none;
}

/* The track runs from the centre of the first station to the centre of the last */
.tq-life-track {
  position: absolute;
  top: 37px;
  left: calc(100% / 14);
  right: calc(100% / 14);
  height: 2px;
  border-radius: 2px;
  background: var(--rs-border-strong);
}

.tq-life-fill {
  position: absolute;
  inset: 0 auto 0 0;
  width: calc(var(--tq-light) * 100%);
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(246, 130, 31, 0.35), var(--rs-orange));
}

.tq-life-light {
  position: absolute;
  top: 50%;
  left: calc(var(--tq-light) * 100%);
  width: 34px;
  height: 34px;
  margin: -17px 0 0 -17px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(251, 173, 65, 0.55), rgba(246, 130, 31, 0) 65%);
  pointer-events: none;
}

.tq-life-station {
  position: relative;
  min-width: 0;
}

.tq-life-station button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 2px 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.tq-life-station button:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.tq-life-word {
  max-width: 100%;
  overflow: hidden;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--rs-text-faint);
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.3s ease;
}

.tq-life-node {
  position: relative;
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border: 2px solid var(--rs-border-strong);
  border-radius: 50%;
  background: var(--rs-paper);
  transition:
    border-color 0.3s ease,
    transform 0.4s cubic-bezier(0.3, 1.6, 0.5, 1);
}

.tq-life-node i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: transparent;
  transition: background 0.3s ease;
}

.tq-life-action {
  padding: 1px 7px;
  border: 1px solid var(--rs-border);
  border-radius: 999px;
  background: var(--rs-paper);
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--rs-text-faint);
  white-space: nowrap;
  transition:
    border-color 0.3s ease,
    color 0.3s ease;
}

.tq-life-station.is-passed .tq-life-node {
  border-color: rgba(246, 130, 31, 0.7);
}

.tq-life-station.is-passed .tq-life-word {
  color: var(--rs-text-muted);
}

.tq-life-station.is-current .tq-life-word {
  color: var(--rs-orange-deep);
}

.tq-life-station.is-current .tq-life-node {
  border-color: var(--rs-orange);
  transform: scale(1.25);
}

.tq-life-station.is-current .tq-life-node i {
  background: var(--rs-orange);
}

.tq-life-station.is-current .tq-life-action {
  border-color: rgba(246, 130, 31, 0.6);
  color: var(--rs-orange-deep);
}

.tq-life-station.is-current .tq-life-node::after {
  content: '';
  position: absolute;
  inset: -6px;
  border: 1px solid rgba(246, 130, 31, 0.5);
  border-radius: 50%;
  animation: tq-life-ping 1.6s ease-out infinite;
}

/* Gone: the node is hollow and dashed, as a label that ended */
.tq-life-station.is-gone .tq-life-node {
  border-style: dashed;
}

@keyframes tq-life-ping {
  from {
    opacity: 0.9;
    transform: scale(0.7);
  }
  to {
    opacity: 0;
    transform: scale(1.6);
  }
}

/* ----------------------------------------------------------------- the cards */

.tq-life-cards {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: 14px;
}

.tq-life-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  min-height: 182px;
  padding: 12px 14px 14px;
  border-radius: 12px;
  box-shadow: var(--tq-shadow);
}

.tq-life-card.is-app {
  border: 1px solid var(--rs-border);
  background: var(--rs-paper);
}

.tq-life-card.is-event {
  border: 1px solid var(--rs-panel-border);
  background: var(--rs-panel);
  color: var(--rs-panel-text);
}

.tq-life-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 9px;
  font-size: 12px;
  font-weight: 500;
  color: var(--rs-text-faint);
}

.tq-life-card.is-app .tq-life-card-head i {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--rs-text-ghost);
}

.tq-life-card.is-event .tq-life-card-head {
  margin: 0 -14px;
  padding: 0 14px 10px;
  border-bottom: 1px solid var(--rs-panel-border);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  font-weight: 400;
  color: var(--rs-panel-label);
}

.tq-life-card-head b {
  font-weight: 500;
  color: var(--rs-panel-accent);
}

.tq-life-server {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 999px;
  font-size: 10.5px;
  color: var(--rs-panel-bright);
}

.tq-life-server i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-orange);
}

.tq-life-app p {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--rs-text);
}

.tq-life-app dl {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
}

.tq-life-app dl div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 0;
  border-top: 1px dashed var(--rs-border);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
}

.tq-life-app dt {
  color: var(--rs-text-faint);
}

.tq-life-app dd {
  margin: 0;
  font-weight: 500;
  color: var(--rs-text);
}

.tq-life-app dd.is-gone {
  color: var(--rs-orange-deep);
}

.tq-life-event {
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  line-height: 1.55;
}

.tq-life-event p {
  margin: 0;
}

.tq-life-event-type {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  color: var(--rs-panel-bright);
}

.tq-life-event-type > span:first-child {
  color: var(--rs-panel-label);
}

.tq-life-event-type i,
.tq-life-field > i {
  font-style: normal;
  color: var(--rs-panel-label);
}

.tq-life-ms {
  margin-left: auto;
  color: var(--rs-panel-label);
}

.tq-life-field {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  gap: 8px;
  overflow-wrap: anywhere;
}

.tq-life-changes {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tq-life-change {
  display: flex;
  flex-wrap: wrap;
  gap: 0 6px;
}

.tq-life-path {
  color: var(--rs-panel-bright);
}

.tq-life-before {
  color: var(--rs-panel-label);
  text-decoration: line-through;
  text-decoration-color: rgba(126, 132, 142, 0.6);
}

.tq-life-arrow {
  color: var(--rs-panel-label);
}

.tq-life-after {
  color: var(--rs-panel-accent);
}

.tq-life-flag {
  justify-self: start;
  padding: 0 7px;
  border: 1px solid rgba(246, 130, 31, 0.6);
  border-radius: 999px;
  font-size: 10.5px;
  color: var(--rs-orange-light);
}

.tq-life-note {
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  color: var(--rs-panel-label);
}

.tq-life-note code {
  font-family: var(--rs-font-mono);
  color: var(--rs-panel-bright);
}

.tq-life-swap-enter-active,
.tq-life-swap-leave-active {
  transition:
    opacity 0.22s ease,
    transform 0.22s ease;
}

.tq-life-swap-enter-from {
  opacity: 0;
  transform: translateY(5px);
}

.tq-life-swap-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}

/* -------------------------------------------------------------- the controls */

.tq-life-controls {
  display: flex;
  align-items: center;
  gap: 12px;
}

.tq-life-caption {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-text-faint);
}

.tq-life-caption b {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--rs-text);
}

.tq-life-caption code {
  font-family: var(--rs-font-mono);
  font-size: 0.92em;
  color: var(--rs-text-muted);
}

.tq-life-toggle {
  display: grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  border: 1px solid var(--rs-border);
  border-radius: 10px;
  background: var(--rs-paper);
  color: var(--rs-text);
  cursor: pointer;
}

.tq-life-toggle:hover {
  border-color: var(--rs-border-strong);
}

.tq-life-toggle:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.tq-life-toggle svg {
  width: 12px;
  height: 12px;
  fill: currentColor;
}

/* ------------------------------------------------------------- a narrow page */

@media (max-width: 640px) {
  .tq-life-rail {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    padding-left: 4px;
  }

  .tq-life-track {
    top: 14px;
    bottom: 14px;
    left: 13px;
    right: auto;
    width: 2px;
    height: auto;
  }

  .tq-life-fill {
    inset: 0 0 auto 0;
    width: auto;
    height: calc(var(--tq-light) * 100%);
    background: linear-gradient(180deg, rgba(246, 130, 31, 0.35), var(--rs-orange));
  }

  .tq-life-light {
    top: calc(var(--tq-light) * 100%);
    left: 50%;
  }

  .tq-life-station button {
    display: grid;
    grid-template-columns: 20px 74px auto;
    align-items: center;
    gap: 12px;
    justify-items: start;
  }

  .tq-life-node {
    grid-column: 1;
    grid-row: 1;
    justify-self: center;
  }

  .tq-life-word {
    grid-column: 2;
    grid-row: 1;
  }

  .tq-life-action {
    grid-column: 3;
    grid-row: 1;
  }

  .tq-life-cards {
    grid-template-columns: minmax(0, 1fr);
  }

  .tq-life-card {
    min-height: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tq-life-light {
    display: none;
  }

  .tq-life-station.is-current .tq-life-node::after {
    animation: none;
    opacity: 0;
  }

  .tq-life-node,
  .tq-life-swap-enter-active,
  .tq-life-swap-leave-active {
    transition: none;
  }
}
</style>
