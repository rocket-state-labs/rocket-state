<script setup lang="ts">
/**
 * Who talks to whom when an app keeps state in several libraries: a store card per library at
 * the left, each with the one call that reports it; the calls meet in one session, which reports
 * to one server on the reader's machine; the agent at the right reads it with the server's tools.
 * Conceptual: the libraries are four of the capture's eleven.
 */
import { computed } from 'vue';
import { TOOL_DEFINITIONS } from '../../../../../../src/mcp/toolDefinitions';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const STORES = [
  { library: 'Redux Toolkit', store: 'Cart', call: 'reduxReporter()' },
  { library: 'Zustand', store: 'Checkout', call: 'zustandReporter()' },
  { library: 'TanStack Query', store: 'Queries', call: 'reportQueryClient()' },
  { library: 'Rocket State', store: 'cart$', call: 'the bridge' },
];
/** The tools an agent reads with, in the order the loop uses them. */
const READS = ['status', 'wait_for_event', 'list_events', 'get_state', 'find_in_state'].filter((name) =>
  TOOL_DEFINITIONS.some((tool) => tool.name === name),
);

const CARD = { x: 8, width: 236, height: 54 };
const cardY = (index: number) => 22 + index * 62;
/** The chip of a card's call sits on the store's line, at the right, below the library's name. */
const CHIP = { width: 136, height: 20, top: 26 };
const chipX = CARD.x + CARD.width - 8 - CHIP.width;
const JOIN = { x: 284, y: 140 };
const SERVER = { x: 344, y: 112, width: 154, height: 56 };
const AGENT = { x: 512, y: 40, width: 120, height: 200 };

const wireOf = (index: number) => {
  const startY = cardY(index) + CARD.height / 2;
  return `M${CARD.x + CARD.width} ${startY} C${JOIN.x - 20} ${startY} ${JOIN.x - 30} ${JOIN.y} ${JOIN.x} ${JOIN.y}`;
};
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 268" role="img" :aria-label="data.alt" class="os-drawing">
      <VisualWire
        v-for="(entry, index) in STORES"
        :key="`wire-${entry.library}`"
        :d="wireOf(index)"
        class="os-wire"
        :class="{ 'is-shown': step >= 2 }"
        :state="step === 2 ? 'lit' : 'idle'"
        :pulse="step === 2"
        :beat="step"
        :delay="index * 120"
      />
      <g class="os-joined" :class="{ 'is-shown': step >= 2 }">
        <VisualWire :d="`M${JOIN.x} ${JOIN.y} L${SERVER.x} ${JOIN.y}`" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" :delay="500" />
        <circle :cx="JOIN.x" :cy="JOIN.y" r="4" class="os-join" />
        <text class="os-session" :x="JOIN.x + 8" :y="SERVER.y - 10">one session</text>
      </g>
      <g class="os-joined" :class="{ 'is-shown': step >= 3 }">
        <VisualWire :d="`M${SERVER.x + SERVER.width} ${JOIN.y} L${AGENT.x} ${JOIN.y}`" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" />
      </g>

      <g v-for="(entry, index) in STORES" :key="entry.library" class="os-card">
        <rect :x="CARD.x" :y="cardY(index)" :width="CARD.width" :height="CARD.height" rx="10" />
        <text class="os-library" :x="CARD.x + 12" :y="cardY(index) + 17">{{ entry.library }}</text>
        <text class="os-store" :x="CARD.x + 12" :y="cardY(index) + 42">{{ entry.store }}</text>
        <g class="os-call" :class="{ 'is-shown': step >= 1 }" :style="{ '--os-order': index }">
          <rect :x="chipX" :y="cardY(index) + CHIP.top" :width="CHIP.width" :height="CHIP.height" :rx="CHIP.height / 2" />
          <text :x="chipX + CHIP.width / 2" :y="cardY(index) + CHIP.top + 14" text-anchor="middle">{{ entry.call }}</text>
        </g>
      </g>

      <g class="os-server" :class="{ 'is-lit': step === 2 }">
        <rect :x="SERVER.x" :y="SERVER.y" :width="SERVER.width" :height="SERVER.height" rx="10" />
        <text class="os-server-name" :x="SERVER.x + 10" :y="SERVER.y + 22">npx rocket-state mcp</text>
        <text class="os-server-place" :x="SERVER.x + 10" :y="SERVER.y + 42">on your machine</text>
      </g>

      <g class="os-agent" :class="{ 'is-lit': step === 3 }">
        <rect :x="AGENT.x" :y="AGENT.y" :width="AGENT.width" :height="AGENT.height" rx="10" />
        <text class="os-agent-name" :x="AGENT.x + 12" :y="AGENT.y + 22">your agent</text>
        <text v-for="(tool, index) in READS" :key="tool" class="os-tool" :x="AGENT.x + 12" :y="AGENT.y + 54 + index * 28">{{ tool }}</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.os-card rect:first-child {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.rv-stage svg .os-library {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .os-store {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
}

.os-call {
  opacity: 0;
  transition: opacity 0.4s ease;
  transition-delay: calc(var(--os-order) * 150ms);
}

.os-call.is-shown {
  opacity: 1;
}

.os-call rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .os-call text {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

.os-wire,
.os-joined {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.os-wire.is-shown,
.os-joined.is-shown {
  opacity: 1;
}

.os-join {
  fill: var(--rs-orange);
}

.rv-stage svg .os-session {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-orange-deep);
}

.os-server rect,
.os-agent rect {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
  transition:
    stroke 0.4s ease,
    filter 0.4s ease;
}

.os-server.is-lit rect,
.os-agent.is-lit rect {
  stroke: var(--rs-orange);
  filter: drop-shadow(0 0 6px rgba(246, 130, 31, 0.35));
}

.rv-stage svg .os-server-name {
  font-size: 10.5px;
  fill: var(--rs-panel-bright);
}

.rv-stage svg .os-server-place,
.rv-stage svg .os-agent-name {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-panel-label);
}

.rv-stage svg .os-tool {
  font-size: 11.5px;
  fill: var(--rs-panel-text);
}

.rv-stage svg .os-agent.is-lit .os-tool {
  fill: var(--rs-panel-bright);
}

@media (prefers-reduced-motion: reduce) {
  .os-call,
  .os-wire,
  .os-joined,
  .os-server rect,
  .os-agent rect {
    transition: none;
  }
}
</style>
