<script setup lang="ts">
/**
 * One design choice, said the way a reader weighs it: what was chosen, why, and
 * what it costs in practice. `<Tradeoff>` takes the choice as its content and
 * the other two as the slots `why` and `practice`. A fourth slot, `recipe`, is
 * for a link to a recipe that shows how to build the other choice by hand; the
 * line for it appears only when the slot is filled.
 */
</script>

<template>
  <dl class="rs-tradeoff">
    <div>
      <dt>The choice</dt>
      <dd><slot /></dd>
    </div>
    <div>
      <dt>Why</dt>
      <dd><slot name="why" /></dd>
    </div>
    <div class="is-practice">
      <dt>In practice</dt>
      <dd><slot name="practice" /></dd>
    </div>
    <div v-if="$slots.recipe" class="is-recipe">
      <dt>Want it the other way?</dt>
      <dd><slot name="recipe" /></dd>
    </div>
  </dl>
</template>
