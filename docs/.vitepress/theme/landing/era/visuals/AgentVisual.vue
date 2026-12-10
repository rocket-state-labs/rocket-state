<script setup lang="ts">
/**
 * "One command for your agent": the command is typed, the server says it is
 * listening on this machine, and its tools are counted: the ones that read the
 * app's state, and the ones that write it, of which there are none.
 */
import { READING_TOOL_COUNT } from '../eraData';
</script>

<template>
  <div class="rs-era-agent">
    <div class="rs-era-agent-command">
      <i>$</i>
      <code>npx rocket-state mcp</code>
    </div>
    <div class="rs-era-agent-status">
      <span class="is-listening"><i />local only</span>
      <span><b>{{ READING_TOOL_COUNT }}</b> tools read</span>
      <span><b>0</b> write</span>
    </div>
  </div>
</template>

<style scoped>
.rs-era-agent {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  height: 100%;
  padding: 0 11px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 9px;
  background: var(--rs-panel);
  font-family: var(--rs-font-mono);
  color: var(--rs-panel-text);
}

.rs-era-agent-command {
  display: flex;
  gap: 8px;
  font-size: 12.5px;
  line-height: 20px;
  color: var(--rs-panel-bright);
}

.rs-era-agent-command i {
  font-style: normal;
  color: var(--rs-panel-label);
}

.rs-era-agent-command code {
  font: inherit;
  white-space: nowrap;
  overflow: hidden;
}

.rs-era-agent-status {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  line-height: 18px;
  color: var(--rs-panel-label);
  white-space: nowrap;
}

.rs-era-agent-status span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.rs-era-agent-status b {
  font-weight: 500;
  color: var(--rs-orange-light);
}

.rs-era-agent-status .is-listening i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #2f9e62;
  box-shadow: 0 0 0 3px rgba(47, 158, 98, 0.22);
}

/* The command is typed, a letter at a time */
.is-playing .rs-era-agent-command code {
  animation: rs-era-agent-type 0.8s steps(20, end) backwards;
  animation-delay: var(--rs-era-wait, 0s);
}

.is-playing .rs-era-agent-status span {
  animation: rs-era-agent-status 0.4s ease backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + 0.95s);
}

.is-playing .rs-era-agent-status span:nth-child(2) {
  animation-delay: calc(var(--rs-era-wait, 0s) + 1.1s);
}

.is-playing .rs-era-agent-status span:nth-child(3) {
  animation-delay: calc(var(--rs-era-wait, 0s) + 1.25s);
}

@keyframes rs-era-agent-type {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}

@keyframes rs-era-agent-status {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
</style>
