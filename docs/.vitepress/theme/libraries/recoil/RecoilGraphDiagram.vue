<script setup lang="ts">
/**
 * Recoil's data-flow graph, and what `<ReportRecoilState selectors />` reads of it: two atoms, a
 * selector that reads them, the components that read those, and the events the reporter sends,
 * step by step through one transaction and the render after it. An atom is reported as the
 * transaction happens; a selector after the render that computed it, by the value Recoil's cache
 * holds; a selector nothing reads, whose value is gone, ends its label.
 *
 * Every value and event is the one a real run returned (the server's `wait_for_event`, the shop
 * of `docs/libraries/recoil/selectors.md`): `cartTotal` 0 to 40, then ended.
 *
 * Two drawings of the same graph: side by side where the page is wide, and on a phone the
 * session under the graph, so that its events (the point of the drawing) are on screen without
 * scrolling sideways, as a step drawing's 640 wide does not fit.
 */
import StepFrame, { type VisualStep } from '../../components/StepFrame.vue';
import VisualNode, { type NodeState } from '../../components/visual/VisualNode.vue';
import VisualWire from '../../components/visual/VisualWire.vue';

const code = [
  "const cart = atom({ key: 'cart', default: { items: [] } });",
  "const coupon = atom({ key: 'coupon', default: null });",
  "const cartTotal = selector({ key: 'cartTotal', get: ({ get }) => … });",
  '<ReportRecoilState selectors />',
  "setCart({ items: ['fuel-cell'] });",
  "setCoupon('ORBIT10');",
];

const steps: VisualStep[] = [
  {
    caption:
      'Atoms hold the state, a selector reads atoms, components read both. The reporter reports each atom and each selector under its key.',
    line: 3,
  },
  {
    caption:
      'A transaction sets cart. Recoil hands the reporter a snapshot, and the atom is reported at once. cartTotal has no value for the new cart yet.',
    line: 4,
  },
  {
    caption:
      'React renders. <Total> reads cartTotal, and Recoil computes it then, from the new cart: 40.',
    line: 2,
  },
  {
    caption:
      'After the render, the reporter looks cartTotal up in Recoil’s cache and reports it. It never runs a selector: none of your code runs, no request starts.',
    line: 3,
  },
  {
    caption:
      '<Total> unmounts, then the coupon changes. Nothing reads cartTotal and it has no value for this state, so its label ends rather than stay stale.',
    line: 5,
  },
];

interface ReportedEvent {
  type: string;
  change: string;
  /** The step the event arrives in. */
  arrives: number;
}

const EVENTS: ReportedEvent[] = [
  { type: 'recoil/cart', change: 'cart.items[0] → "fuel-cell"', arrives: 1 },
  { type: 'recoil/cartTotal', change: 'cartTotal 0 → 40', arrives: 3 },
  { type: 'recoil/coupon', change: 'coupon null → "ORBIT10"', arrives: 4 },
  { type: 'recoil/cartTotal', change: 'ended', arrives: 4 },
];

function eventsBy(step: number): ReportedEvent[] {
  return EVENTS.filter((event) => event.arrives <= step);
}

function eventState(event: ReportedEvent, step: number): NodeState {
  if (event.arrives === step) {
    return 'flash';
  }
  return event.change === 'ended' ? 'dim' : 'idle';
}

function selectorState(step: number): NodeState {
  if (step === 1 || step === 4) {
    return 'stale';
  }
  return step === 2 ? 'flash' : 'idle';
}

/** What `cartTotal` holds for the current state: nothing between a change and the render. */
function selectorValue(step: number): string {
  if (step === 0) {
    return '0';
  }
  if (step === 1) {
    return 'no value yet';
  }
  return step === 4 ? 'nothing reads it' : '40';
}

function totalComponentValue(step: number): string {
  if (step === 4) {
    return 'unmounted';
  }
  return step >= 2 ? 'shows $40' : 'shows $0';
}

function totalWireState(step: number): 'idle' | 'lit' | 'dim' {
  if (step === 4) {
    return 'dim';
  }
  return step === 2 ? 'lit' : 'idle';
}

function totalComponentState(step: number): NodeState {
  if (step === 4) {
    return 'dim';
  }
  return step === 2 ? 'lit' : 'idle';
}
</script>

<template>
  <StepFrame title="shop.tsx" :code="code" :steps="steps" v-slot="{ step }">
    <svg class="rg-wide" viewBox="0 0 640 300" role="img" aria-label="Recoil's graph of atoms, a selector and components, and the events the reporter sends from it">
      <text class="rv-quiet" x="24" y="10">atoms</text>
      <text class="rv-quiet" x="24" y="112">selector</text>
      <text class="rv-quiet" x="24" y="214">components</text>
      <text class="rv-quiet" x="412" y="10">the session</text>

      <!-- Recoil's graph: what reads what -->
      <VisualWire d="M120 64 C120 92 174 92 174 120" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M300 64 C300 92 246 92 246 120" :state="step === 2 || step === 4 ? 'lit' : 'idle'" :pulse="step === 4" :beat="step" />
      <VisualWire d="M60 64 L60 222" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M246 166 C246 194 300 194 300 222" :state="totalWireState(step)" :pulse="step === 2" :beat="step" :delay="300" />

      <!-- What the reporter reads: the transaction's atoms, then a selector's cached value -->
      <VisualWire d="M376 41 L404 41" :state="step === 1 || step === 4 ? 'lit' : 'idle'" :pulse="step === 1 || step === 4" :beat="step" />
      <VisualWire d="M298 143 C364 143 360 66 404 66" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" />

      <VisualNode :x="24" :y="18" :width="190" label="atom · cart" :value="step === 0 ? '{ items: [] }' : '{ items: [&quot;fuel-cell&quot;] }'" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="226" :y="18" :width="150" label="atom · coupon" :value="step === 4 ? '&quot;ORBIT10&quot;' : 'null'" :state="step === 4 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="120" :y="120" :width="178" label="selector · cartTotal" :value="selectorValue(step)" :state="selectorState(step)" :beat="step" />
      <VisualNode :x="24" :y="222" :width="150" label="<Badge>" :value="step >= 2 ? 'shows 1' : 'shows 0'" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="226" :y="222" :width="150" label="<Total>" :value="totalComponentValue(step)" :state="totalComponentState(step)" :beat="step" />

      <VisualNode :x="412" :y="18" :width="212" label="ReportRecoilState" value="selectors" :state="step === 1 || step === 3 || step === 4 ? 'lit' : 'idle'" :beat="step" />
      <g v-for="(event, index) in eventsBy(step)" :key="`${event.type}-${event.arrives}-${index}`">
        <VisualNode
          :x="412"
          :y="76 + index * 54"
          :width="212"
          :label="event.type"
          :value="event.change"
          :state="eventState(event, step)"
          :beat="step"
        />
      </g>
    </svg>
    <svg class="rg-narrow" viewBox="0 0 340 600" role="img" aria-label="Recoil's graph of atoms, a selector and components, and under it the events the reporter sends from it">
      <text class="rv-quiet" x="8" y="10">atoms</text>
      <text class="rv-quiet" x="28" y="112">selector</text>
      <text class="rv-quiet" x="28" y="214">components</text>
      <text class="rv-quiet" x="8" y="318">the session</text>

      <!-- Recoil's graph: what reads what -->
      <VisualWire d="M99 64 C99 92 130 92 130 120" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M265 64 C265 92 212 92 212 120" :state="step === 2 || step === 4 ? 'lit' : 'idle'" :pulse="step === 4" :beat="step" />
      <VisualWire d="M18 64 L18 222" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M212 166 C212 194 259 194 259 222" :state="totalWireState(step)" :pulse="step === 2" :beat="step" :delay="300" />

      <!-- What the reporter reads: the transaction's atoms down the right, a selector's cached value down the middle -->
      <VisualWire d="M332 41 Q338 41 338 52 V316 Q338 326 328 326" :state="step === 1 || step === 4 ? 'lit' : 'idle'" :pulse="step === 1 || step === 4" :beat="step" />
      <VisualWire d="M172 166 V326" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" />

      <VisualNode :x="8" :y="18" :width="182" label="atom · cart" :value="step === 0 ? '{ items: [] }' : '{ items: [&quot;fuel-cell&quot;] }'" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="198" :y="18" :width="134" label="atom · coupon" :value="step === 4 ? '&quot;ORBIT10&quot;' : 'null'" :state="step === 4 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="86" :y="120" :width="170" label="selector · cartTotal" :value="selectorValue(step)" :state="selectorState(step)" :beat="step" />
      <VisualNode :x="8" :y="222" :width="150" label="<Badge>" :value="step >= 2 ? 'shows 1' : 'shows 0'" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="186" :y="222" :width="146" label="<Total>" :value="totalComponentValue(step)" :state="totalComponentState(step)" :beat="step" />

      <VisualNode :x="8" :y="326" :width="324" label="ReportRecoilState" value="selectors" :state="step === 1 || step === 3 || step === 4 ? 'lit' : 'idle'" :beat="step" />
      <g v-for="(event, index) in eventsBy(step)" :key="`narrow-${event.type}-${event.arrives}-${index}`">
        <VisualNode
          :x="8"
          :y="384 + index * 54"
          :width="324"
          :label="event.type"
          :value="event.change"
          :state="eventState(event, step)"
          :beat="step"
        />
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
/* One of the two drawings shows: the session beside the graph, or under it on a phone */
.rg-narrow {
  display: none;
}

@media (max-width: 600px) {
  .rg-wide {
    display: none;
  }

  /* (A step drawing keeps 540 wide and scrolls; this one is drawn for the phone's width) */
  .rv-stage svg.rg-narrow {
    display: block;
    min-width: 0;
    max-width: 380px;
  }
}
</style>
