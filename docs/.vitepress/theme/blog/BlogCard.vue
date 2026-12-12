<script setup lang="ts">
/**
 * An article in a list: its cover, its topic, its title (the link: the whole card answers the
 * pointer), its description, its date and its reading time. The index, a topic's page and the
 * end of an article draw it alike.
 */
import { withBase } from 'vitepress';
import { computed } from 'vue';
import BlogCover from './BlogCover.vue';
import type { BlogPost } from './posts.ts';
import { topicOf } from './topics.ts';
import { formatShortDay } from './useBlog.ts';

const props = withDefaults(defineProps<{ post: BlogPost; headingLevel?: 'h2' | 'h3' }>(), {
  headingLevel: 'h3',
});

const topic = computed(() => topicOf(props.post.topic));
</script>

<template>
  <article v-if="topic" class="rs-bcard" :class="{ 'is-draft': post.isDraft }">
    <BlogCover
      class="rs-bcard-cover"
      :slug="post.slug"
      :motif="topic.motif"
      :variant="post.cover.variant"
      :component="post.cover.component"
    />
    <div class="rs-bcard-body">
      <p class="rs-bcard-topic">
        {{ topic.name }}
        <span v-if="post.isDraft" class="rs-bcard-draft">Draft</span>
      </p>
      <component :is="headingLevel" class="rs-bcard-title">
        <a class="rs-bcard-link" :href="withBase(post.url)">{{ post.title }}</a>
      </component>
      <p class="rs-bcard-description">{{ post.description }}</p>
      <p class="rs-bcard-meta">
        <time :datetime="post.date">{{ formatShortDay(post.date) }}</time>
        <span aria-hidden="true">·</span>
        <span>{{ post.readingMinutes }} min read</span>
      </p>
    </div>
  </article>
</template>

<style scoped>
.rs-bcard {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--rs-border);
  border-radius: 18px;
  background: var(--rs-paper);
  overflow: hidden;
  transition:
    border-color 0.25s ease,
    transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.25s ease;
}

.rs-bcard:hover,
.rs-bcard:focus-within {
  border-color: var(--rs-border-strong);
  transform: translateY(-3px);
  box-shadow: 0 22px 44px -26px rgba(22, 24, 28, 0.45);
}

.dark .rs-bcard:hover,
.dark .rs-bcard:focus-within {
  box-shadow: 0 22px 44px -22px rgba(0, 0, 0, 0.85);
}

.rs-bcard-cover {
  border-bottom: 1px solid var(--rs-border);
}

.rs-bcard-cover :deep(.rs-bcover-art) {
  transition: transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-bcard:hover .rs-bcard-cover :deep(.rs-bcover-art) {
  transform: scale(1.035);
}

.rs-bcard-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  padding: 18px 20px 20px;
}

.rs-bcard-topic {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--rs-orange-deep);
}

.rs-bcard-draft {
  padding: 1px 7px;
  border: 1px solid currentColor;
  border-radius: 99px;
  letter-spacing: 0.08em;
}

.rs-bcard-title {
  margin: 0;
  padding: 0;
  border: 0;
  font-family: var(--rs-font-display);
  font-size: 21px;
  line-height: 1.22;
  font-weight: 600;
  letter-spacing: -0.03em;
  text-wrap: balance;
}

.rs-bcard-link {
  color: var(--rs-text);
  text-decoration: none;
}

/* The title's link covers the whole card, so the card is one target and one link */
.rs-bcard-link::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

.rs-bcard-link:focus-visible {
  outline: none;
}

.rs-bcard:has(.rs-bcard-link:focus-visible) {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

.rs-bcard-description {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  font-size: 15px;
  line-height: 1.55;
  color: var(--rs-text-muted);
}

.rs-bcard-meta {
  display: flex;
  gap: 8px;
  margin: auto 0 0;
  padding-top: 6px;
  font-family: var(--rs-font-mono);
  font-size: 12px;
  color: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .rs-bcard,
  .rs-bcard-cover :deep(.rs-bcover-art) {
    transition: none;
  }

  .rs-bcard:hover,
  .rs-bcard:focus-within,
  .rs-bcard:hover .rs-bcard-cover :deep(.rs-bcover-art) {
    transform: none;
  }
}
</style>
