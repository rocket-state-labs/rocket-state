<script setup lang="ts">
/**
 * The newest article, large, at the top of the index: its cover drawn live, and beside it the
 * topic, the title, the description, the author, the date and the reading time.
 */
import { withBase } from 'vitepress';
import { computed } from 'vue';
import BlogAvatar from './BlogAvatar.vue';
import BlogCover from './BlogCover.vue';
import { authorOf } from './authors.ts';
import type { BlogPost } from './posts.ts';
import { topicOf } from './topics.ts';
import { formatDay } from './useBlog.ts';

const props = defineProps<{ post: BlogPost }>();
const topic = computed(() => topicOf(props.post.topic));
const author = computed(() => authorOf(props.post.author));
</script>

<template>
  <article v-if="topic && author" class="rs-bfeature">
    <BlogCover
      class="rs-bfeature-cover"
      :slug="post.slug"
      :motif="topic.motif"
      :variant="post.cover.variant"
      :component="post.cover.component"
      is-inline
    />
    <div class="rs-bfeature-body">
      <p class="rs-bfeature-eyebrow">
        <span class="rs-bfeature-latest">Latest</span>
        {{ topic.name }}
        <span v-if="post.isDraft" class="rs-bfeature-draft">Draft</span>
      </p>
      <h2 class="rs-bfeature-title">
        <a :href="withBase(post.url)">{{ post.title }}</a>
      </h2>
      <p class="rs-bfeature-description">{{ post.description }}</p>
      <div class="rs-bfeature-meta">
        <BlogAvatar :author="author" :size="32" />
        <span>
          <strong>{{ author.name }}</strong>
          <span class="rs-bfeature-when">
            <time :datetime="post.date">{{ formatDay(post.date) }}</time>
            · {{ post.readingMinutes }} min read
          </span>
        </span>
      </div>
      <span class="rs-bfeature-go" aria-hidden="true">
        Read the article
        <svg viewBox="0 0 16 16"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
      </span>
    </div>
  </article>
</template>
