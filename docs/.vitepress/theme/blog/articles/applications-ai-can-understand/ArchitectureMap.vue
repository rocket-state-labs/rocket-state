<script setup lang="ts">
/**
 * The checkout's architecture as the agent meets it: four stores in four libraries and a
 * broadcast() that holds no state, all reporting into one session in development; the server the
 * agent connects to; and the agent, whose tools only read. The labels are the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { LABELS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const STORES = [
  { label: 'Redux Toolkit', value: 'Cart' },
  { label: 'Zustand', value: 'Account' },
  { label: 'TanStack Query', value: 'Queries' },
  { label: 'XState', value: 'Checkout' },
];
const STORE = { x: 0, width: 168, height: 46 };
const storeY = (index: number) => 8 + index * 58;
const BROADCAST_Y = storeY(4) + 6;
const SESSION = { x: 236, y: 118, width: 150, height: 58 };
const SERVER = { x: 440, y: 30, width: 198, height: 46 };
const AGENT = { x: 440, y: 150, width: 198, height: 138 };

const sessionLeft = { x: SESSION.x, y: SESSION.y + SESSION.height / 2 };
const wireFrom = (y: number) =>
  `M${STORE.x + STORE.width} ${y} C${STORE.x + STORE.width + 40} ${y} ${sessionLeft.x - 40} ${sessionLeft.y} ${sessionLeft.x} ${sessionLeft.y}`;
const storeWires = STORES.map((_, index) => wireFrom(storeY(index) + STORE.height / 2));
const broadcastWire = wireFrom(BROADCAST_Y + 18);
const toServer = `M${SESSION.x + SESSION.width} ${SESSION.y + 18} C${SESSION.x + SESSION.width + 40} ${SESSION.y + 18} ${SERVER.x - 40} ${SERVER.y + 23} ${SERVER.x} ${SERVER.y + 23}`;
/** The agent asks the server: the line runs from the agent up to it, one way. */
const fromAgent = `M${AGENT.x + AGENT.width / 2} ${AGENT.y} L${SERVER.x + SERVER.width / 2} ${SERVER.y + SERVER.height}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" viewBox="0 0 640 300" role="img" :aria-label="data.alt">
        <VisualWire
          v-for="(wire, index) in storeWires"
          :key="index"
          :d="wire"
          :state="step === 0 ? 'lit' : 'idle'"
          :pulse="step === 0"
          :beat="step"
          :delay="index * 220"
        />
        <VisualWire :d="broadcastWire" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
        <VisualWire :d="toServer" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
        <VisualWire :d="fromAgent" :state="step >= 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" :delay="500" />

        <VisualNode
          v-for="(store, index) in STORES"
          :key="store.value"
          :x="STORE.x"
          :y="storeY(index)"
          :width="STORE.width"
          :label="store.label"
          :value="store.value"
          :state="step === 0 ? 'lit' : 'idle'"
        />
        <g class="am-broadcast" :class="{ 'is-lit': step === 1 }">
          <rect :x="STORE.x" :y="BROADCAST_Y" :width="STORE.width" height="36" rx="10" />
          <text :x="STORE.x + 12" :y="BROADCAST_Y + 23">broadcast()</text>
          <text class="am-small" :x="STORE.x + STORE.width - 10" :y="BROADCAST_Y + 23" text-anchor="end">no state</text>
        </g>

        <VisualNode :x="SESSION.x" :y="SESSION.y" :width="SESSION.width" :height="SESSION.height" label="one session" value="Orbit Supply checkout" state="lit" />
        <text class="rc-note" :x="SESSION.x + SESSION.width / 2" :y="SESSION.y + SESSION.height + 18" text-anchor="middle">development only</text>
        <text class="rc-note" :x="SESSION.x + SESSION.width + 30" :y="SESSION.y - 6">reports</text>

        <VisualNode :x="SERVER.x" :y="SERVER.y" :width="SERVER.width" label="the server" value="npx rocket-state mcp" :state="step >= 2 ? 'lit' : 'idle'" />

        <g class="am-agent">
          <rect :x="AGENT.x" :y="AGENT.y" :width="AGENT.width" :height="AGENT.height" rx="10" />
          <text class="am-agent-title" :x="AGENT.x + 12" :y="AGENT.y + 20">agent: status</text>
          <text
            v-for="(label, index) in LABELS"
            :key="label"
            class="am-label rc-fade"
            :class="{ 'is-shown': step >= 2 }"
            :x="AGENT.x + 12"
            :y="AGENT.y + 44 + index * 19"
            :style="{ transitionDelay: step === 2 ? `${600 + index * 120}ms` : '0ms' }"
          >
            {{ label }}
          </text>
        </g>
        <text class="rc-note" :x="AGENT.x + AGENT.width / 2 + 10" :y="(AGENT.y + SERVER.y + SERVER.height) / 2 + 4">only reads</text>
        <g class="am-lock rc-fade" :class="{ 'is-shown': step === 3 }">
          <circle :cx="SESSION.x + SESSION.width / 2" :cy="SESSION.y - 28" r="16" />
          <path :d="`M${SESSION.x + SESSION.width / 2 - 5} ${SESSION.y - 29} v-4 a5 5 0 0 1 10 0 v4`" />
          <rect :x="SESSION.x + SESSION.width / 2 - 7" :y="SESSION.y - 29" width="14" height="10" rx="2" />
          <text class="rc-note is-orange" :x="SESSION.x + SESSION.width / 2" :y="SESSION.y - 52" text-anchor="middle">secrets stay in the app</text>
        </g>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.am-broadcast rect {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 4;
  transition: stroke 0.4s ease;
}

.am-broadcast.is-lit rect {
  stroke: var(--rs-orange);
}

.am-broadcast text {
  font-size: 12px;
  font-weight: 600;
  fill: var(--rs-text);
}

.am-broadcast .am-small {
  font-size: 10px;
  font-weight: 400;
  fill: var(--rs-text-faint);
}

.am-agent rect {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.am-agent-title {
  font-size: 10.5px;
  fill: var(--rs-panel-label);
}

.am-label {
  font-size: 11.5px;
  fill: var(--rs-panel-bright);
}

.am-lock circle {
  fill: var(--rs-paper);
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.am-lock path,
.am-lock rect {
  fill: none;
  stroke: var(--rs-orange-deep);
  stroke-width: 1.6;
}
</style>
