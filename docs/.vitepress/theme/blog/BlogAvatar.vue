<script setup lang="ts">
/**
 * An author's picture: a person's portrait, or their initials on the night of the covers when
 * they have none; the team is the logo. It is decoration beside the author's name, so it has no
 * text of its own for a screen reader.
 */
import { withBase } from 'vitepress';
import RocketMark from '../landing/RocketMark.vue';
import type { BlogAuthor } from './authors.ts';
import { initialsOf } from './authors.ts';

withDefaults(defineProps<{ author: BlogAuthor; size?: number }>(), { size: 40 });
</script>

<template>
  <span class="rs-bavatar" :class="`is-${author.kind}`" :style="{ '--rs-bavatar-size': `${size}px` }" aria-hidden="true">
    <RocketMark v-if="author.kind === 'organization'" :plays-launch="false" />
    <img v-else-if="author.portrait" :src="withBase(author.portrait)" :width="size" :height="size" alt="" loading="lazy" />
    <span v-else class="rs-bavatar-initials">{{ initialsOf(author.name) }}</span>
  </span>
</template>

<style scoped>
.rs-bavatar {
  position: relative;
  display: inline-grid;
  flex: none;
  place-items: center;
  width: var(--rs-bavatar-size);
  height: var(--rs-bavatar-size);
  border-radius: 50%;
  overflow: hidden;
  background:
    radial-gradient(70% 70% at 70% 85%, rgba(246, 130, 31, 0.45), transparent 70%),
    var(--rs-panel);
  box-shadow:
    0 0 0 1px var(--rs-panel-border),
    0 0 0 3px var(--rs-paper);
}

/* The logo stands in the circle as it stands in the header: the rocket white on the night */
.rs-bavatar.is-organization {
  color: #ffffff;
}

.rs-bavatar.is-organization :deep(.rs-mark) {
  width: 64%;
  height: auto;
  margin-top: 6%;
  overflow: visible;
}

.rs-bavatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.rs-bavatar-initials {
  font-family: var(--rs-font-display);
  font-size: calc(var(--rs-bavatar-size) * 0.38);
  font-weight: 600;
  letter-spacing: -0.02em;
  color: #ffffff;
}
</style>
