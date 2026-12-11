<script setup lang="ts">
/**
 * A worked session, step by step: what the developer asked, each tool the agent called (the
 * MCP server's, the browser's, the editor's) with what it returned, and the answer. A rail runs
 * down the steps, numbered; each step is a `<HubStep>`, whose content is the page's Markdown
 * (the real result, as a code block).
 */
</script>

<template>
  <ol class="rs-hub-session">
    <slot />
  </ol>
</template>

<style scoped>
.rs-hub-session {
  counter-reset: rs-hub-step;
  position: relative;
  margin: 28px 0;
  padding: 0;
  list-style: none;
}

/* The rail every step hangs from */
.rs-hub-session::before {
  content: '';
  position: absolute;
  top: 14px;
  bottom: 14px;
  left: 13px;
  border-left: 1px dashed var(--rs-border-strong);
}
</style>
