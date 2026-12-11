<script setup lang="ts">
/**
 * The band under the title of React hooks' first page: the shared `<HubHero>`, with its facts
 * as React's are. The hooks of `rocket-state/adapters/react` are the app's own state hooks, so a
 * production build carries them (what it never carries, behind a `NODE_ENV` check, is the session
 * and its sender), and the shared band's second fact, which says a production build carries none
 * of the adapter, is not shown here: the library's own fact, the third, says what is true.
 */
import HubHero from '../../hub/HubHero.vue';
</script>

<template>
  <div class="rs-react-hero">
    <HubHero
      library="react"
      lines="react"
      imports="useState, useReducer, useMemo, useReport"
      fact="Sends nothing in production"
      fact-text="With no session on, each hook does what React's does. A production build ships none of the session."
    />
  </div>
</template>

<style scoped>
.rs-react-hero :deep(.rs-hub-hero-facts) {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.rs-react-hero :deep(.rs-hub-hero-facts > div:nth-child(2)) {
  display: none;
}

@media (max-width: 640px) {
  .rs-react-hero :deep(.rs-hub-hero-facts) {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
