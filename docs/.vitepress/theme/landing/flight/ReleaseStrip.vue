<script setup lang="ts">
/**
 * One line of the releases a library's adapter was tested on, for the home page: its logo,
 * its name, how many releases passed, and a mark for every one of them, oldest first, the
 * newest in orange. The marks are laid down from the oldest to the newest when `hasArrived`
 * turns true, `delay` after it, and stay. Everything is read from `compatibilityData.ts`.
 */
import { computed } from 'vue';
import LibraryLogo from '../../components/LibraryLogo.vue';
import type { LineSummary } from '../../components/compatibilityData';

const props = defineProps<{
  line: LineSummary;
  hasArrived: boolean;
  /** Seconds after the section arrives that this strip starts to lay its marks. */
  delay: number;
  isWide?: boolean;
}>();

/** The marks' box: one unit per release, so a mark keeps its share whatever the width. */
const marks = computed(() => props.line.series.flatMap((series) => series.releases));
const width = computed(() => Math.max(marks.value.length, 1));
/**
 * The line's name as a tile has room for it: without what its label adds in brackets
 * ("Legend-State 3 (pre-releases)" was cut off mid-word; the range under it shows the same).
 */
const tileName = computed(() => props.line.label.replace(/\s*\(.*\)$/, ''));
</script>

<template>
  <div
    class="rs-strip"
    :class="{ 'has-arrived': hasArrived, 'is-wide': isWide }"
    :style="{ '--rs-strip-delay': `${delay}s` }"
  >
    <div class="rs-strip-head">
      <LibraryLogo :id="line.logo" />
      <span class="rs-strip-name" :title="line.label">{{ tileName }}</span>
      <b class="rs-strip-count">{{ line.count }}</b>
    </div>
    <span class="rs-strip-track">
    <svg
      class="rs-strip-marks"
      :viewBox="`0 0 ${width} 10`"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <rect
        v-for="(release, index) in marks"
        :key="release.version"
        :x="index + 0.18"
        :y="release.isNewest ? 0 : 2"
        width="0.64"
        :height="release.isNewest ? 10 : 8"
        :class="{ 'is-newest': release.isNewest, 'is-pinned': release.isPinned }"
      />
    </svg>
    </span>
    <span class="rs-strip-range">{{ line.range }}</span>
  </div>
</template>

<style scoped>
.rs-strip {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 11px 12px 10px;
  border: 1px solid var(--rs-border);
  border-radius: 12px;
  background: var(--rs-paper);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.05),
    0 8px 18px -14px rgba(22, 24, 28, 0.3);
}

.dark .rs-strip {
  box-shadow: 0 10px 22px -16px rgba(0, 0, 0, 0.8);
}

.rs-strip-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.rs-strip-head :deep(.rs-library-logo) {
  flex: none;
  margin: 0;
}

.rs-strip-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--rs-text);
}

.rs-strip-count {
  font-family: var(--rs-font-mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--rs-text);
}

/* A mark per release, uncovered from the left as a cover slides off them, the newest last */
.rs-strip-track {
  position: relative;
  display: block;
  overflow: hidden;
}

.rs-strip-marks {
  display: block;
  width: 100%;
  height: 18px;
}

.rs-strip-track::after {
  content: '';
  position: absolute;
  inset: 0 -24px 0 0;
  background: linear-gradient(90deg, transparent, var(--rs-paper) 24px);
  transform: translateX(101%);
  pointer-events: none;
}

.rs-js .rs-strip:not(.has-arrived) .rs-strip-track::after {
  transform: translateX(-24px);
}

.rs-strip.has-arrived .rs-strip-track::after {
  animation: rs-strip-lay 1.1s cubic-bezier(0.3, 0.7, 0.2, 1) var(--rs-strip-delay) backwards;
}

@keyframes rs-strip-lay {
  from {
    transform: translateX(-24px);
  }
}

.rs-strip-marks rect {
  fill: var(--rs-border-strong);
}

.rs-strip-marks rect.is-pinned {
  fill: var(--rs-text-ghost);
}

.rs-strip-marks rect.is-newest {
  fill: var(--rs-orange);
}

.rs-strip.has-arrived .rs-strip-marks rect.is-newest {
  animation: rs-strip-newest 1.2s ease calc(var(--rs-strip-delay) + 1s) backwards;
}

@keyframes rs-strip-newest {
  0% {
    fill: var(--rs-border-strong);
  }
  40% {
    fill: var(--rs-orange-light);
  }
}

.rs-strip-range {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--rs-text-ghost);
}

@media (prefers-reduced-motion: reduce) {
  .rs-strip.has-arrived .rs-strip-track::after,
  .rs-strip.has-arrived .rs-strip-marks rect.is-newest {
    animation: none;
  }

  .rs-js .rs-strip:not(.has-arrived) .rs-strip-track::after {
    transform: translateX(101%);
  }
}
</style>
