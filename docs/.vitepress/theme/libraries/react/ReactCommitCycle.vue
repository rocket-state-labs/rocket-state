<script setup lang="ts">
/**
 * React's own life cycle, drawn: for each case (a click, StrictMode, a transition overtaken,
 * Suspense, a hidden `<Activity>`, rows that come and go), each render React runs, as a row that
 * goes from what triggered it to the render, the commit and the effects, and on the right what the
 * agent reads after it. A render React throws away stops at the commit: no effect runs, and the
 * hooks of `rocket-state/adapters/react` report nothing for it, because they report from effects.
 *
 *     <ReactCommitCycle />                      every case, one after another
 *     <ReactCommitCycle scenes="transition,suspense" />
 *
 * The cases and their events are `commitCycleScenes.ts`, copied from real runs. It arrives as the
 * home page's sections do (`useHubReveal`), and plays only once it is there and on screen; each
 * row lights stage by stage, then the next. Until a reader picks a case it moves on to the next
 * one by itself; a picked case plays again, and the button on the right pauses it. A reader who
 * asked for less motion gets every row as it ends, and no case moves on by itself.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import HubRow from '../../hub/HubRow.vue';
import { useHubReveal } from '../../hub/useHubReveal';
import { CYCLE_SCENES, type CyclePass, type CycleScene } from './commitCycleScenes';

const props = defineProps<{
  /** The ids of the cases to show, separated by commas; every case when absent. */
  scenes?: string;
}>();

const shownScenes = computed<CycleScene[]>(() => {
  if (props.scenes === undefined) {
    return [...CYCLE_SCENES];
  }
  const ids = props.scenes.split(',').map((id) => id.trim());
  return ids.map((id) => {
    const scene = CYCLE_SCENES.find((candidate) => candidate.id === id);
    if (scene === undefined) {
      throw new Error(`No case of the life cycle is called "${id}"`);
    }
    return scene;
  });
});

/** The stages of a row, in order: the agent's reading is the last. */
const STAGES = ['trigger', 'render', 'commit', 'effect', 'reads'] as const;
/** How long each stage of a row takes to light, and the pause after a row. */
const STAGE_MILLISECONDS = 520;
const ROW_PAUSE_MILLISECONDS = 700;
/** How long a finished case stays before the next one, when none was picked. */
const RESTING_MILLISECONDS = 3600;

const root = ref<HTMLElement>();
const { isRevealed, hasArrived, wasSeenBefore } = useHubReveal(
  `commit-cycle-${props.scenes ?? 'all'}`,
  root,
);

const sceneIndex = ref(0);
/** How many stages are lit, counted across the rows of the case: all of them once it ends. */
const litStages = ref(0);
const isPaused = ref(false);
const wasPicked = ref(false);
const isOnScreen = ref(false);
const prefersLessMotion = ref(false);

const scene = computed(() => shownScenes.value[sceneIndex.value]);
const totalStages = computed(() => scene.value.passes.length * STAGES.length);

/** How many stages of a row are lit: 0 until it starts, 5 once it is read. */
function litOf(passIndex: number): number {
  return Math.min(STAGES.length, Math.max(0, litStages.value - passIndex * STAGES.length));
}

/**
 * How far along its four stages a row's wire is lit, from 0 to 1: up to the effects for a
 * commit, up to the commit for a render React threw away, skipped or hid.
 */
function wireOf(pass: CyclePass, passIndex: number): number {
  const lastStage = pass.outcome === 'committed' ? 4 : 3;
  return Math.min(litOf(passIndex), lastStage) / 4;
}

let timer: ReturnType<typeof setTimeout> | undefined;

function clearTimer(): void {
  if (timer !== undefined) {
    clearTimeout(timer);
    timer = undefined;
  }
}

/** Lights the next stage, or moves on: the one clock of the drawing. */
function tick(): void {
  clearTimer();
  if (isPaused.value || !isOnScreen.value || !hasArrived.value) {
    return;
  }
  if (litStages.value < totalStages.value) {
    litStages.value += 1;
    const isRowEnd = litStages.value % STAGES.length === 0;
    timer = setTimeout(tick, isRowEnd ? STAGE_MILLISECONDS + ROW_PAUSE_MILLISECONDS : STAGE_MILLISECONDS);
    return;
  }
  timer = setTimeout(() => {
    if (!wasPicked.value && shownScenes.value.length > 1) {
      sceneIndex.value = (sceneIndex.value + 1) % shownScenes.value.length;
    }
    litStages.value = 0;
    tick();
  }, RESTING_MILLISECONDS);
}

function showWhole(): void {
  clearTimer();
  litStages.value = totalStages.value;
}

function pick(index: number): void {
  wasPicked.value = true;
  sceneIndex.value = index;
  if (prefersLessMotion.value) {
    showWhole();
    return;
  }
  litStages.value = 0;
  isPaused.value = false;
  tick();
}

function togglePause(): void {
  isPaused.value = !isPaused.value;
  if (!isPaused.value) {
    tick();
  }
}

/** Arrow keys move between the tabs, as a tab list does. */
function moveTab(event: KeyboardEvent, index: number): void {
  const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
  const step = steps[event.key];
  if (step === undefined) {
    return;
  }
  event.preventDefault();
  const next = (index + step + shownScenes.value.length) % shownScenes.value.length;
  pick(next);
  const tabs = root.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
  tabs?.[next]?.focus();
}

let observer: IntersectionObserver | undefined;

onMounted(() => {
  prefersLessMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersLessMotion.value) {
    showWhole();
    return;
  }
  observer = new IntersectionObserver(
    ([entry]) => {
      isOnScreen.value = entry.isIntersecting;
      if (isOnScreen.value) {
        tick();
      } else {
        clearTimer();
      }
    },
    { threshold: 0.2 },
  );
  if (root.value !== undefined) {
    observer.observe(root.value);
  }
});

watch(hasArrived, (arrived) => {
  if (arrived && !prefersLessMotion.value) {
    tick();
  }
});

onBeforeUnmount(() => {
  clearTimer();
  observer?.disconnect();
});

const OUTCOME_WORDS: Record<CyclePass['outcome'], string> = {
  committed: 'committed',
  'thrown-away': 'thrown away',
  hidden: 'hidden',
  skipped: 'no render',
};
</script>

<template>
  <figure
    ref="root"
    class="rs-visual vp-raw rs-commit-cycle rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-commit-cycle-bar rs-rise">
      <div class="rs-commit-cycle-tabs" role="tablist" aria-label="Cases of React's life cycle">
        <button
          v-for="(candidate, index) in shownScenes"
          :key="candidate.id"
          type="button"
          role="tab"
          :aria-selected="index === sceneIndex"
          :tabindex="index === sceneIndex ? 0 : -1"
          :class="{ 'is-current': index === sceneIndex }"
          @click="pick(index)"
          @keydown="moveTab($event, index)"
        >
          {{ candidate.name }}
        </button>
      </div>
      <button
        v-if="!prefersLessMotion"
        class="rs-commit-cycle-pause"
        type="button"
        :aria-label="isPaused ? 'Play the drawing' : 'Pause the drawing'"
        @click="togglePause"
      >
        <svg v-if="isPaused" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z" /></svg>
        <svg v-else viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9M11 3.5v9" /></svg>
      </button>
    </div>

    <div class="rs-commit-cycle-board rs-rise" style="--rs-rise-order: 1" role="tabpanel" :aria-label="scene.name">
      <div class="rs-commit-cycle-heads" aria-hidden="true">
        <span>Trigger</span>
        <span>Render</span>
        <span>Commit</span>
        <span>Effects</span>
      </div>

      <ol class="rs-commit-cycle-passes">
        <li
          v-for="(pass, passIndex) in scene.passes"
          :key="`${scene.id}-${passIndex}`"
          class="rs-commit-cycle-pass"
          :class="[`is-${pass.outcome}`, { 'is-started': litOf(passIndex) > 0 }]"
          :style="{ '--rs-pass-lit': litOf(passIndex) }"
        >
          <span class="rs-commit-cycle-track" aria-hidden="true">
            <i class="rs-commit-cycle-fill" :style="{ width: `${wireOf(pass, passIndex) * 100}%` }" />
          </span>

          <div class="rs-commit-cycle-cell is-trigger" :class="{ 'is-lit': litOf(passIndex) >= 1 }">
            <small>Trigger</small>
            <code>{{ pass.trigger }}</code>
          </div>
          <div class="rs-commit-cycle-cell is-render" :class="{ 'is-lit': litOf(passIndex) >= 2 }">
            <small>Render</small>
            <span>{{ pass.render }}</span>
          </div>
          <div
            class="rs-commit-cycle-cell is-commit"
            :class="{ 'is-lit': litOf(passIndex) >= 3, 'is-stopped': pass.outcome !== 'committed' }"
          >
            <small>Commit</small>
            <em class="rs-commit-cycle-outcome">{{ OUTCOME_WORDS[pass.outcome] }}</em>
            <span>{{ pass.commit }}</span>
          </div>
          <div
            class="rs-commit-cycle-cell is-effect"
            :class="{ 'is-lit': litOf(passIndex) >= 4, 'is-none': pass.effect === undefined }"
          >
            <small>Effects</small>
            <span>{{ pass.effect ?? 'None run' }}</span>
          </div>
          <div class="rs-commit-cycle-reads" :class="{ 'is-lit': litOf(passIndex) >= 5 }">
            <small class="rs-commit-cycle-reads-head"><i />What the agent reads</small>
            <ol v-if="pass.events.length > 0">
              <HubRow
                v-for="event in pass.events"
                :key="event.type + (event.flag ?? '') + (event.changes ?? '')"
                :type="event.type"
                :origin="event.origin"
                :action="event.action"
                :changes="event.changes"
                :flag="event.flag"
              />
            </ol>
            <p v-else class="rs-commit-cycle-quiet">{{ pass.quiet }}</p>
          </div>
        </li>
      </ol>
    </div>

    <figcaption class="rs-commit-cycle-caption rs-rise" style="--rs-rise-order: 2" aria-live="polite">
      <b>{{ scene.name }}.</b> {{ scene.caption }}
    </figcaption>
  </figure>
</template>

<style scoped>
.rs-commit-cycle {
  margin: 28px 0 32px;
  padding: 20px 20px 18px;
  border: 1px solid var(--rs-border);
  border-radius: 18px;
  background:
    radial-gradient(110% 80% at 50% 0%, var(--rs-orange-soft), transparent 62%),
    var(--rs-paper-tint);
}

/* --------------------------------------------------------------- the cases */

.rs-commit-cycle-bar {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.rs-commit-cycle-tabs {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.rs-commit-cycle-tabs button,
.rs-commit-cycle-pause {
  border: 1px solid var(--rs-border);
  border-radius: 999px;
  background: var(--rs-paper);
  color: var(--rs-text-muted);
  font: inherit;
  cursor: pointer;
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.rs-commit-cycle-tabs button {
  padding: 5px 12px;
  font-size: 12.5px;
  font-weight: 500;
}

.rs-commit-cycle-tabs button:hover,
.rs-commit-cycle-pause:hover {
  border-color: var(--rs-orange);
  color: var(--rs-text);
}

.rs-commit-cycle-tabs button.is-current {
  border-color: var(--rs-orange);
  background: var(--rs-orange-soft);
  color: var(--rs-text);
}

.rs-commit-cycle-tabs button:focus-visible,
.rs-commit-cycle-pause:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-commit-cycle-pause {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
}

.rs-commit-cycle-pause svg {
  width: 13px;
  height: 13px;
  fill: currentColor;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* --------------------------------------------------------------- the board */

.rs-commit-cycle-board {
  margin-top: 16px;
}

.rs-commit-cycle-heads,
.rs-commit-cycle-pass {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.rs-commit-cycle-heads {
  padding: 0 2px 8px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--rs-text-faint);
}

.rs-commit-cycle-reads-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 2px 7px;
  font-family: var(--rs-font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--rs-panel-label);
}

.rs-commit-cycle-reads-head i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-orange);
  box-shadow: 0 0 0 3px rgba(246, 130, 31, 0.22);
}

.rs-commit-cycle-passes {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-commit-cycle-pass {
  position: relative;
  margin: 0;
  opacity: 0.38;
  transition: opacity 0.4s ease;
}

.rs-commit-cycle-pass.is-started {
  opacity: 1;
}

/* The wire a pass runs along, under its four stages, filled as far as it got */
.rs-commit-cycle-track {
  position: absolute;
  top: 22px;
  left: 12px;
  right: 12px;
  height: 2px;
  border-radius: 2px;
  background: var(--rs-border-strong);
  pointer-events: none;
}

.rs-commit-cycle-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 2px;
  background: linear-gradient(90deg, rgba(246, 130, 31, 0.35), var(--rs-orange));
  box-shadow: 0 0 8px rgba(246, 130, 31, 0.55);
  transition: width 0.5s cubic-bezier(0.3, 0.7, 0.2, 1);
}

.rs-commit-cycle-cell {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 9px 10px 10px;
  border: 1px solid var(--rs-border);
  border-radius: 11px;
  background: var(--rs-paper);
  font-size: 12px;
  line-height: 1.45;
  color: var(--rs-text-faint);
  transition:
    border-color 0.35s ease,
    color 0.35s ease,
    transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.35s ease;
}

.rs-commit-cycle-cell small {
  display: none;
}

.rs-commit-cycle-cell code {
  font-family: var(--rs-font-mono);
  font-size: 11px;
  overflow-wrap: anywhere;
}

.rs-commit-cycle-cell.is-lit {
  border-color: rgba(246, 130, 31, 0.55);
  color: var(--rs-text);
  box-shadow: 0 10px 22px -16px rgba(246, 130, 31, 0.7);
}

.rs-commit-cycle-outcome {
  align-self: flex-start;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--rs-green-soft);
  font-family: var(--rs-font-mono);
  font-size: 10px;
  font-style: normal;
  color: var(--rs-green-deep);
}

.dark .rs-commit-cycle-outcome {
  color: var(--rs-green-light);
}

/* A render React threw away, or never ran: it stops here, struck through */
.rs-commit-cycle-cell.is-commit.is-stopped {
  border-style: dashed;
}

.rs-commit-cycle-cell.is-commit.is-stopped .rs-commit-cycle-outcome {
  background: rgba(232, 112, 88, 0.14);
  color: #c4543f;
}

.dark .rs-commit-cycle-cell.is-commit.is-stopped .rs-commit-cycle-outcome {
  color: #f0a08e;
}

.rs-commit-cycle-pass.is-hidden .is-commit .rs-commit-cycle-outcome,
.rs-commit-cycle-pass.is-skipped .is-commit .rs-commit-cycle-outcome {
  background: var(--rs-paper-tint);
  color: var(--rs-text-faint);
}

.rs-commit-cycle-cell.is-commit.is-stopped.is-lit {
  border-color: var(--rs-border-strong);
  box-shadow: none;
}

.rs-commit-cycle-cell.is-effect.is-none {
  border-style: dashed;
  background: var(--rs-paper-tint);
}

.rs-commit-cycle-cell.is-effect.is-none.is-lit {
  border-color: var(--rs-border-strong);
  color: var(--rs-text-faint);
  box-shadow: none;
}

/* --------------------------------------------------- what the agent reads */

.rs-commit-cycle-reads {
  grid-column: 1 / -1;
  min-width: 0;
  padding: 8px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 11px;
  background: var(--rs-panel);
  transition: box-shadow 0.4s ease;
}

.rs-commit-cycle-reads ol {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
}

.rs-commit-cycle-reads :deep(.rs-hub-row) {
  opacity: 0;
  transform: translateY(6px);
  transition:
    opacity 0.4s ease,
    transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-commit-cycle-reads.is-lit :deep(.rs-hub-row) {
  opacity: 1;
  transform: none;
}

.rs-commit-cycle-reads.is-lit {
  box-shadow: 0 14px 30px -18px rgba(246, 130, 31, 0.6);
}

.rs-commit-cycle-quiet {
  margin: 0;
  padding: 8px 6px;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-panel-label);
  opacity: 0;
  transition: opacity 0.4s ease;
}

.rs-commit-cycle-reads.is-lit .rs-commit-cycle-quiet {
  opacity: 1;
}

.rs-commit-cycle-caption {
  margin: 14px 2px 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--rs-text-muted);
}

.rs-commit-cycle-caption b {
  color: var(--rs-text);
}

/* ------------------------------------------------------------ narrow page */

@media (max-width: 760px) {
  .rs-commit-cycle {
    padding: 16px 12px 14px;
  }

  .rs-commit-cycle-heads,
  .rs-commit-cycle-track {
    display: none;
  }

  /* The cases in one line that scrolls, rather than a wall of buttons */
  .rs-commit-cycle-tabs {
    flex-wrap: nowrap;
    margin: -2px 0;
    padding: 2px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .rs-commit-cycle-tabs::-webkit-scrollbar {
    display: none;
  }

  .rs-commit-cycle-tabs button {
    flex: none;
    font-size: 12px;
  }

  .rs-commit-cycle-pass {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    padding: 10px;
    border: 1px solid var(--rs-border);
    border-radius: 14px;
    background: var(--rs-paper-tint);
  }

  .rs-commit-cycle-cell small {
    display: block;
    font-family: var(--rs-font-mono);
    font-size: 9.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--rs-text-faint);
  }

}

@media (prefers-reduced-motion: reduce) {
  .rs-commit-cycle-pass,
  .rs-commit-cycle-cell,
  .rs-commit-cycle-fill,
  .rs-commit-cycle-reads,
  .rs-commit-cycle-reads :deep(.rs-hub-row),
  .rs-commit-cycle-quiet {
    transition: none;
  }
}
</style>
