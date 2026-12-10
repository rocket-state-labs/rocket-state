<script setup lang="ts">
/**
 * A migration guide at a glance: the library you are coming from and Rocket State,
 * then what you gain, what you trade for it and what the move takes. The three
 * answers are the slots `gain`, `trade` and `move`.
 */
import LibraryLogo from './LibraryLogo.vue';

defineProps<{
  /** The name as its makers write it: "Redux Toolkit". */
  name: string;
  /** The id of its logo (`LOGOS` in `landing/bench/benchTables.ts`); none for React itself. */
  logo?: string;
}>();
</script>

<template>
  <div class="rs-glance">
    <div class="rs-glance-head">
      <span class="rs-glance-side"><LibraryLogo v-if="logo" :id="logo" />{{ name }}</span>
      <svg viewBox="0 0 28 10" aria-hidden="true"><path d="M1 5h25m-4-4 4 4-4 4" /></svg>
      <span class="rs-glance-side is-ours"><LibraryLogo id="rocket" />Rocket State</span>
    </div>
    <dl>
      <div class="is-gain">
        <dt>You gain</dt>
        <dd><slot name="gain" /></dd>
      </div>
      <div>
        <dt>You trade</dt>
        <dd><slot name="trade" /></dd>
      </div>
      <div>
        <dt>The move</dt>
        <dd><slot name="move" /></dd>
      </div>
    </dl>
  </div>
</template>
