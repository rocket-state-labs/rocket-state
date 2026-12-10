<script setup lang="ts">
/**
 * "Nothing to tune": the three things a developer, or a model, has to get right
 * elsewhere, crossed out, and the one line that is written instead.
 */
const NOT_NEEDED = ['useMemo', 'useCallback', '[deps]'];
</script>

<template>
  <div class="rs-era-tuning">
    <div class="rs-era-tuning-gone">
      <span
        v-for="(name, index) in NOT_NEEDED"
        :key="name"
        :style="{ '--rs-era-step': index }"
      >{{ name }}</span>
    </div>
    <code class="rs-era-tuning-line">
<b>usePodValue</b>(<em>cart$</em>.total)
    </code>
  </div>
</template>

<style scoped>
.rs-era-tuning {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 11px;
  height: 100%;
  font-family: var(--rs-font-mono);
}

.rs-era-tuning-gone {
  display: flex;
  gap: 7px;
}

.rs-era-tuning-gone span {
  position: relative;
  padding: 0 8px;
  border: 1px solid var(--rs-border);
  border-radius: 7px;
  font-size: 11px;
  line-height: 22px;
  color: var(--rs-text-faint);
  opacity: 0.6;
}

/* The line through it */
.rs-era-tuning-gone span::after {
  content: '';
  position: absolute;
  left: 5px;
  right: 5px;
  top: 50%;
  height: 1.5px;
  border-radius: 1px;
  background: var(--rs-orange);
  transform-origin: left center;
}

.rs-era-tuning-line {
  display: block;
  padding: 0 10px;
  border: 1px solid rgba(246, 130, 31, 0.5);
  border-radius: 8px;
  background: var(--rs-orange-soft);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 32px;
  color: var(--rs-text);
  white-space: nowrap;
  overflow: hidden;
}

.rs-era-tuning-line b {
  font-weight: 600;
}

.rs-era-tuning-line em {
  font-style: normal;
  color: var(--rs-orange-deep);
}

.is-playing .rs-era-tuning-gone span {
  animation: rs-era-tuning-fade 0.4s ease backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + var(--rs-era-step) * 0.2s + 0.2s);
}

.is-playing .rs-era-tuning-gone span::after {
  animation: rs-era-tuning-strike 0.3s cubic-bezier(0.4, 0, 0.2, 1) backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + var(--rs-era-step) * 0.2s);
}

.is-playing .rs-era-tuning-line {
  animation: rs-era-tuning-line 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + 0.75s);
}

@keyframes rs-era-tuning-fade {
  from {
    opacity: 1;
    color: var(--rs-text);
  }
}

@keyframes rs-era-tuning-strike {
  from {
    transform: scaleX(0);
  }
}

@keyframes rs-era-tuning-line {
  from {
    opacity: 0;
    clip-path: inset(0 100% 0 0);
  }
  to {
    opacity: 1;
    clip-path: inset(0 0 0 0);
  }
}
</style>
