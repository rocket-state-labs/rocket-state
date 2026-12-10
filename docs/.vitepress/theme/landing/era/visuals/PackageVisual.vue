<script setup lang="ts">
/**
 * "One package, no dependencies": the four things that are usually four
 * libraries come together into one, and under it what the package's own files
 * say about it: how many dependencies it has, and the size its core is held to.
 */
import { CORE_SIZE_LIMIT, DEPENDENCY_COUNT, LICENSE } from '../eraData';

const PARTS = ['state', 'requests', 'reducers', 'persist'];
</script>

<template>
  <div class="rs-era-package">
    <div class="rs-era-package-parts">
      <span v-for="part in PARTS" :key="part">{{ part }}</span>
    </div>
    <div class="rs-era-package-facts">
      <span><b>{{ DEPENDENCY_COUNT }}</b> dependencies</span>
      <span><b>{{ CORE_SIZE_LIMIT }}</b> core</span>
      <span><b>{{ LICENSE }}</b></span>
    </div>
  </div>
</template>

<style scoped>
.rs-era-package {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  height: 100%;
}

/* Four parts, joined: one outline round all of them */
.rs-era-package-parts {
  display: flex;
  justify-content: center;
  gap: 0;
}

.rs-era-package-parts span {
  flex: 1;
  margin-left: -1px;
  border: 1px solid var(--rs-orange);
  background: var(--rs-orange-soft);
  font-family: var(--rs-font-mono);
  font-size: 11px;
  line-height: 28px;
  text-align: center;
  color: var(--rs-text);
}

.rs-era-package-parts span:first-child {
  margin-left: 0;
  border-radius: 9px 0 0 9px;
}

.rs-era-package-parts span:last-child {
  border-radius: 0 9px 9px 0;
}

.is-playing .rs-era-package-parts {
  animation: rs-era-package-join 0.7s cubic-bezier(0.3, 0.1, 0.2, 1) backwards;
  animation-delay: var(--rs-era-wait, 0s);
}

.is-playing .rs-era-package-parts span {
  animation: rs-era-package-part 0.7s cubic-bezier(0.3, 0.1, 0.2, 1) backwards;
  animation-delay: var(--rs-era-wait, 0s);
}

@keyframes rs-era-package-join {
  from {
    gap: 9px;
  }
}

@keyframes rs-era-package-part {
  from {
    margin-left: 0;
    border-color: var(--rs-border-strong);
    border-radius: 9px;
    background: var(--rs-paper-tint);
    color: var(--rs-text-muted);
  }
}

.rs-era-package-facts {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--rs-text-faint);
  white-space: nowrap;
}

.rs-era-package-facts b {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--rs-text);
}

.is-playing .rs-era-package-facts span {
  animation: rs-era-package-fact 0.4s cubic-bezier(0.2, 0.9, 0.3, 1.3) backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + 0.7s);
}

.is-playing .rs-era-package-facts span:nth-child(2) {
  animation-delay: calc(var(--rs-era-wait, 0s) + 0.82s);
}

.is-playing .rs-era-package-facts span:nth-child(3) {
  animation-delay: calc(var(--rs-era-wait, 0s) + 0.94s);
}

@keyframes rs-era-package-fact {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
}
</style>
