<script setup lang="ts">
/**
 * "Every write has a name": three reports as Redux DevTools and the MCP server
 * give them. The first says who made the write; the two after it say what that
 * write woke.
 */
const REPORTS = [
  { type: 'pod/Cart', field: 'origin', value: 'AddButton', isTheWrite: true },
  { type: 'satellite/Save', field: 'triggeredBy', value: 'Cart.qty', isTheWrite: false },
  { type: 'usePodValue/Qty', field: 'triggeredBy', value: 'Cart.qty', isTheWrite: false },
];
</script>

<template>
  <div class="rs-era-origin">
    <div
      v-for="(report, index) in REPORTS"
      :key="report.type"
      class="rs-era-origin-row"
      :class="{ 'is-the-write': report.isTheWrite }"
      :style="{ '--rs-era-step': index }"
    >
      <b>{{ report.type }}</b>
      <i>{{ report.field }}</i>
      <span>{{ report.value }}</span>
    </div>
  </div>
</template>

<style scoped>
.rs-era-origin {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  height: 100%;
  padding: 0 11px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 9px;
  background: var(--rs-panel);
  font-family: var(--rs-font-mono);
  font-size: 10px;
  line-height: 19px;
}

.rs-era-origin-row {
  display: flex;
  gap: 7px;
  white-space: nowrap;
  overflow: hidden;
}

.rs-era-origin-row b {
  font-weight: 500;
  color: var(--rs-panel-bright);
}

.rs-era-origin-row i {
  font-style: normal;
  color: var(--rs-panel-label);
}

.rs-era-origin-row span {
  color: var(--rs-panel-text);
}

/* Who made the write: the name the section is about */
.rs-era-origin-row.is-the-write span {
  padding: 0 5px;
  margin-left: -5px;
  border-radius: 4px;
  background: rgba(246, 130, 31, 0.2);
  color: var(--rs-orange-light);
}

.is-playing .rs-era-origin-row {
  animation: rs-era-origin-row 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + var(--rs-era-step) * 0.28s);
}

.is-playing .rs-era-origin-row.is-the-write span {
  animation: rs-era-origin-name 0.6s ease backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + 0.3s);
}

@keyframes rs-era-origin-row {
  from {
    opacity: 0;
    transform: translateX(-8px);
  }
}

@keyframes rs-era-origin-name {
  from {
    background: rgba(246, 130, 31, 0);
    color: var(--rs-panel-text);
  }
}
</style>
