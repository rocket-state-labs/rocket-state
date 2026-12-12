<script setup lang="ts">
/**
 * The topics that have an article, each a tile with its own cover (the drawing every article of
 * it shares), its name, its description and how many articles it has. `current` leaves out the
 * topic whose page this is.
 */
import { withBase } from 'vitepress';
import { computed } from 'vue';
import BlogCover from './BlogCover.vue';
import { topicPath } from './site.ts';
import { useBlog } from './useBlog.ts';

const props = defineProps<{ current?: string }>();
const { topicsInUse } = useBlog();
const shown = computed(() => topicsInUse.value.filter((entry) => entry.topic.id !== props.current));
</script>

<template>
  <ul v-if="shown.length > 0" class="rs-btopics">
    <li v-for="{ topic, count } in shown" :key="topic.id" class="rs-btopic">
      <BlogCover class="rs-btopic-cover" :slug="`topic-${topic.id}`" :motif="topic.motif" />
      <div class="rs-btopic-body">
        <h3>
          <a :href="withBase(topicPath(topic.id))">{{ topic.name }}</a>
        </h3>
        <p>{{ topic.description }}</p>
        <span class="rs-btopic-count">{{ count }} {{ count === 1 ? 'article' : 'articles' }}</span>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.rs-btopics {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-btopic {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 0;
  padding: 10px;
  border: 1px solid var(--rs-border);
  border-radius: 16px;
  background: var(--rs-paper);
  transition:
    border-color 0.2s ease,
    transform 0.2s ease;
}

.rs-btopic:hover,
.rs-btopic:focus-within {
  border-color: var(--rs-ink);
  transform: translateY(-2px);
}

.rs-btopic-cover {
  border-radius: 10px;
  aspect-ratio: 16 / 10;
}

/* A crop of the cover toward its world */
.rs-btopic-cover :deep(.rs-bcover-art) {
  object-position: 72% 50%;
}

.rs-btopic-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 0 6px 6px;
}

.rs-btopic h3 {
  margin: 0;
  font-family: var(--rs-font-display);
  font-size: 18px;
  line-height: 1.2;
  font-weight: 600;
  letter-spacing: -0.025em;
}

.rs-btopic a {
  color: var(--rs-text);
  text-decoration: none;
}

/* The name's link covers the tile */
.rs-btopic a::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

.rs-btopic a:focus-visible {
  outline: none;
}

.rs-btopic:has(a:focus-visible) {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

.rs-btopic p {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

.rs-btopic-count {
  margin-top: auto;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-orange-deep);
}

@media (max-width: 480px) {
  .rs-btopics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .rs-btopic p {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-btopic {
    transition: none;
  }

  .rs-btopic:hover,
  .rs-btopic:focus-within {
    transform: none;
  }
}
</style>
