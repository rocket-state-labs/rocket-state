<script setup lang="ts">
/**
 * The stage's checkout machine, drawn: its states, its transitions, the charge it invokes, and
 * what the last event did, read from the session as an agent reads it (`machineReading.ts`).
 * The state the actor is in is lit; a transition an event took runs with a signal, as the home
 * page's wires do; an event that changed nothing says why, from `handles`; one the actor did
 * not process says so.
 *
 * Side by side on a page as wide as a doc page's column, one above the other on a phone. A
 * reader who asked for less motion gets the same drawing without its signals.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import LibraryLogo from '../../components/LibraryLogo.vue';
import { useHubReveal } from '../../hub/useHubReveal';
import {
  CHART_EDGES,
  CHART_STATES,
  edgeKey,
  NARROW_LAYOUT,
  WIDE_LAYOUT,
  type ChartState,
} from './checkoutChart';
import type { ChildStatus, MachineStep } from './machineReading';

const props = defineProps<{
  reading: { current: string; status: string; child: ChildStatus; step: MachineStep | undefined };
  /** The label the actor is reported under. */
  label: string;
  /** The machine's id. */
  machineId: string;
}>();

/** Below this width the drawing stands one state above the other. */
const NARROW_BELOW = 520;

const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useHubReveal('machine', root);
const isNarrow = ref(false);
const layout = computed(() => (isNarrow.value ? NARROW_LAYOUT : WIDE_LAYOUT));
/** (One drawing per page has these ids; a second would draw with the first's arrows, alike) */
const arrowId = 'xs-chart-arrow';

let resizeObserver: ResizeObserver | undefined;
onMounted(() => {
  if (root.value === undefined || typeof ResizeObserver === 'undefined') {
    return;
  }
  resizeObserver = new ResizeObserver(([entry]) => {
    isNarrow.value = entry.contentRect.width < NARROW_BELOW;
  });
  resizeObserver.observe(root.value);
});
onBeforeUnmount(() => resizeObserver?.disconnect());

const step = computed(() => props.reading.step);
const litEdge = computed(() =>
  step.value?.kind === 'transition' && step.value.from !== undefined && step.value.to !== undefined
    ? edgeKey(step.value.from, step.value.to)
    : undefined,
);

function stateClass(state: ChartState) {
  const isCurrent = props.reading.current === state.id;
  const kind = step.value?.kind;
  return {
    'is-current': isCurrent,
    'is-final': state.isFinal === true,
    'has-arrived': isCurrent && (kind === 'transition' || kind === 'start'),
    'was-refused': isCurrent && (kind === 'refused' || kind === 'unhandled'),
    'is-closed': isCurrent && kind === 'notProcessed',
  };
}

function isInnerLit(event: string): boolean {
  return step.value?.kind === 'inner' && step.value.eventType === event;
}

const CHILD_WORDS: Record<ChildStatus, string> = {
  none: 'not running',
  active: 'running',
  done: 'done',
  error: 'rejected',
  stopped: 'stopped',
};

/** The guard the last event met, when a guard refused it. */
const refusedGuard = computed(() =>
  step.value?.kind === 'refused'
    ? CHART_EDGES.find((edge) => edge.from === step.value?.from && edge.eventType === step.value?.eventType)?.guard
    : undefined,
);

/** The paths an inner step changed, a few. */
const changedText = computed(() => (step.value?.changed ?? []).slice(0, 3));
</script>

<template>
  <figure
    ref="root"
    class="xs-chart rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore, 'is-narrow': isNarrow }"
    :aria-label="`The machine ${machineId}, in the state ${reading.current}, ${reading.status}`"
  >
    <header class="xs-chart-bar rs-rise">
      <span class="xs-chart-who">
        <LibraryLogo id="xstate" />
        <b>{{ machineId }}</b>
        <span>the machine, drawn from what the agent reads</span>
      </span>
      <span class="xs-chart-status" :class="`is-${reading.status}`"><i />{{ reading.status }}</span>
    </header>

    <div class="xs-chart-drawing rs-rise" style="--rs-rise-order: 0.5">
      <svg :viewBox="`0 0 ${layout.width} ${layout.height}`" aria-hidden="true">
        <defs>
          <marker :id="arrowId" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path class="xs-arrow" d="M1 1.5 9 5 1 8.5Z" />
          </marker>
          <marker :id="`${arrowId}-lit`" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path class="xs-arrow is-lit" d="M1 1.5 9 5 1 8.5Z" />
          </marker>
        </defs>

        <!-- Where the machine starts -->
        <circle class="xs-initial" :cx="layout.initial.x" :cy="layout.initial.y" r="4" />
        <path class="xs-edge-line" :d="layout.initial.d" :marker-end="`url(#${arrowId})`" />

        <!-- The transitions -->
        <g
          v-for="edge in CHART_EDGES"
          :key="edgeKey(edge.from, edge.to)"
          class="xs-edge"
          :class="{ 'is-lit': litEdge === edgeKey(edge.from, edge.to) }"
        >
          <path
            class="xs-edge-line"
            :d="layout.edges[edgeKey(edge.from, edge.to)].d"
            :marker-end="`url(#${arrowId}${litEdge === edgeKey(edge.from, edge.to) ? '-lit' : ''})`"
          />
          <g v-if="litEdge === edgeKey(edge.from, edge.to)" :key="step?.beat">
            <path class="rv-wire-signal" :d="layout.edges[edgeKey(edge.from, edge.to)].d" pathLength="1" />
            <circle class="rv-wire-dot" r="3.6" :style="{ offsetPath: `path('${layout.edges[edgeKey(edge.from, edge.to)].d}')` }" />
          </g>
          <text
            class="xs-edge-label"
            :x="layout.edges[edgeKey(edge.from, edge.to)].labelX"
            :y="layout.edges[edgeKey(edge.from, edge.to)].labelY"
            :text-anchor="layout.edges[edgeKey(edge.from, edge.to)].anchor"
          >
            {{ edge.label }}
          </text>
          <text
            v-if="edge.guard"
            :key="`guard-${refusedGuard === edge.guard ? step?.beat : 0}`"
            class="xs-edge-guard"
            :class="{ 'is-refusing': refusedGuard === edge.guard }"
            :x="layout.edges[edgeKey(edge.from, edge.to)].labelX"
            :y="layout.edges[edgeKey(edge.from, edge.to)].labelY + 14"
            :text-anchor="layout.edges[edgeKey(edge.from, edge.to)].anchor"
          >
            [{{ edge.guard }}]
          </text>
        </g>

        <!-- The states -->
        <g v-for="state in CHART_STATES" :key="state.id" class="xs-state" :class="stateClass(state)">
          <rect
            v-if="reading.current === state.id && step !== undefined"
            :key="`halo-${step.beat}`"
            class="xs-state-halo"
            :x="layout.boxes[state.id].x"
            :y="layout.boxes[state.id].y"
            :width="layout.boxes[state.id].width"
            :height="layout.boxes[state.id].height"
            rx="12"
          />
          <rect
            class="xs-state-box"
            :x="layout.boxes[state.id].x"
            :y="layout.boxes[state.id].y"
            :width="layout.boxes[state.id].width"
            :height="layout.boxes[state.id].height"
            rx="12"
          />
          <rect
            v-if="state.isFinal"
            class="xs-state-final"
            :x="layout.boxes[state.id].x + 4"
            :y="layout.boxes[state.id].y + 4"
            :width="layout.boxes[state.id].width - 8"
            :height="layout.boxes[state.id].height - 8"
            rx="9"
          />
          <text class="xs-state-name" :x="layout.boxes[state.id].x + 14" :y="layout.boxes[state.id].y + 24">
            {{ state.id }}
          </text>
          <g v-if="state.tag">
            <rect
              class="xs-tag"
              :x="layout.boxes[state.id].x + layout.boxes[state.id].width - 50"
              :y="layout.boxes[state.id].y + 11"
              width="38"
              height="17"
              rx="8.5"
            />
            <text
              class="xs-tag-text"
              :x="layout.boxes[state.id].x + layout.boxes[state.id].width - 31"
              :y="layout.boxes[state.id].y + 23"
              text-anchor="middle"
            >
              {{ state.tag }}
            </text>
          </g>
          <text
            v-if="state.isFinal"
            class="xs-state-note"
            :x="layout.boxes[state.id].x + 14"
            :y="layout.boxes[state.id].y + 46"
          >
            final
          </text>
          <g
            v-for="(inner, index) in state.inner"
            :key="inner.event"
            class="xs-inner"
            :class="{ 'is-lit': reading.current === state.id && isInnerLit(inner.event) }"
          >
            <rect
              :key="isInnerLit(inner.event) ? step?.beat : 0"
              class="xs-inner-box"
              :x="layout.boxes[state.id].x + 10"
              :y="layout.boxes[state.id].y + 38 + index * 34"
              :width="layout.boxes[state.id].width - 20"
              height="26"
              rx="7"
            />
            <text :x="layout.boxes[state.id].x + 20" :y="layout.boxes[state.id].y + 55 + index * 34" class="xs-inner-event">
              {{ inner.event }}
            </text>
            <text
              :x="layout.boxes[state.id].x + layout.boxes[state.id].width - 20"
              :y="layout.boxes[state.id].y + 55 + index * 34"
              text-anchor="end"
              class="xs-inner-runs"
            >
              {{ inner.runs }}
            </text>
          </g>
          <g v-if="state.invokes" class="xs-child" :class="`is-${reading.child}`">
            <rect
              class="xs-child-box"
              :x="layout.boxes[state.id].x + 10"
              :y="layout.boxes[state.id].y + layout.boxes[state.id].height - 44"
              :width="layout.boxes[state.id].width - 20"
              height="34"
              rx="9"
            />
            <circle
              class="xs-child-dot"
              :cx="layout.boxes[state.id].x + 24"
              :cy="layout.boxes[state.id].y + layout.boxes[state.id].height - 27"
              r="3.5"
            />
            <text
              class="xs-child-name"
              :x="layout.boxes[state.id].x + 34"
              :y="layout.boxes[state.id].y + layout.boxes[state.id].height - 30"
            >
              invoke {{ state.invokes }}
            </text>
            <text
              :key="reading.child"
              class="xs-child-status"
              :x="layout.boxes[state.id].x + 34"
              :y="layout.boxes[state.id].y + layout.boxes[state.id].height - 17"
            >
              {{ CHILD_WORDS[reading.child] }}
            </text>
          </g>
        </g>
      </svg>
    </div>

    <p class="xs-chart-step rs-rise" style="--rs-rise-order: 1" aria-live="polite">
      <template v-if="step === undefined">
        <span class="is-quiet">Waiting for the session's first event</span>
      </template>
      <template v-else-if="step.kind === 'start'">
        <code>{{ label }}</code> is connected, in <b>{{ step.to }}</b>. Press a button below: each event lands here.
      </template>
      <template v-else-if="step.kind === 'transition'">
        <code :key="step.beat" class="is-event">{{ step.eventType }}</code>
        <span v-if="step.origin">from <code>{{ step.origin }}</code></span>
        <span class="xs-chart-move"><b>{{ step.from }}</b> → <b>{{ step.to }}</b></span>
      </template>
      <template v-else-if="step.kind === 'inner'">
        <code :key="step.beat" class="is-event">{{ step.eventType }}</code>
        stayed in <b>{{ step.to }}</b> and changed
        <code v-for="path in changedText" :key="path">{{ path }}</code>
      </template>
      <template v-else-if="step.kind === 'refused'">
        <code :key="step.beat" class="is-event is-refused">{{ step.eventType }}</code>
        changed nothing. <code>{{ label }}.handles</code> lists it: a guard refused it.
      </template>
      <template v-else-if="step.kind === 'unhandled'">
        <code :key="step.beat" class="is-event is-refused">{{ step.eventType }}</code>
        changed nothing. <code>{{ label }}.handles</code> does not list it: no state handles it here.
      </template>
      <template v-else>
        <code :key="step.beat" class="is-event is-refused">{{ step.eventType }}</code>
        was not processed: <code>{{ step.notProcessed }}</code>.
      </template>
    </p>
  </figure>
</template>

<style scoped>
.xs-chart {
  margin: 0 0 16px;
  border: 1px solid var(--rs-border);
  border-radius: 14px;
  background: var(--rs-paper);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06),
    0 14px 30px -12px rgba(22, 24, 28, 0.22);
  overflow: hidden;
}

.dark .xs-chart {
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.03),
    0 18px 40px -14px rgba(0, 0, 0, 0.7);
}

.xs-chart-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 40px;
  padding: 0 14px;
  border-bottom: 1px solid var(--rs-border);
  font-size: 12.5px;
  color: var(--rs-text-faint);
  white-space: nowrap;
}

.xs-chart-who {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.xs-chart-who b {
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--rs-text);
}

.xs-chart-who > span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
}

.xs-chart-who .rs-library-logo {
  flex: none;
  margin: 0;
}

.xs-chart-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--rs-green-deep);
}

.xs-chart-status i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-green);
  box-shadow: 0 0 0 3px var(--rs-green-soft);
}

.xs-chart-status.is-done {
  color: var(--rs-text-muted);
}

.xs-chart-status.is-done i {
  background: var(--rs-text-ghost);
  box-shadow: 0 0 0 3px var(--rs-border);
}

.xs-chart-drawing {
  padding: 16px 14px 6px;
}

.xs-chart-drawing svg {
  display: block;
  width: 100%;
  max-width: 600px;
  height: auto;
  margin: 0 auto;
  overflow: visible;
}

.xs-chart.is-narrow .xs-chart-drawing svg {
  max-width: 340px;
}

.xs-chart-drawing text {
  font-family: var(--rs-font-mono);
  font-size: 11px;
  fill: var(--rs-text);
}

/* ------------------------------------------------------------- transitions */

.xs-initial {
  fill: var(--rs-text-muted);
}

.xs-edge-line {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-width: 1.3;
  transition: stroke 0.3s ease;
}

.xs-arrow {
  fill: var(--rs-text-ghost);
}

.xs-arrow.is-lit {
  fill: var(--rs-orange);
}

.xs-edge.is-lit .xs-edge-line {
  stroke: rgba(246, 130, 31, 0.6);
}

.xs-chart-drawing .xs-edge-label {
  font-size: 10.5px;
  font-weight: 500;
  fill: var(--rs-text-muted);
  transition: fill 0.3s ease;
}

.xs-chart-drawing .xs-edge.is-lit .xs-edge-label {
  fill: var(--rs-orange-deep);
}

.xs-chart-drawing .xs-edge-guard {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.xs-chart-drawing .xs-edge-guard.is-refusing {
  fill: #d4553b;
  animation: xs-refuse 0.5s ease;
}

/* ------------------------------------------------------------------ states */

.xs-state-box {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  stroke-width: 1;
  transition:
    stroke 0.3s ease,
    stroke-width 0.3s ease;
}

.xs-state-final {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-width: 1;
  transition: stroke 0.3s ease;
}

.xs-state.is-current .xs-state-box,
.xs-state.is-current .xs-state-final {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.xs-state.is-current .xs-state-box {
  filter: drop-shadow(0 0 6px rgba(246, 130, 31, 0.35));
}

.xs-state-halo {
  fill: none;
  stroke-width: 0;
}

/* The state an event arrived in: the home page's flash, once */
.xs-state.has-arrived .xs-state-halo {
  stroke: rgba(246, 130, 31, 0.3);
  animation: rv-flash-halo 1.1s ease-out both;
}

/* A state that kept an event out: a grey ring, once */
.xs-state.was-refused .xs-state-halo {
  stroke: rgba(126, 132, 142, 0.35);
  animation: rv-flash-halo 0.9s ease-out both;
}

.xs-state.is-closed .xs-state-halo {
  stroke: rgba(212, 85, 59, 0.35);
  animation: rv-flash-halo 0.9s ease-out both;
}

.xs-chart-drawing .xs-state-name {
  font-family: var(--rs-font-display);
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  fill: var(--rs-text);
}

.xs-chart-drawing .xs-state-note {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.xs-tag {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.xs-chart-drawing .xs-tag-text {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
}

.xs-state.is-current .xs-tag {
  fill: var(--rs-orange-soft);
  stroke: rgba(246, 130, 31, 0.45);
}

.xs-chart-drawing .xs-state.is-current .xs-tag-text {
  fill: var(--rs-orange-deep);
}

.xs-inner-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.xs-inner.is-lit .xs-inner-box {
  stroke: var(--rs-orange);
  animation: rv-flash-fill 1.1s ease-out both;
}

.xs-chart-drawing .xs-inner-event {
  font-size: 11px;
  font-weight: 500;
}

.xs-chart-drawing .xs-inner-runs {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

/* ------------------------------------------------------- the invoked charge */

.xs-child-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
  stroke-dasharray: 3 3;
}

.xs-child-dot {
  fill: var(--rs-text-ghost);
  transition: fill 0.3s ease;
}

.xs-child.is-active .xs-child-box {
  stroke: rgba(246, 130, 31, 0.55);
}

.xs-child.is-active .xs-child-dot {
  fill: var(--rs-orange);
  animation: xs-beat 1s ease-in-out infinite;
}

.xs-child.is-done .xs-child-dot {
  fill: var(--rs-green);
}

.xs-child.is-error .xs-child-dot {
  fill: #d4553b;
}

.xs-chart-drawing .xs-child-name {
  font-size: 10.5px;
  font-weight: 500;
}

.xs-chart-drawing .xs-child-status {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
  animation: rv-arrive 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.xs-chart-drawing .xs-child.is-active .xs-child-status {
  fill: var(--rs-orange-deep);
}

.xs-chart-drawing .xs-child.is-error .xs-child-status {
  fill: #d4553b;
}

@keyframes xs-beat {
  50% {
    opacity: 0.35;
  }
}

@keyframes xs-refuse {
  25% {
    transform: translateX(-2px);
  }
  75% {
    transform: translateX(2px);
  }
}

/* --------------------------------------------------------------- the step */

.xs-chart-step {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 7px;
  min-height: 46px;
  margin: 0;
  padding: 11px 16px 13px;
  border-top: 1px solid var(--rs-border);
  font-size: 13px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

.xs-chart-step b {
  font-weight: 600;
  color: var(--rs-text);
}

.xs-chart-step code {
  font-family: var(--rs-font-mono);
  font-size: 12px;
  color: var(--rs-text);
}

.xs-chart-step code.is-event {
  padding: 1px 8px;
  border: 1px solid rgba(246, 130, 31, 0.45);
  border-radius: 999px;
  background: var(--rs-orange-soft);
  color: var(--rs-orange-deep);
  animation: rv-arrive 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.xs-chart-step code.is-refused {
  border-color: var(--rs-border-strong);
  background: var(--rs-paper-tint);
  color: var(--rs-text);
}

.xs-chart-move {
  white-space: nowrap;
}

.xs-chart-step .is-quiet {
  color: var(--rs-text-faint);
}

@media (max-width: 560px) {
  .xs-chart-who > span:last-child {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .xs-chart .rv-wire-signal,
  .xs-chart .rv-wire-dot,
  .xs-state-halo {
    display: none;
  }

  .xs-chart-drawing .xs-edge-guard.is-refusing,
  .xs-inner.is-lit .xs-inner-box,
  .xs-child.is-active .xs-child-dot,
  .xs-chart-drawing .xs-child-status,
  .xs-chart-step code.is-event {
    animation: none;
  }
}
</style>
