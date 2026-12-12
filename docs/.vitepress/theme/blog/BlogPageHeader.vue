<script setup lang="ts">
/**
 * The top of the blog's index and of a topic's page, in the language of the home page's hero:
 * its warm light and its field of dots run up behind the header bar, the words arrive one after
 * another, and the title has the hero's hand-drawn underline under its last words. A topic's
 * page puts its cover beside the words (the `art` slot).
 */
import { useSlots } from 'vue';

defineProps<{
  /** The words before the underlined ones. */
  title: string;
  /** The last words of the title, underlined in orange. */
  underlined: string;
  lede: string;
}>();

const slots = useSlots();
</script>

<template>
  <section class="rs-bpage-head" :class="{ 'has-art': slots.art !== undefined }">
    <div class="rs-bpage-backdrop" aria-hidden="true" />
    <div class="rs-bpage-inner">
      <div class="rs-bpage-copy">
        <slot name="trail" />
        <h1>
          {{ title }}
          <span class="rs-bpage-underlined">
            {{ underlined }}
            <svg viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden="true">
              <path d="M3 9.5C52 3.5 104 3 150 6.2S250 10.8 297 4.6" />
            </svg>
          </span>
        </h1>
        <p class="rs-bpage-lede">{{ lede }}</p>
        <slot />
      </div>
      <div v-if="slots.art" class="rs-bpage-art">
        <slot name="art" />
      </div>
    </div>
  </section>
</template>
