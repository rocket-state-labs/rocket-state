<script setup lang="ts">
/**
 * The step drawings of the Agent pages: `<AgentFlow flow="connect" />`. Each flow is a script of
 * its own in `agentFlows/` (tiles, wires and what each step changes), drawn here in
 * `<StepFrame>` with the tiles and wires every step drawing of the site is made of, so it moves
 * only while it is on screen, can be paused, and stands still for a reader who asked for less
 * motion.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';
import { AGENT_FLOWS } from './agentFlows';
import type { FlowFrame, FlowTile, FlowWire } from './agentFlows/flowScript';

const props = defineProps<{ flow: string }>();

const script = computed(() => {
  const found = AGENT_FLOWS[props.flow];
  if (found === undefined) {
    throw new Error(`No agent flow is called "${props.flow}"`);
  }
  return found;
});

const steps = computed<VisualStep[]>(() =>
  script.value.frames.map(({ caption, line }) => ({ caption, line })),
);

function frameAt(step: number): FlowFrame {
  return script.value.frames[step] ?? script.value.frames[0];
}

function wireState(wire: FlowWire, step: number): 'idle' | 'lit' | 'dim' {
  const frame = frameAt(step);
  if (frame.pulses?.includes(wire.id) || frame.lit?.includes(wire.id)) {
    return 'lit';
  }
  return frame.dim?.includes(wire.id) ? 'dim' : 'idle';
}

/** Wires that pulse together set off one after another, in the order the step lists them. */
function pulseDelay(wire: FlowWire, step: number): number {
  const order = frameAt(step).pulses?.indexOf(wire.id) ?? -1;
  return Math.max(order, 0) * 260;
}

function tileIn(tile: FlowTile, step: number) {
  return frameAt(step).tiles[tile.id] ?? {};
}
</script>

<template>
  <StepFrame :title="script.title" :code="script.code" :steps="steps" v-slot="{ step }">
    <svg :viewBox="`0 0 640 ${script.height}`" role="img" :aria-label="script.description">
      <text
        v-for="heading in script.headings ?? []"
        :key="heading.text"
        class="rv-quiet"
        :x="heading.x"
        :y="heading.y"
        :text-anchor="heading.anchor ?? 'start'"
      >
        {{ heading.text }}
      </text>

      <g
        v-for="wire in script.wires"
        :key="wire.id"
        class="rv-fade"
        :class="{ 'is-hidden': frameAt(step).cut?.includes(wire.id) }"
      >
        <VisualWire
          :d="wire.d"
          :state="wireState(wire, step)"
          :pulse="frameAt(step).pulses?.includes(wire.id) ?? false"
          :beat="step"
          :delay="pulseDelay(wire, step)"
        />
      </g>

      <g
        v-for="tile in script.tiles"
        :key="tile.id"
        class="rv-fade"
        :class="{ 'is-hidden': frameAt(step).hidden?.includes(tile.id) }"
      >
        <VisualNode
          :x="tile.x"
          :y="tile.y"
          :width="tile.width"
          :height="tile.height"
          :label="tileIn(tile, step).label ?? tile.label"
          :value="tileIn(tile, step).value"
          :state="tileIn(tile, step).state ?? 'idle'"
          :note="tileIn(tile, step).note"
          :note-place="tileIn(tile, step).notePlace"
          :count="tileIn(tile, step).count"
          :beat="step"
        />
      </g>

      <text
        v-for="note in frameAt(step).notes ?? []"
        :key="`${step}-${note.text}`"
        :class="note.isQuiet ? 'rv-quiet' : 'rv-note'"
        :x="note.x"
        :y="note.y"
        :text-anchor="note.anchor ?? 'start'"
      >
        {{ note.text }}
      </text>
    </svg>
  </StepFrame>
</template>
