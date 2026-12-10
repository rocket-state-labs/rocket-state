<script setup lang="ts">
/**
 * One piece of a drawing: a tile with a small label and a value, as the pieces of
 * the home page's mission panel are. It is drawn in SVG, so wires can meet it at
 * exact points, and wears one of five states:
 *
 *   idle   nothing is happening to it
 *   lit    it is part of what is happening now
 *   flash  it just ran, or was just told (the panel's own orange flash, once)
 *   stale  it is out of date and has not been worked out again yet
 *   dim    it is not part of this at all
 *
 * `count` is the badge the panel's pieces carry: how many times it ran.
 */
import { computed } from 'vue';

export type NodeState = 'idle' | 'lit' | 'flash' | 'stale' | 'dim';

const props = withDefaults(
  defineProps<{
    x: number;
    y: number;
    width: number;
    height?: number;
    label: string;
    value?: string;
    state?: NodeState;
    count?: number;
    /** A word beside the tile while something is true of it: "new object", "same object". */
    note?: string;
    notePlace?: 'right' | 'left' | 'below';
    /** Restarts the flash: give it the step, so a tile that flashes twice in a row flashes twice. */
    beat?: number;
  }>(),
  { height: 46, state: 'idle', notePlace: 'right', beat: 0 },
);

const notePosition = computed(() => {
  const middle = props.y + props.height / 2 + 4;
  if (props.notePlace === 'left') {
    return { x: props.x - 10, y: middle, anchor: 'end' as const };
  }
  if (props.notePlace === 'below') {
    return { x: props.x + props.width / 2, y: props.y + props.height + 17, anchor: 'middle' as const };
  }
  return { x: props.x + props.width + 10, y: middle, anchor: 'start' as const };
});
</script>

<template>
  <g class="rv-node" :class="`is-${state}`">
    <rect
      v-if="state === 'flash'"
      :key="beat"
      class="rv-node-halo"
      :x="x"
      :y="y"
      :width="width"
      :height="height"
      rx="10"
    />
    <rect class="rv-node-box" :x="x" :y="y" :width="width" :height="height" rx="10" />
    <text class="rv-node-label" :x="x + 12" :y="y + 17">{{ label }}</text>
    <text v-if="value !== undefined" :key="value" class="rv-node-value" :x="x + 12" :y="y + height - 11">
      {{ value }}
    </text>
    <g v-if="count !== undefined" class="rv-node-count" :class="{ 'has-run': count > 0 }">
      <rect :x="x + width - 30" :y="y + 7" width="22" height="15" rx="7.5" />
      <text :key="count" :x="x + width - 19" :y="y + 18" text-anchor="middle">{{ count }}</text>
    </g>
    <text
      v-if="note !== undefined"
      class="rv-node-note"
      :x="notePosition.x"
      :y="notePosition.y"
      :text-anchor="notePosition.anchor"
    >
      {{ note }}
    </text>
  </g>
</template>
