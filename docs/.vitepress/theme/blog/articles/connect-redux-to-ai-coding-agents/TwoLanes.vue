<script setup lang="ts">
/**
 * The reporter before and after a refusing middleware: two lanes of the same store, the reporter
 * first in one and last in the other, a rule of the app (`oneItemOnly`) that refuses a second
 * item, and under each lane the events the server listed for it. The events and the carts are
 * the capture's. A step only lights, shows or dims what is already in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { PLACEMENT_CARTS, REPORTER_FIRST, REPORTER_LAST, type ReduxEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
/** Leading and repeated spaces, kept as the console shows them. */
const keepSpaces = (text: string) => text.replace(/ {2,}/g, (run) => '\u00a0'.repeat(run.length)).replace(/^ /, '\u00a0');
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const GATE = { width: 112, height: 44 };
const GATE_X = [0, 136, 272, 408];
const CART_X = 532;

interface Lane {
  name: string;
  label: string;
  y: number;
  /** The gates, in order: what each is. */
  gates: Array<'dispatch' | 'reporter' | 'rule' | 'reducers'>;
  events: ReduxEvent[];
  /** The step at which this lane's second add is refused. */
  refusedAt: number;
}

const LANES: Lane[] = [
  { name: 'Reporter first', label: 'ReporterFirst', y: 22, gates: ['dispatch', 'reporter', 'rule', 'reducers'], events: REPORTER_FIRST, refusedAt: 1 },
  { name: 'Reporter last', label: 'ReporterLast', y: 204, gates: ['dispatch', 'rule', 'reporter', 'reducers'], events: REPORTER_LAST, refusedAt: 2 },
];

const GATE_TEXT = {
  dispatch: { label: 'dispatch', value: 'cart/added' },
  reporter: { label: 'middleware', value: 'reporter' },
  rule: { label: 'your rule', value: 'oneItemOnly' },
  reducers: { label: 'reducers', value: 'cart' },
};

function gateState(lane: Lane, gate: Lane['gates'][number], step: number): 'idle' | 'lit' | 'flash' | 'dim' {
  if (step === 0) return 'idle';
  if (step !== lane.refusedAt) return step === 3 && gate === 'reducers' ? 'lit' : 'idle';
  const ruleIndex = lane.gates.indexOf('rule');
  const index = lane.gates.indexOf(gate);
  if (gate === 'rule') return 'flash';
  if (gate === 'reporter' && index < ruleIndex) return 'lit';
  return index > ruleIndex ? 'dim' : 'idle';
}

/** An event as one short line: its action's payload, and what it changed. */
function eventLine(event: ReduxEvent): string {
  const changed = (event.changes ?? []).map((change) => `+ ${change.path.replace(/^\w+\./, '')} ${JSON.stringify(change.after)}`);
  return `${event.action?.type ?? ''} ${JSON.stringify(event.action?.payload)}   ${changed.length === 0 ? 'no changes' : changed.join(', ')}`;
}

const cartOf = (label: string) => JSON.stringify(PLACEMENT_CARTS[`${label}.cart`]?.items ?? []);
const wire = (lane: Lane, index: number) => `M${GATE_X[index] + GATE.width} ${lane.y + GATE.height / 2} L${GATE_X[index + 1]} ${lane.y + GATE.height / 2}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="rc-lanes" viewBox="0 0 640 346" role="img" :aria-label="data.alt">
      <g v-for="lane in LANES" :key="lane.name">
        <text class="rv-quiet" x="0" :y="lane.y - 8">{{ lane.name }}</text>
        <VisualWire
          v-for="index in 3"
          :key="index"
          :d="wire(lane, index - 1)"
          :state="step === lane.refusedAt && lane.gates.indexOf('rule') < index ? 'dim' : 'idle'"
          :pulse="step === 0 || (step === lane.refusedAt && lane.gates.indexOf('rule') >= index)"
          :beat="step"
          :delay="(index - 1) * 250"
        />
        <VisualNode
          v-for="(gate, index) in lane.gates"
          :key="gate"
          :x="GATE_X[index]"
          :y="lane.y"
          :width="GATE.width"
          :height="GATE.height"
          :label="GATE_TEXT[gate].label"
          :value="GATE_TEXT[gate].value"
          :state="gateState(lane, gate, step)"
          :beat="step"
          :note="gate === 'rule' && step === lane.refusedAt ? 'refused' : undefined"
          note-place="below"
        />
        <g class="rc-cart" :class="{ 'is-lit': step === 3 }">
          <rect :x="CART_X" :y="lane.y" width="108" :height="GATE.height" rx="10" />
          <text :x="CART_X + 12" :y="lane.y + 17" class="rc-cart-label">the cart</text>
          <text :x="CART_X + 12" :y="lane.y + 34" class="rc-cart-value">{{ cartOf(lane.label) }}</text>
        </g>

        <!-- What the server listed for this lane -->
        <rect x="0" :y="lane.y + 74" width="640" height="62" rx="8" class="rc-strip" />
        <text x="14" :y="lane.y + 92" class="rc-strip-head">list_events, label {{ lane.label }}</text>
        <text
          v-for="(event, index) in lane.events"
          :key="event.id"
          x="14"
          :y="lane.y + 110 + index * 17"
          class="rc-event"
          :class="{ 'is-shown': index === 0 || step >= lane.refusedAt, 'is-lit': index > 0 && step === lane.refusedAt }"
          xml:space="preserve"
        >{{ keepSpaces(eventLine(event)) }}</text>
        <text
          v-if="lane.events.length < 2"
          x="14"
          :y="lane.y + 127"
          class="rc-event is-none"
          :class="{ 'is-shown': step >= lane.refusedAt }"
        >no event for the second add</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rc-cart rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition: stroke 0.3s ease;
}

.rc-cart.is-lit rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .rc-cart-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .rc-cart-value {
  font-size: 11.5px;
  font-weight: 600;
}

.rc-strip {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.rv-stage svg .rc-strip-head {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-panel-label);
}

.rv-stage svg .rc-event {
  font-size: 11px;
  fill: var(--rs-panel-text);
  opacity: 0;
  transition:
    opacity 0.4s ease,
    fill 0.3s ease;
}

.rv-stage svg .rc-event.is-shown {
  opacity: 1;
}

.rv-stage svg .rc-event.is-lit {
  fill: var(--rs-panel-accent);
}

.rv-stage svg .rc-event.is-none {
  font-style: italic;
  fill: var(--rs-panel-label);
}

@media (prefers-reduced-motion: reduce) {
  .rc-cart rect,
  .rc-event {
    transition: none;
  }
}
</style>
